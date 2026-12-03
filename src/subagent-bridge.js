import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  REMOTE_RUNTIME_FILENAME,
  isElectronExecutable,
  posixPathExpr,
  resolveLocalNodeBinary,
} from './host-runner.js';
import { PLUGIN_VERSION } from './version.js';
import { MCP_TOOLS, selectMcpTools, validateMcpToolArgs } from './mcp-tools.js';
import { NativeAutomationBridge } from './native-automation-bridge.js';
import { resolveAcpModeForAgent } from './permission-bridge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_MCP_BRIDGE_SCRIPT = path.join(__dirname, 'mcp-bridge-server.js');
export const REMOTE_MCP_BRIDGE_FILENAME = 'dsh-mcp-bridge.py';
const DEFAULT_WAIT_TIMEOUT_MS = 90 * 1000;
const MAX_WAIT_TIMEOUT_MS = 120 * 1000;
const MCP_TOOLS_JSON_B64 = Buffer.from(JSON.stringify(MCP_TOOLS), 'utf8').toString('base64');
const SSH_FORWARD_FAILURE = /remote port forwarding failed|administratively prohibited|forwarding.*disabled/i;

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

    let forward = host.type === 'ssh' && subagentBridge?.hasEnabledMcpTools?.() && subagentBridge.port > 0;
    for (let attempt = 0; ; attempt++) {
      assertCurrent();
      const options = forward ? {
        sshReverseForward: {
          remotePort: subagentBridge.getRemoteTunnelPort(host.id, engine),
          localPort: subagentBridge.port,
        },
        remoteMcpBridgeSource: REMOTE_PYTHON_MCP_BRIDGE_SOURCE,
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

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Self-contained zero-dependency Python 3 stdio MCP server staged into remote SSH
 * isolated auth directories so remote `agy acp` / `codex app-server` can invoke
 * DSH's native `ctx.subagents` back through an SSH `-R` loopback reverse tunnel.
 */
export const REMOTE_PYTHON_MCP_BRIDGE_SOURCE = `#!/usr/bin/env python3
import base64
import errno
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request

RUNTIME_FILE = os.environ.get("DSH_BRIDGE_RUNTIME_FILE", "").strip()
STATIC_BRIDGE_URL = os.environ.get("DSH_BRIDGE_URL", "").rstrip("/")
STATIC_BRIDGE_TOKEN = os.environ.get("DSH_BRIDGE_TOKEN", "")
PARENT_SESSION_ID = os.environ.get("DSH_PARENT_SESSION_ID", "")
PARENT_ENGINE = os.environ.get("DSH_PARENT_ENGINE", "")
HOST_ID = os.environ.get("DSH_HOST_ID", "")

NO_PROXY_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
WRITE_LOCK = threading.Lock()
TOOLS = json.loads(base64.b64decode("${MCP_TOOLS_JSON_B64}").decode("utf-8"))


def resolve_runtime_endpoint():
    url = STATIC_BRIDGE_URL
    token = STATIC_BRIDGE_TOKEN
    keep_session_token = token.startswith("v1.")
    if RUNTIME_FILE:
        try:
            with open(os.path.expanduser(RUNTIME_FILE), "r", encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, dict):
                u = str(data.get("url") or "").strip().rstrip("/")
                t = str(data.get("token") or "").strip()
                if u:
                    url = u
                if not keep_session_token and t:
                    token = t
        except Exception:
            pass
    return url, token


def call_bridge(action, args):
    timeout_s = 115
    try:
        t = (args or {}).get("timeout_seconds")
        if isinstance(t, (int, float)) and t > 0:
            timeout_s = min(145, max(30, min(120, int(t)) + 25))
    except Exception:
        pass

    last_err = "DSH_BRIDGE_URL / DSH_BRIDGE_RUNTIME_FILE is not configured"
    for attempt in range(3):
        bridge_url, bridge_token = resolve_runtime_endpoint()
        if not bridge_url:
            last_err = "DSH_BRIDGE_URL / DSH_BRIDGE_RUNTIME_FILE is not configured"
            if attempt < 2:
                time.sleep(0.15)
                continue
            return {"ok": False, "error": last_err}
        payload = json.dumps(
            {
                "action": action,
                "parentSessionId": PARENT_SESSION_ID,
                "parentEngine": PARENT_ENGINE,
                "hostId": HOST_ID,
                "args": args,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            bridge_url + "/rpc",
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": "Bearer " + bridge_token,
            },
        )
        try:
            with NO_PROXY_OPENER.open(req, timeout=timeout_s) as resp:
                raw = resp.read().decode("utf-8", "replace")
                return json.loads(raw) if raw.strip() else {"ok": True}
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", "replace")
            except Exception:
                pass
            try:
                return json.loads(body)
            except Exception:
                return {"ok": False, "error": f"Bridge HTTP {e.code}: {body[:300]}"}
        except Exception as e:
            last_err = f"Bridge connection failed: {e}"
            if attempt < 2 and getattr(getattr(e, "reason", e), "errno", None) == errno.ECONNREFUSED:
                time.sleep(0.15)
                continue
            return {"ok": False, "error": last_err}
    return {"ok": False, "error": last_err}


def write_msg(obj):
    data = json.dumps(obj, ensure_ascii=False) + "\\n"
    with WRITE_LOCK:
        sys.stdout.write(data)
        sys.stdout.flush()


def handle_tool_call(msg_id, tool_name, tool_args):
    try:
        res = call_bridge(tool_name, tool_args)
        is_err = not bool(res.get("ok", False))
        text = json.dumps(res, ensure_ascii=False, indent=2)
        write_msg(
            {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {
                    "content": [{"type": "text", "text": text}],
                    "isError": is_err,
                },
            }
        )
    except Exception as e:
        write_msg(
            {
                "jsonrpc": "2.0",
                "id": msg_id,
                "error": {"code": -32000, "message": str(e)},
            }
        )


for raw_line in sys.stdin:
    line = raw_line.strip()
    if not line:
        continue
    try:
        msg = json.loads(line)
    except Exception:
        continue
    msg_id = msg.get("id")
    if msg_id is None:
        continue
    method = msg.get("method") or ""
    params = msg.get("params") or {}
    if method == "server/discover" or method == "ping":
        write_msg({"jsonrpc": "2.0", "id": msg_id, "result": {}})
    elif method == "initialize":
        write_msg(
            {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {
                    "protocolVersion": params.get("protocolVersion") or "2025-11-25",
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": "dsh-subagents", "version": "${PLUGIN_VERSION}"},
                },
            }
        )
    elif method == "tools/list":
        result = call_bridge("tools/list", {})
        names = result.get("names") or []
        tools = [tool for tool in TOOLS if tool["name"] in names]
        write_msg({"jsonrpc": "2.0", "id": msg_id, "result": {"tools": tools}})
    elif method == "resources/list":
        write_msg({"jsonrpc": "2.0", "id": msg_id, "result": {"resources": []}})
    elif method == "prompts/list":
        write_msg({"jsonrpc": "2.0", "id": msg_id, "result": {"prompts": []}})
    elif method == "tools/call":
        tool_name = params.get("name") or ""
        tool_args = params.get("arguments", {})
        t = threading.Thread(
            target=handle_tool_call,
            args=(msg_id, tool_name, tool_args),
            daemon=True,
        )
        t.start()
    else:
        write_msg({"jsonrpc": "2.0", "id": msg_id, "result": {}})
`;

export function extractTextFromContentBlocks(blocks) {
  if (!Array.isArray(blocks)) return '';
  const parts = [];
  for (const b of blocks) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'text' && typeof b.text === 'string' && b.text.trim()) {
      parts.push(b.text.trim());
    }
  }
  return parts.join('\n\n').trim();
}

const BTW_TARGET_ALIASES = new Map([
  ['codex', 'codex'],
  ['cx', 'codex'],
  ['deepseek', 'dsh'],
  ['dsh', 'dsh'],
  ['ds', 'dsh'],
  ['gemini', 'antigravity'],
  ['antigravity', 'antigravity'],
  ['ag', 'antigravity'],
]);

function matchHostOrMountToken(token, hosts = [], mounts = []) {
  const lower = String(token || '').trim().toLowerCase();
  if (!lower) return null;
  if (lower === 'local' || lower === '本机') {
    return { host: 'local', workspace: '' };
  }
  for (const m of mounts || []) {
    if (!m) continue;
    const mid = String(m.id || '').trim().toLowerCase();
    const mtitle = String(m.title || '').trim().toLowerCase();
    if ((mid && mid === lower) || (mtitle && mtitle === lower)) {
      return { host: m.hostId || '', workspace: m.id };
    }
  }
  for (const h of hosts || []) {
    if (!h) continue;
    const hid = String(h.id || '').trim().toLowerCase();
    const hname = String(h.name || '').trim().toLowerCase();
    const hssh = String(h.sshTarget || '').trim().toLowerCase();
    if ((hid && hid === lower) || (hname && hname === lower) || (hssh && hssh === lower)) {
      return { host: h.id, workspace: '' };
    }
  }
  return null;
}

/**
 * Parse `/btw [@codex | @deepseek | @gemini] [@<host-or-mount>] <question>` cleanly.
 * Only recognizes explicit engine aliases and configured host/mount selectors at the
 * start followed by whitespace or end-of-string, leaving file mentions like `@src/app.js ...` intact.
 */
export function parseBtwCommandInput(rawInput, { hosts = [], mounts = [] } = {}) {
  let rest = String(rawInput || '').trim();
  if (!rest) {
    return { target: '', explicitTarget: false, question: '' };
  }

  let target = '';
  let explicitTarget = false;
  let host = '';
  let workspace = '';
  let explicitHost = false;

  const hasHostCandidates = (Array.isArray(hosts) && hosts.length > 0) || (Array.isArray(mounts) && mounts.length > 0);

  for (let i = 0; i < 2; i++) {
    const m = rest.match(/^@([^\s]+)(?:\s+([\s\S]*))?$/);
    if (!m) break;
    const token = m[1];
    const remainder = String(m[2] || '').trim();
    const mappedEngine = !explicitTarget ? BTW_TARGET_ALIASES.get(token.toLowerCase()) : null;
    if (mappedEngine) {
      target = mappedEngine;
      explicitTarget = true;
      rest = remainder;
      continue;
    }
    if (!explicitHost && hasHostCandidates) {
      const matched = matchHostOrMountToken(token, hosts, mounts);
      if (matched) {
        host = matched.host;
        workspace = matched.workspace;
        explicitHost = true;
        rest = remainder;
        continue;
      }
    }
    break;
  }

  return {
    target,
    explicitTarget,
    ...(explicitHost ? { host, workspace, explicitHost: true } : {}),
    question: rest,
  };
}

export function makeBtwLabel({ target = '', explicitTarget = false, question = '', hostBadge = '' } = {}) {
  const clean = String(question || '').replace(/\s+/g, ' ').trim();
  const shortQ = clean ? (clean.length > 36 ? `${clean.slice(0, 35)}…` : clean) : '旁路问';
  const tags = ['BTW'];
  if (explicitTarget && target) {
    tags.push(target === 'codex' ? 'Codex' : target === 'antigravity' ? 'Gemini' : 'DeepSeek');
  }
  const cleanHost = String(hostBadge || '').trim();
  if (cleanHost) {
    tags.push(cleanHost);
  }
  return `[${tags.join(' · ')}] ${shortQ}`;
}

/**
 * Extract clean user/assistant turns from a DSH agent or raw session event log,
 * ignoring synthetic runtime-context and plugin context injections.
 */
export function extractSessionTurns(agent = null, rawEvents = null) {
  const turns = [];
  const pushFromMessage = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    const role = msg.role;
    if (role !== 'user' && role !== 'assistant') return;
    const srcKind = String(msg.source?.kind || '');
    if (srcKind === 'runtime-context' || srcKind.startsWith('plugin:')) return;
    let txt = '';
    if (typeof msg.content === 'string') {
      txt = msg.content;
    } else if (Array.isArray(msg.content)) {
      txt = extractTextFromContentBlocks(msg.content);
    }
    txt = txt.trim();
    if (!txt) return;
    turns.push({ role, text: txt });
  };

  if (agent?.session) {
    try {
      if (typeof agent.session.messages === 'function') {
        const msgs = agent.session.messages();
        if (Array.isArray(msgs)) {
          for (const m of msgs) pushFromMessage(m);
        }
      }
    } catch {}
  }

  if (turns.length === 0) {
    const events = Array.isArray(rawEvents)
      ? rawEvents
      : (typeof agent?.session?.snapshotEvents === 'function'
          ? agent.session.snapshotEvents()
          : (Array.isArray(agent?.session?.log) ? agent.session.log : []));
    for (const ev of events || []) {
      if (!ev || !ev.data) continue;
      if (ev.type === 'user/message' || ev.type === 'assistant/message' || ev.type === 'message') {
        const msg = ev.data.message || ev.data;
        const role = msg.role || (ev.type === 'user/message' ? 'user' : ev.type === 'assistant/message' ? 'assistant' : '');
        pushFromMessage(role ? { ...msg, role } : msg);
      }
    }
  }

  return turns;
}

export function buildParentContextSnapshot(agent, { maxChars = 14000, startIndex = 0 } = {}) {
  const all = extractSessionTurns(agent);
  const slice = startIndex > 0 ? all.slice(startIndex) : all;
  if (slice.length === 0) return { text: '', totalTurns: all.length };
  const picked = [];
  let total = 0;
  for (let i = slice.length - 1; i >= 0; i--) {
    const t = slice[i];
    const piece = `[${t.role === 'user' ? 'User' : 'Assistant'}]\n${t.text.slice(0, 2000)}`;
    if (total + piece.length > maxChars && picked.length > 0) break;
    picked.unshift(piece);
    total += piece.length + 2;
  }
  return { text: picked.join('\n\n'), totalTurns: all.length };
}

/**
 * Format a `[BTW]` child session's Q&A into a crisp Markdown block ready to
 * insert into the parent conversation's composer or send directly as a follow-up.
 */
export function formatBtwBackMessage({
  label = '',
  turns = [],
  fallbackQuestion = '',
  fallbackAnswer = '',
  note = '',
  mode = 'latest',
} = {}) {
  const cleanLabel = String(label || '[BTW] 旁路对话').trim();
  const cleanNote = String(note || '').trim();
  const list = Array.isArray(turns) ? turns.filter((t) => t && t.text) : [];

  const blocks = [];
  blocks.push(`> **来自旁路对话「${cleanLabel}」的结论**：`);

  if (mode === 'full' && list.length > 0) {
    const body = list
      .map((t) => `**${t.role === 'user' ? '问' : '答'}**：\n${t.text}`)
      .join('\n\n---\n\n');
    blocks.push(body);
  } else {
    const firstUser = list.find((t) => t.role === 'user')?.text || String(fallbackQuestion || '').trim();
    const lastUser = [...list].reverse().find((t) => t.role === 'user')?.text || firstUser;
    const lastAssistant = [...list].reverse().find((t) => t.role === 'assistant')?.text || String(fallbackAnswer || '').trim();

    if (firstUser) {
      const qPreview = firstUser.length > 220 ? `${firstUser.slice(0, 219)}…` : firstUser;
      blocks[0] += `\n> 问题：${qPreview.replace(/\r?\n/g, ' ')}`;
    }
    if (lastUser && lastUser !== firstUser) {
      const followPreview = lastUser.length > 220 ? `${lastUser.slice(0, 219)}…` : lastUser;
      blocks[0] += `\n> 最新追问：${followPreview.replace(/\r?\n/g, ' ')}`;
    }
    if (lastAssistant) {
      blocks.push(lastAssistant);
    } else {
      blocks.push('（该旁路节点尚未生成最终回复）');
    }
  }

  if (cleanNote) {
    blocks.push(cleanNote);
  }

  return blocks.join('\n\n').trim();
}

function createBridgeUserMessage(text) {
  return Object.freeze({
    id: crypto.randomUUID(),
    role: 'user',
    content: Object.freeze([{ type: 'text', text: String(text || '') }]),
    source: Object.freeze({ kind: 'user' }),
  });
}

export function sanitizeSubagentName(raw) {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  if (!cleaned || cleaned === 'lead' || !/^[a-z]/.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

function makeSubagentLabel(target, label, prompt, hostBadge = '') {
  const tag = target === 'codex' ? 'Codex' : target === 'antigravity' ? 'Antigravity' : 'DeepSeek';
  const cleanHost = String(hostBadge || '').trim();
  const prefix = cleanHost ? `[${tag} · ${cleanHost}]` : `[${tag}]`;
  const raw = (typeof label === 'string' && label.trim())
    ? label.trim()
    : String(prompt || '').replace(/\s+/g, ' ').trim();
  const base = raw ? raw.slice(0, 48) : '子任务';
  if (base.toLowerCase().startsWith(prefix.toLowerCase())) return base;
  if (!cleanHost && base.toLowerCase().startsWith(`[${tag.toLowerCase()}]`)) return base;
  return `${prefix} ${base}`;
}

function readRequestBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text.trim() ? JSON.parse(text) : {});
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err?.message || err}`));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Bridges external agents (Antigravity ACP & Codex app-server) to DSH's native
 * `ctx.subagents` runtime so a Gemini or Codex main conversation can spawn real,
 * inspectable DSH child conversations (Codex, Antigravity, or DSH native DeepSeek)
 * that appear in DSH's native header Subagent Directory (`dsh-client-ui-subagent`).
 */
export class SubagentBridge {
  constructor({
    ctx,
    store,
    authManager,
    mountManager,
    antigravity,
    codex,
    logger = console,
  }) {
    this.ctx = ctx;
    this.store = store;
    this.authManager = authManager;
    this.mountManager = mountManager;
    this.antigravity = antigravity;
    this.codex = codex;
    this.logger = logger;

    this.token = crypto.randomBytes(24).toString('hex');
    this.instanceNonce = crypto.randomBytes(12).toString('hex');
    this._disposed = false;
    this._localRuntimeWritten = false;
    this.server = null;
    this.port = 0;
    this.listenPromise = null;

    this.managedChildIds = new Set(); // childIds created by this bridge (protects from blank-session sync)
    this.childLabels = new Map(); // childId -> initial durable display label
    this.sessionRouteOverrides = new Map(); // sessionId -> { hostId, mountId, cwd, label, mountTitle, isRemote }
    this.activations = new Map(); // childId -> record
    this.btwNodes = new Map(); // childId -> read-only BTW child metadata
    this.promotedSessions = new Map(); // newStandaloneId -> { sourceSessionId, sourceLink, sourceBtwMeta, sourceRouteOverride, createdAt }
    this.guardedParents = new WeakMap(); // parentAgent -> restore()
    this.guardedParentRestorers = new Map(); // parentSessionId -> restore()
    this.remotePorts = new Map(); // `${hostId}:${engine}` -> allocated remote loopback port
    this.lastRegisteredParentByHostEngine = new Map(); // `${hostId}:${engine}` -> dshSessionId
    this.automation = new NativeAutomationBridge({
      ctx,
      store,
      subagentBridge: this,
      logger,
    });
  }

  /**
   * Suppress DSH's automatic `subagent-settled` / `subagent-report` wakeups on
   * the parent agent ONLY when the sender is a read-only `[BTW]` child node.
   * This guarantees multi-turn follow-ups inside a right-sidebar `[BTW]` tab
   * never pollute or trigger turns in the main conversation unless the user
   * explicitly clicks "填入原对话" / "直接发回" or runs `/btw-back`.
   * Normal (non-BTW) subagents are completely unaffected.
   */
  installParentBtwSettlementGuard(parentAgent) {
    if (!parentAgent || typeof parentAgent !== 'object') return;
    if (this.guardedParents.has(parentAgent)) return;

    const shouldSuppress = (input) => {
      const src = input?.source;
      if (!src || (src.kind !== 'subagent-settled' && src.kind !== 'subagent-report')) {
        return false;
      }
      const senderId = String(src.senderSessionId || '');
      return Boolean(senderId && this.isBtwChild(senderId));
    };

    const originals = {};
    for (const method of ['followup', 'steer', 'inject']) {
      if (typeof parentAgent[method] !== 'function') continue;
      const orig = parentAgent[method];
      originals[method] = orig;
      parentAgent[method] = function wrappedBtwGuard(input, ...rest) {
        if (shouldSuppress(input)) return;
        return orig.call(this, input, ...rest);
      };
    }

    const restore = () => {
      for (const [method, orig] of Object.entries(originals)) {
        try {
          if (parentAgent[method]?.name === 'wrappedBtwGuard') {
            parentAgent[method] = orig;
          }
        } catch {}
      }
    };
    this.guardedParents.set(parentAgent, restore);
    const parentId = String(parentAgent?.id || parentAgent?.session?.id || '');
    if (parentId) {
      this.guardedParentRestorers.set(parentId, restore);
    }
  }

  isEnabled() {
    const cfg = typeof this.store?.getSubagentsConfig === 'function'
      ? this.store.getSubagentsConfig()
      : { enabled: true };
    return cfg.enabled !== false;
  }

  getCapabilities() {
    return {
      subagents: Boolean(this._getSubagentsService()?.getProvider?.('spawn')),
      ...this.automation.getCapabilities(),
    };
  }

  getEnabledMcpTools() {
    if (this._disposed) return [];
    const supported = this.getCapabilities();
    const automation = this.store?.getAutomationConfig?.().enabled === true;
    return selectMcpTools({
      subagents: this.isEnabled() && supported.subagents,
      schedule: automation && supported.schedule,
      jobs: automation && supported.jobs,
    });
  }

  hasEnabledMcpTools() {
    return this.getEnabledMcpTools().length > 0;
  }

  canSpawnNativeBtw() {
    const svc = this._getSubagentsService();
    return Boolean(this.isEnabled() && svc && typeof svc.startActivation === 'function' && svc.getProvider?.('spawn'));
  }

  isManagedChild(sessionId) {
    return Boolean(sessionId && this.managedChildIds.has(String(sessionId)));
  }

  getManagedChildLabel(sessionId) {
    const sid = String(sessionId || '');
    if (!sid) return '';
    return this.childLabels.get(sid) || this.activations.get(sid)?.label || this.btwNodes.get(sid)?.label || '';
  }

  getSessionRouteOverride(sessionId) {
    const sid = String(sessionId || '');
    if (!sid) return null;
    const live = this.sessionRouteOverrides.get(sid);
    if (live) return live;
    try {
      const link = this.store?.getLink?.(sid);
      if (link?.routeOverride && link.hostId && link.cwd) {
        const host = this.store?.getHost?.(link.hostId);
        const mount = link.mountId ? this.store?.getMount?.(link.mountId) : null;
        return {
          hostId: link.hostId,
          mountId: link.mountId || null,
          cwd: link.cwd,
          label: host?.name || link.hostId,
          mountTitle: mount?.title || '',
          isRemote: host ? host.type === 'ssh' : link.hostId !== 'local',
        };
      }
    } catch {}
    return null;
  }

  /**
   * Resolve the effective execution route (host + cwd) for a DSH session.
   * Respects cross-host subagent / promoted-session route overrides first
   * (both live in-memory and persisted in `store.links`), falling back to
   * `mountManager.resolveRouteForCwd(rawCwd)` for standard same-host sessions.
   */
  resolveRouteForSession(dshSessionId, rawCwd) {
    const sid = String(dshSessionId || '');
    if (sid) {
      let override = this.sessionRouteOverrides.get(sid) || null;
      if (!override) {
        const promo = this.promotedSessions.get(sid) || null;
        if (promo?.sourceRouteOverride) {
          override = promo.sourceRouteOverride;
        } else if (promo?.sourceLink?.routeOverride && promo.sourceLink.hostId && promo.sourceLink.cwd) {
          override = {
            hostId: promo.sourceLink.hostId,
            mountId: promo.sourceLink.mountId || null,
            cwd: promo.sourceLink.cwd,
            label: '',
            mountTitle: '',
            isRemote: promo.sourceLink.hostId !== 'local',
          };
        }
      }
      if (!override) {
        try {
          const link = this.store?.getLink?.(sid);
          if (link?.routeOverride && link.hostId && link.cwd) {
            override = {
              hostId: link.hostId,
              mountId: link.mountId || null,
              cwd: link.cwd,
              label: '',
              mountTitle: '',
              isRemote: link.hostId !== 'local',
            };
          }
        } catch {}
      }

      if (override) {
        const host = this.store?.getHost?.(override.hostId) || null;
        if (!host) {
          return {
            ok: false,
            code: 'HOST_NOT_FOUND',
            reason: `该跨主机对话绑定的目标主机「${override.label || override.hostId}」已不存在，请在「设置 → 外部 Agent」中检查主机配置。`,
          };
        }
        const mount = override.mountId ? (this.store?.getMount?.(override.mountId) || null) : null;
        return {
          ok: true,
          isRemote: host.type === 'ssh',
          isOverride: true,
          host,
          hostId: host.id,
          label: host.name || host.id,
          mount,
          cwd: override.cwd,
        };
      }
    }
    return this.mountManager.resolveRouteForCwd(rawCwd);
  }

  isBtwChild(sessionId) {
    const sid = String(sessionId || '');
    if (!sid) return false;
    if (this.btwNodes.has(sid)) return true;
    try {
      return this.store?.getLink?.(sid)?.role === 'btw';
    } catch {
      return false;
    }
  }

  getBtwChildMeta(sessionId) {
    const sid = String(sessionId || '');
    if (!sid) return null;
    const live = this.btwNodes.get(sid);
    if (live) return live;
    try {
      const link = this.store?.getLink?.(sid);
      if (link && link.role === 'btw') {
        return {
          childId: sid,
          parentSessionId: String(link.parentSessionId || ''),
          target: link.engine === 'codex' ? 'codex' : link.engine === 'antigravity' ? 'antigravity' : 'dsh',
          provider: link.engine || '',
          model: link.model || '',
          label: link.btwLabel || '[BTW]',
          question: link.btwQuestion || '',
          readOnly: true,
          forkedFromParentThread: Boolean(link.forkedFromParentThread),
          parentContextText: '',
          syncedParentMsgCount: Number(link.syncedParentMsgCount || 0),
        };
      }
    } catch {}
    return null;
  }

  registerPromotedSession(newSessionId, info = {}) {
    const sid = String(newSessionId || '');
    if (!sid) return;
    this.promotedSessions.set(sid, {
      ...info,
      createdAt: Date.now(),
    });
  }

  getPromotedSession(newSessionId) {
    return this.promotedSessions.get(String(newSessionId || '')) || null;
  }

  consumePromotedSession(newSessionId) {
    const sid = String(newSessionId || '');
    const rec = this.promotedSessions.get(sid) || null;
    if (rec) this.promotedSessions.delete(sid);
    return rec;
  }

  isChildSession(agent, sessionId) {
    if (this.isManagedChild(sessionId) || this.isBtwChild(sessionId)) return true;
    const origin = agent?.session?.header?.origin;
    if (origin === 'subagent') return true;
    const depth = Number(agent?.session?.header?.delegationDepth ?? agent?.options?.subagentDepth ?? 0);
    return depth > 0;
  }

  getRemoteTunnelPort(hostId, engine = 'antigravity', { rotate = false } = {}) {
    if (!hostId || hostId === 'local') return 0;
    const eng = String(engine || 'antigravity').trim().toLowerCase() || 'antigravity';
    const key = `${hostId}:${eng}`;
    const current = this.remotePorts.get(key);
    if (current && !rotate) return current;

    // Track bridge allocations locally. OpenSSH validates the remote bind.
    const usedPorts = new Set(this.remotePorts.values());
    const hash = crypto.createHash('sha256').update(`${key}:${this.token.slice(0, 8)}`).digest();
    const start = rotate ? crypto.randomInt(5700) : hash.readUInt16BE(0) % 5700;
    for (let offset = 0; offset < 5700; offset++) {
      const port = 43200 + ((start + offset) % 5700);
      if (usedPorts.has(port)) continue;
      this.remotePorts.set(key, port);
      return port;
    }
    throw new Error('No SSH reverse forwarding ports available');
  }

  rotateRemoteTunnelPort(hostId, engine = 'antigravity') {
    return this.getRemoteTunnelPort(hostId, engine, { rotate: true });
  }

  _getRuntimeFilePath() {
    if (typeof this.store?.getBridgeRuntimeFile === 'function') {
      return this.store.getBridgeRuntimeFile();
    }
    const base = this.store?.dataDir || path.join(os.tmpdir(), 'dsh-agent-bridge');
    return path.join(base, 'runtime', 'bridge-endpoint.json');
  }

  _writeLocalRuntimeFile() {
    if (this._disposed || this.port <= 0) return '';
    const runtimeFile = this._getRuntimeFilePath();
    try {
      fs.mkdirSync(path.dirname(runtimeFile), { recursive: true });
      const payload = JSON.stringify(
        {
          url: this.getLocalUrl(),
          token: this.token,
          pid: process.pid,
          instanceNonce: this.instanceNonce,
          updatedAt: new Date().toISOString(),
        },
        null,
        2
      ) + '\n';
      const tmp = `${runtimeFile}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
      fs.writeFileSync(tmp, payload, { encoding: 'utf8', mode: 0o600 });
      try {
        fs.renameSync(tmp, runtimeFile);
      } catch {
        fs.writeFileSync(runtimeFile, payload, { encoding: 'utf8', mode: 0o600 });
        try { fs.unlinkSync(tmp); } catch {}
      }
      try { fs.chmodSync(runtimeFile, 0o600); } catch {}
      this._localRuntimeWritten = true;
    } catch (err) {
      this.logger?.warn?.('[dsh-agent-bridge] Failed to write bridge runtime endpoint file:', err);
    }
    return runtimeFile;
  }

  _ensureLocalRuntimeFile() {
    const runtimeFile = this._getRuntimeFilePath();
    if (!this._localRuntimeWritten || !fs.existsSync(runtimeFile)) {
      return this._writeLocalRuntimeFile();
    }
    return runtimeFile;
  }

  _removeLocalRuntimeFile() {
    const runtimeFile = this._getRuntimeFilePath();
    this._localRuntimeWritten = false;
    try {
      if (!fs.existsSync(runtimeFile)) return;
      const parsed = JSON.parse(fs.readFileSync(runtimeFile, 'utf8'));
      if (parsed?.pid === process.pid && parsed?.instanceNonce === this.instanceNonce) {
        fs.unlinkSync(runtimeFile);
      }
    } catch {}
  }

  issueHostToken(hostId) {
    const hid = String(hostId || '').trim();
    if (!hid || hid === 'local') return this.token;
    const hidB64 = Buffer.from(hid, 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.token)
      .update(`v1h.${hidB64}`)
      .digest('hex');
    return `v1h.${hidB64}.${sig}`;
  }

  getRemoteBridgeRuntime(hostId, engine = 'antigravity') {
    if (!hostId || hostId === 'local' || this.port <= 0) return null;
    const remotePort = this.getRemoteTunnelPort(hostId, engine);
    if (!remotePort) return null;
    return {
      url: `http://127.0.0.1:${remotePort}`,
      token: this.issueHostToken(hostId),
    };
  }

  issueSessionToken(parentSessionId, hostId = 'local') {
    const sid = String(parentSessionId || '').trim();
    const hid = String(hostId || 'local').trim() || 'local';
    if (!sid) return this.token;
    const sidB64 = Buffer.from(sid, 'utf8').toString('base64url');
    const hidB64 = Buffer.from(hid, 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.token)
      .update(`v1.${sidB64}.${hidB64}`)
      .digest('hex');
    return `v1.${sidB64}.${hidB64}.${sig}`;
  }

  _verifyAuthHeader(authHeader) {
    const raw = String(authHeader || '').trim();
    if (!raw.startsWith('Bearer ')) return { ok: false };
    const presented = raw.slice(7).trim();
    if (!presented) return { ok: false };

    if (timingSafeEqualStr(presented, this.token)) {
      return { ok: true, kind: 'runtime', boundParentSessionId: '', boundHostId: '' };
    }

    if (presented.startsWith('v1h.')) {
      const parts = presented.split('.');
      if (parts.length === 3) {
        const [, hidB64, sig] = parts;
        const expectedSig = crypto
          .createHmac('sha256', this.token)
          .update(`v1h.${hidB64}`)
          .digest('hex');
        if (timingSafeEqualStr(sig, expectedSig)) {
          try {
            const boundHostId = Buffer.from(hidB64, 'base64url').toString('utf8');
            if (boundHostId) {
              return { ok: true, kind: 'host', boundParentSessionId: '', boundHostId };
            }
          } catch {}
        }
      }
      return { ok: false };
    }

    if (presented.startsWith('v1.')) {
      const parts = presented.split('.');
      if (parts.length === 4) {
        const [, sidB64, hidB64, sig] = parts;
        const expectedSig = crypto
          .createHmac('sha256', this.token)
          .update(`v1.${sidB64}.${hidB64}`)
          .digest('hex');
        if (timingSafeEqualStr(sig, expectedSig)) {
          try {
            const boundParentSessionId = Buffer.from(sidB64, 'base64url').toString('utf8');
            const boundHostId = Buffer.from(hidB64, 'base64url').toString('utf8');
            if (boundParentSessionId) {
              return { ok: true, kind: 'session', boundParentSessionId, boundHostId };
            }
          } catch {}
        }
      }
    }
    return { ok: false };
  }

  _resolveSharedMcpParentSession({ parentEngine = '', hostId = 'local', action = '', args = {} } = {}) {
    const engine = String(parentEngine || '').trim().toLowerCase();
    const hid = String(hostId || 'local').trim() || 'local';

    if (!engine || engine === 'antigravity') {
      const fromAg = this.antigravity?.resolveActiveToolParentSession?.({ hostId: hid, action, args });
      if (fromAg) return fromAg;
    }
    if (!engine || engine === 'codex') {
      const activeCodex = this.codex?.activeTurns;
      if (activeCodex instanceof Map && activeCodex.size > 0) {
        const matches = [...activeCodex.values()]
          .filter(
            (t) =>
              (!hid || !t.hostId || t.hostId === hid) &&
              t.dshSessionId &&
              !t.signal?.aborted &&
              !this.isChildSession(null, t.dshSessionId)
          )
          .map((t) => String(t.dshSessionId));
        const unique = [...new Set(matches)];
        if (unique.length === 1) return unique[0];
        if (unique.length > 1) return '';
      }
    }

    // Only allow `lastRegisteredParentByHostEngine` fallback for mock drivers in unit tests
    // that do not expose a live `activeTurns` Map. Real drivers fail closed so a cancelled
    // session's in-flight MCP call can never be misattributed to a different session.
    const targetIsAg = !engine || engine === 'antigravity';
    const targetIsCx = !engine || engine === 'codex';
    const hasRealActiveTracker =
      (targetIsAg && this.antigravity?.activeTurns instanceof Map) ||
      (targetIsCx && this.codex?.activeTurns instanceof Map);
    if (!hasRealActiveTracker) {
      const candidate =
        this.lastRegisteredParentByHostEngine.get(`${hid}:${engine || 'antigravity'}`) ||
        this.lastRegisteredParentByHostEngine.get(`${hid}:antigravity`) ||
        '';
      if (candidate) {
        const liveAgent = this.ctx?.agents?.get?.(candidate);
        if (liveAgent && !this.isChildSession(liveAgent, candidate)) {
          return candidate;
        }
      }
    }
    return '';
  }

  async _resolveSharedMcpParentSessionAsync({ parentEngine = '', hostId = 'local', action = '', args = {} } = {}) {
    const syncHit = this._resolveSharedMcpParentSession({ parentEngine, hostId, action, args });
    if (syncHit) return syncHit;

    const engine = String(parentEngine || '').trim().toLowerCase();
    const hid = String(hostId || 'local').trim() || 'local';
    if ((!engine || engine === 'antigravity') && typeof this.antigravity?.waitForActiveToolParentSession === 'function') {
      const asyncHit = await this.antigravity.waitForActiveToolParentSession({
        hostId: hid,
        action,
        args,
        timeoutMs: 350,
      });
      if (asyncHit) return asyncHit;
    }
    return '';
  }

  async ensureListening() {
    if (this._disposed) throw new Error('SubagentBridge disposed');
    if (this.server && this.port > 0) return this.port;
    if (this.listenPromise) return this.listenPromise;
    const server = http.createServer((req, res) => {
      this._handleHttpRequest(req, res).catch((err) => {
        this.logger?.warn?.('[dsh-agent-bridge] SubagentBridge HTTP error:', err);
        if (!res.headersSent) {
          res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }));
        }
      });
    });
    this.server = server;

    this.listenPromise = new Promise((resolve, reject) => {
      const onClose = () => reject(new Error('SubagentBridge closed before listening'));
      server.once('close', onClose);
      server.once('error', reject);
      if (this._disposed) {
        server.close();
        return;
      }
      server.listen(0, '127.0.0.1', () => {
        server.removeListener('close', onClose);
        if (this._disposed || this.server !== server) {
          server.close();
          reject(new Error('SubagentBridge disposed'));
          return;
        }
        const addr = server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        this._writeLocalRuntimeFile();
        server.unref?.();
        resolve(this.port);
      });
    }).catch((err) => {
      if (this.server === server) {
        this.server = null;
        this.listenPromise = null;
      }
      throw err;
    });
    return this.listenPromise;
  }

  getLocalUrl() {
    return this.port > 0 ? `http://127.0.0.1:${this.port}` : '';
  }

  async getAcpMcpServers({ host, dshSessionId, agent, parentEngine = 'antigravity', authDir = '' } = {}) {
    if (!this.hasEnabledMcpTools()) return [];
    if (!dshSessionId || this.isChildSession(agent, dshSessionId)) return [];

    try {
      await this.ensureListening();
    } catch (err) {
      this.logger?.warn?.('[dsh-agent-bridge] Failed to start SubagentBridge loopback server:', err);
      return [];
    }

    if (!this.hasEnabledMcpTools()) return [];
    const hostId = String(host?.id || 'local');
    this.lastRegisteredParentByHostEngine.set(`${hostId}:${parentEngine}`, String(dshSessionId));

    // Keep ACP `mcpServers` env 100% static across restarts and across sessions (no random port,
    // no random token, no per-session ID). `agy acp` hashes dynamic MCP specs into tool name
    // suffixes (`dsh-subagents_<hash8>`), so static env prevents prompt-cache invalidation on
    // DSH restarts and prevents spawning an extra persistent MCP Node process per conversation.
    if (host?.type === 'local') {
      const runtimeFile = this._ensureLocalRuntimeFile();
      const nodeBin = resolveLocalNodeBinary();
      const env = [
        { name: 'DSH_BRIDGE_RUNTIME_FILE', value: runtimeFile },
        { name: 'DSH_PARENT_ENGINE', value: String(parentEngine) },
        { name: 'DSH_HOST_ID', value: hostId },
      ];
      if (isElectronExecutable(nodeBin)) {
        env.push({ name: 'ELECTRON_RUN_AS_NODE', value: '1' });
      }
      return [
        {
          name: 'dsh-subagents',
          command: nodeBin,
          args: [LOCAL_MCP_BRIDGE_SCRIPT],
          env,
        },
      ];
    }

    if (host?.type === 'ssh' && authDir) {
      const cleanAuth = authDir.replace(/\/+$/, '');
      const remoteExpr = posixPathExpr(`${cleanAuth}/${REMOTE_MCP_BRIDGE_FILENAME}`);
      return [
        {
          name: 'dsh-subagents',
          command: 'sh',
          args: ['-c', `exec python3 ${remoteExpr}`],
          env: [
            { name: 'DSH_BRIDGE_RUNTIME_FILE', value: `${cleanAuth}/${REMOTE_RUNTIME_FILENAME}` },
            { name: 'DSH_PARENT_ENGINE', value: String(parentEngine) },
            { name: 'DSH_HOST_ID', value: hostId },
          ],
        },
      ];
    }

    return [];
  }

  async getCodexMcpConfig({ host, dshSessionId, agent, parentEngine = 'codex', authDir = '' } = {}) {
    if (!this.hasEnabledMcpTools()) return null;
    if (!dshSessionId || this.isChildSession(agent, dshSessionId)) return null;

    try {
      await this.ensureListening();
    } catch {
      return null;
    }

    if (!this.hasEnabledMcpTools()) return null;
    const hostId = String(host?.id || 'local');
    const sessionToken = this.issueSessionToken(dshSessionId, hostId);

    if (host?.type === 'local') {
      const runtimeFile = this._ensureLocalRuntimeFile();
      const nodeBin = resolveLocalNodeBinary();
      return {
        mcp_servers: {
          'dsh-subagents': {
            command: nodeBin,
            args: [LOCAL_MCP_BRIDGE_SCRIPT],
            env: {
              DSH_BRIDGE_RUNTIME_FILE: runtimeFile,
              DSH_BRIDGE_TOKEN: sessionToken,
              DSH_PARENT_SESSION_ID: String(dshSessionId),
              DSH_PARENT_ENGINE: String(parentEngine),
              DSH_HOST_ID: hostId,
              ...(isElectronExecutable(nodeBin) ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
            },
          },
        },
      };
    }

    if (host?.type === 'ssh' && authDir) {
      const cleanAuth = authDir.replace(/\/+$/, '');
      const remoteExpr = posixPathExpr(`${cleanAuth}/${REMOTE_MCP_BRIDGE_FILENAME}`);
      return {
        mcp_servers: {
          'dsh-subagents': {
            command: 'sh',
            args: ['-c', `exec python3 ${remoteExpr}`],
            env: {
              DSH_BRIDGE_RUNTIME_FILE: `${cleanAuth}/${REMOTE_RUNTIME_FILENAME}`,
              DSH_BRIDGE_TOKEN: sessionToken,
              DSH_PARENT_SESSION_ID: String(dshSessionId),
              DSH_PARENT_ENGINE: String(parentEngine),
              DSH_HOST_ID: hostId,
            },
          },
        },
      };
    }

    return null;
  }

  async _handleHttpRequest(req, res) {
    const sendJson = (status, data) => {
      if (res.destroyed) return;
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };

    const auth = this._verifyAuthHeader(req.headers?.authorization);
    if (!auth.ok) {
      sendJson(401, { ok: false, error: 'Unauthorized' });
      return;
    }

    if (req.method !== 'POST' || req.url !== '/rpc') {
      sendJson(404, { ok: false, error: 'Not found' });
      return;
    }

    const rpcAbort = new AbortController();
    const onFinish = () => res.off('close', onClose);
    const onClose = () => {
      res.off('finish', onFinish);
      if (!res.writableEnded) rpcAbort.abort();
    };
    res.once('close', onClose);
    res.once('finish', onFinish);

    let body;
    try {
      body = await readRequestBody(req);
    } catch (err) {
      sendJson(400, { ok: false, error: err?.message || 'Invalid body' });
      return;
    }

    const action = String(body?.action || '').trim();
    const tools = this.getEnabledMcpTools();
    if (action === 'tools/list') {
      sendJson(200, { ok: true, names: tools.map(({ name }) => name) });
      return;
    }
    const tool = tools.find(({ name }) => name === action);
    if (!tool) {
      sendJson(403, { ok: false, error: `Bridge tool unavailable: ${action}` });
      return;
    }
    const args = body.args === undefined ? {} : body.args;
    if (!validateMcpToolArgs(tool, args)) {
      sendJson(400, { ok: false, error: `Invalid arguments for ${action}` });
      return;
    }
    const rawParentSessionId = String(body.parentSessionId || '').trim();
    const parentEngine = String(body.parentEngine || '').trim();
    const rawHostId = String(body.hostId || '').trim();
    if (auth.boundHostId && rawHostId && rawHostId !== auth.boundHostId) {
      sendJson(403, { ok: false, error: 'Token hostId mismatch' });
      return;
    }
    const hostId = auth.boundHostId || rawHostId || 'local';

    let parentSessionId = '';
    if (auth.kind === 'session') {
      if (rawParentSessionId && rawParentSessionId !== auth.boundParentSessionId) {
        sendJson(403, { ok: false, error: 'Session token mismatch for parentSessionId' });
        return;
      }
      parentSessionId = auth.boundParentSessionId;
    } else if (rawParentSessionId) {
      const explicitAgent = this.ctx?.agents?.get?.(rawParentSessionId);
      if (!explicitAgent || this.isChildSession(explicitAgent, rawParentSessionId)) {
        sendJson(403, { ok: false, error: 'Invalid or unauthorized parentSessionId' });
        return;
      }
      if (auth.boundHostId) {
        const route = this.resolveRouteForSession(rawParentSessionId, explicitAgent.session?.header?.cwd || '');
        if (!route?.ok || route.hostId !== auth.boundHostId) {
          sendJson(403, { ok: false, error: 'Host token cannot target session on another host' });
          return;
        }
      }
      parentSessionId = rawParentSessionId;
    } else {
      parentSessionId = await this._resolveSharedMcpParentSessionAsync({ parentEngine, hostId, action, args });
      if (!parentSessionId) {
        sendJson(403, { ok: false, error: '无法确认当前工具调用所属的活跃父会话，已拒绝执行。' });
        return;
      }
      if (auth.boundHostId) {
        const resolvedAgent = this.ctx?.agents?.get?.(parentSessionId);
        const route = resolvedAgent
          ? this.resolveRouteForSession(parentSessionId, resolvedAgent.session?.header?.cwd || '')
          : null;
        if (route && (!route.ok || route.hostId !== auth.boundHostId)) {
          sendJson(403, { ok: false, error: 'Host token cannot target session on another host' });
          return;
        }
      }
    }

    if (!this.getEnabledMcpTools().includes(tool)) {
      sendJson(403, { ok: false, error: `Bridge tool unavailable: ${action}` });
      return;
    }
    try {
      let result;
      if (action === 'dsh_list_targets') {
        result = await this.listTargets(parentSessionId);
      } else if (action === 'dsh_spawn_subagent') {
        result = await this.spawnSubagent(parentSessionId, args);
      } else if (action === 'dsh_wait_subagent') {
        result = await this.waitSubagents(parentSessionId, args);
      } else if (action === 'dsh_send_subagent_message') {
        result = await this.sendSubagentMessage(parentSessionId, args);
      } else if (action === 'dsh_list_subagents') {
        result = this.listSubagents(parentSessionId);
      } else if (action === 'dsh_schedule') {
        result = await this.automation.handleScheduleTool(parentSessionId, args, { signal: rpcAbort.signal });
      } else if (action === 'dsh_job') {
        result = await this.automation.handleJobTool(parentSessionId, args, { signal: rpcAbort.signal });
      } else {
        sendJson(400, { ok: false, error: `Unknown bridge action: ${action}` });
        return;
      }
      sendJson(200, result);
    } catch (err) {
      sendJson(200, { ok: false, error: err?.message || String(err) });
    }
  }

  _getCtxService(name) {
    return typeof this.ctx?.get === 'function' ? this.ctx.get(name) : this.ctx?.[name];
  }

  _getSubagentsService() {
    return this._getCtxService('subagents') ?? null;
  }

  _getExternalProviders() {
    return new Set(['antigravity', 'codex']);
  }

  async _listStandardPresets() {
    const extId = this.store.getPresetId();
    const presetsSvc = this._getCtxService('agentPresets');
    let list = [];
    if (typeof presetsSvc?.list === 'function') {
      try {
        const raw = await presetsSvc.list();
        if (Array.isArray(raw)) list = raw;
        else if (raw && typeof raw[Symbol.iterator] === 'function') list = [...raw];
      } catch {}
    }
    const standard = list.filter((p) => p?.id && p.id !== extId);
    const defaultStandard = standard.find((p) => p.id === 'default') || standard[0] || null;
    return { extId, all: list, standard, defaultStandard };
  }

  async _listNativeDshModels() {
    const ext = this._getExternalProviders();
    const llm = this._getCtxService('llm');
    if (!llm || typeof llm.listModels !== 'function') return [];
    const out = [];

    // DSH LlmRuntime requires listing registered providers first, then querying listModels(providerId).
    if (typeof llm.listProviders === 'function') {
      try {
        const providers = llm.listProviders() || [];
        for (const p of providers) {
          const pid = typeof p === 'string' ? p : p?.id;
          if (!pid || ext.has(pid)) continue;
          try {
            const models = await llm.listModels(pid);
            if (Array.isArray(models)) {
              for (const m of models) {
                if (m?.provider && !ext.has(m.provider)) out.push(m);
              }
            }
          } catch {}
        }
        return out;
      } catch {}
    }

    // Fallback for test mocks where listModels() returns all models without a provider arg
    try {
      const all = await llm.listModels();
      if (Array.isArray(all)) {
        return all.filter((m) => m?.provider && !ext.has(m.provider));
      }
    } catch {}
    return out;
  }

  _buildAvailableHostsList(currentHostId, { spawnAvailable, codexEnabled, agEnabled, hasNativeModels }) {
    const hosts = typeof this.store?.getHosts === 'function' ? this.store.getHosts() : [this.store.getLocalHost()].filter(Boolean);
    const allMounts = typeof this.store?.getMounts === 'function' ? this.store.getMounts() : [];
    return hosts.map((h) => {
      const mounts = allMounts
        .filter((m) => m.hostId === h.id)
        .map((m) => ({
          mountId: m.id,
          title: m.title,
          remotePath: m.remotePath,
        }));
      return {
        hostId: h.id,
        hostName: h.name || h.id,
        type: h.type || 'local',
        ...(h.sshTarget ? { sshTarget: h.sshTarget } : {}),
        isCurrent: h.id === currentHostId,
        engines: {
          codex: Boolean(spawnAvailable && codexEnabled && this.authManager?.isAuthorizedForRun?.(h, 'codex')),
          antigravity: Boolean(spawnAvailable && agEnabled && this.authManager?.isAuthorizedForRun?.(h, 'antigravity')),
          dsh: Boolean(spawnAvailable && h.type === 'local' && hasNativeModels),
        },
        mounts,
      };
    });
  }

  _resolveSpawnRoute(parentRoute, args = {}) {
    const rawWorkspace = String(args.workspace || args.mount || '').trim();
    const rawHost = String(args.host || args.hostId || '').trim();
    const rawCwd = String(args.cwd || '').trim();

    if (!rawWorkspace && !rawHost && !rawCwd) {
      return { ...parentRoute, isOverride: false, isCrossHost: false };
    }

    const hosts = typeof this.store?.getHosts === 'function' ? this.store.getHosts() : [this.store.getLocalHost()].filter(Boolean);
    const mounts = typeof this.store?.getMounts === 'function' ? this.store.getMounts() : [];

    const findMount = (query) => {
      const q = String(query || '').trim();
      if (!q) return null;
      const ql = q.toLowerCase();
      return (
        mounts.find((m) => String(m.id || '').toLowerCase() === ql) ||
        mounts.find((m) => String(m.title || '').trim().toLowerCase() === ql) ||
        mounts.find((m) => String(m.remotePath || '').trim() === q) ||
        mounts.find((m) => String(m.title || '').toLowerCase().includes(ql)) ||
        null
      );
    };

    const findHost = (query) => {
      const q = String(query || '').trim();
      if (!q) return null;
      const ql = q.toLowerCase();
      if (ql === 'local' || ql === '本机') {
        return this.store.getLocalHost();
      }
      return (
        hosts.find((h) => String(h.id || '').toLowerCase() === ql) ||
        hosts.find((h) => String(h.name || '').trim().toLowerCase() === ql) ||
        hosts.find((h) => String(h.sshTarget || '').trim().toLowerCase() === ql) ||
        hosts.find((h) => String(h.name || '').toLowerCase().includes(ql)) ||
        null
      );
    };

    let matchedMount = null;
    let targetHost = null;

    if (rawWorkspace) {
      const wl = rawWorkspace.toLowerCase();
      if (wl === 'local' || wl === '本机') {
        targetHost = this.store.getLocalHost();
      } else {
        matchedMount = findMount(rawWorkspace);
        if (matchedMount) {
          targetHost = this.store.getHost(matchedMount.hostId);
        } else {
          // Allow passing a host name/id in `workspace` as a convenience
          targetHost = findHost(rawWorkspace);
        }
      }
      if (!targetHost) {
        const available = [
          ...mounts.map((m) => `${m.title} (${m.id})`),
          ...hosts.map((h) => `${h.name} (${h.id})`),
        ];
        throw new Error(
          `未找到目标工作区或主机「${rawWorkspace}」。可用选项：${available.length > 0 ? available.join('、') : 'local'}`
        );
      }
    }

    if (rawHost) {
      const byHost = findHost(rawHost);
      if (!byHost) {
        const available = hosts.map((h) => `${h.name} (${h.id})`);
        throw new Error(`未找到目标主机「${rawHost}」。已配置主机：${available.join('、')}`);
      }
      if (targetHost && targetHost.id !== byHost.id) {
        throw new Error(`参数冲突：workspace「${rawWorkspace}」属于主机「${targetHost.name}」，但 host 指定了「${byHost.name}」。`);
      }
      targetHost = byHost;
    }

    // If only `cwd` was supplied without host/workspace, inspect if it matches a remote mount or local/parent host
    if (!targetHost && rawCwd) {
      const mountHit = mounts.find(
        (m) => rawCwd === m.remotePath || rawCwd.startsWith(`${String(m.remotePath || '').replace(/\/+$/, '')}/`)
      );
      if (mountHit) {
        matchedMount = mountHit;
        targetHost = this.store.getHost(mountHit.hostId);
      } else if (parentRoute.isRemote && rawCwd.startsWith('/')) {
        targetHost = parentRoute.host;
        matchedMount = parentRoute.mount || null;
      } else if (parentRoute.isRemote && !/^[a-zA-Z]:[\\/]/.test(rawCwd)) {
        targetHost = parentRoute.host;
        matchedMount = parentRoute.mount || null;
      } else {
        const localResolved = this.mountManager.resolveRouteForCwd(rawCwd);
        if (!localResolved.ok) {
          throw new Error(localResolved.reason);
        }
        const isCross = localResolved.hostId !== parentRoute.hostId || localResolved.cwd !== parentRoute.cwd;
        return { ...localResolved, isOverride: isCross, isCrossHost: localResolved.hostId !== parentRoute.hostId };
      }
    }

    if (!targetHost) {
      return { ...parentRoute, isOverride: false, isCrossHost: false };
    }

    // Remote SSH host target
    if (targetHost.type === 'ssh') {
      if (!matchedMount) {
        const hostMounts = mounts.filter((m) => m.hostId === targetHost.id);
        if (hostMounts.length > 0) {
          matchedMount = hostMounts[0];
        }
      }

      let effectiveCwd = '';
      if (rawCwd) {
        if (rawCwd.startsWith('/')) {
          effectiveCwd = path.posix.normalize(rawCwd);
        } else if (matchedMount?.remotePath) {
          effectiveCwd = path.posix.resolve(matchedMount.remotePath, rawCwd);
        } else if (parentRoute.hostId === targetHost.id && parentRoute.cwd) {
          effectiveCwd = path.posix.resolve(parentRoute.cwd, rawCwd);
        } else {
          throw new Error(
            `远端主机「${targetHost.name}」尚未挂载远端目录，无法解析相对路径「${rawCwd}」；请传入绝对路径（如 /home/user/project）或先在「设置 → 外部 Agent」挂载目录。`
          );
        }
      } else if (matchedMount?.remotePath) {
        effectiveCwd = matchedMount.remotePath;
      } else if (parentRoute.hostId === targetHost.id && parentRoute.cwd) {
        effectiveCwd = parentRoute.cwd;
      } else {
        throw new Error(
          `远端主机「${targetHost.name}」尚未挂载任何远端目录，请先在「设置 → 外部 Agent」挂载目录，或在调用时传入绝对路径 cwd。`
        );
      }

      const isCrossHost = targetHost.id !== parentRoute.hostId;
      const isOverride = isCrossHost || effectiveCwd !== parentRoute.cwd;
      return {
        ok: true,
        isRemote: true,
        isOverride,
        isCrossHost,
        host: targetHost,
        hostId: targetHost.id,
        label: targetHost.name || targetHost.id,
        mount: matchedMount || null,
        cwd: effectiveCwd,
      };
    }

    // Local host target
    let localCwd = '';
    if (rawCwd) {
      const checked = this.mountManager.resolveRouteForCwd(rawCwd);
      if (!checked.ok) {
        throw new Error(checked.reason);
      }
      if (checked.isRemote) {
        throw new Error(`目录「${rawCwd}」属于远端挂载锚点，而非本机目录。`);
      }
      localCwd = checked.cwd;
    } else if (!parentRoute.isRemote && parentRoute.cwd) {
      localCwd = parentRoute.cwd;
    } else {
      // Pick first non-anchor local DSH workspace if available, otherwise fall back to home dir
      const wsReg = this.ctx?.get?.('workspaceRegistry') ?? this.mountManager?.workspaceRegistry;
      const wsList = typeof wsReg?.list === 'function' ? wsReg.list() : [];
      for (const ws of wsList) {
        if (!ws?.path) continue;
        const r = this.mountManager.resolveRouteForCwd(ws.path);
        if (r.ok && !r.isRemote) {
          localCwd = r.cwd;
          break;
        }
      }
      if (!localCwd) {
        localCwd = os.homedir();
      }
    }

    const isCrossHost = targetHost.id !== parentRoute.hostId;
    const isOverride = isCrossHost || localCwd !== parentRoute.cwd;
    return {
      ok: true,
      isRemote: false,
      isOverride,
      isCrossHost,
      host: targetHost,
      hostId: targetHost.id,
      label: targetHost.name || 'Local',
      mount: null,
      cwd: localCwd,
    };
  }

  async listTargets(parentSessionId) {
    const parent = parentSessionId ? this.ctx?.agents?.get?.(parentSessionId) : null;
    const rawCwd = parent?.session?.header?.cwd || '';
    const route = rawCwd
      ? this.resolveRouteForSession(parentSessionId, rawCwd)
      : { ok: true, isRemote: false, hostId: 'local', host: this.store.getLocalHost(), cwd: '', label: 'Local' };

    const host = route.ok ? route.host : this.store.getLocalHost();
    const { extId, standard, defaultStandard } = await this._listStandardPresets();
    const nativeModels = await this._listNativeDshModels();
    const subagentsSvc = this._getSubagentsService();
    const spawnAvailable = Boolean(subagentsSvc && subagentsSvc.getProvider?.('spawn'));

    const targets = [];

    // 1. Codex
    const codexEnabled = Boolean(this.codex?.isEnabled?.());
    const codexAuthed = Boolean(host && this.authManager?.isAuthorizedForRun?.(host, 'codex'));
    targets.push({
      target: 'codex',
      available: spawnAvailable && codexEnabled && codexAuthed,
      reason: !spawnAvailable
        ? 'DSH ctx.subagents spawn provider unavailable'
        : !codexEnabled
          ? 'Codex engine disabled in settings'
          : !codexAuthed
            ? `Codex not logged in on host ${route.label || host?.name || 'Local'}`
            : 'ready',
      hostExecution: route.isRemote ? `remote SSH (${route.label}, cwd=${route.cwd})` : `local (${route.cwd || 'workspace'})`,
      preset: extId,
      defaultModel: this.codex?.getDefaultSelection?.()?.model || 'gpt-6.2-sol',
      defaultEffort: this.codex?.getDefaultSelection?.()?.reasoningEffort || 'low',
      models: codexEnabled ? ((this.codex?.getVisibleCatalog?.() || this.codex?.getGroupedCatalog?.()) || []).map((m) => m.id) : [],
    });

    // 2. DSH native (DeepSeek / standard DSH presets)
    targets.push({
      target: 'dsh',
      available: spawnAvailable && nativeModels.length > 0,
      reason: !spawnAvailable
        ? 'DSH ctx.subagents spawn provider unavailable'
        : nativeModels.length === 0
          ? 'No DSH native LLM models (e.g. DeepSeek) currently configured'
          : 'ready',
      hostExecution: route.isRemote
        ? 'local DSH host (NOTE: parent workspace is a remote SSH mount, so DSH native tools cannot read remote SSH files directly — use target="dsh" for text analysis, summarization, translation, or second opinions; use target="codex" or target="antigravity" for remote files/commands!)'
        : `local (${route.cwd || 'workspace'}) with full native DSH tools`,
      defaultPreset: defaultStandard?.id || null,
      presets: standard.map((p) => ({ id: p.id, name: p.name || p.id })),
      models: nativeModels.map((m) => ({ provider: m.provider, model: m.id, name: m.name || m.id })),
    });

    // 3. Antigravity
    const agEnabled = Boolean(this.antigravity?.isEnabled?.());
    const agAuthed = Boolean(host && this.authManager?.isAuthorizedForRun?.(host, 'antigravity'));
    targets.push({
      target: 'antigravity',
      available: spawnAvailable && agEnabled && agAuthed,
      reason: !spawnAvailable
        ? 'DSH ctx.subagents spawn provider unavailable'
        : !agEnabled
          ? 'Antigravity engine disabled in settings'
          : !agAuthed
            ? `Antigravity not logged in on host ${route.label || host?.name || 'Local'}`
            : 'ready',
      hostExecution: route.isRemote ? `remote SSH (${route.label}, cwd=${route.cwd})` : `local (${route.cwd || 'workspace'})`,
      preset: extId,
      defaultModel: this.antigravity?.getDefaultSelection?.()?.model || 'gemini-4-neon',
      defaultEffort: this.antigravity?.getDefaultSelection?.()?.reasoningEffort || 'high',
      models: agEnabled ? ((this.antigravity?.getVisibleCatalog?.() || this.antigravity?.getGroupedCatalog?.()) || []).map((m) => m.id) : [],
    });

    const availableHosts = this._buildAvailableHostsList(route.hostId || host?.id || 'local', {
      spawnAvailable,
      codexEnabled,
      agEnabled,
      hasNativeModels: nativeModels.length > 0,
    });
    const hasOtherHost = availableHosts.some((h) => !h.isCurrent);

    return {
      ok: true,
      parentSessionId: parentSessionId || null,
      workspace: {
        isRemote: Boolean(route.isRemote),
        hostId: route.hostId || host?.id || 'local',
        hostLabel: route.label || host?.name || 'Local',
        cwd: route.cwd || rawCwd || '',
      },
      targets,
      availableHosts,
      ...(hasOtherHost
        ? {
            crossHostHint:
              "To spawn a cross-host child conversation directly under this conversation's Tasks tree on another machine, pass workspace='<mount title or mountId>' or host='<hostName or hostId>' (plus optional cwd) to dsh_spawn_subagent with target='codex' or target='antigravity'.",
          }
        : {}),
    };
  }

  async _resolveTargetSpec(target, args, route) {
    const { extId, standard, defaultStandard } = await this._listStandardPresets();
    const host = route.host;

    if (target === 'codex') {
      if (!this.codex?.isEnabled?.()) {
        throw new Error('Codex 引擎未启用，请先在「设置 → 外部 Agent」中开启 Codex。');
      }
      if (!this.authManager?.isAuthorizedForRun?.(host, 'codex')) {
        throw new Error(`主机「${route.label}」尚未登录 Codex，请先在「设置 → 外部 Agent」完成登录。`);
      }
      const def = this.codex.getDefaultSelection();
      const sel = this.codex.resolveCodexModelSelection(
        (typeof args.model === 'string' && args.model.trim()) || def.model,
        (typeof args.reasoning_effort === 'string' && args.reasoning_effort.trim()) || def.reasoningEffort
      );
      return {
        agentPreset: extId,
        agentOptions: {
          provider: 'codex',
          model: sel.model,
          ...(sel.effort ? { reasoningEffort: sel.effort } : {}),
        },
      };
    }

    if (target === 'antigravity') {
      if (!this.antigravity?.isEnabled?.()) {
        throw new Error('Antigravity 引擎未启用，请先在「设置 → 外部 Agent」中开启 Antigravity。');
      }
      if (!this.authManager?.isAuthorizedForRun?.(host, 'antigravity')) {
        throw new Error(`主机「${route.label}」尚未登录 Antigravity，请先在「设置 → 外部 Agent」完成登录。`);
      }
      const def = this.antigravity.getDefaultSelection();
      const sel = this.antigravity.resolveAcpModelSelection(
        (typeof args.model === 'string' && args.model.trim()) || def.model,
        (typeof args.reasoning_effort === 'string' && args.reasoning_effort.trim()) || def.reasoningEffort
      );
      const resolvedModel = String(sel?.baseModel || sel?.baseModelId || sel?.compositeModelId || def.model || '').trim();
      if (!resolvedModel) {
        throw new Error('无法解析 Antigravity 目标模型，请检查模型名称后重试。');
      }
      return {
        agentPreset: extId,
        agentOptions: {
          provider: 'antigravity',
          model: resolvedModel,
          ...(sel?.thoughtLevel ? { reasoningEffort: sel.thoughtLevel } : {}),
        },
      };
    }

    // target === 'dsh' (DSH native standard preset, e.g. DeepSeek)
    const nativeModels = await this._listNativeDshModels();
    if (nativeModels.length === 0) {
      throw new Error('当前 DSH 中未发现可用的原生模型（如 DeepSeek），请先在 DSH「账号与余额 / 模型」中完成登录或配置。');
    }

    const reqModel = typeof args.model === 'string' ? args.model.trim().toLowerCase() : '';
    let picked = null;
    if (reqModel) {
      picked = nativeModels.find((m) => String(m.id || '').toLowerCase() === reqModel)
        || nativeModels.find((m) => String(m.id || '').toLowerCase().includes(reqModel))
        || nativeModels.find((m) => String(m.provider || '').toLowerCase().includes(reqModel));
    }
    if (!picked) {
      // Respect DSH agent-default-model if it's already a non-external model
      const defSel = this.ctx?.get?.('agentDefaultModel')?.currentSelection?.();
      if (defSel?.provider && !this._getExternalProviders().has(defSel.provider)) {
        picked = nativeModels.find((m) => m.provider === defSel.provider && m.id === defSel.model) || null;
      }
    }
    if (!picked) {
      picked = nativeModels.find((m) => /deepseek-chat/i.test(m.id))
        || nativeModels.find((m) => /deepseek/i.test(m.provider))
        || nativeModels[0];
    }

    const reqPreset = typeof args.preset === 'string' ? args.preset.trim() : '';
    let agentPreset = defaultStandard?.id || undefined;
    if (reqPreset) {
      const matched = standard.find((p) => p.id === reqPreset);
      if (matched) agentPreset = matched.id;
    }

    const effort = typeof args.reasoning_effort === 'string' && args.reasoning_effort.trim()
      ? args.reasoning_effort.trim()
      : undefined;

    return {
      agentPreset,
      agentOptions: {
        provider: picked.provider,
        model: picked.id,
        // Explicitly clear inherited external reasoningEffort unless requested
        reasoningEffort: effort,
      },
    };
  }

  async spawnSubagent(parentSessionId, args = {}) {
    const requestStartedAt = Date.now();
    if (!this.isEnabled()) {
      throw new Error('跨引擎子对话桥接已在「设置 → 外部 Agent」中关闭。');
    }
    const parent = parentSessionId ? this.ctx?.agents?.get?.(parentSessionId) : null;
    if (!parent) {
      throw new Error(`未找到活跃的父会话：${parentSessionId || '(空)'}`);
    }

    if (resolveAcpModeForAgent(this.ctx, parent).mode === 'plan') {
      throw new Error('当前会话处于 Plan / 只读模式，无法创建子对话。');
    }
    const subagentsSvc = this._getSubagentsService();
    if (!subagentsSvc || !subagentsSvc.getProvider?.('spawn')) {
      throw new Error('当前 DSH 实例未启用原生 subagents (spawn) 服务。');
    }
    const rawTarget = String(args.target || '').trim().toLowerCase();
    const target = rawTarget === 'deepseek' ? 'dsh' : rawTarget;
    if (target !== 'codex' && target !== 'dsh' && target !== 'antigravity') {
      throw new Error(`不支持的 target：${rawTarget}（仅支持 'codex'、'dsh' 或 'antigravity'）`);
    }

    const prompt = String(args.prompt || '').trim();
    if (!prompt) {
      throw new Error('缺少 prompt 参数');
    }

    const rawCwd = parent.session?.header?.cwd || '';
    const parentRoute = this.resolveRouteForSession(parentSessionId, rawCwd);
    if (!parentRoute.ok) {
      throw new Error(parentRoute.reason);
    }

    const route = this._resolveSpawnRoute(parentRoute, args);
    if (target === 'dsh' && route.isRemote && (args.host || args.hostId || args.workspace || args.mount)) {
      throw new Error(
        `DSH 原生引擎（DeepSeek）仅在 DSH 宿主本机运行，不支持跨 SSH 主机执行；要在远端主机「${route.label}」上运行子对话，请使用 target="codex" 或 target="antigravity"。`
      );
    }

    const { agentPreset, agentOptions } = await this._resolveTargetSpec(target, args, route);
    const hostBadge = route.isCrossHost ? (route.label || route.hostId) : '';
    const label = makeSubagentLabel(target, args.label, prompt, hostBadge);
    const cleanName = sanitizeSubagentName(args.name);
    const childId = crypto.randomUUID();
    const ac = new AbortController();

    const routeOverrideEntry = route.isOverride
      ? {
          hostId: route.hostId,
          mountId: route.mount?.id || null,
          cwd: route.cwd,
          label: route.label || route.hostId,
          mountTitle: route.mount?.title || '',
          isRemote: Boolean(route.isRemote),
        }
      : null;

    this.managedChildIds.add(childId);
    this.childLabels.set(childId, label);
    if (routeOverrideEntry) {
      this.sessionRouteOverrides.set(childId, routeOverrideEntry);
    }

    const shouldWait = args.wait === true;
    const delivery = shouldWait ? 'caller' : 'parent';
    const maxDepth = Math.max(1, Number(subagentsSvc.resolveMaxDepth?.() ?? 1));
    let activation;
    try {
      activation = await subagentsSvc.startActivation({
        provider: 'spawn',
        childId,
        label,
        ...(cleanName ? { name: cleanName } : {}),
        prompt: [{ type: 'text', text: prompt }],
        parent,
        ...(agentPreset ? { agentPreset } : {}),
        agentOptions,
        maxDepth,
        delivery,
        signal: ac.signal,
      });
    } catch (err) {
      this.managedChildIds.delete(childId);
      this.childLabels.delete(childId);
      this.sessionRouteOverrides.delete(childId);
      throw err;
    }

    const actualChildId = activation.childId || childId;
    if (actualChildId !== childId) {
      this.managedChildIds.add(actualChildId);
      this.childLabels.set(actualChildId, label);
      this.childLabels.delete(childId);
      if (routeOverrideEntry) {
        this.sessionRouteOverrides.set(actualChildId, routeOverrideEntry);
        this.sessionRouteOverrides.delete(childId);
      }
    }

    const record = {
      childId: actualChildId,
      parentSessionId: String(parent.id || parentSessionId),
      name: activation.name || cleanName || actualChildId,
      label,
      delivery,
      target,
      preset: agentPreset || '',
      provider: agentOptions.provider,
      model: agentOptions.model,
      reasoningEffort: agentOptions.reasoningEffort || '',
      hostId: route.hostId,
      hostLabel: route.label || route.hostId,
      cwd: route.cwd || '',
      isRemote: Boolean(route.isRemote),
      isCrossHost: Boolean(route.isCrossHost),
      mountTitle: route.mount?.title || '',
      status: 'running',
      stopReason: null,
      output: '',
      diagnostic: '',
      startedAt: new Date().toISOString(),
      startedAtMs: Date.now(),
      finishedAt: null,
      durationMs: 0,
      resultCollectedByCaller: false,
      timeoutWakeupArmed: false,
      activeWaiters: 0,
      activation,
      abortController: ac,
    };

    record.settledPromise = Promise.resolve(activation.result).then(
      (res) => {
        record.stopReason = res?.stopReason || 'completed';
        record.status = record.stopReason === 'completed' ? 'completed' : record.stopReason;
        record.output = extractTextFromContentBlocks(res?.output);
        record.diagnostic =
          res?.diagnostic ||
          res?.error?.message ||
          (record.stopReason === 'error' ? (res?.message || '子对话执行失败（底层未返回详细诊断）') : '');
        record.finishedAt = new Date().toISOString();
        record.durationMs = Date.now() - record.startedAtMs;
        return record;
      },
      (err) => {
        record.stopReason = 'error';
        record.status = 'error';
        record.diagnostic = err?.message || String(err);
        record.finishedAt = new Date().toISOString();
        record.durationMs = Date.now() - record.startedAtMs;
        return record;
      }
    );

    this.activations.set(record.childId, record);

    const routeSummary = {
      hostId: record.hostId,
      hostLabel: record.hostLabel,
      cwd: record.cwd,
      isRemote: record.isRemote,
      isCrossHost: record.isCrossHost,
    };
    if (!shouldWait) {
      return {
        ok: true,
        status: 'running',
        delivery: 'parent',
        autoNotify: true,
        childId: record.childId,
        name: record.name,
        label: record.label,
        target: record.target,
        provider: record.provider,
        model: record.model,
        ...routeSummary,
        message:
          'Started child conversation in DSH Tasks & Subagent directory. When it finishes, DSH will automatically deliver the result and wake this conversation. Do NOT poll with dsh_wait_subagent; continue other work or end your turn now to wait for completion.',
      };
    }

    const timeoutSec = Number(args.timeout_seconds);
    const timeoutMs = Number.isFinite(timeoutSec) && timeoutSec > 0
      ? Math.min(MAX_WAIT_TIMEOUT_MS, Math.max(50, Math.round(timeoutSec * 1000)))
      : DEFAULT_WAIT_TIMEOUT_MS;
    const remainingMs = Math.max(0, requestStartedAt + timeoutMs - Date.now());

    let waitTimer = null;
    const settled = remainingMs <= 0
      ? { timedOut: true, rec: record }
      : await Promise.race([
          record.settledPromise.then((r) => ({ timedOut: false, rec: r })),
          new Promise((resolve) => {
            waitTimer = setTimeout(() => resolve({ timedOut: true, rec: record }), remainingMs);
            waitTimer.unref?.();
          }),
        ]);
    if (waitTimer) clearTimeout(waitTimer);

    if (settled.timedOut) {
      this._armTimeoutWakeup(record);
      return {
        ok: true,
        status: 'running',
        stillRunning: true,
        timedOutWaiting: true,
        delivery: record.delivery,
        autoNotify: true,
        childId: record.childId,
        name: record.name,
        label: record.label,
        target: record.target,
        provider: record.provider,
        model: record.model,
        ...routeSummary,
        message: `Sync wait window (${Math.round(timeoutMs / 1000)}s) elapsed while the child is still running in the background. DSH will automatically deliver its result and wake this conversation once it finishes; do NOT poll with dsh_wait_subagent—continue other work or end your turn.`,
      };
    }

    record.resultCollectedByCaller = true;
    return {
      ok: record.stopReason === 'completed',
      status: record.status,
      stopReason: record.stopReason,
      delivery: record.delivery,
      childId: record.childId,
      name: record.name,
      label: record.label,
      target: record.target,
      provider: record.provider,
      model: record.model,
      ...routeSummary,
      durationMs: record.durationMs,
      output: record.output || '（子对话未返回文本输出）',
      ...(record.diagnostic ? { diagnostic: record.diagnostic } : {}),
    };
  }

  /**
   * Fallback automatic wakeup for `wait=true` (`delivery: 'caller'`) children
   * whose sync wait window timed out: delivers one `subagent-settled` notice to
   * the parent once settled unless the caller already collected the result via
   * `dsh_wait_subagent`. Never fires for `delivery: 'parent'` (owned by DSH) or
   * `/btw` children.
   */
  _armTimeoutWakeup(record) {
    if (!record || record.timeoutWakeupArmed || record.delivery === 'parent') return;
    if (this.isBtwChild(record.childId)) return;
    record.timeoutWakeupArmed = true;
    void record.settledPromise.then((rec) => {
      if (this._disposed || rec.resultCollectedByCaller || (rec.activeWaiters || 0) > 0 || this.isBtwChild(rec.childId)) return;
      const parent = this.ctx?.agents?.get?.(rec.parentSessionId);
      if (!parent) return;
      const stopReason = rec.stopReason || (rec.status === 'completed' ? 'completed' : 'error');
      const statusText = stopReason === 'completed' ? 'completed' : (stopReason || rec.status || 'finished');
      const body = rec.output
        || (rec.diagnostic ? `Error: ${rec.diagnostic}` : '(Subagent finished with no text output)');
      const text = `Subagent "${rec.name || rec.label || rec.childId}" (${rec.label || rec.target}) ${statusText}:\n\n${body}`;
      const summary = `${rec.name || rec.label || rec.childId}: ${String(rec.output || rec.diagnostic || statusText).replace(/\s+/g, ' ').trim()}`.slice(0, 160);
      const msg = {
        id: crypto.randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: {
          kind: 'subagent-settled',
          form: 'notice',
          stopReason,
          summary,
          senderSessionId: rec.childId,
        },
      };
      try {
        if (parent.status === 'idle' && typeof parent.followup === 'function') {
          parent.followup(msg);
        } else if (typeof parent.steer === 'function') {
          parent.steer(msg);
        } else if (typeof parent.followup === 'function') {
          parent.followup(msg);
        }
      } catch (err) {
        this.logger?.warn?.(`[dsh-agent-bridge] timeout fallback wakeup failed for ${rec.childId}:`, err);
      }
    });
  }

  async waitSubagents(parentSessionId, args = {}) {
    const ids = Array.isArray(args.child_ids)
      ? args.child_ids.map((x) => String(x || '').trim()).filter(Boolean)
      : (typeof args.child_id === 'string' && args.child_id.trim() ? [args.child_id.trim()] : []);

    if (ids.length === 0) {
      throw new Error('请提供至少一个 child_ids');
    }

    const pid = String(parentSessionId || '').trim();
    if (!pid) {
      throw new Error('缺少父会话标识，无法等待子对话');
    }

    const timeoutSec = Number(args.timeout_seconds);
    const timeoutMs = Number.isFinite(timeoutSec) && timeoutSec > 0
      ? Math.min(MAX_WAIT_TIMEOUT_MS, Math.max(50, Math.round(timeoutSec * 1000)))
      : DEFAULT_WAIT_TIMEOUT_MS;

    const entries = ids.map((cid) => {
      const rec = this.activations.get(cid);
      return rec && rec.parentSessionId === pid ? { cid, rec } : { cid, rec: null };
    });

    // Wait concurrently across all still-running children under one shared deadline
    // so a slow first child never blocks collecting faster concurrent siblings.
    const runningRecords = entries
      .map((e) => e.rec)
      .filter((rec) => rec && rec.status === 'running');
    for (const rec of runningRecords) {
      rec.activeWaiters = (rec.activeWaiters || 0) + 1;
    }
    try {
      if (runningRecords.length > 0 && timeoutMs > 0) {
        let timer = null;
        await Promise.race([
          Promise.allSettled(runningRecords.map((rec) => rec.settledPromise)),
          new Promise((resolve) => {
            timer = setTimeout(resolve, timeoutMs);
            timer.unref?.();
          }),
        ]);
        if (timer) clearTimeout(timer);
      }
      for (const { rec } of entries) {
        if (rec && rec.status !== 'running') {
          rec.resultCollectedByCaller = true;
        }
      }
    } finally {
      for (const rec of runningRecords) {
        rec.activeWaiters = Math.max(0, (rec.activeWaiters || 1) - 1);
      }
    }

    const results = [];
    for (const { cid, rec } of entries) {
      if (!rec) {
        results.push({ childId: cid, ok: false, error: '未找到属于当前会话的子对话' });
        continue;
      }
      if (rec.status !== 'running') {
        rec.resultCollectedByCaller = true;
      } else if (rec.delivery !== 'parent') {
        this._armTimeoutWakeup(rec);
      }
      results.push({
        childId: rec.childId,
        name: rec.name,
        label: rec.label,
        delivery: rec.delivery || 'caller',
        target: rec.target,
        provider: rec.provider,
        model: rec.model,
        hostId: rec.hostId || '',
        hostLabel: rec.hostLabel || '',
        cwd: rec.cwd || '',
        isRemote: Boolean(rec.isRemote),
        isCrossHost: Boolean(rec.isCrossHost),
        status: rec.status,
        stopReason: rec.stopReason,
        durationMs: rec.durationMs,
        output: rec.output || '',
        ...(rec.diagnostic ? { diagnostic: rec.diagnostic } : {}),
      });
    }

    const stillRunning = results.some((r) => r.status === 'running');
    return {
      ok: true,
      stillRunning,
      ...(stillRunning
        ? {
            autoNotify: true,
            message: `Wait window (≤${Math.round(timeoutMs / 1000)}s) ended with child conversation(s) still running in the background. DSH will automatically wake this conversation when they finish; do NOT poll dsh_wait_subagent in a loop—end your turn if no other work remains.`,
          }
        : {}),
      results,
    };
  }

  async sendSubagentMessage(parentSessionId, args = {}) {
    const parent = parentSessionId ? this.ctx?.agents?.get?.(parentSessionId) : null;
    if (!parent) {
      throw new Error(`未找到活跃的父会话：${parentSessionId || '(空)'}`);
    }
    if (resolveAcpModeForAgent(this.ctx, parent).mode === 'plan') {
      throw new Error('当前会话处于 Plan / 只读模式，无法向子对话发送消息。');
    }
    const subagentsSvc = this._getSubagentsService();
    if (!subagentsSvc || typeof subagentsSvc.sendMessage !== 'function') {
      throw new Error('当前 DSH 实例不支持向子对话发送消息。');
    }
    const childId = String(args.child_id || '').trim();
    const message = String(args.message || '').trim();
    if (!childId || !message) {
      throw new Error('缺少 child_id 或 message 参数');
    }
    const rec = this.activations.get(childId);
    if (rec) {
      if (rec.parentSessionId !== String(parentSessionId)) {
        throw new Error('目标子对话不属于当前父会话');
      }
    } else {
      const childAgent = this.ctx?.agents?.get?.(childId);
      const childParent = String(childAgent?.session?.header?.parentSession || '');
      if (!childParent || childParent !== String(parentSessionId)) {
        throw new Error('未找到属于当前父会话的目标子对话');
      }
    }

    const isBtw = this.isBtwChild(childId);
    if (rec && !isBtw && rec.status === 'running' && rec.delivery !== 'parent') {
      this._armTimeoutWakeup(rec);
    }

    const ac = new AbortController();
    const messageId = await subagentsSvc.sendMessage(
      parent,
      childId,
      [{ type: 'text', text: message }],
      { signal: ac.signal }
    );
    const autoNotify = !isBtw;
    return {
      ok: true,
      childId,
      messageId: messageId || null,
      autoNotify,
      message: autoNotify
        ? 'Follow-up message delivered to the child conversation in the background. DSH will automatically notify this conversation when the child finishes; do not poll with dsh_wait_subagent.'
        : 'Follow-up message delivered to the side-question (/btw) child conversation; its result is not auto-delivered to the main conversation.',
    };
  }

  listSubagents(parentSessionId) {
    const pid = String(parentSessionId || '').trim();
    if (!pid) {
      return { ok: false, error: '缺少父会话标识' };
    }
    const items = [];
    for (const rec of this.activations.values()) {
      if (rec.parentSessionId !== pid) continue;
      items.push({
        childId: rec.childId,
        name: rec.name,
        label: rec.label,
        kind: rec.kind || 'subagent',
        target: rec.target,
        provider: rec.provider,
        model: rec.model,
        hostId: rec.hostId || '',
        hostLabel: rec.hostLabel || '',
        cwd: rec.cwd || '',
        isRemote: Boolean(rec.isRemote),
        isCrossHost: Boolean(rec.isCrossHost),
        status: rec.status,
        stopReason: rec.stopReason,
        startedAt: rec.startedAt,
        finishedAt: rec.finishedAt,
        durationMs: rec.durationMs,
        outputPreview: rec.output ? rec.output.slice(0, 240) : '',
        ...(rec.diagnostic ? { diagnostic: rec.diagnostic } : {}),
      });
    }
    return { ok: true, count: items.length, subagents: items };
  }

  /**
   * Spawn a fresh read-only native DSH `[BTW]` child session under `parentSessionId`.
   * Returns immediately once the activation starts so the main chat is never blocked
   * while the `[BTW]` node streams live in DSH's right sidebar `subagentchat` tab and
   * appears in `dsh-better-sidebar`'s `任务管理` tree graph.
   */
  async spawnBtwNode(parentSessionId, {
    question = '',
    target = '',
    explicitTarget = false,
    model = '',
    reasoningEffort = '',
    host = '',
    workspace = '',
    cwd = '',
  } = {}) {
    if (!this.canSpawnNativeBtw()) {
      throw new Error('当前 DSH 实例未启用原生 subagents (spawn) 服务。');
    }
    const cleanQuestion = String(question || '').trim();
    if (!cleanQuestion) {
      throw new Error('请输入要旁路提问的内容');
    }
    const parent = parentSessionId ? this.ctx?.agents?.get?.(parentSessionId) : null;
    if (!parent) {
      throw new Error(`未找到活跃的父会话：${parentSessionId || '(空)'}`);
    }

    const rawCwd = parent.session?.header?.cwd || '';
    const parentRoute = this.resolveRouteForSession(parentSessionId, rawCwd);
    if (!parentRoute.ok) {
      throw new Error(parentRoute.reason);
    }
    const route = this._resolveSpawnRoute(parentRoute, { host, workspace, cwd });

    // Resolve target engine + model/effort:
    //   1. Explicit `@codex` / `@deepseek` / `@gemini`
    //   2. Saved BTW config preference (only when user didn't pick an explicit target)
    //   3. Follow parent conversation's active engine/model/effort
    //   4. First enabled+authed external engine, or DSH native
    const savedBtw = typeof this.store?.getBtwConfig === 'function' ? this.store.getBtwConfig() : null;
    const curModel = parent.model?.current?.() || null;
    let resolvedTarget = String(target || '').trim().toLowerCase();
    if (resolvedTarget === 'deepseek') resolvedTarget = 'dsh';
    let resolvedModel = String(model || '').trim();
    let resolvedEffort = String(reasoningEffort || '').trim();

    if (!resolvedTarget) {
      if (savedBtw?.provider === 'codex' || savedBtw?.provider === 'antigravity') {
        resolvedTarget = savedBtw.provider;
        if (!resolvedModel && savedBtw.model) resolvedModel = savedBtw.model;
        if (!resolvedEffort && savedBtw.effort) resolvedEffort = savedBtw.effort;
      } else if (curModel?.provider === 'codex' || curModel?.provider === 'antigravity') {
        resolvedTarget = curModel.provider;
        if (!resolvedModel && savedBtw?.model && !savedBtw?.provider) {
          resolvedModel = savedBtw.model;
        } else if (!resolvedModel && curModel.model) {
          resolvedModel = curModel.model;
        }
        if (!resolvedEffort && savedBtw?.effort && !savedBtw?.provider) {
          resolvedEffort = savedBtw.effort;
        } else if (!resolvedEffort && curModel.reasoningEffort) {
          resolvedEffort = curModel.reasoningEffort;
        }
      } else {
        const parentLink = this.store?.getLink?.(String(parent.id || parentSessionId));
        if (parentLink?.engine === 'codex' && this.codex?.isEnabled?.()) {
          resolvedTarget = 'codex';
        } else if (parentLink?.engine === 'antigravity' && this.antigravity?.isEnabled?.()) {
          resolvedTarget = 'antigravity';
        } else if (this.antigravity?.isEnabled?.() && this.authManager?.isAuthorizedForRun?.(route.host, 'antigravity')) {
          resolvedTarget = 'antigravity';
        } else if (this.codex?.isEnabled?.() && this.authManager?.isAuthorizedForRun?.(route.host, 'codex')) {
          resolvedTarget = 'codex';
        } else {
          resolvedTarget = 'dsh';
        }
      }
    }

    if (resolvedTarget === 'dsh' && route.isRemote && (host || workspace)) {
      throw new Error(
        `DSH 原生引擎（DeepSeek）不支持跨 SSH 主机执行；要在远端主机「${route.label}」上旁路提问，请改用 /btw @codex @${route.label} 或 /btw @gemini @${route.label}。`
      );
    }

    const { agentPreset, agentOptions } = await this._resolveTargetSpec(
      resolvedTarget,
      { model: resolvedModel, reasoning_effort: resolvedEffort },
      route
    );

    const parentSnap = buildParentContextSnapshot(parent, { maxChars: 14000, startIndex: 0 });
    const hostBadge = route.isCrossHost ? (route.label || route.hostId) : '';
    const label = makeBtwLabel({
      target: resolvedTarget,
      explicitTarget: Boolean(explicitTarget),
      question: cleanQuestion,
      hostBadge,
    });
    const childId = crypto.randomUUID();
    const ac = new AbortController();
    const subagentsSvc = this._getSubagentsService();
    const maxDepth = Math.max(1, Number(subagentsSvc.resolveMaxDepth?.() ?? 1));

    const routeOverrideEntry = route.isOverride
      ? {
          hostId: route.hostId,
          mountId: route.mount?.id || null,
          cwd: route.cwd,
          label: route.label || route.hostId,
          mountTitle: route.mount?.title || '',
          isRemote: Boolean(route.isRemote),
        }
      : null;

    const btwMeta = {
      childId,
      parentSessionId: String(parent.id || parentSessionId),
      target: resolvedTarget,
      provider: agentOptions.provider,
      model: agentOptions.model,
      reasoningEffort: agentOptions.reasoningEffort || '',
      hostId: route.hostId,
      hostLabel: route.label || route.hostId,
      cwd: route.cwd || '',
      isRemote: Boolean(route.isRemote),
      isCrossHost: Boolean(route.isCrossHost),
      label,
      question: cleanQuestion,
      readOnly: true,
      parentContextText: parentSnap.text,
      syncedParentMsgCount: parentSnap.totalTurns,
      injectedContext: false,
      forkedFromParentThread: false,
      createdAt: new Date().toISOString(),
      createdAtMs: Date.now(),
    };

    this.managedChildIds.add(childId);
    this.childLabels.set(childId, label);
    this.btwNodes.set(childId, btwMeta);
    if (routeOverrideEntry) {
      this.sessionRouteOverrides.set(childId, routeOverrideEntry);
    }
    this.installParentBtwSettlementGuard(parent);

    let activation;
    try {
      activation = await subagentsSvc.startActivation({
        provider: 'spawn',
        childId,
        label,
        prompt: [{ type: 'text', text: cleanQuestion }],
        parent,
        ...(agentPreset ? { agentPreset } : {}),
        agentOptions,
        maxDepth,
        delivery: 'caller',
        signal: ac.signal,
      });
    } catch (err) {
      this.managedChildIds.delete(childId);
      this.childLabels.delete(childId);
      this.btwNodes.delete(childId);
      this.sessionRouteOverrides.delete(childId);
      throw err;
    }

    const actualChildId = activation.childId || childId;
    if (actualChildId !== childId) {
      this.managedChildIds.add(actualChildId);
      this.childLabels.set(actualChildId, label);
      this.childLabels.delete(childId);
      btwMeta.childId = actualChildId;
      this.btwNodes.set(actualChildId, btwMeta);
      this.btwNodes.delete(childId);
      if (routeOverrideEntry) {
        this.sessionRouteOverrides.set(actualChildId, routeOverrideEntry);
        this.sessionRouteOverrides.delete(childId);
      }
    }

    const record = {
      childId: actualChildId,
      parentSessionId: String(parent.id || parentSessionId),
      name: activation.name || actualChildId,
      label,
      kind: 'btw',
      question: cleanQuestion,
      target: resolvedTarget,
      preset: agentPreset || '',
      provider: agentOptions.provider,
      model: agentOptions.model,
      reasoningEffort: agentOptions.reasoningEffort || '',
      hostId: route.hostId,
      hostLabel: route.label || route.hostId,
      cwd: route.cwd || '',
      isRemote: Boolean(route.isRemote),
      isCrossHost: Boolean(route.isCrossHost),
      mountTitle: route.mount?.title || '',
      status: 'running',
      stopReason: null,
      output: '',
      diagnostic: '',
      startedAt: btwMeta.createdAt,
      startedAtMs: btwMeta.createdAtMs,
      finishedAt: null,
      durationMs: 0,
      activation,
      abortController: ac,
    };

    record.settledPromise = Promise.resolve(activation.result).then(
      (res) => {
        record.stopReason = res?.stopReason || 'completed';
        record.status = record.stopReason === 'completed' ? 'completed' : record.stopReason;
        const out = extractTextFromContentBlocks(res?.output);
        if (out) record.output = out;
        record.diagnostic = res?.diagnostic || '';
        record.finishedAt = new Date().toISOString();
        record.durationMs = Date.now() - record.startedAtMs;
        return record;
      },
      (err) => {
        record.stopReason = 'error';
        record.status = 'error';
        record.diagnostic = err?.message || String(err);
        record.finishedAt = new Date().toISOString();
        record.durationMs = Date.now() - record.startedAtMs;
        return record;
      }
    );

    this.activations.set(actualChildId, record);

    return {
      ok: true,
      childId: actualChildId,
      parentSessionId: record.parentSessionId,
      label: record.label,
      target: record.target,
      provider: record.provider,
      model: record.model,
      reasoningEffort: record.reasoningEffort,
      hostId: record.hostId,
      hostLabel: record.hostLabel,
      cwd: record.cwd,
      isRemote: record.isRemote,
      isCrossHost: record.isCrossHost,
      mode: 'continuable',
      record,
    };
  }

  async _readChildSessionTurns(childId) {
    const cid = String(childId || '');
    if (!cid) return { turns: [], header: null, running: false };

    const liveAgent = this.ctx?.agents?.get?.(cid);
    if (liveAgent) {
      const turns = extractSessionTurns(liveAgent);
      const running = liveAgent.status === 'running' || Boolean(liveAgent.running);
      return { turns, header: liveAgent.session?.header || null, running };
    }

    const persistence = this._getCtxService('sessionPersistence');
    if (persistence) {
      try {
        if (typeof persistence.inspect === 'function') {
          const inspected = await persistence.inspect(cid);
          if (inspected) {
            return {
              turns: extractSessionTurns(null, inspected.events),
              header: inspected.header || null,
              running: false,
            };
          }
        } else if (typeof persistence.read === 'function') {
          const inspected = await persistence.read(cid);
          if (inspected) {
            return {
              turns: extractSessionTurns(null, inspected.events),
              header: inspected.header || null,
              running: false,
            };
          }
        }
      } catch {}
    }

    const rec = this.activations.get(cid);
    return {
      turns: [],
      header: null,
      running: rec?.status === 'running',
    };
  }

  async getBtwNodeInfo(childId) {
    const cid = String(childId || '').trim();
    if (!cid) return { ok: true, isBtw: false, childId: '' };

    const meta = this.getBtwChildMeta(cid);
    const rec = this.activations.get(cid) || null;
    const { turns, header, running } = await this._readChildSessionTurns(cid);

    const rawTitle = String(meta?.label || rec?.label || header?.title || '').trim();
    const isBtw = Boolean(meta || rec?.kind === 'btw' || (header?.origin === 'subagent' && /^\[BTW\b/i.test(rawTitle)));
    const parentSessionId = String(meta?.parentSessionId || rec?.parentSessionId || header?.parentSession || '');
    const hasAssistantTurn = turns.some((t) => t.role === 'assistant') || Boolean(rec?.output);

    return {
      ok: true,
      isBtw,
      childId: cid,
      parentSessionId,
      label: rawTitle || '[BTW]',
      target: meta?.target || rec?.target || '',
      provider: meta?.provider || rec?.provider || '',
      model: meta?.model || rec?.model || '',
      running: Boolean(running || rec?.status === 'running'),
      hasAnswer: hasAssistantTurn,
      turnsCount: turns.length,
    };
  }

  getLatestBtwNodeForParent(parentSessionId) {
    const pid = String(parentSessionId || '').trim();
    if (!pid) return null;
    let best = null;
    for (const rec of this.activations.values()) {
      if (rec.parentSessionId !== pid || rec.kind !== 'btw') continue;
      if (!best || (rec.startedAtMs || 0) >= (best.startedAtMs || 0)) {
        best = rec;
      }
    }
    if (best) return best;
    for (const meta of this.btwNodes.values()) {
      if (meta.parentSessionId !== pid) continue;
      if (!best || (meta.createdAtMs || 0) >= (best.createdAtMs || 0)) {
        best = meta;
      }
    }
    return best;
  }

  async extractBtwNodeSummary(childId, { mode = 'latest', note = '' } = {}) {
    const cid = String(childId || '').trim();
    if (!cid) throw new Error('缺少 childId');

    const meta = this.getBtwChildMeta(cid);
    const rec = this.activations.get(cid) || null;
    const { turns, header, running } = await this._readChildSessionTurns(cid);

    const parentSessionId = String(meta?.parentSessionId || rec?.parentSessionId || header?.parentSession || '');
    const label = String(meta?.label || rec?.label || header?.title || '[BTW] 旁路对话').trim();
    const text = formatBtwBackMessage({
      label,
      turns,
      fallbackQuestion: meta?.question || rec?.question || '',
      fallbackAnswer: rec?.output || '',
      note,
      mode: mode === 'full' ? 'full' : 'latest',
    });

    const hasAssistant = turns.some((t) => t.role === 'assistant') || Boolean(rec?.output);
    return {
      ok: true,
      childId: cid,
      parentSessionId,
      label,
      target: meta?.target || rec?.target || '',
      provider: meta?.provider || rec?.provider || '',
      model: meta?.model || rec?.model || '',
      running: Boolean(running || rec?.status === 'running'),
      hasAnswer: hasAssistant,
      turnsCount: turns.length,
      text,
    };
  }

  async sendBtwNodeToParent({ childId, parentSessionId = '', mode = 'latest', note = '' } = {}) {
    const summary = await this.extractBtwNodeSummary(childId, { mode, note });
    const pid = String(parentSessionId || summary.parentSessionId || '').trim();
    if (!pid) {
      throw new Error('无法定位原主对话（parentSessionId 缺失）');
    }

    let parentAgent = this.ctx?.agents?.get?.(pid) || null;
    if (!parentAgent) {
      const controller = this._getCtxService('sessionController');
      if (typeof controller?.resolveAgent === 'function') {
        try {
          const resolved = await controller.resolveAgent(pid);
          if (resolved?.agent) parentAgent = resolved.agent;
        } catch {}
      }
    }
    if (!parentAgent) {
      throw new Error('原主对话当前未加载，请先切回原对话再发送。');
    }

    const msg = createBridgeUserMessage(summary.text);
    if (typeof parentAgent.followup === 'function') {
      parentAgent.followup(msg);
    } else if (typeof parentAgent.steer === 'function') {
      parentAgent.steer(msg);
    } else {
      throw new Error('原主对话不支持接收回传消息');
    }

    return {
      ok: true,
      childId: summary.childId,
      parentSessionId: pid,
      label: summary.label,
      messageId: msg.id,
      text: summary.text,
      preview: summary.text.slice(0, 140),
    };
  }

  cleanupParent(parentSessionId) {
    const pid = String(parentSessionId || '');
    if (!pid) return;
    const restore = this.guardedParentRestorers.get(pid);
    if (restore) {
      try { restore(); } catch {}
      this.guardedParentRestorers.delete(pid);
    }
    for (const [k, v] of [...this.lastRegisteredParentByHostEngine.entries()]) {
      if (v === pid) this.lastRegisteredParentByHostEngine.delete(k);
    }
    for (const [cid, rec] of [...this.activations.entries()]) {
      if (rec.parentSessionId === pid && rec.status !== 'running') {
        this.activations.delete(cid);
      }
    }
    for (const [cid, meta] of [...this.btwNodes.entries()]) {
      if (meta.parentSessionId === pid) {
        const rec = this.activations.get(cid);
        if (!rec || rec.status !== 'running') {
          this.btwNodes.delete(cid);
        }
      }
    }
  }

  async dispose() {
    this._disposed = true;
    try { this.automation?.dispose?.(); } catch {}
    for (const restore of [...this.guardedParentRestorers.values()]) {
      try { restore(); } catch {}
    }
    this.guardedParentRestorers.clear();
    this.lastRegisteredParentByHostEngine.clear();
    for (const rec of this.activations.values()) {
      try { rec.abortController?.abort(); } catch {}
    }
    this.activations.clear();
    this.btwNodes.clear();
    this.promotedSessions.clear();
    this.managedChildIds.clear();
    this.childLabels.clear();
    this.sessionRouteOverrides.clear();
    this.remotePorts.clear();
    this._removeLocalRuntimeFile();
    const srv = this.server;
    this.server = null;
    this.port = 0;
    this.listenPromise = null;
    if (srv) {
      await new Promise((resolve) => {
        try {
          srv.close(() => resolve());
          srv.closeAllConnections?.();
        } catch {
          resolve();
        }
      });
    }
  }
}
