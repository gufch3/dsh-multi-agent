import { createHash } from 'node:crypto';

const SSH_FORWARD_FAILURE = /remote port forwarding failed|administratively prohibited|forwarding.*disabled/i;
const DEFAULT_IDLE_SWEEP_INTERVAL_MS = 2 * 60 * 1000;
const DEFAULT_LIFECYCLE_CONFIG = Object.freeze({
  idleSessionTtlMinutes: 30,
  idleBtwTtlMinutes: 15,
  idleHostTtlMinutes: 35,
});

// DSH writes passive context after the prompt, also with role 'user'.
const HOST_CONTEXT = new Set(['runtime-context', 'time-context', 'skill-catalog', 'ptc-mode']);
const PREVIOUS_NON_USER_SOURCES = new Set([
  'subagent-settled', 'schedule', 'tool-jobs', 'webhook', 'agent-instructions', 'system', 'plugin',
  'runtime-context', 'compact-checkpoint',
]);
const MAX_SYNCED_TURN_HASHES = 64;

export class AsyncQueue {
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

export function toNonNegInt(value) {
  const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : 0;
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

export function uncachedPromptTokens(rawInput, cacheRead, cacheWrite, output, total, reasoning = 0) {
  const cached = cacheRead + cacheWrite;
  // Some providers report input separately from cache reads and writes.
  const sum = rawInput + cached + output;
  if (total > 0 && (total === sum || (reasoning > 0 && total === sum + reasoning))) return rawInput;
  return Math.max(0, rawInput - cached);
}

export function createContextWindowReporter(session, resolvedModel, fallbackReasoningEffort) {
  const { provider, id: selectedModel } = resolvedModel;
  let previousContext;
  try {
    const context = session?.requestContext?.();
    if (context?.provider === provider && context?.model === selectedModel) previousContext = context;
  } catch {}
  let reportedContextWindow = toNonNegInt(previousContext?.contextWindow ?? resolvedModel.context?.contextWindow);
  const reasoningEffort = typeof fallbackReasoningEffort === 'string' ? fallbackReasoningEffort.trim() : '';
  const requestContext = previousContext ?? (reasoningEffort ? { reasoningEffort } : undefined);
  return (value, model) => {
    const contextWindow = toNonNegInt(value);
    if (!contextWindow || contextWindow === reportedContextWindow) return;
    reportedContextWindow = contextWindow;
    try {
      session?.append?.('request/context', { ...requestContext, provider, model: model || selectedModel, contextWindow })?.catch?.(() => {});
    } catch {}
  };
}

export function isConversationInput(message) {
  const kind = message?.source?.kind;
  return message?.role === 'user' && (!kind || kind === 'user' || kind === 'agent-message');
}

export function extractCommittedUserTurnHashes(messages = []) {
  return turnHashes(messages, isConversationInput);
}

function turnHashes(messages, include) {
  let count = 0;
  const tailHashes = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (!include(message)) continue;
    count++;
    if (tailHashes.length === MAX_SYNCED_TURN_HASHES) continue;
    const blocks = Array.isArray(message.content) ? message.content : [];
    const text = (typeof message.content === 'string'
      ? message.content
      : blocks.filter((block) => block?.type === 'text').map((block) => block.text).join('\n')
    ).replace(/\r\n?/g, '\n').trim();
    let normalized = text;
    if (!normalized) {
      const attachments = blocks.filter((block) => block?.type === 'file' || block?.type === 'image');
      const refs = !attachments.length && Array.isArray(message.attachments) ? message.attachments : attachments;
      normalized = JSON.stringify(refs.map((block) => block?.attachment?.name || block?.name || block?.filename || ''));
    }
    tailHashes.push(createHash('sha256').update(normalized).digest('hex').slice(0, 12));
  }
  return { count, tailHashes: tailHashes.reverse() };
}

function priorMessages(messages) {
  let end = messages.length;
  while (end && HOST_CONTEXT.has(messages[end - 1]?.source?.kind)) end--;
  if (end && isConversationInput(messages[end - 1])) end--;
  return messages.slice(0, end);
}

export function extractPriorUserTurnHashes(messages = []) {
  return extractCommittedUserTurnHashes(priorMessages(messages));
}

export function isConversationRewound(recorded, currentPrior) {
  if (!Array.isArray(recorded?.tailHashes) || !currentPrior) return false;
  if (currentPrior.count < recorded.count) return true;
  const recordedStart = recorded.count - recorded.tailHashes.length;
  const currentStart = currentPrior.count - currentPrior.tailHashes.length;
  for (let i = Math.max(recordedStart, currentStart); i < recorded.count; i++) {
    if (recorded.tailHashes[i - recordedStart] !== currentPrior.tailHashes[i - currentStart]) return true;
  }
  return false;
}

// Earlier releases counted skill and clock records. Only translate a saved
// position when its original hashes still match the same prefix exactly.
export function matchSyncedTurns(recorded, prior, messages) {
  if (!recorded?.tailHashes?.length || !isConversationRewound(recorded, prior)) return recorded;
  const prefix = [];
  for (const message of priorMessages(messages)) {
    const kind = String(message?.source?.kind || '');
    if (message?.role !== 'user' || PREVIOUS_NON_USER_SOURCES.has(kind) || kind.startsWith('plugin:')) continue;
    prefix.push(message);
    if (prefix.length === recorded.count) break;
  }
  if (prefix.length !== recorded.count || prefix.every(isConversationInput)) return recorded;
  const original = turnHashes(prefix, () => true);
  if (original.tailHashes.length !== recorded.tailHashes.length || isConversationRewound(recorded, original)) return recorded;
  return extractCommittedUserTurnHashes(prefix);
}

// Host-generated wakeups can be live prompts, but must not count as user turns.
export function isPromptMessage(message) {
  const kind = String(message?.source?.kind || '');
  return message?.role === 'user' && !HOST_CONTEXT.has(kind) && kind !== 'compact-checkpoint' && !kind.startsWith('plugin:');
}

// Native DSH models leave the active external link unchanged. Count completed
// user turns to find the gap even when the same external thread resumes.
export function resumeTranscript(recorded, prior, switched) {
  const count = recorded?.count;
  const missed = prior && Number.isInteger(count) && count >= 0 && prior.count > count;
  if (!prior || (!missed && !switched)) return { needsTranscriptSeed: false };
  return { needsTranscriptSeed: true, seedReason: 'seeded', skipTurns: missed ? count : 0 };
}

export function extractLatestUserPrompt(messages = []) {
  let lastAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'assistant') {
      lastAssistantIdx = i;
      break;
    }
  }
  const trailing = messages.slice(lastAssistantIdx + 1);
  const parts = [];
  for (const m of trailing) {
    if (!isPromptMessage(m)) continue;
    if (typeof m.content === 'string') {
      if (m.content.trim()) parts.push(m.content);
    } else if (Array.isArray(m.content)) {
      for (const block of m.content) {
        if (block?.type === 'text' && block.text) parts.push(block.text);
        else if (block?.type === 'file' && block.attachment?.path) {
          parts.push(`[Attached file: ${block.attachment.path}]`);
        }
      }
    }
  }
  if (parts.length > 0) return parts.join('\n\n');

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (isPromptMessage(m)) {
      if (typeof m.content === 'string') return m.content;
      if (Array.isArray(m.content)) {
        const t = m.content.filter((b) => b?.type === 'text').map((b) => b.text).join('\n');
        if (t) return t;
      }
    }
  }
  return '';
}

/** Text of a user/assistant message content, whichever shape it arrives in. */
function contentText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((b) => b?.type === 'text' && b.text).map((b) => b.text).join('\n');
}

/** One visible user/assistant message as a `[User]` / `[Assistant]` transcript line, or null when it carries no text. */
function transcriptLine(msg, maxEntryChars) {
  if (!msg || typeof msg !== 'object') return null;
  const role = msg.role;
  if (role !== 'user' && role !== 'assistant') return null;
  if (role === 'user' && !isPromptMessage(msg)) return null;
  if (String(msg.source?.kind || '').startsWith('plugin:')) return null;
  const txt = contentText(msg.content).trim();
  return txt ? `[${role === 'user' ? 'User' : 'Assistant'}]\n${txt.slice(0, maxEntryChars)}` : null;
}

/** Keep the most recent entries that fit within maxChars; always keeps at least one. */
function recentWithin(entries, maxChars) {
  const picked = [];
  let total = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    const piece = entries[i];
    if (total + piece.length > maxChars && picked.length > 0) break;
    picked.unshift(piece);
    total += piece.length + 2;
  }
  return picked;
}

/**
 * Extract prior seeded conversation turns (before the latest user message) when
 * a forked/promoted standalone session runs its first turn on a fresh backend session.
 */
export function extractPriorMessagesTranscript(messages = [], maxChars = 16000, skipTurns = 0) {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  let lastAssistantIdx = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'assistant' || messages[i]?.source?.kind === 'compact-checkpoint') {
      lastAssistantIdx = i;
      break;
    }
  }
  if (lastAssistantIdx < 0) return '';

  const entries = [];
  let checkpoint = '';
  let seen = 0;
  for (const m of messages.slice(0, lastAssistantIdx + 1)) {
    if (isConversationInput(m)) seen++;
    if (skipTurns && seen <= skipTurns) continue;
    if (m?.source?.kind === 'compact-checkpoint') {
      checkpoint = '[Checkpoint]\n' + contentText(m.content);
      entries.length = 0;
      continue;
    }
    const line = transcriptLine(m, 2500);
    if (line) entries.push(line);
  }
  // Keep the checkpoint even when it alone would fill the handoff budget.
  const reserved = Math.min(checkpoint.length, Math.floor(maxChars / 2));
  const recent = recentWithin(entries, maxChars - reserved - (reserved ? 2 : 0)).join('\n\n').slice(0, maxChars);
  if (!checkpoint || !recent) return (checkpoint || recent).slice(0, maxChars);
  const room = maxChars - recent.length - 2;
  return room > 0 ? checkpoint.slice(0, room) + '\n\n' + recent : recent;
}

// DSH appends its own instruction to the shadowed span. Never treat it as
// conversation, send it to an interactive thread, or forward history to a
// different provider. DSH checks the framed size before landing a checkpoint.
function localCheckpoint(messages, maxTokens) {
  const last = messages.at(-1);
  if (last?.role !== 'user' || !contentText(last.content).includes('CONTEXT CHECKPOINT COMPACTION')) return '';
  const budget = Math.min(12000, Math.floor(maxTokens ?? 4096));
  if (!Number.isFinite(budget) || budget < 512) return '';
  const entries = [];
  for (const msg of messages.slice(0, -1)) {
    const prior = msg?.source?.kind === 'compact-checkpoint';
    if (!prior && !isConversationInput(msg) && msg?.role !== 'assistant') continue;
    if (String(msg?.source?.kind || '').startsWith('plugin')) continue;
    const text = contentText(msg.content).replace(/<\/?compacted-summary>/gi, '').trim();
    if (text) entries.push({ role: prior ? 'checkpoint' : msg.role, text });
  }
  if (!entries.some(e => e.role === 'user' || e.role === 'checkpoint')) return '';
  const heading = 'Local transcript excerpts (older turns may be omitted; original roles shown):';
  const selected = new Map();
  let remaining = budget - heading.length;
  // Reserve room for the original request, latest instruction and latest result.
  const keep = (i, limit) => {
    if (i < 0 || selected.has(i)) return;
    const { role, text } = entries[i];
    const label = '\n\n[' + role + ']\n';
    const size = Math.min(limit, remaining - label.length);
    if (size < 48) return;
    const half = Math.floor((size - 7) / 2);
    const excerpt = text.length <= size ? text : text.slice(0, half) + '\n[...]\n' + text.slice(-half);
    selected.set(i, label + excerpt);
    remaining -= label.length + excerpt.length;
  };
  const share = Math.floor(remaining / 4);
  keep(entries.findIndex(e => e.role !== 'assistant'), share);
  keep(entries.findLastIndex(e => e.role === 'user'), share);
  keep(entries.findLastIndex(e => e.role === 'assistant'), share);
  for (let i = entries.length - 1; i >= 0 && remaining > 60; i--) keep(i, 1000);
  return selected.size ? heading + [...selected.keys()].sort((a, b) => a - b).map(i => selected.get(i)).join('') : '';
}

export function* streamAuxiliary({ purpose, sessionId, messages = [], maxTokens, signal }, engineName, fallback, ctx) {
  if (signal?.aborted) {
    yield { type: 'finish', reason: { kind: 'aborted', failure: { code: 'ABORTED', message: 'Cancelled' } } };
    return;
  }
  const kind = String(purpose).trim().toLowerCase();
  const text = kind === 'session-title' ? sessionTitle(ctx, sessionId) || extractPurposeTitle(messages, fallback)
    : kind === 'compaction' ? localCheckpoint(messages, maxTokens) : '';
  if (!text) {
    const message = kind === 'compaction'
      ? engineName + ' could not extract a DSH checkpoint. Configure summarizationProvider and summarizationModel in dsh-compaction-basic.'
      : engineName + ' does not support auxiliary purpose "' + kind + '".';
    yield { type: 'finish', reason: { kind: 'error', failure: { code: 'INVALID_REQUEST', message } } };
    return;
  }
  yield { type: 'block-start', index: 0, blockType: 'text' };
  yield { type: 'text-delta', index: 0, text };
  yield { type: 'block-end', index: 0, block: { type: 'text', text } };
  yield { type: 'finish', reason: { kind: 'stop' } };
}

// DSH prepares a title before asking the auxiliary model. Keep that title
// when this driver is the selected route, without opening an external thread.
function sessionTitle(ctx, sessionId) {
  if (!sessionId) return;
  const session = ctx?.get?.('sessions')?.get?.(sessionId) || ctx?.agents?.get?.(sessionId)?.session;
  if (session) return ctx?.get?.('sessionTitle')?.get?.(session)?.title;
}

export function extractPurposeTitle(messages = [], fallback = 'Antigravity 对话') {
  const user = messages.findLast((m) => m?.role === 'user');
  const line = contentText(user?.content).trim().split(/\r?\n/).at(-1).trim();
  let text = line;
  if (line.startsWith('[') || line.startsWith('{')) {
    try {
      const data = JSON.parse(line);
      const items = Array.isArray(data) ? data : data.messages;
      text = data.currentTitle || data.title || data.text || data.content;
      if (!text && Array.isArray(items)) {
        for (const item of items) {
          text = typeof item === 'string' ? item : item?.text || item?.content;
          if (typeof text === 'string' && text.trim()) break;
        }
      }
    } catch { return fallback; }
  }
  if (typeof text !== 'string' || /^(Generate|Update) the session title/i.test(text)) return fallback;
  return Array.from(text.replace(/\s+/g, ' ').trim()).slice(0, 28).join('') || fallback;
}

/** Visible user/assistant turns of a DSH session: read from `session.deriveMessages()`, else `snapshotEvents()`. */
export function extractAgentTranscriptEntries(agent, maxEntryChars = 2000) {
  const entries = [];
  const push = (msg) => {
    const line = transcriptLine(msg, maxEntryChars);
    if (line) entries.push(line);
  };
  try {
    const session = agent?.session;
    const msgs = typeof session?.deriveMessages === 'function'
      ? session.deriveMessages()
      : (typeof session?.messages === 'function' ? session.messages() : null);
    if (Array.isArray(msgs)) {
      for (const m of msgs) push(m);
    }
  } catch {}
  if (entries.length === 0) {
    const session = agent?.session;
    const events = typeof session?.snapshotEvents === 'function'
      ? session.snapshotEvents()
      : (Array.isArray(session?.log) ? session.log : []);
    for (const ev of events || []) {
      if (ev?.type !== 'user/message' && ev?.type !== 'assistant/message') continue;
      const msg = ev.data?.message || ev.data;
      push({ ...msg, role: msg?.role || (ev.type === 'user/message' ? 'user' : 'assistant') });
    }
  }
  return entries;
}

/** Tail of a session transcript that fits in maxChars, starting after startIndex earlier entries. */
export function buildAgentTranscriptSnapshot(agent, maxChars = 14000, startIndex = 0) {
  const all = extractAgentTranscriptEntries(agent);
  const slice = startIndex > 0 ? all.slice(startIndex) : all;
  return {
    text: slice.length === 0 ? '' : recentWithin(slice, maxChars).join('\n\n'),
    totalEntries: all.length,
  };
}

export function startHostClient(driver, host, engine, createClient) {
  const { clients, clientStarts, subagentBridge } = driver;
  const pending = clientStarts.get(host.id);
  if (pending) return pending;

  const assertCurrent = () => {
    if (clientStarts.get(host.id) !== startup) throw new Error(`Client startup cancelled for ${host.name}`);
  };
  const startup = Promise.resolve().then(async () => {
    assertCurrent();
    let client = clients.get(host.id);
    const finishStartup = async () => {
      if (clientStarts.get(host.id) !== startup) await client.dispose();
      assertCurrent();
      return client;
    };
    if (client?.isAlive()) {
      await client.ensureStarted();
      return finishStartup();
    }

    const discardClient = async () => {
      if (client) await client.dispose();
      assertCurrent();
      clients.delete(host.id);
      for (const key of driver.loadedInProc) {
        if (key.startsWith(`${host.id}:`)) driver.loadedInProc.delete(key);
      }
    };
    await discardClient();

    const remoteMcpBridgeSource =
      subagentBridge?.getRemoteMcpBridgeSource?.() ?? subagentBridge?.remoteMcpBridgeSource ?? '';
    let forward = Boolean(
      host.type === 'ssh' &&
      subagentBridge?.hasEnabledMcpTools?.() &&
      subagentBridge.port > 0 &&
      remoteMcpBridgeSource
    );
    for (let attempt = 0; ; attempt++) {
      assertCurrent();
      const options = forward ? {
        sshReverseForward: {
          remotePort: subagentBridge.getRemoteTunnelPort(host.id, engine),
          localPort: subagentBridge.port,
        },
        remoteMcpBridgeSource,
        remoteBridgeRuntime: subagentBridge.getRemoteBridgeRuntime?.(host.id, engine) || null,
      } : {};
      client = createClient(options);
      client.remoteMcpAvailable = host.type !== 'ssh' || Boolean(forward);
      clients.set(host.id, client);
      driver._touchActivity(host.id);
      driver._ensureIdleSweeper();
      try {
        await client.ensureStarted();
      } catch (err) {
        await discardClient();
        assertCurrent();
        if (!forward || !SSH_FORWARD_FAILURE.test(err?.message || String(err))) throw err;
        if (attempt === 0) {
          subagentBridge.rotateRemoteTunnelPort(host.id, engine);
        } else {
          driver.logger?.warn?.(`[dsh-agent-bridge] SSH reverse forwarding failed for ${engine} on ${host.name}. Reconnecting without bridge MCP tools.`);
          forward = false;
        }
        continue;
      }
      return finishStartup();
    }
  }).finally(() => {
    if (clientStarts.get(host.id) === startup) clientStarts.delete(host.id);
  });
  clientStarts.set(host.id, startup);
  return startup;
}

export function resolveDriverRoute(driver, dshSessionId, rawCwd) {
  if (driver.subagentBridge?.resolveRouteForSession) {
    return driver.subagentBridge.resolveRouteForSession(dshSessionId, rawCwd);
  }
  return driver.mountManager.resolveRouteForCwd(rawCwd);
}

/**
 * The ordinary session a `/btw` side thread was opened from, or null while it is not loaded. Only that
 * session can raise an approval card for the side thread: DSH rejects questions asked by subagent-owned sessions.
 */
export function btwParentAgent(driver, dshSessionId, engine, agent) {
  const btwMeta = driver.subagentBridge?.getBtwChildMeta?.(dshSessionId) || null;
  const parentId = btwMeta?.parentSessionId
    || driver.store.getLink(dshSessionId, engine)?.parentSessionId
    || agent?.session?.header?.parentSession
    || '';
  return parentId ? (driver.ctx?.agents?.get?.(parentId) || null) : null;
}

export function touchDriverActivity(driver, hostId, sessionId = '', sessionLastActiveAt = null) {
  const now = Date.now();
  if (hostId) driver.hostLastActiveAt.set(hostId, now);
  if (hostId && sessionId && sessionLastActiveAt) {
    sessionLastActiveAt.set(`${hostId}:${sessionId}`, now);
  }
}

export function ensureDriverIdleSweeper(driver, intervalMs = DEFAULT_IDLE_SWEEP_INTERVAL_MS) {
  if (driver._idleTimer) return;
  driver._idleTimer = setInterval(() => {
    void driver.sweepIdle().catch(() => {});
  }, intervalMs);
  driver._idleTimer.unref?.();
}

export function readDriverLifecycleConfig(store) {
  return typeof store?.getLifecycleConfig === 'function'
    ? store.getLifecycleConfig()
    : DEFAULT_LIFECYCLE_CONFIG;
}

export function getDriverRuntimeStatus(driver, engine) {
  const activeClients = [];
  for (const [hostId, client] of driver.clients.entries()) {
    if (!client?.isAlive?.()) continue;
    let activeTurns = 0;
    for (const t of driver.activeTurns.values()) {
      if (t?.hostId === hostId) activeTurns++;
    }
    activeClients.push({
      engine,
      hostId,
      activeTurns,
      loadedSessions: [...driver.loadedInProc].filter((k) => k.startsWith(`${hostId}:`)).length,
      lastActiveAt: driver.hostLastActiveAt.get(hostId) || null,
    });
  }
  return { activeClients };
}

export function hasActiveTurnsForHost(activeTurns, hostId = null) {
  if (!hostId) return activeTurns.size > 0;
  for (const t of activeTurns.values()) {
    if (t?.hostId === hostId) return true;
  }
  return false;
}

export function flushPendingHostDispose(driver, hostId) {
  if (driver.pendingDisposeHosts.has(hostId) && !driver.hasActiveTurnsForHost(hostId)) {
    driver.pendingDisposeHosts.delete(hostId);
    void driver.disposeHost(hostId).catch(() => {});
  }
}

export function recordLearnedContextWindow(driver, modelKey, size) {
  const window = toNonNegInt(size);
  if (!modelKey || window === 0 || driver.learnedContextWindows.get(modelKey) === window) return;
  driver.learnedContextWindows.set(modelKey, window);
  try {
    driver.ctx?.emit?.('llm/models-updated', driver.providerId);
  } catch {}
}

export function filterVisibleCatalog(allGroups, hiddenModels) {
  const hidden = new Set(hiddenModels || []);
  if (hidden.size === 0) return allGroups;
  const visible = allGroups.filter((g) => !hidden.has(g.id));
  return visible.length > 0 ? visible : allGroups;
}

export function pickDefaultModelSelection({
  providerId,
  visibleCatalog,
  engineConfig,
  fallbackModel,
  fallbackEffort,
}) {
  const configured = engineConfig.defaultModel || fallbackModel;
  const hiddenSet = new Set(Array.isArray(engineConfig.hiddenModels) ? engineConfig.hiddenModels : []);
  const picked = hiddenSet.has(configured) && visibleCatalog.length > 0
    ? visibleCatalog[0]
    : visibleCatalog.find((g) => g.id === configured);
  const model = picked?.id || configured;
  const effort = picked
    ? (picked.efforts?.some((e) => e.id === engineConfig.defaultEffort) ? engineConfig.defaultEffort : (picked.defaultEffort || ''))
    : (engineConfig.defaultEffort || fallbackEffort);
  return {
    provider: providerId,
    model,
    reasoningEffort: effort,
  };
}

export async function sweepIdleDriverHosts(driver, { now = Date.now(), force = false, hostTtlMs = 0 } = {}) {
  const disposedHosts = [];
  if (!force && hostTtlMs <= 0) return disposedHosts;
  for (const [hostId, client] of [...driver.clients.entries()]) {
    if (hasActiveTurnsForHost(driver.activeTurns, hostId)) continue;
    const lastHostTs = driver.hostLastActiveAt.get(hostId) || 0;
    if (force || (lastHostTs > 0 && now - lastHostTs >= hostTtlMs)) {
      if (client?.isAlive?.() || force) {
        await driver.disposeHost(hostId);
        disposedHosts.push(hostId);
      }
    }
  }
  return disposedHosts;
}

export async function disposeDriverHost(driver, hostId, {
  deferIfBusy = false,
  sessionLastActiveAt = null,
  onEvictSession = null,
  onAfterClear = null,
} = {}) {
  if (deferIfBusy && driver.hasActiveTurnsForHost(hostId)) {
    driver.pendingDisposeHosts.add(hostId);
    return { disposed: false, deferred: true };
  }
  driver.pendingDisposeHosts.delete(hostId);
  driver.clientStarts.delete(hostId);
  const client = driver.clients.get(hostId);
  driver.clients.delete(hostId);
  driver.hostLastActiveAt.delete(hostId);
  const prefix = `${hostId}:`;
  for (const k of [...driver.loadedInProc]) {
    if (k.startsWith(prefix)) {
      const sid = k.slice(prefix.length);
      driver.loadedInProc.delete(k);
      onEvictSession?.(sid);
    }
  }
  if (sessionLastActiveAt) {
    for (const k of [...sessionLastActiveAt.keys()]) {
      if (k.startsWith(prefix)) sessionLastActiveAt.delete(k);
    }
  }
  onAfterClear?.();
  if (client) {
    await client.dispose();
  }
  return { disposed: true, deferred: false };
}

export async function disposeAllDriverHosts(driver, {
  deferIfBusy = false,
  onClearAll = null,
} = {}) {
  if (deferIfBusy) {
    const hostIds = new Set([...driver.clients.keys(), ...driver.clientStarts.keys()]);
    for (const t of driver.activeTurns.values()) {
      if (t?.hostId) hostIds.add(t.hostId);
    }
    const deferredHosts = [];
    for (const hostId of hostIds) {
      const res = await driver.disposeHost(hostId, { deferIfBusy: true });
      if (res.deferred) deferredHosts.push(hostId);
    }
    return { deferred: deferredHosts.length > 0, deferredHosts };
  }
  driver.pendingDisposeHosts.clear();
  driver.clientStarts.clear();
  if (driver._idleTimer) {
    clearInterval(driver._idleTimer);
    driver._idleTimer = null;
  }
  const all = [...driver.clients.values()];
  driver.clients.clear();
  driver.loadedInProc.clear();
  driver.hostLastActiveAt.clear();
  onClearAll?.();
  await Promise.allSettled(all.map((c) => c.dispose()));
  return { deferred: false, deferredHosts: [] };
}
