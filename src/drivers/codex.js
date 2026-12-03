import { createFileLinkStreamFilter } from '../file-links.js';
import {
  isAutoApprovePermission,
  isFailClosedNoPrompt,
  isFullAccessPermission,
  mapToCodexPolicy,
  readSessionPermissions,
} from '../permission-bridge.js';
import { CodexAppServerClient, DEFAULT_CODEX_MODELS } from './codex-client.js';
import {
  extractCommittedUserTurnHashes,
  extractPriorUserTurnHashes,
  isConversationRewound,
  extractLatestUserPrompt,
  extractPriorMessagesTranscript,
  extractPurposeTitle,
  toNonNegInt,
  uncachedPromptTokens,
  createContextWindowReporter,
} from './antigravity.js';
import { startHostClient } from '../subagent-bridge.js';
import { prepareMainChatAttachments } from '../attachments-bridge.js';
import {
  askBridgeApproval,
  askBridgeUserInput,
  buildApprovalQuestionItem,
} from '../user-questions-bridge.js';
import {
  buildCodexToolEvent,
  createTurnToolTracker,
  formatPlainToolTrajectory,
  resolveAppendPluginRecord,
  retainToolOutputTail,
  scheduleToolOutput,
} from '../tool-trajectory.js';

export const CODEX_PROVIDER_ID = 'codex';
export const CODEX_PROVIDER_NAME = 'Codex';

const EFFORT_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  max: 'Max',
  ultra: 'Ultra',
};

class AsyncQueue {
  constructor() {
    this.items = [];
    this.waiters = [];
    this.ended = false;
  }
  push(item) {
    if (this.ended) return;
    if (this.waiters.length > 0) this.waiters.shift()({ value: item, done: false });
    else this.items.push(item);
  }
  close() {
    if (this.ended) return;
    this.ended = true;
    while (this.waiters.length > 0) this.waiters.shift()({ value: undefined, done: true });
  }
  [Symbol.asyncIterator]() {
    return {
      next: () => {
        if (this.items.length > 0) return Promise.resolve({ value: this.items.shift(), done: false });
        if (this.ended) return Promise.resolve({ value: undefined, done: true });
        return new Promise((resolve) => this.waiters.push(resolve));
      },
    };
  }
}

export function inferCodexContextWindow(modelId, explicitWindow = null) {
  const window = toNonNegInt(explicitWindow);
  if (window > 0) return window;
  const id = String(modelId || '').toLowerCase();
  return /^o[134](?:-|$)/.test(id) ? 200000 : 400000;
}

export function normalizeCodexCatalog(rawModels = DEFAULT_CODEX_MODELS) {
  const list = Array.isArray(rawModels) && rawModels.length > 0 ? rawModels : DEFAULT_CODEX_MODELS;
  const out = [];
  const seen = new Set();
  for (const m of list) {
    if (!m || m.hidden === true) continue;
    const id = String(m.id || m.model || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const name = String(m.displayName || m.name || id).trim();
    const rawEfforts = Array.isArray(m.supportedReasoningEfforts) ? m.supportedReasoningEfforts : [];
    const efforts = [];
    const seenEf = new Set();
    for (const ef of rawEfforts) {
      const eid = typeof ef === 'string' ? ef.trim().toLowerCase() : String(ef?.reasoningEffort || ef?.id || '').trim().toLowerCase();
      if (!eid || seenEf.has(eid)) continue;
      seenEf.add(eid);
      efforts.push({
        id: eid,
        name: EFFORT_LABELS[eid] || eid.charAt(0).toUpperCase() + eid.slice(1),
      });
    }
    const defaultEffort = m.defaultReasoningEffort && seenEf.has(String(m.defaultReasoningEffort).toLowerCase())
      ? String(m.defaultReasoningEffort).toLowerCase()
      : (efforts[0]?.id || '');
    const contextWindow = [m.contextWindow, m.modelContextWindow, m.contextLength,
      m.maxContextTokens, m.maxInputTokens, m.context_window, m.model_context_window]
      .map(toNonNegInt).find((size) => size > 0);
    out.push({
      id,
      name,
      efforts: efforts.length > 0 ? efforts : null,
      defaultEffort: defaultEffort || null,
      isDefault: Boolean(m.isDefault),
      ...(contextWindow === undefined ? {} : { contextWindow }),
    });
  }
  return out;
}

export function buildCodexSandboxPolicy(sandboxMode) {
  if (sandboxMode === 'read-only') {
    return { type: 'readOnly', networkAccess: false };
  }
  if (sandboxMode === 'danger-full-access') {
    return { type: 'dangerFullAccess' };
  }
  return { type: 'workspaceWrite', writableRoots: [], networkAccess: false };
}

function truncateText(str, max = 140) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

/**
 * Deterministic structured tool trajectory formatter (clean emoji-free fallback
 * for `/btw` sidebar drawer and callers without a DSH session event log).
 */
export function formatCodexItemTrajectory(item, phase = 'started') {
  const payload = buildCodexToolEvent(item, phase);
  return payload ? formatPlainToolTrajectory(payload) : null;
}

export function extractCodexContextWindow(tokenUsage) {
  return [tokenUsage?.modelContextWindow, tokenUsage?.model_context_window,
    tokenUsage?.contextWindow, tokenUsage?.context_window]
    .map(toNonNegInt).find((size) => size > 0) ?? null;
}

function hasNonZeroUsage(bucket) {
  return bucket && typeof bucket === 'object'
    && [bucket.inputTokens, bucket.outputTokens, bucket.cachedInputTokens,
      bucket.cacheWriteInputTokens, bucket.reasoningOutputTokens, bucket.totalTokens]
      .some((tokens) => toNonNegInt(tokens) > 0);
}

export function normalizeCodexTokenUsage(tokenUsage, { preferLastOnly = false } = {}) {
  let b = tokenUsage?.last;
  if (!hasNonZeroUsage(b)) {
    if (preferLastOnly || !hasNonZeroUsage(tokenUsage?.total)) return null;
    b = tokenUsage.total;
  }
  const cachedRead = toNonNegInt(b.cachedInputTokens);
  const cachedWrite = toNonNegInt(b.cacheWriteInputTokens);
  const rawIn = toNonNegInt(b.inputTokens);
  const out = toNonNegInt(b.outputTokens);
  const reasoningTok = toNonNegInt(b.reasoningOutputTokens);
  const reportedTotal = toNonNegInt(b.totalTokens);
  const uncachedIn = uncachedPromptTokens(rawIn, cachedRead, cachedWrite, out, reportedTotal, reasoningTok);
  const total = reportedTotal || toNonNegInt(uncachedIn + cachedRead + cachedWrite + out);
  return {
    inputTokens: uncachedIn,
    outputTokens: out,
    ...(cachedRead > 0 ? { cacheReadTokens: cachedRead } : {}),
    ...(cachedWrite > 0 ? { cacheWriteTokens: cachedWrite } : {}),
    ...(reasoningTok > 0 ? { reasoningTokens: reasoningTok } : {}),
    ...(total > 0 ? { totalTokens: total } : {}),
  };
}

function isCodexThreadNotFoundError(err) {
  if (!err) return false;
  const msg = String(err?.message || err || '');
  return /not\s+found|unknown\s+thread|does\s+not\s+exist|no\s+such\s+thread|invalid\s+thread|cannot\s+find|rollout.*missing|thread.*missing/i.test(msg);
}

export class CodexDriver {
  constructor({ ctx, store, hostRunner, authManager, mountManager, subagentBridge = null, logger = console }) {
    this.id = CODEX_PROVIDER_ID;
    this.providerId = CODEX_PROVIDER_ID;
    this.displayName = CODEX_PROVIDER_NAME;
    this.implemented = true;

    this.ctx = ctx;
    this.store = store;
    this.hostRunner = hostRunner;
    this.authManager = authManager;
    this.mountManager = mountManager;
    this.subagentBridge = subagentBridge;
    this.logger = logger;

    this.clients = new Map(); // hostId -> CodexAppServerClient
    this.clientStarts = new Map(); // hostId -> in-flight startup, including SSH retries
    this.loadedInProc = new Set(); // `${hostId}:${threadId}`
    this.threadStates = new WeakMap(); // app-server client -> threadId -> usage and model state
    this.activeTurns = new Map(); // threadId -> { dshSessionId, hostId, hostLabel, signal, closeOpenBlocks }
    this.pendingDisposeHosts = new Set(); // hostIds waiting to recycle once active turns drain
    this.btwSideThreads = new Set(); // active /btw Codex threadIds (strictly deny approvals)
    this.localPlanSessions = new Set(); // fallback plan mode for presets without host planMode service
    this.threadLastActiveAt = new Map(); // `${hostId}:${threadId}` -> ms
    this.hostLastActiveAt = new Map(); // hostId -> ms
    this._idleTimer = null;
    this._sweeping = false;
    const cachedCatalog = this.store?.getCachedCatalog?.('codex');
    this.rawCatalog = Array.isArray(cachedCatalog?.models) && cachedCatalog.models.length > 0
      ? cachedCatalog.models
      : DEFAULT_CODEX_MODELS;
    this.catalogUpdatedAt = cachedCatalog?.updatedAt ? (Date.parse(cachedCatalog.updatedAt) || 0) : 0;
    this._catalogRefreshPromise = null;
    this.learnedContextWindows = new Map();
    this.onRateLimitsUpdate = null;
  }

  _touchActivity(hostId, threadId = '') {
    const now = Date.now();
    if (hostId) this.hostLastActiveAt.set(hostId, now);
    if (hostId && threadId) this.threadLastActiveAt.set(`${hostId}:${threadId}`, now);
  }

  _ensureIdleSweeper() {
    if (this._idleTimer) return;
    this._idleTimer = setInterval(() => {
      void this.sweepIdle().catch(() => {});
    }, 2 * 60 * 1000);
    this._idleTimer.unref?.();
  }

  getRuntimeStatus() {
    const activeClients = [];
    for (const [hostId, client] of this.clients.entries()) {
      if (!client?.isAlive?.()) continue;
      let activeTurns = 0;
      for (const t of this.activeTurns.values()) {
        if (t?.hostId === hostId) activeTurns++;
      }
      activeClients.push({
        engine: 'codex',
        hostId,
        activeTurns,
        loadedSessions: [...this.loadedInProc].filter((k) => k.startsWith(`${hostId}:`)).length,
        lastActiveAt: this.hostLastActiveAt.get(hostId) || null,
      });
    }
    return { activeClients };
  }

  async sweepIdle({ now = Date.now(), force = false } = {}) {
    if (this._sweeping) {
      return { closedBtw: 0, evictedSessions: 0, disposedHosts: [], skipped: true };
    }
    this._sweeping = true;
    try {
      const lc = typeof this.store?.getLifecycleConfig === 'function'
        ? this.store.getLifecycleConfig()
        : { idleSessionTtlMinutes: 30, idleBtwTtlMinutes: 15, idleHostTtlMinutes: 35 };
      const hostTtlMs = Number(lc.idleHostTtlMinutes || 0) * 60 * 1000;

      const closedBtw = 0;
      const evictedSessions = 0;
      const disposedHosts = [];

      // Reclaim completely idle per-host Codex app-server processes
      // (Codex app-server has no per-thread unload RPC, so real memory reclamation
      //  happens by disposing idle host app-server processes rather than evicting `loadedInProc`.)
      if (force || hostTtlMs > 0) {
        for (const [hostId, client] of [...this.clients.entries()]) {
          const hasActiveTurn = [...this.activeTurns.values()].some((t) => t?.hostId === hostId);
          if (hasActiveTurn) continue;
          const lastHostTs = this.hostLastActiveAt.get(hostId) || 0;
          if (force || (lastHostTs > 0 && now - lastHostTs >= hostTtlMs)) {
            if (client?.isAlive?.() || force) {
              await this.disposeHost(hostId);
              disposedHosts.push(hostId);
            }
          }
        }
      }

      return { closedBtw, evictedSessions, disposedHosts };
    } finally {
      this._sweeping = false;
    }
  }

  isEnabled() {
    return Boolean(this.store.getEngineConfig('codex')?.enabled);
  }

  getDefaultSelection() {
    const cfg = this.store.getEngineConfig('codex');
    const visible = this.getVisibleCatalog();
    const configured = cfg.defaultModel || 'gpt-6.2-sol';
    const hiddenSet = new Set(Array.isArray(cfg.hiddenModels) ? cfg.hiddenModels : []);
    const picked = hiddenSet.has(configured) && visible.length > 0 ? visible[0] : visible.find((g) => g.id === configured);
    const model = picked?.id || configured;
    const effort = picked
      ? (picked.efforts?.some((e) => e.id === cfg.defaultEffort) ? cfg.defaultEffort : (picked.defaultEffort || ''))
      : (cfg.defaultEffort || 'low');
    return {
      provider: this.providerId,
      model,
      reasoningEffort: effort,
    };
  }

  providerInfo() {
    return { id: this.providerId, name: this.displayName };
  }

  getGroupedCatalog() {
    return normalizeCodexCatalog(this.rawCatalog);
  }

  getVisibleCatalog() {
    const all = this.getGroupedCatalog();
    const hidden = new Set(this.store.getEngineConfig('codex')?.hiddenModels || []);
    if (hidden.size === 0) return all;
    const visible = all.filter((g) => !hidden.has(g.id));
    return visible.length > 0 ? visible : all;
  }

  resolveCodexModelSelection(model, reasoningEffort) {
    const catalog = this.getGroupedCatalog();
    const targetId = model || this.getDefaultSelection().model;
    const hit = catalog.find((g) => g.id === targetId);
    if (hit) {
      const effort = reasoningEffort && hit.efforts?.some((e) => e.id === reasoningEffort)
        ? reasoningEffort
        : (hit.defaultEffort || null);
      return { model: hit.id, modelName: hit.name, effort };
    }
    return { model: targetId, modelName: targetId, effort: reasoningEffort || null };
  }

  async listModels() {
    if (!this.isEnabled()) return [];
    return this.getVisibleCatalog().map((g) => ({
      provider: this.providerId,
      id: g.id,
      name: g.name,
      inputModalities: ['text', 'image'],
    }));
  }

  _recordLearnedContextWindow(modelId, size) {
    const window = toNonNegInt(size);
    if (!modelId || window === 0 || this.learnedContextWindows.get(modelId) === window) return;
    this.learnedContextWindows.set(modelId, window);
    try {
      this.ctx?.emit?.('llm/models-updated', this.providerId);
    } catch {}
  }

  resolveContextWindow(model) {
    const learned = this.learnedContextWindows.get(model);
    if (learned !== undefined) return learned;
    const group = this.getGroupedCatalog().find((g) => g.id === model);
    return inferCodexContextWindow(model, group?.contextWindow);
  }

  async resolveModel(model) {
    const hit = this.getGroupedCatalog().find((g) => g.id === model);
    return {
      provider: this.providerId,
      id: hit ? hit.id : model,
      name: hit ? hit.name : model,
      inputModalities: ['text', 'image'],
      context: { contextWindow: this.resolveContextWindow(hit ? hit.id : model) },
      ...(hit?.efforts ? { reasoning: { efforts: hit.efforts, defaultEffort: hit.defaultEffort } } : {}),
    };
  }

  _refreshCatalog(modelsData) {
    if (!Array.isArray(modelsData) || modelsData.length === 0) return;
    const catalogKey = (groups) => groups
      .map((g) => `${g.id}:${g.contextWindow ?? ''}:${(g.efforts || []).map((e) => e.id).join(',')}`).join('|');
    const prevKey = catalogKey(this.getGroupedCatalog());
    this.rawCatalog = modelsData;
    this.catalogUpdatedAt = Date.now();
    try {
      this.store?.setCachedCatalog?.('codex', modelsData);
    } catch {}
    const nextKey = catalogKey(this.getGroupedCatalog());
    if (prevKey !== nextKey) {
      try {
        this.ctx?.emit?.('llm/models-updated', this.providerId);
      } catch {}
    }
  }

  async refreshCatalog({ hostId = 'local', force = false, maxAgeMs = 5 * 60 * 1000 } = {}) {
    if (!this.isEnabled()) return { refreshed: false, reason: 'disabled' };
    if (!force && this.catalogUpdatedAt > 0 && (Date.now() - this.catalogUpdatedAt) < maxAgeMs) {
      return { refreshed: false, reason: 'fresh' };
    }
    if (this._catalogRefreshPromise) return this._catalogRefreshPromise;
    const task = (async () => {
      const host = this.store?.getHost?.(hostId) || this.store?.getHost?.('local');
      if (!host || !this.authManager?.isAuthorizedForRun?.(host, 'codex')) {
        return { refreshed: false, reason: 'unauthorized' };
      }
      const client = await this._getClient(host);
      if (typeof client?.listModels !== 'function') {
        return { refreshed: false, reason: 'unsupported' };
      }
      const res = await client.listModels();
      const models = res?.data;
      if (Array.isArray(models) && models.length > 0) {
        this._refreshCatalog(models);
        this._touchActivity(host.id);
        return { refreshed: true, count: this.getGroupedCatalog().length };
      }
      return { refreshed: false, reason: 'empty' };
    })();
    this._catalogRefreshPromise = task;
    try {
      return await task;
    } finally {
      if (this._catalogRefreshPromise === task) this._catalogRefreshPromise = null;
    }
  }

  _getClient(host) {
    return startHostClient(this, host, 'codex', (bridgeOptions) => {
      const currentHost = this.store.getHost?.(host.id) || host;
      const authDir = this.store.getAuthDirForHost(currentHost, 'codex');
      const spec = this.hostRunner.buildCodexSpawnSpec({
        host: currentHost,
        engineConfig: this.store.getEngineConfig('codex'),
        authDir,
        subcommand: ['app-server'],
        ...bridgeOptions,
      });
      const client = new CodexAppServerClient({
        command: spec.command,
        args: spec.args,
        env: spec.env,
        label: `codex:${currentHost.name}`,
        logger: this.logger,
      });
      client.requestHandler = (method, params) => this._handleServerRequest(currentHost.name, method, params);
      client.notificationListener = (method, params) => {
        if (method === 'account/rateLimits/updated') {
          try {
            this.onRateLimitsUpdate?.(currentHost.id, params);
          } catch {}
        }
      };
      return client;
    });
  }

  async readHostRateLimits(host) {
    const currentHost = this.store?.getHost?.(host?.id || 'local') || host;
    if (!currentHost || !this.authManager?.isAuthorizedForRun?.(currentHost, 'codex')) {
      return null;
    }
    const client = await this._getClient(currentHost);
    if (typeof client?.readRateLimits !== 'function') return null;
    const res = await client.readRateLimits();
    this._touchActivity(currentHost.id);
    return res;
  }

  setLocalPlanMode(agent, active) {
    const sid = String(agent?.id || agent?.session?.id || '');
    if (!sid) return false;
    if (active) this.localPlanSessions.add(sid);
    else this.localPlanSessions.delete(sid);
    return true;
  }

  _readEffectivePermissions(agent) {
    const perm = readSessionPermissions(this.ctx, agent);
    const sid = String(agent?.id || agent?.session?.id || '');
    if (!perm.planActive && sid && this.localPlanSessions.has(sid)) {
      return { ...perm, planActive: true };
    }
    return perm;
  }

  async _handleServerRequest(hostLabel, method, params) {
    const threadId = params?.threadId || null;

    // 1. Strict silent denial for ephemeral `/btw` side threads
    if (threadId && this.btwSideThreads.has(threadId)) {
      if (method === 'item/tool/requestUserInput') return { answers: {} };
      return { decision: 'decline' };
    }

    const active = threadId ? this.activeTurns.get(threadId) : null;
    const agent = active?.dshSessionId ? this.ctx?.agents?.get?.(active.dshSessionId) : undefined;
    const userQuestions = typeof this.ctx?.get === 'function' ? this.ctx.get('userQuestions') : this.ctx?.userQuestions;

    // 2. Command execution approval
    if (method === 'item/commandExecution/requestApproval' || method === 'execCommandApproval') {
      if (!agent) return { decision: 'decline' };
      const livePerm = this._readEffectivePermissions(agent);
      const isReadOnlyMode = livePerm.preset === 'read-only' || livePerm.sandbox === 'read-only';
      const isPlanMode = livePerm.planActive === true;
      if (!isReadOnlyMode && !isPlanMode && isFullAccessPermission(livePerm) && isAutoApprovePermission(livePerm)) {
        // Use per-action `accept` (not `acceptForSession`) so later DSH permission downgrades take effect immediately
        return { decision: 'accept' };
      }
      if (!userQuestions || agent.session?.header?.origin === 'subagent' || isFailClosedNoPrompt(livePerm)) {
        this.logger?.info?.(`[dsh-agent-bridge] Fail-closed Codex command approval (${active?.dshSessionId || threadId})`);
        return { decision: 'decline' };
      }
      const cmd = Array.isArray(params?.command) ? params.command.join(' ') : String(params?.command || 'command');
      const detailLinesEn = [cmd];
      const detailLinesZh = [cmd];
      if (params?.cwd) {
        detailLinesEn.push(`cwd: ${params.cwd}`);
        detailLinesZh.push(`目录：${params.cwd}`);
      }
      if (params?.reason) {
        detailLinesEn.push(`Reason: ${params.reason}`);
        detailLinesZh.push(`说明：${params.reason}`);
      }
      if (isReadOnlyMode) {
        detailLinesEn.push('(Read-only sandbox active — file writes are blocked)');
        detailLinesZh.push('（当前处于只读沙箱，禁止写入文件）');
      } else if (isPlanMode) {
        detailLinesEn.push('(Plan mode active)');
        detailLinesZh.push('（当前处于计划模式）');
      }

      const approvalItem = buildApprovalQuestionItem({
        id: 'codex-cmd-approval',
        header: `Codex (${hostLabel})`,
        questionEn: `Allow running this command on ${hostLabel}?`,
        questionZh: `允许在 ${hostLabel} 运行该命令？`,
        detailEn: detailLinesEn.join('\n'),
        detailZh: detailLinesZh.join('\n'),
        subjectName: `${hostLabel} · command`,
        allowAlways: !isReadOnlyMode && !isPlanMode,
      });

      const res = await askBridgeApproval({
        userQuestions,
        agent,
        signal: active?.signal,
        sessionId: active?.dshSessionId,
        beforeAsk: active?.closeOpenBlocks,
        question: approvalItem,
        logger: this.logger,
      });
      if (res.outcome === 'aborted' || res.outcome === 'error') return { decision: 'cancel' };
      if (res.outcome === 'always' && !isReadOnlyMode && !isPlanMode) return { decision: 'acceptForSession' };
      if (res.outcome === 'allow') return { decision: 'accept' };
      return { decision: 'decline' };
    }

    // 3. File change / patch approval
    if (method === 'item/fileChange/requestApproval' || method === 'applyPatchApproval') {
      if (!agent) return { decision: 'decline' };
      const livePerm = this._readEffectivePermissions(agent);
      if (livePerm.planActive || livePerm.preset === 'read-only' || livePerm.sandbox === 'read-only') {
        return { decision: 'decline' };
      }
      if (isFullAccessPermission(livePerm) && isAutoApprovePermission(livePerm)) {
        return { decision: 'accept' };
      }
      if (!userQuestions || agent.session?.header?.origin === 'subagent' || isFailClosedNoPrompt(livePerm)) {
        this.logger?.info?.(`[dsh-agent-bridge] Fail-closed Codex fileChange approval (${active?.dshSessionId || threadId})`);
        return { decision: 'decline' };
      }
      const detailLinesEn = [];
      const detailLinesZh = [];
      if (params?.grantRoot) {
        detailLinesEn.push(`Target root: ${params.grantRoot}`);
        detailLinesZh.push(`目标根目录：${params.grantRoot}`);
      }
      if (params?.reason) {
        detailLinesEn.push(`Reason: ${params.reason}`);
        detailLinesZh.push(`说明：${params.reason}`);
      }

      const approvalItem = buildApprovalQuestionItem({
        id: 'codex-file-approval',
        header: `Codex (${hostLabel})`,
        questionEn: `Allow applying file changes on ${hostLabel}?`,
        questionZh: `允许在 ${hostLabel} 应用文件变更？`,
        detailEn: detailLinesEn.join('\n') || 'Codex requested permission to modify workspace files.',
        detailZh: detailLinesZh.join('\n') || 'Codex 请求修改工作区文件。',
        subjectName: `${hostLabel} · fileChange`,
        allowAlways: true,
      });

      const res = await askBridgeApproval({
        userQuestions,
        agent,
        signal: active?.signal,
        sessionId: active?.dshSessionId,
        beforeAsk: active?.closeOpenBlocks,
        question: approvalItem,
        logger: this.logger,
      });
      if (res.outcome === 'aborted' || res.outcome === 'error') return { decision: 'cancel' };
      if (res.outcome === 'always') return { decision: 'acceptForSession' };
      if (res.outcome === 'allow') return { decision: 'accept' };
      return { decision: 'decline' };
    }

    // 4. Structured user input questions (reuses DSH native ctx.userQuestions.ask)
    if (method === 'item/tool/requestUserInput') {
      if (
        !agent ||
        !userQuestions ||
        agent.session?.header?.origin === 'subagent' ||
        !Array.isArray(params?.questions)
      ) {
        return { answers: {} };
      }
      const mapped = params.questions
        .map((q, idx) => {
          if (!q || typeof q !== 'object') return null;
          const questionText = String(q.question || '').trim();
          if (!questionText) return null;
          const opts = Array.isArray(q.options)
            ? q.options
                .map((o) => {
                  if (typeof o === 'string' && o.trim()) return { label: o.trim() };
                  if (o && typeof o === 'object' && typeof o.label === 'string' && o.label.trim()) {
                    const desc = typeof o.description === 'string' && o.description.trim()
                      ? o.description.trim()
                      : undefined;
                    return desc ? { label: o.label.trim(), description: desc } : { label: o.label.trim() };
                  }
                  return null;
                })
                .filter(Boolean)
            : [];
          const header = String(q.header || `Codex (${hostLabel})`).trim();
          const isMulti = Boolean(q.multiSelect || q.is_multi_select || q.multi_select);
          return {
            id: String(q.id || `codex-q-${idx + 1}`),
            ...(header ? { header } : {}),
            question: questionText,
            ...(opts.length > 0 ? { options: opts } : {}),
            ...(isMulti ? { multiSelect: true } : {}),
          };
        })
        .filter(Boolean);
      if (mapped.length === 0) return { answers: {} };
      const askRes = await askBridgeUserInput({
        userQuestions,
        agent,
        signal: active?.signal,
        sessionId: active?.dshSessionId,
        beforeAsk: active?.closeOpenBlocks,
        questions: mapped,
        logger: this.logger,
      });
      if (!askRes.ok) return { answers: {} };
      const out = {};
      for (const a of askRes.answer?.answers || []) {
        if (a?.id) {
          const vals = [];
          if (Array.isArray(a.selected)) vals.push(...a.selected);
          if (typeof a.custom === 'string' && a.custom.trim()) vals.push(a.custom.trim());
          out[a.id] = { answers: vals };
        }
      }
      return { answers: out };
    }

    return { decision: 'decline' };
  }

  _resolveRoute(dshSessionId, rawCwd) {
    if (this.subagentBridge?.resolveRouteForSession) {
      return this.subagentBridge.resolveRouteForSession(dshSessionId, rawCwd);
    }
    return this.mountManager.resolveRouteForCwd(rawCwd);
  }

  async _ensureCodexThread(route, dshSessionId, requestedModel, requestedEffort, policy, agent = null, { allowRecreate = true, messages } = {}) {
    if (this.subagentBridge?.hasEnabledMcpTools?.()) {
      try { await this.subagentBridge.ensureListening(); } catch {}
    }
    const client = await this._getClient(route.host);

    // Opportunistically refresh model catalog once per process
    if (!client._catalogRefreshed && typeof client.listModels === 'function') {
      client._catalogRefreshed = true;
      client.listModels().then((res) => this._refreshCatalog(res?.data)).catch(() => {});
    }

    const authDir = this.store.getAuthDirForHost(route.host, 'codex');
    const activeLink = this.store.getLink(dshSessionId);
    const existing = this.store.getLink(dshSessionId, 'codex');
    const switchedFromOtherEngine = Boolean(activeLink?.engine && activeLink.engine !== 'codex');
    const btwMeta = this.subagentBridge?.getBtwChildMeta?.(dshSessionId) || null;
    const isBtwNode = Boolean(btwMeta || existing?.role === 'btw' || activeLink?.role === 'btw');
    const mcpConfig = (!isBtwNode && this.subagentBridge && client.remoteMcpAvailable !== false
      ? await this.subagentBridge.getCodexMcpConfig({
          host: route.host,
          dshSessionId,
          agent,
          parentEngine: 'codex',
          authDir,
        })
      : null) ?? { mcp_servers: {} };

    const effectivePolicy = isBtwNode
      ? { sandbox: 'read-only', approvalPolicy: 'on-request' }
      : policy;

    const sel = this.resolveCodexModelSelection(requestedModel, requestedEffort);
    let threadStates = this.threadStates.get(client);
    if (!threadStates) {
      threadStates = new Map();
      this.threadStates.set(client, threadStates);
    }
    const rememberThread = (threadId, result, hasHistory) => {
      const model = result?.model || sel.model;
      const state = { model, hasHistory, usageModel: hasHistory ? null : model };
      threadStates.set(threadId, state);
      this.loadedInProc.add(`${route.hostId}:${threadId}`);
      return state;
    };
    const reusable = existing?.engine === 'codex' && existing.hostId === route.hostId && existing.threadId;
    const currentPrior = !isBtwNode && Array.isArray(messages) ? extractPriorUserTurnHashes(messages) : null;
    const rewound = reusable && isConversationRewound(existing.syncedUserTurns, currentPrior);
    if (rewound && this.activeTurns.has(existing.threadId)) {
      throw new Error('Wait for the active Codex turn to finish before rewinding.');
    }
    let recoveringHistory = Boolean(rewound);
    if (reusable && !rewound) {
      const procKey = `${route.hostId}:${existing.threadId}`;
      let restored = true;
      if (!this.loadedInProc.has(procKey)) {
        try {
          const resumed = await client.resumeThread({
            threadId: existing.threadId,
            cwd: existing.cwd || route.cwd,
            model: sel.model,
            sandbox: effectivePolicy.sandbox,
            approvalPolicy: effectivePolicy.approvalPolicy,
            config: mcpConfig,
          });
          rememberThread(existing.threadId, resumed, true);
        } catch (err) {
          if (!allowRecreate || !isCodexThreadNotFoundError(err)) {
            throw err;
          }
          this.logger?.warn?.(
            `[dsh-agent-bridge] codex thread/resume reported missing thread ${existing.threadId} on ${route.label}, recreating with preserved metadata: ${err?.message || err}`
          );
          restored = false;
          recoveringHistory = true;
        }
      }
      if (restored) {
        const threadState = threadStates.get(existing.threadId) ?? rememberThread(existing.threadId, existing, true);
        if (isBtwNode) {
          this.btwSideThreads.add(existing.threadId);
        }
        if (
          switchedFromOtherEngine ||
          existing.model !== sel.model ||
          existing.effort !== sel.effort ||
          existing.sandbox !== effectivePolicy.sandbox ||
          existing.approvalPolicy !== effectivePolicy.approvalPolicy
        ) {
          this.store.setLink(dshSessionId, {
            ...existing,
            model: sel.model,
            effort: sel.effort,
            sandbox: effectivePolicy.sandbox,
            approvalPolicy: effectivePolicy.approvalPolicy,
          });
        }
        return {
          client,
          threadId: existing.threadId,
          threadState,
          sel,
          isBtwNode,
          promotedViaFork: false,
          needsTranscriptSeed: Boolean(switchedFromOtherEngine && !isBtwNode),
          seedReason: switchedFromOtherEngine ? 'seeded' : '',
          promoInfo: null,
        };
      }
    }

    const preserveRouteOverride = Boolean(route.isOverride || existing?.routeOverride || activeLink?.routeOverride);
    const preservedMountId = route.mount?.id || existing?.mountId || activeLink?.mountId || null;

    // 1. Native `[BTW]` child node: try native `thread/fork` from same-host Codex parent, else fresh read-only thread
    if (isBtwNode) {
      const parentId = btwMeta?.parentSessionId || existing?.parentSessionId || agent?.session?.header?.parentSession || '';
      const parentLink = parentId ? this.store.getLink(parentId) : null;
      const canForkParent = Boolean(
        !recoveringHistory &&
        parentLink &&
        parentLink.engine === 'codex' &&
        parentLink.hostId === route.hostId &&
        parentLink.threadId &&
        !this.activeTurns.has(parentLink.threadId)
      );

      let threadId = null;
      let threadResult;
      let forkedFromParentThread = false;
      if (canForkParent) {
        try {
          threadResult = await client.forkThread({
            threadId: parentLink.threadId,
            cwd: route.cwd,
            model: sel.model,
            sandbox: 'read-only',
            approvalPolicy: 'on-request',
            config: { mcp_servers: {} },
            ephemeral: false,
          });
          threadId = threadResult?.thread?.id || null;
          if (threadId) forkedFromParentThread = true;
        } catch (err) {
          this.logger?.warn?.(`[dsh-agent-bridge] codex BTW node thread/fork fallback to fresh read-only thread: ${err?.message || err}`);
        }
      }

      if (!threadId) {
        threadResult = await client.startThread({
          cwd: route.cwd,
          model: sel.model,
          sandbox: 'read-only',
          approvalPolicy: 'on-request',
          config: { mcp_servers: {} },
          ephemeral: false,
        });
        threadId = threadResult?.thread?.id;
      }
      if (!threadId) throw new Error('Codex BTW 旁路线程创建失败');

      this.btwSideThreads.add(threadId);
      if (btwMeta) btwMeta.forkedFromParentThread = forkedFromParentThread;
      this.store.setLink(dshSessionId, {
        engine: 'codex',
        hostId: route.hostId,
        threadId,
        cwd: route.cwd,
        ...(preserveRouteOverride ? { routeOverride: true, mountId: preservedMountId } : {}),
        model: sel.model,
        effort: sel.effort,
        sandbox: 'read-only',
        approvalPolicy: 'on-request',
        role: 'btw',
        parentSessionId: parentId,
        btwLabel: btwMeta?.label || existing?.btwLabel || '[BTW]',
        btwQuestion: btwMeta?.question || existing?.btwQuestion || '',
        forkedFromParentThread,
        seededParentContext: forkedFromParentThread,
        btwPromptedOnce: false,
        syncedParentMsgCount: forkedFromParentThread ? Number(btwMeta?.syncedParentMsgCount || 0) : 0,
      });
      return {
        client,
        threadId,
        threadState: rememberThread(threadId, threadResult, forkedFromParentThread),
        sel,
        isBtwNode: true,
        promotedViaFork: false,
        needsTranscriptSeed: false,
        seedReason: '',
        promoInfo: null,
      };
    }

    // 2. Promoted standalone session (`session.fork` from a `[BTW]` or subagent session):
    //    auto-fork the source Codex thread in FULL READ-WRITE mode (lifted out of btwSideThreads)!
    //    Skip re-forking when recovering a lost thread for an already-established session.
    const promoInfo = !recoveringHistory ? (this.subagentBridge?.consumePromotedSession?.(dshSessionId) || null) : null;
    const headerParent = !recoveringHistory && agent?.session?.header?.origin !== 'subagent'
      ? (agent?.session?.header?.parentSession || '')
      : '';
    const sourceSessionId = promoInfo?.sourceSessionId || headerParent;
    if (sourceSessionId) {
      const sourceLink = promoInfo?.sourceLink || this.store.getLink(sourceSessionId);
      if (
        sourceLink &&
        sourceLink.engine === 'codex' &&
        sourceLink.hostId === route.hostId &&
        sourceLink.threadId &&
        !this.activeTurns.has(sourceLink.threadId)
      ) {
        try {
          const forked = await client.forkThread({
            threadId: sourceLink.threadId,
            cwd: route.cwd,
            model: sel.model,
            sandbox: effectivePolicy.sandbox,
            approvalPolicy: effectivePolicy.approvalPolicy,
            config: mcpConfig,
            ephemeral: false,
          });
          const threadId = forked?.thread?.id;
          if (threadId) {
            this.store.setLink(dshSessionId, {
              engine: 'codex',
              hostId: route.hostId,
              threadId,
              cwd: route.cwd,
              ...(preserveRouteOverride ? { routeOverride: true, mountId: preservedMountId } : {}),
              model: sel.model,
              effort: sel.effort,
              sandbox: effectivePolicy.sandbox,
              approvalPolicy: effectivePolicy.approvalPolicy,
              promotedFrom: sourceSessionId,
            });
            return {
              client,
              threadId,
              threadState: rememberThread(threadId, forked, true),
              sel,
              isBtwNode: false,
              promotedViaFork: true,
              needsTranscriptSeed: false,
              seedReason: 'promoted',
              promoInfo,
            };
          }
        } catch (err) {
          this.logger?.warn?.(`[dsh-agent-bridge] codex promoted session thread/fork fallback to transcript seed: ${err?.message || err}`);
        }
      }

      // Fallback (cross-engine promotion or source thread unavailable): start fresh read-write thread and seed transcript
      const started = await client.startThread({
        cwd: route.cwd,
        model: sel.model,
        sandbox: effectivePolicy.sandbox,
        approvalPolicy: effectivePolicy.approvalPolicy,
        config: mcpConfig,
      });
      const threadId = started?.thread?.id;
      if (!threadId) throw new Error('Codex thread/start 未返回 thread.id');
      this.store.setLink(dshSessionId, {
        engine: 'codex',
        hostId: route.hostId,
        threadId,
        cwd: route.cwd,
        ...(preserveRouteOverride ? { routeOverride: true, mountId: preservedMountId } : {}),
        model: sel.model,
        effort: sel.effort,
        sandbox: effectivePolicy.sandbox,
        approvalPolicy: effectivePolicy.approvalPolicy,
        promotedFrom: sourceSessionId,
      });
      return {
        client,
        threadId,
        threadState: rememberThread(threadId, started, false),
        sel,
        isBtwNode: false,
        promotedViaFork: false,
        needsTranscriptSeed: true,
        seedReason: 'promoted',
        promoInfo,
      };
    }

    const started = await client.startThread({
      cwd: route.cwd,
      model: sel.model,
      sandbox: effectivePolicy.sandbox,
      approvalPolicy: effectivePolicy.approvalPolicy,
      config: mcpConfig,
    });
    const threadId = started?.thread?.id;
    if (!threadId) throw new Error('Codex thread/start 未返回 thread.id');

    this.store.setLink(dshSessionId, {
      engine: 'codex',
      hostId: route.hostId,
      threadId,
      cwd: route.cwd,
      ...(preserveRouteOverride ? { routeOverride: true, mountId: preservedMountId } : {}),
      ...(existing?.promotedFrom ? { promotedFrom: existing.promotedFrom } : {}),
      model: sel.model,
      effort: sel.effort,
      sandbox: effectivePolicy.sandbox,
      approvalPolicy: effectivePolicy.approvalPolicy,
    });
    if (rewound) {
      const staleId = existing.threadId;
      const key = `${route.hostId}:${staleId}`;
      this.logger?.info?.(`[dsh-agent-bridge] Replaced Codex thread ${staleId} after conversation rewind`);
      client.setThreadListener(staleId, null);
      threadStates.delete(staleId);
      this.loadedInProc.delete(key);
      this.threadLastActiveAt.delete(key);
    }
    return {
      client,
      threadId,
      threadState: rememberThread(threadId, started, false),
      sel,
      isBtwNode: false,
      promotedViaFork: false,
      // Any brand-new unlinked or recovered Codex thread automatically seeds prior
      // visible turns from `options.messages` on turn 1 so native Fork / cold recovery never loses context.
      needsTranscriptSeed: !rewound || currentPrior.count > 0,
      seedReason: recoveringHistory ? 'recovered' : 'seeded',
      promoInfo: null,
    };
  }

  async *stream(options) {
    if (options.purpose) {
      const title = extractPurposeTitle(options.messages, 'Codex 对话');
      yield { type: 'block-start', index: 0, blockType: 'text' };
      yield { type: 'text-delta', index: 0, text: title };
      yield { type: 'block-end', index: 0, block: { type: 'text', text: title } };
      yield { type: 'finish', reason: { kind: 'stop' } };
      return;
    }

    if (!this.isEnabled()) {
      yield {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            code: 'INVALID_REQUEST',
            message: 'Codex engine is disabled in Settings -> External Agents. Enable it before sending messages.',
          },
        },
      };
      return;
    }

    const dshSessionId = String(options.sessionId || `ephemeral-${Date.now()}`);
    const agent = options.sessionId ? this.ctx?.agents?.get?.(options.sessionId) : undefined;
    const expectedPresetId = this.store.getPresetId();
    const currentPresetId = agent?.session ? this.ctx?.agentPresets?.presetForSession?.(agent.session) : expectedPresetId;

    if (currentPresetId !== expectedPresetId) {
      yield {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            code: 'INVALID_REQUEST',
            message: `External Agent sessions cannot run inside Standard mode. Switch to the "External Agent" (${expectedPresetId}) preset when starting a conversation.`,
          },
        },
      };
      return;
    }

    const rawCwd = agent?.session?.header?.cwd;
    const route = this._resolveRoute(dshSessionId, rawCwd);
    if (!route.ok) {
      yield {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            code: route.code || 'INVALID_DIRECTORY',
            message: route.reason,
          },
        },
      };
      return;
    }

    if (!this.authManager.isAuthorizedForRun(route.host, 'codex')) {
      yield {
        type: 'finish',
        reason: {
          kind: 'error',
          failure: {
            code: 'INVALID_REQUEST',
            message: `Host "${route.label}" is not signed in to Codex. Open Settings -> External Agents and sign in with OAuth, Device Code, or an API Key.`,
          },
        },
      };
      return;
    }

    let preparedInput;
    try {
      preparedInput = await prepareMainChatAttachments({
        ctx: this.ctx,
        messages: options.messages,
        route,
        dshSessionId,
        authDir: this.store.getAuthDirForHost(route.host, 'codex'),
        signal: options.signal,
        logger: this.logger,
      });
    } catch (err) {
      if (options.signal?.aborted) {
        yield {
          type: 'finish',
          reason: { kind: 'aborted', failure: { code: 'ABORTED', message: err?.message || 'Aborted' } },
        };
        return;
      }
      preparedInput = { promptText: extractLatestUserPrompt(options.messages), images: [] };
    }

    const promptText = preparedInput.promptText;
    const preparedImages = Array.isArray(preparedInput.images) ? preparedInput.images : [];
    if (!promptText && preparedImages.length === 0) {
      yield { type: 'block-start', index: 0, blockType: 'text' };
      yield { type: 'text-delta', index: 0, text: '(空消息)' };
      yield { type: 'block-end', index: 0, block: { type: 'text', text: '(空消息)' } };
      yield { type: 'finish', reason: { kind: 'stop' } };
      return;
    }

    const permState = this._readEffectivePermissions(agent);
    const policy = mapToCodexPolicy(permState);
    const queue = new AsyncQueue();
    let client;
    let threadId;
    let turnId = null;
    let reasoningOpen = false;
    let reasoningText = '';
    let textOpen = false;
    let textContent = '';
    const fileLinks = createFileLinkStreamFilter({ rootCwd: route.cwd, isRemote: Boolean(route.isRemote) });
    let nextBlockIndex = 0;
    let reasoningIndex = -1;
    let textIndex = -1;
    const seenItems = new Map();
    const appendPluginRecord = await resolveAppendPluginRecord(this.ctx, this.logger);
    const toolTracker = createTurnToolTracker(agent?.session, {
      engine: 'codex',
      hostLabel: route.label,
      isRemote: Boolean(route.isRemote),
      appendPluginRecord,
      logger: this.logger,
    });

    const emitText = (delta) => {
      if (!delta) return;
      textContent += delta;
      queue.push({ type: 'text-delta', index: textIndex, text: delta });
    };

    const closeText = () => {
      if (!textOpen) return;
      emitText(fileLinks.flush());
      queue.push({ type: 'block-end', index: textIndex, block: { type: 'text', text: textContent } });
      textOpen = false;
    };

    const ensureReasoning = () => {
      if (!reasoningOpen) {
        closeText();
        reasoningIndex = nextBlockIndex++;
        reasoningOpen = true;
        reasoningText = '';
        queue.push({ type: 'block-start', index: reasoningIndex, blockType: 'reasoning' });
      }
    };

    const ensureText = () => {
      if (!textOpen) {
        if (reasoningOpen) {
          queue.push({ type: 'block-end', index: reasoningIndex, block: { type: 'reasoning', text: reasoningText } });
          reasoningOpen = false;
          reasoningText = '';
        }
        textIndex = nextBlockIndex++;
        textOpen = true;
        textContent = '';
        queue.push({ type: 'block-start', index: textIndex, blockType: 'text' });
      }
    };

    const closeOpenBlocks = () => {
      if (reasoningOpen) {
        queue.push({ type: 'block-end', index: reasoningIndex, block: { type: 'reasoning', text: reasoningText } });
        reasoningOpen = false;
      }
      closeText();
    };

    const runPromise = (async () => {
      const liveCommands = new Map();
      let abortRequested = false;
      let interruptSent = false;
      let resolveTurnIdReady = null;
      let abortGraceTimer = null;
      let resolveTurn = null;
      let rejectTurn = null;
      const sendInterruptIfReady = () => {
        if (!abortRequested || interruptSent || !client || !threadId || !turnId) return;
        interruptSent = true;
        void client.interruptTurn(threadId, turnId);
      };
      const armAbortGraceTimer = () => {
        if (abortGraceTimer) return;
        abortGraceTimer = setTimeout(() => {
          resolveTurn?.({ status: 'interrupted' });
        }, 12000);
        abortGraceTimer.unref?.();
      };
      const onAbort = () => {
        abortRequested = true;
        sendInterruptIfReady();
        armAbortGraceTimer();
      };
      try {
        const ensured = await this._ensureCodexThread(
          route,
          dshSessionId,
          options.model,
          options.reasoningEffort,
          policy,
          agent,
          { messages: options.messages }
        );
        client = ensured.client;
        threadId = ensured.threadId;
        const { sel, threadState } = ensured;
        const reportContextWindow = createContextWindowReporter(
          agent?.session, await this.resolveModel(options.model || sel.model), options.reasoningEffort,
        );
        // Cumulative usage is only attributable to this turn on a fresh thread.
        const allowTotalFallback = !threadState.hasHistory;
        const needsModelStep = threadState.model !== sel.model || threadState.usageModel !== sel.model;
        let turnRequested = false;
        let receivedMessageDelta = false;
        let latestUsage = null;
        let fallbackUsage = null;
        this._touchActivity(route.hostId, threadId);

        this.activeTurns.set(threadId, {
          dshSessionId: options.sessionId,
          hostId: route.hostId,
          hostLabel: route.label,
          signal: options.signal,
          closeOpenBlocks,
        });

        const turnDone = new Promise((res, rej) => {
          resolveTurn = res;
          rejectTurn = rej;
        });

        client.setThreadListener(threadId, (method, params) => {
          if (method === 'turn/started') {
            if (turnRequested) threadState.model = sel.model;
            if (params?.turn?.id) {
              turnId = params.turn.id;
              resolveTurnIdReady?.(turnId);
              sendInterruptIfReady();
            }
          } else if (method === 'item/reasoning/summaryTextDelta' || method === 'item/reasoning/textDelta') {
            const delta = params?.delta || '';
            if (delta) {
              ensureReasoning();
              reasoningText += delta;
              queue.push({ type: 'reasoning-delta', index: reasoningIndex, text: delta });
            }
          } else if (method === 'item/agentMessage/delta') {
            const delta = params?.delta || '';
            if (delta) {
              receivedMessageDelta = true;
              ensureText();
              emitText(fileLinks.push(delta));
            }
          } else if (method === 'item/commandExecution/outputDelta') {
            const live = liveCommands.get(params?.itemId);
            if (!live || (turnId && params.turnId !== turnId) || typeof params.delta !== 'string' || !params.delta) return;
            const chunk = retainToolOutputTail(params.delta);
            const output = retainToolOutputTail(live.output + chunk);
            live.truncated ||= chunk.length !== params.delta.length || output.length < live.output.length + chunk.length;
            live.output = output;
            scheduleToolOutput(live, () => toolTracker.emit({
              ...live.item,
              status: 'running',
              output: live.output,
              ...(live.truncated ? { truncated: true } : {}),
            }));
          } else if (method === 'item/started' || method === 'item/completed') {
            const item = params?.item;
            if (!item) return;
            const phase = method === 'item/completed' ? 'completed' : 'started';
            if (item.type === 'agentMessage') {
              if (phase === 'completed' && item.text && !receivedMessageDelta) {
                ensureText();
                emitText(fileLinks.push(item.text));
              }
              if (phase === 'completed') receivedMessageDelta = false;
              return;
            }
            const toolPayload = buildCodexToolEvent(item, phase, {
              hostLabel: route.label,
              sessionId: dshSessionId,
              isRemote: Boolean(route.isRemote),
            });
            if (item.type === 'commandExecution' && item.id && toolPayload) {
              if (phase === 'started') {
                if (!liveCommands.has(item.id)) {
                  liveCommands.set(item.id, { item: toolPayload, output: '', truncated: false, lastEmitMs: -Infinity, timer: null });
                }
              } else {
                const live = liveCommands.get(item.id);
                if (live) {
                  clearTimeout(live.timer);
                  liveCommands.delete(item.id);
                  if (!item.aggregatedOutput && live.output) {
                    toolPayload.output = live.output;
                    if (live.truncated) toolPayload.truncated = true;
                  }
                }
              }
            }
            if (toolPayload) {
              if (!toolTracker.emit(toolPayload)) {
                const formatted = formatPlainToolTrajectory(toolPayload);
                if (formatted && item.id && seenItems.get(item.id) !== formatted) {
                  seenItems.set(item.id, formatted);
                  ensureReasoning();
                  const chunk = `\n${formatted}\n`;
                  reasoningText += chunk;
                  queue.push({ type: 'reasoning-delta', index: reasoningIndex, text: chunk });
                }
              }
            }
          } else if (method === 'thread/tokenUsage/updated') {
            const tokenUsage = params?.tokenUsage;
            const usage = turnRequested ? normalizeCodexTokenUsage(tokenUsage, { preferLastOnly: true }) : null;
            const contextWindow = extractCodexContextWindow(tokenUsage);
            if (turnRequested && contextWindow !== null && (!needsModelStep || usage)) {
              reportContextWindow(contextWindow);
              this._recordLearnedContextWindow(sel.model, contextWindow);
            }
            if (usage) {
              latestUsage = usage;
              threadState.model = sel.model;
              threadState.usageModel = sel.model;
            } else if (turnRequested && allowTotalFallback && !latestUsage) {
              fallbackUsage = normalizeCodexTokenUsage(tokenUsage) ?? fallbackUsage;
            }
          } else if (method === 'turn/completed') {
            resolveTurn(params?.turn || { status: 'completed' });
          } else if (method === 'error' && !params?.willRetry) {
            const msg = params?.error?.message || params?.message || 'Codex turn error';
            rejectTurn(new Error(msg));
          }
        });

        if (options.signal) {
          if (options.signal.aborted) {
            throw new Error('Aborted');
          }
          options.signal.addEventListener('abort', onAbort, { once: true });
        }

        let wirePromptText = promptText;
        const turnPolicy = ensured.isBtwNode
          ? { sandbox: 'read-only', approvalPolicy: 'on-request' }
          : policy;

        if (ensured.isBtwNode) {
          const btwMeta = this.subagentBridge?.getBtwChildMeta?.(dshSessionId) || null;
          const link = this.store.getLink(dshSessionId, 'codex');
          const parentId = btwMeta?.parentSessionId || link?.parentSessionId || agent?.session?.header?.parentSession || '';
          const parentAgent = parentId ? this.ctx?.agents?.get?.(parentId) : null;

          if (!link?.seededParentContext) {
            const snap = parentAgent
              ? this._buildSnapshot(parentAgent, 14000, 0)
              : { text: btwMeta?.parentContextText || '', totalEntries: btwMeta?.syncedParentMsgCount || 0 };
            const ctxText = snap.text || btwMeta?.parentContextText || '';
            wirePromptText = [
              '这是一条旁路快问（/btw）只读分支对话，仅作答疑与只读查证，不会写入主对话历史，也请不要修改任何文件。请结合当前工作区与下方主对话摘要，用清晰易读的 Markdown 直接回答用户的问题。',
              ctxText ? `\n<current_conversation_context>\n${ctxText}\n</current_conversation_context>` : '',
              `\n[旁路提问]\n${promptText}`,
            ].filter(Boolean).join('\n');
            if (link) {
              this.store.setLink(dshSessionId, {
                ...link,
                seededParentContext: true,
                btwPromptedOnce: true,
                syncedParentMsgCount: snap.totalEntries || btwMeta?.syncedParentMsgCount || 0,
              });
            }
          } else if (!link.btwPromptedOnce) {
            wirePromptText = `[旁路只读分支（/btw），仅作答疑与只读查证，不要修改任何文件]\n${promptText}`;
            this.store.setLink(dshSessionId, { ...link, btwPromptedOnce: true });
          } else {
            const prevCount = Number(link.syncedParentMsgCount || 0);
            const deltaSnap = parentAgent
              ? this._buildSnapshot(parentAgent, 8000, prevCount)
              : { text: '', totalEntries: prevCount };
            if (deltaSnap.text) {
              wirePromptText = `<main_conversation_new_turns>\n${deltaSnap.text}\n</main_conversation_new_turns>\n\n${promptText}`;
            }
            if (deltaSnap.totalEntries > prevCount) {
              this.store.setLink(dshSessionId, { ...link, syncedParentMsgCount: deltaSnap.totalEntries });
            }
          }
        } else if (ensured.promotedViaFork) {
          wirePromptText = turnPolicy.sandbox === 'read-only'
            ? `[说明：本会话已由旁路/分支对话转为独立对话，当前处于只读/规划模式，请直接回应以下最新消息。]\n\n${promptText}`
            : `[说明：本会话已由旁路/分支对话转为独立主对话，现已恢复正常读写与命令权限，请直接回应以下最新消息。]\n\n${promptText}`;
        } else if (ensured.needsTranscriptSeed) {
          const priorSeed = extractPriorMessagesTranscript(options.messages, 16000);
          const parentSnap = ensured.promoInfo?.sourceBtwMeta?.parentContextText || '';
          const parts = [];
          if (parentSnap) {
            parts.push(`<origin_parent_context>\n${parentSnap.slice(0, 8000)}\n</origin_parent_context>`);
          }
          if (priorSeed) {
            parts.push(`<inherited_conversation_history>\n${priorSeed}\n</inherited_conversation_history>`);
          }
          if (parts.length > 0) {
            if (ensured.seedReason === 'promoted' && turnPolicy.sandbox !== 'read-only') {
              parts.push('[说明：本会话已由旁路/分支对话转为独立主对话，现已恢复正常读写与命令权限，请基于以上完整上下文继续回应用户最新消息。]');
            } else if (ensured.seedReason === 'recovered') {
              parts.push('[说明：底层 Codex 线程已重建，请基于以上历史上下文继续回应用户最新消息。]');
            } else {
              parts.push('[说明：请基于以上历史上下文继续回应用户最新消息。]');
            }
            parts.push(promptText);
            wirePromptText = parts.join('\n\n');
          }
        }

        const turnInput = [{ type: 'text', text: wirePromptText }];
        for (const img of preparedImages) {
          if (img?.data) {
            const mime = String(img.mimeType || 'image/png');
            turnInput.push({ type: 'image', url: `data:${mime};base64,${img.data}` });
          }
        }

        turnRequested = true;
        threadState.hasHistory = true;
        const startRes = await client.startTurn({
          threadId,
          input: turnInput,
          cwd: route.cwd,
          model: sel.model,
          effort: sel.effort || undefined,
          sandboxPolicy: buildCodexSandboxPolicy(turnPolicy.sandbox),
          approvalPolicy: turnPolicy.approvalPolicy,
        });
        threadState.model = sel.model;
        if (startRes?.turn?.id) {
          turnId = startRes.turn.id;
          sendInterruptIfReady();
        }
        if (abortRequested && !turnId) {
          // Briefly wait for `turn/started` notification so we can cleanly send `turn/interrupt`
          let idWaitTimer = null;
          await Promise.race([
            new Promise((resolve) => {
              resolveTurnIdReady = resolve;
            }),
            turnDone.catch(() => null),
            new Promise((resolve) => {
              idWaitTimer = setTimeout(resolve, 1500);
              idWaitTimer.unref?.();
            }),
          ]);
          if (idWaitTimer) clearTimeout(idWaitTimer);
          resolveTurnIdReady = null;
          sendInterruptIfReady();
          if (!turnId) {
            throw new Error('Aborted');
          }
        }

        const completedTurn = await turnDone;
        closeOpenBlocks();

        const status = completedTurn?.status || 'completed';
        const usage = latestUsage ?? (status === 'completed' && !options.signal?.aborted ? fallbackUsage : null);
        if (usage) queue.push({ type: 'usage', usage });

        if (status === 'interrupted' || options.signal?.aborted) {
          queue.push({
            type: 'finish',
            reason: { kind: 'aborted', failure: { code: 'ABORTED', message: 'Codex turn interrupted' } },
          });
        } else if (status === 'failed') {
          const errMsg = completedTurn?.error?.message || 'Codex turn failed';
          queue.push({
            type: 'finish',
            reason: {
              kind: 'error',
              failure: { code: 'TRANSPORT', message: `[Codex (${route.label})] ${errMsg}` },
            },
          });
        } else {
          const link = this.store.getLink(dshSessionId);
          if (!ensured.isBtwNode && link?.engine === 'codex' && link.threadId === threadId) {
            this.store.setLink(dshSessionId, { ...link, syncedUserTurns: extractCommittedUserTurnHashes(options.messages) });
          }
          queue.push({ type: 'finish', reason: { kind: 'stop' } });
        }
      } catch (err) {
        closeOpenBlocks();
        if (options.signal?.aborted) {
          queue.push({
            type: 'finish',
            reason: { kind: 'aborted', failure: { code: 'ABORTED', message: err?.message || 'Aborted' } },
          });
        } else {
          queue.push({
            type: 'finish',
            reason: {
              kind: 'error',
              failure: {
                code: 'TRANSPORT',
                message: `[Codex (${route.label})] ${err?.message || String(err)}`,
              },
            },
          });
        }
      } finally {
        for (const live of liveCommands.values()) clearTimeout(live.timer);
        toolTracker.finalizeRunning(options.signal?.aborted ? 'Interrupted' : 'Turn ended unexpectedly', liveCommands);
        liveCommands.clear();
        if (abortGraceTimer) clearTimeout(abortGraceTimer);
        resolveTurnIdReady = null;
        if (options.signal) {
          try { options.signal.removeEventListener('abort', onAbort); } catch {}
        }
        if (threadId) {
          this.activeTurns.delete(threadId);
          client?.setThreadListener(threadId, null);
          this._touchActivity(route.hostId, threadId);
        }
        if (this.pendingDisposeHosts.has(route.hostId) && !this.hasActiveTurnsForHost(route.hostId)) {
          this.pendingDisposeHosts.delete(route.hostId);
          void this.disposeHost(route.hostId).catch(() => {});
        }
        queue.close();
      }
    })();

    for await (const chunk of queue) {
      yield chunk;
    }
    await runPromise;
  }

  /**
   * Execute `/compact` natively against the active Codex thread (`thread/compact/start`).
   */
  async runCompact({ agent, signal } = {}) {
    if (!this.isEnabled()) {
      throw new Error('Codex engine is disabled in Settings.');
    }
    const dshSessionId = agent?.id || agent?.session?.id;
    if (!dshSessionId) throw new Error('Unable to locate the current session.');

    const existing = this.store.getLink(dshSessionId, 'codex');
    if (!existing || existing.engine !== 'codex' || !existing.threadId) {
      return { text: 'No Codex conversation history to compact yet.' };
    }
    if (this.activeTurns.has(existing.threadId)) {
      throw new Error('A turn is currently running; wait for it to finish before running /compact.');
    }

    const rawCwd = agent?.session?.header?.cwd;
    const route = this._resolveRoute(dshSessionId, rawCwd);
    if (!route.ok) throw new Error(route.reason);
    if (!this.authManager.isAuthorizedForRun(route.host, 'codex')) {
      throw new Error(`Host "${route.label}" is not signed in to Codex.`);
    }

    const permState = this._readEffectivePermissions(agent);
    const policy = mapToCodexPolicy(permState);
    const curModel = agent?.model?.current?.();
    const { client, threadId, threadState } = await this._ensureCodexThread(
      route,
      dshSessionId,
      curModel?.model || existing.model,
      curModel?.reasoningEffort || existing.effort,
      policy,
      agent,
      { allowRecreate: false }
    );
    this._touchActivity(route.hostId, threadId);
    this.activeTurns.set(threadId, {
      dshSessionId,
      hostId: route.hostId,
      hostLabel: route.label,
      signal,
    });

    let lastUsage = null;
    let resolveDone;
    const donePromise = new Promise((resolve) => {
      resolveDone = resolve;
    });
    const timer = setTimeout(() => resolveDone('timeout'), 90000);
    const onCompactAbort = () => resolveDone('aborted');

    client.setThreadListener(threadId, (method, params) => {
      if (method === 'thread/tokenUsage/updated') {
        const tokenUsage = params?.tokenUsage;
        const contextWindow = extractCodexContextWindow(tokenUsage);
        if (contextWindow !== null) this._recordLearnedContextWindow(threadState.model, contextWindow);
        const usage = normalizeCodexTokenUsage(tokenUsage, { preferLastOnly: true });
        if (usage) lastUsage = usage;
      } else if (
        method === 'turn/completed' ||
        (method === 'item/completed' && params?.item?.type === 'contextCompaction')
      ) {
        resolveDone('ok');
      } else if (method === 'error' && !params?.willRetry) {
        resolveDone('error');
      }
    });

    try {
      if (signal?.aborted) throw new Error('Cancelled');
      signal?.addEventListener('abort', onCompactAbort, { once: true });
      threadState.hasHistory = true;
      await client.compactThread(threadId);
      const outcome = await donePromise;
      if (outcome === 'aborted' || signal?.aborted) throw new Error('Cancelled');
      const total = lastUsage?.totalTokens || 0;
      const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n));
      return {
        text: `Compacted Codex (${route.label}) context${total ? ` (~${fmt(total)} tokens remaining)` : ''}.`,
      };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onCompactAbort);
      this.activeTurns.delete(threadId);
      client.setThreadListener(threadId, null);
      this._touchActivity(route.hostId, threadId);
      if (this.pendingDisposeHosts.has(route.hostId) && !this.hasActiveTurnsForHost(route.hostId)) {
        this.pendingDisposeHosts.delete(route.hostId);
        void this.disposeHost(route.hostId).catch(() => {});
      }
    }
  }

  _extractTranscriptEntries(agent) {
    const entries = [];
    const extract = (msg) => {
      if (!msg || typeof msg !== 'object') return null;
      if (msg.role !== 'user' && msg.role !== 'assistant') return null;
      if (msg.source?.kind === 'runtime-context') return null;
      let txt = '';
      if (typeof msg.content === 'string') txt = msg.content;
      else if (Array.isArray(msg.content)) {
        txt = msg.content.filter((b) => b?.type === 'text' && b.text).map((b) => b.text).join('\n');
      }
      txt = txt.trim();
      return txt ? `[${msg.role === 'user' ? 'User' : 'Assistant'}]\n${txt.slice(0, 2000)}` : null;
    };
    try {
      if (typeof agent?.session?.messages === 'function') {
        for (const m of agent.session.messages() || []) {
          const line = extract(m);
          if (line) entries.push(line);
        }
      }
    } catch {}
    if (entries.length === 0 && Array.isArray(agent?.session?.log)) {
      for (const ev of agent.session.log) {
        if (!ev?.data) continue;
        if (ev.type === 'user/message' || ev.type === 'assistant/message' || ev.type === 'message') {
          const msg = ev.data.message || ev.data;
          const role = msg.role || (ev.type === 'user/message' ? 'user' : 'assistant');
          const line = extract({ ...msg, role });
          if (line) entries.push(line);
        }
      }
    }
    return entries;
  }

  _buildSnapshot(agent, maxChars = 14000, startIndex = 0) {
    const all = this._extractTranscriptEntries(agent);
    const slice = startIndex > 0 ? all.slice(startIndex) : all;
    if (slice.length === 0) return { text: '', totalEntries: all.length };
    const picked = [];
    let total = 0;
    for (let i = slice.length - 1; i >= 0; i--) {
      const piece = slice[i];
      if (total + piece.length > maxChars && picked.length > 0) break;
      picked.unshift(piece);
      total += piece.length + 2;
    }
    return { text: picked.join('\n\n'), totalEntries: all.length };
  }

  hasActiveTurnsForHost(hostId = null) {
    if (!hostId) return this.activeTurns.size > 0;
    for (const t of this.activeTurns.values()) {
      if (t?.hostId === hostId) return true;
    }
    return false;
  }

  async disposeHost(hostId, { deferIfBusy = false } = {}) {
    if (deferIfBusy && this.hasActiveTurnsForHost(hostId)) {
      this.pendingDisposeHosts.add(hostId);
      return { disposed: false, deferred: true };
    }
    this.pendingDisposeHosts.delete(hostId);
    this.clientStarts.delete(hostId);
    const client = this.clients.get(hostId);
    this.clients.delete(hostId);
    this.hostLastActiveAt.delete(hostId);
    for (const k of [...this.loadedInProc]) {
      if (k.startsWith(`${hostId}:`)) {
        const tid = k.slice(hostId.length + 1);
        this.loadedInProc.delete(k);
        this.btwSideThreads.delete(tid);
      }
    }
    for (const k of [...this.threadLastActiveAt.keys()]) {
      if (k.startsWith(`${hostId}:`)) this.threadLastActiveAt.delete(k);
    }
    if (client) {
      await client.dispose();
    }
    return { disposed: true, deferred: false };
  }

  async disposeAll({ deferIfBusy = false } = {}) {
    if (deferIfBusy) {
      const hostIds = new Set([...this.clients.keys(), ...this.clientStarts.keys()]);
      for (const t of this.activeTurns.values()) {
        if (t?.hostId) hostIds.add(t.hostId);
      }
      const deferredHosts = [];
      for (const hostId of hostIds) {
        const res = await this.disposeHost(hostId, { deferIfBusy: true });
        if (res.deferred) deferredHosts.push(hostId);
      }
      return { deferred: deferredHosts.length > 0, deferredHosts };
    }
    this.pendingDisposeHosts.clear();
    this.clientStarts.clear();
    if (this._idleTimer) {
      clearInterval(this._idleTimer);
      this._idleTimer = null;
    }
    const all = [...this.clients.values()];
    this.clients.clear();
    this.loadedInProc.clear();
    this.threadLastActiveAt.clear();
    this.hostLastActiveAt.clear();
    this.btwSideThreads.clear();
    await Promise.allSettled(all.map((c) => c.dispose()));
    return { deferred: false, deferredHosts: [] };
  }
}

// Keep backward-compatible alias for any external import
export const CodexDriverStub = CodexDriver;
