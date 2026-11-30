import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Shared structured tool-trajectory normalizer for external Agent engines
 * (Antigravity ACP & Codex app-server).
 *
 * Emits durable non-surface DSH plugin records (`plugin:agent-bridge/tool`,
 * marked `ignorable: true` via `@deepseek-ai/dsh-session`'s `appendPluginRecord`)
 * so `dsh-client-ui-conversation` + `conversation.chat.node` render native
 * monochrome single-line collapsible tool rows (matching DSH's own UI) while
 * remaining 100% compatible with DSH v4 fail-closed persistence replay.
 */

export const EXTERNAL_TOOL_EVENT_TYPE = 'plugin:agent-bridge/tool';
export const LEGACY_EXTERNAL_TOOL_EVENT_TYPE = 'agent-bridge/tool';

let cachedAppendPluginRecord = null;
let negativeResolvedWithCtx = false;
let pendingResolvePromise = null;
let warnedMissingPluginRecordApi = false;

/**
 * Resolve DSH's live host `@deepseek-ai/dsh-session` `appendPluginRecord` export.
 * Must resolve the exact singleton loaded by the running DSH host because
 * `appendPluginRecord` invokes a private method (`Session.#appendRecord`).
 */
export async function resolveAppendPluginRecord(ctx = null, logger = null) {
  if (typeof cachedAppendPluginRecord === 'function') {
    return cachedAppendPluginRecord;
  }
  if (negativeResolvedWithCtx) {
    return null;
  }
  if (pendingResolvePromise) {
    return pendingResolvePromise;
  }

  pendingResolvePromise = (async () => {
    // 1. Primary path: host runtime interception routes peerDependencies to the live singleton
    try {
      const mod = await import('@deepseek-ai/dsh-session');
      if (typeof mod?.appendPluginRecord === 'function') {
        cachedAppendPluginRecord = mod.appendPluginRecord;
        return cachedAppendPluginRecord;
      }
    } catch {}

    // 2. Fallback via Cordis pluginPackages runtime resolution table
    try {
      const pluginPackages = ctx?.get?.('pluginPackages');
      const entries = pluginPackages?.resolution?.entries;
      const entry = Array.isArray(entries)
        ? entries.find((item) => item?.name === '@deepseek-ai/dsh-session' && typeof item?.packageDir === 'string')
        : null;
      const pkgDir = entry?.packageDir
        || pluginPackages?.packageOf?.(
          '@deepseek-ai/dsh-session',
          ctx?.get?.('profileContext')?.installAnchor
            ? pathToFileURL(ctx.get('profileContext').installAnchor).href
            : undefined
        )?.dir;
      if (pkgDir) {
        let entryFile = 'lib/index.js';
        try {
          const manifest = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
          if (typeof manifest?.main === 'string' && manifest.main.trim()) {
            entryFile = manifest.main.trim();
          }
        } catch {}
        const targetUrl = pathToFileURL(path.resolve(pkgDir, entryFile)).href;
        const mod = await import(targetUrl);
        if (typeof mod?.appendPluginRecord === 'function') {
          cachedAppendPluginRecord = mod.appendPluginRecord;
          return cachedAppendPluginRecord;
        }
      }
    } catch {}

    // 3. Fallback via Cordis Loader internal ESM importer anchored at the DSH install
    try {
      const installAnchor = ctx?.get?.('profileContext')?.installAnchor;
      const internal = ctx?.loader?.internal;
      if (installAnchor && typeof internal?.import === 'function') {
        const mod = await internal.import('@deepseek-ai/dsh-session', pathToFileURL(installAnchor).href, {});
        if (typeof mod?.appendPluginRecord === 'function') {
          cachedAppendPluginRecord = mod.appendPluginRecord;
          return cachedAppendPluginRecord;
        }
      }
    } catch {}

    if (ctx) {
      negativeResolvedWithCtx = true;
    }
    if (!warnedMissingPluginRecordApi) {
      warnedMissingPluginRecordApi = true;
      logger?.warn?.(
        '[dsh-agent-bridge] @deepseek-ai/dsh-session appendPluginRecord unavailable; falling back to plain tool trajectory to avoid writing non-ignorable session events'
      );
    }
    return null;
  })().finally(() => {
    pendingResolvePromise = null;
  });

  return pendingResolvePromise;
}

export function getCachedAppendPluginRecord() {
  return cachedAppendPluginRecord;
}

export function primeAppendPluginRecord(ctx = null, logger = null) {
  void resolveAppendPluginRecord(ctx, logger);
}

function truncateInline(text, maxLen = 160) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function truncateBlock(text, maxLen = 3600) {
  const s = String(text ?? '').trim();
  if (!s) return '';
  return s.length > maxLen ? `${s.slice(0, maxLen)}\n… (已截断)` : s;
}

function stringifyBounded(val, maxLen = 2000) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'string') return truncateBlock(val, maxLen);
  try {
    return truncateBlock(JSON.stringify(val, null, 2), maxLen);
  } catch {
    return truncateBlock(String(val), maxLen);
  }
}

export function classifyExternalTool(rawName = '', rawKind = '') {
  const name = String(rawName || '').trim().toLowerCase();
  const kind = String(rawKind || '').trim().toLowerCase();

  if (/(?:^|[_/-])dsh_schedule$/.test(name)) {
    return { category: 'tool', label: '定时任务' };
  }

  if (/(?:^|[_/-])dsh_job$/.test(name)) {
    return { category: 'command', label: '后台监控' };
  }

  if (
    name.startsWith('mcp_dsh-subagents_') ||
    name === 'collabagenttoolcall' ||
    name === 'invoke_subagent' ||
    name === 'subagent' ||
    /(?:^|[_/-])dsh_(list_targets|spawn_subagent|wait_subagent|send_subagent_message|list_subagents)$/.test(name)
  ) {
    return { category: 'subagent', label: '子代理' };
  }

  if (
    name === 'run_command' ||
    name === 'commandexecution' ||
    name === 'command' ||
    name === 'bash' ||
    name === 'pwsh' ||
    name === 'shell' ||
    name === 'terminal' ||
    kind === 'execute' ||
    kind === 'command' ||
    kind === 'terminal'
  ) {
    return { category: 'command', label: '运行命令' };
  }

  if (
    name === 'read_file' ||
    name === 'view_file' ||
    name === 'view_file_outline' ||
    name === 'view_code_item' ||
    name === 'imageview' ||
    name === 'image_view' ||
    name === 'read' ||
    kind === 'read'
  ) {
    return { category: 'read', label: name.includes('image') ? '读取图片' : '读取' };
  }

  if (
    name === 'edit_file' ||
    name === 'edit' ||
    name === 'replace_file_content' ||
    name === 'multi_replace_file_content' ||
    name === 'filechange' ||
    name === 'file_change' ||
    name === 'apply_patch' ||
    kind === 'edit'
  ) {
    return { category: 'edit', label: '编辑' };
  }

  if (name === 'write_to_file' || name === 'write_file' || name === 'write' || kind === 'write') {
    return { category: 'write', label: '写入' };
  }

  if (name === 'grep_search' || name === 'grep' || name === 'ripgrep' || name === 'codebase_search') {
    return { category: 'search', label: '搜索文件内容' };
  }

  if (name === 'find_by_name' || name === 'list_dir' || name === 'glob' || name === 'ls' || kind === 'search') {
    return { category: 'glob', label: '查找文件' };
  }

  if (name === 'search_web' || name === 'websearch' || name === 'web_search') {
    return { category: 'web', label: '网页搜索' };
  }

  if (name === 'read_url_content' || name === 'web_fetch' || name === 'webfetch' || kind === 'fetch') {
    return { category: 'web', label: '网页获取' };
  }

  if (name === 'ask_question' || name === 'ask_user_question' || name === 'request_user_input') {
    return { category: 'tool', label: '向用户提问' };
  }

  if (name.startsWith('mcp_') || name.startsWith('mcp/') || name === 'mcptoolcall') {
    return { category: 'mcp', label: 'MCP 工具' };
  }

  return { category: 'tool', label: '工具调用' };
}

function cleanTargetForDisplay(name, target) {
  let t = String(target || '').trim();
  if (!t) return '';
  // Clean verbose ACP MCP default titles like "Run mcp_dsh-subagents_dsh_list_targets"
  t = t.replace(/^Run\s+mcp_dsh-subagents_/i, '');
  t = t.replace(/^mcp_dsh-subagents_/i, '');
  t = t.replace(/^Run\s+mcp_/i, '');
  if (/^dsh_list_targets$/i.test(t)) return '查询可用目标';
  if (/^dsh_list_subagents$/i.test(t)) return '查询运行中子代理';
  if (/^dsh_spawn_subagent$/i.test(t)) return '启动子代理';
  if (/^dsh_wait_subagent$/i.test(t)) return '等待子代理完成';
  if (/^dsh_send_subagent_message$/i.test(t)) return '向子代理发消息';
  if (/^dsh_schedule$/i.test(t)) return '管理定时任务';
  if (/^dsh_job$/i.test(t)) return '管理后台任务';
  return truncateInline(t, 160);
}

function formatDshAutomationTarget(rawName, input) {
  const name = String(rawName || '').trim().toLowerCase();
  let obj = input;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch { obj = null; }
  }
  if (!obj || typeof obj !== 'object') return '';
  const act = String(obj.action || '').trim().toLowerCase();
  if (/(?:^|[_/-])dsh_schedule$/.test(name)) {
    const verbs = {
      create: '创建定时任务',
      list: '查询定时任务',
      update: '更新定时任务',
      pause: '暂停定时任务',
      resume: '恢复定时任务',
      delete: '删除定时任务',
      run_now: '立即触发定时任务',
    };
    const verb = verbs[act] || '管理定时任务';
    const detail = obj.title || obj.id || '';
    return detail ? truncateInline(`${verb} · ${detail}`, 160) : verb;
  }
  if (/(?:^|[_/-])dsh_job$/.test(name)) {
    const verbs = {
      start: '启动后台监控',
      list: '查询后台任务',
      output: '读取后台输出',
      kill: '停止后台任务',
    };
    const verb = verbs[act] || '管理后台任务';
    const detail = obj.label || obj.command || obj.job_id || '';
    return detail ? truncateInline(`${verb} · ${detail}`, 160) : verb;
  }
  return '';
}

function extractAcpToolTarget(update) {
  const autoTarget = formatDshAutomationTarget(update?.name, update?.rawInput ?? update?.args);
  if (autoTarget) return autoTarget;

  if (Array.isArray(update?.locations) && update.locations.length > 0) {
    const first = update.locations[0];
    if (typeof first?.path === 'string' && first.path.trim()) {
      const lineSuffix = typeof first.line === 'number' ? `:${first.line}` : '';
      return truncateInline(`${first.path.trim()}${lineSuffix}`, 160);
    }
  }

  const input = update?.rawInput ?? update?.args;
  if (input && typeof input === 'object') {
    if (Array.isArray(input.questions) && input.questions.length > 0) {
      const firstQ = input.questions.find((q) => typeof q?.question === 'string' && q.question.trim())?.question;
      if (firstQ) {
        const suffix = input.questions.length > 1 ? ` (+${input.questions.length - 1})` : '';
        return truncateInline(`${firstQ.trim()}${suffix}`, 160);
      }
    }
    const targetKeys = [
      'command',
      'CommandLine',
      'cmd',
      'path',
      'file_path',
      'filePath',
      'AbsolutePath',
      'TargetFile',
      'SearchPath',
      'DirectoryPath',
      'url',
      'Url',
      'query',
      'Query',
      'prompt',
      'task',
      'target',
    ];
    for (const k of targetKeys) {
      if (typeof input[k] === 'string' && input[k].trim()) {
        return truncateInline(input[k], 160);
      }
    }
  }

  if (typeof update?.title === 'string' && update.title.trim()) {
    return truncateInline(update.title, 160);
  }
  return '';
}

function extractAcpToolInput(update) {
  const input = update?.rawInput ?? update?.args;
  if (!input) return '';
  if (typeof input === 'object') {
    const cmd = input.command || input.CommandLine || input.cmd;
    if (typeof cmd === 'string' && cmd.trim()) {
      const cwd = input.cwd || input.Cwd;
      return truncateBlock(cwd ? `$ ${cmd.trim()}\n(cwd: ${cwd})` : cmd.trim(), 2000);
    }
  }
  return stringifyBounded(input, 2000);
}

function extractAcpToolOutput(update) {
  const errRaw = update?.error;
  let error = '';
  if (errRaw) {
    error = truncateBlock(
      typeof errRaw === 'string' ? errRaw : (errRaw.message || JSON.stringify(errRaw)),
      1500
    );
  }

  const parts = [];
  if (Array.isArray(update?.content)) {
    for (const item of update.content) {
      if (!item) continue;
      if (item.type === 'text' && item.text) parts.push(item.text);
      else if (item.type === 'content' && item.content?.type === 'text' && item.content.text) {
        parts.push(item.content.text);
      } else if (item.type === 'diff' && item.path) {
        parts.push(`diff ${item.path}`);
      }
    }
  }

  let output = '';
  if (parts.length > 0) {
    output = truncateBlock(parts.join('\n'), 3600);
  } else if (typeof update?.rawOutput === 'string' && update.rawOutput.trim()) {
    output = truncateBlock(update.rawOutput, 3600);
  } else if (update?.rawOutput && typeof update.rawOutput === 'object') {
    if (!error && typeof update.rawOutput.error === 'string' && update.rawOutput.error.trim()) {
      error = truncateBlock(update.rawOutput.error, 1500);
    }
    const candidate = update.rawOutput.stdout || update.rawOutput.stderr || update.rawOutput.message;
    if (typeof candidate === 'string' && candidate.trim()) {
      output = truncateBlock(candidate, 3600);
    }
  }

  let exitCode = typeof update?.rawOutput?.exitCode === 'number'
    ? update.rawOutput.exitCode
    : (typeof update?.exitCode === 'number' ? update.exitCode : null);

  if (exitCode === null) {
    const exitMatch = `${output}\n${error}`.match(/\bCommand exited with code (-?\d+)\b/i);
    if (exitMatch) {
      const parsedCode = Number(exitMatch[1]);
      if (Number.isFinite(parsedCode)) exitCode = parsedCode;
    }
  }

  return { output, error, exitCode };
}

export function normalizeToolStatus(rawStatus, fallback = 'running') {
  const s = String(rawStatus || fallback).trim().toLowerCase();
  if (s === 'completed' || s === 'success' || s === 'done' || s === 'succeeded') return 'completed';
  if (s === 'failed' || s === 'error' || s === 'declined' || s === 'cancelled' || s === 'canceled') return 'failed';
  return 'running';
}

export function buildAcpToolEvent(update, meta = {}) {
  const rawName = String(update?.name || update?.kind || 'tool').trim();
  const rawKind = String(update?.kind || '').trim();
  const { category, label } = classifyExternalTool(rawName, rawKind);
  let status = normalizeToolStatus(update?.status, 'running');
  const rawTarget = extractAcpToolTarget(update);
  const target = cleanTargetForDisplay(rawName, rawTarget || (category === 'mcp' || category === 'tool' ? rawName : ''));
  const callId = String(update?.toolCallId || `${rawName}:${rawTarget || label}`);
  const input = extractAcpToolInput(update);
  const { output, error, exitCode } = status === 'running'
    ? { output: '', error: '', exitCode: null }
    : extractAcpToolOutput(update);
  if (status === 'completed' && typeof exitCode === 'number' && exitCode !== 0) {
    status = 'failed';
  }

  return {
    callId,
    engine: meta.engine || 'antigravity',
    hostLabel: meta.hostLabel || '',
    isRemote: Boolean(meta.isRemote),
    name: rawName,
    category,
    label,
    target,
    status,
    exitCode,
    input,
    output,
    error,
  };
}

export function buildCodexToolEvent(item, phase = 'started', meta = {}) {
  if (!item || typeof item !== 'object') return null;
  const t = item.type;
  const status = normalizeToolStatus(item.status, phase === 'completed' ? 'completed' : 'running');
  const callId = String(item.id || `${t}:${Date.now()}`);

  if (t === 'commandExecution') {
    const cmd = truncateInline(item.command || '', 160);
    const exitCode = typeof item.exitCode === 'number' ? item.exitCode : null;
    const rawOut = item.aggregatedOutput || item.stdout || item.output || '';
    const rawErr = item.stderr || item.error?.message || '';
    const trimmedOut = String(rawOut || '').trim();
    const trimmedErr = String(rawErr || '').trim();
    // Avoid cloning aggregated stdout into the red `error` block when stderr/error isn't distinct.
    const errText = status === 'failed' && trimmedErr && trimmedErr !== trimmedOut
      ? truncateBlock(trimmedErr, 1500)
      : '';
    const finalStatus = status === 'completed' && typeof exitCode === 'number' && exitCode !== 0
      ? 'failed'
      : status;
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: 'command',
      category: 'command',
      label: '运行命令',
      target: cmd,
      status: finalStatus,
      exitCode,
      input: truncateBlock(item.command || '', 2000),
      output: truncateBlock(rawOut, 3600),
      error: errText,
    };
  }

  if (t === 'fileChange') {
    const paths = Array.isArray(item.changes)
      ? item.changes.map((c) => c?.path || c?.filePath).filter(Boolean)
      : [];
    const preview = paths.slice(0, 3).join(', ') + (paths.length > 3 ? ` +${paths.length - 3}` : '');
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: 'file_change',
      category: 'edit',
      label: '编辑',
      target: truncateInline(preview, 160),
      status,
      exitCode: null,
      input: truncateBlock(paths.join('\n'), 2000),
      output: '',
      error: status === 'failed' ? truncateBlock(item.error?.message || '', 1500) : '',
    };
  }

  if (t === 'mcpToolCall') {
    const rawName = [item.server, item.tool].filter(Boolean).join('/') || 'mcp';
    const { category, label } = classifyExternalTool(item.tool || rawName, 'mcp');
    const target =
      formatDshAutomationTarget(item.tool || rawName, item.arguments) ||
      cleanTargetForDisplay(item.tool || rawName, item.tool || rawName);
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: rawName,
      category,
      label,
      target,
      status,
      exitCode: null,
      input: stringifyBounded(item.arguments, 2000),
      output: stringifyBounded(item.result, 3600),
      error: item.error?.message ? truncateBlock(item.error.message, 1500) : '',
    };
  }

  if (t === 'webSearch') {
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: 'web_search',
      category: 'web',
      label: '网页搜索',
      target: truncateInline(item.query || '', 160),
      status,
      exitCode: null,
      input: truncateBlock(item.query || '', 1000),
      output: '',
      error: '',
    };
  }

  if (t === 'imageView') {
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: 'image_view',
      category: 'read',
      label: '读取图片',
      target: truncateInline(item.path || '', 160),
      status,
      exitCode: null,
      input: truncateBlock(item.path || '', 1000),
      output: '',
      error: '',
    };
  }

  if (t === 'collabAgentToolCall') {
    const tool = item.tool || 'subagent';
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: tool,
      category: 'subagent',
      label: '子代理',
      target: cleanTargetForDisplay(tool, tool),
      status,
      exitCode: null,
      input: '',
      output: '',
      error: '',
    };
  }

  if (t === 'dynamicToolCall') {
    const tool = item.tool || 'tool';
    const { category, label } = classifyExternalTool(tool);
    return {
      callId,
      engine: 'codex',
      hostLabel: meta.hostLabel || '',
      isRemote: Boolean(meta.isRemote),
      name: tool,
      category,
      label,
      target: cleanTargetForDisplay(tool, tool),
      status,
      exitCode: null,
      input: '',
      output: '',
      error: '',
    };
  }

  return null;
}

/**
 * Clean, emoji-free fallback string representation (for `/btw` sidebar drawer
 * or ephemeral calls without a DSH `session.append` handle).
 */
export function formatPlainToolTrajectory(payload) {
  if (!payload) return '';
  const head = payload.label || payload.name || '工具调用';
  const targetPart = payload.target ? ` · ${payload.target}` : '';
  const exitPart = typeof payload.exitCode === 'number' && payload.exitCode !== 0 ? ` (exit ${payload.exitCode})` : '';
  const statusPart = payload.status === 'failed'
    ? ' [失败]'
    : (payload.status === 'running' ? ' …' : '');
  let line = `${head}${targetPart}${exitPart}${statusPart}`;
  if (payload.status === 'failed' && payload.error) {
    line += `\n  > error: ${truncateInline(payload.error, 200)}`;
  } else if (payload.status === 'completed' && payload.output) {
    line += `\n  > output: ${truncateInline(payload.output, 200)}`;
  }
  return line;
}

/**
 * Deduplicating per-turn emitter that writes durable ignorable plugin records
 * (`plugin:agent-bridge/tool`) into DSH's session log via `appendPluginRecord`
 * so each tool call renders as ONE single native-style row that updates in-place
 * from `running` -> `completed` / `failed`, while staying safely ignorable on
 * DSH v4 disk replay.
 *
 * Fail-safe: never falls back to raw `session.append()` on a DSH session,
 * because raw `session.append()` omits `ignorable: true` and would cause DSH v4
 * persistence readers to reject the session log after restart.
 */
export function createTurnToolTracker(session, meta = {}) {
  const appendRecordFn =
    typeof meta.appendPluginRecord === 'function'
      ? meta.appendPluginRecord
      : (typeof session?.appendPluginRecord === 'function'
          ? (sess, type, data) => sess.appendPluginRecord(type, data)
          : cachedAppendPluginRecord);
  const canAppend = Boolean(session && typeof appendRecordFn === 'function');
  const logger = meta.logger ?? null;
  const tracked = new Map(); // callId -> { started, sig, terminal }

  return {
    canAppend,
    emit(rawPayload) {
      if (!canAppend || !rawPayload?.callId) return false;
      const callId = String(rawPayload.callId);
      const prev = tracked.get(callId);
      // Never regress a completed/failed tool call back to running
      if (prev?.terminal && rawPayload.status === 'running') {
        return true;
      }

      const payload = {
        ...rawPayload,
        engine: rawPayload.engine || meta.engine || 'external',
        hostLabel: rawPayload.hostLabel || meta.hostLabel || '',
        isRemote: rawPayload.isRemote ?? Boolean(meta.isRemote),
      };

      const sig = JSON.stringify([
        payload.status,
        payload.target,
        payload.exitCode,
        payload.input ? payload.input.length : 0,
        payload.output ? payload.output.length : 0,
        payload.error || '',
      ]);
      if (prev && prev.sig === sig) {
        return true;
      }

      const phase = !prev ? 'start' : (payload.status === 'running' ? 'update' : 'end');
      const terminal = payload.status === 'completed' || payload.status === 'failed';
      tracked.set(callId, { started: true, sig, terminal, lastPayload: payload });

      try {
        appendRecordFn(session, EXTERNAL_TOOL_EVENT_TYPE, {
          ...payload,
          phase,
        });
        return true;
      } catch (err) {
        logger?.warn?.(`[dsh-agent-bridge] appendPluginRecord failed: ${err?.message || err}`);
        return false;
      }
    },
    finalizeRunning(errorText = 'Interrupted') {
      if (!canAppend) return 0;
      let count = 0;
      for (const [callId, entry] of tracked.entries()) {
        if (entry.terminal || !entry.lastPayload) continue;
        const payload = {
          ...entry.lastPayload,
          status: 'failed',
          error: entry.lastPayload.error || errorText,
        };
        tracked.set(callId, { ...entry, terminal: true, lastPayload: payload });
        try {
          appendRecordFn(session, EXTERNAL_TOOL_EVENT_TYPE, {
            ...payload,
            phase: 'end',
          });
          count += 1;
        } catch (err) {
          logger?.warn?.(`[dsh-agent-bridge] finalizeRunning appendPluginRecord failed: ${err?.message || err}`);
        }
      }
      return count;
    },
  };
}
