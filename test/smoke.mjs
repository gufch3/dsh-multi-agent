import assert from 'node:assert/strict';
import childProcess, { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BridgeStore,
  DEFAULT_REMOTE_AUTH_BASE,
  deriveClientId,
  resolveDshHome,
  resolveDataDir,
  sanitizeEnvMap,
  validateLocalCacheRoot,
} from '../src/store.js';
import {
  HostRunner,
  MAX_PREVIEW_BYTES,
  decodeFilePreview,
  runCommandCapture,
  WINDOWS_DRIVES_VIRTUAL_ROOT,
  buildLocalCrumbs,
  shellQuote,
  posixPathExpr,
  resolveLocalCli,
  resolveLocalNodeBinary,
  isElectronExecutable,
  resolveLocalCommandForSpawn,
  resolveWindowsNativeCodexBinary,
  buildAcpSpawnSpec,
  buildSshBaseArgs,
  buildCodexSpawnSpec,
  buildRemoteAuthMigrationScript,
  isSafeRemovableRemoteAuthDir,
} from '../src/host-runner.js';
import { MCP_TOOLS } from '../src/mcp-tools.js';
import {
  NativeAutomationBridge,
  buildScheduleTimingPayload,
} from '../src/native-automation-bridge.js';
import {
  prepareMainChatAttachments,
  extractLatestUserTurnBlocks,
  sanitizeAttachmentFilename,
  buildRemoteAttachmentSyncScript,
} from '../src/attachments-bridge.js';
import {
  AuthManager,
  isSafeRemovableLocalAuthDir,
  migrateLocalAuthDirectory,
  extractOAuthUrl,
  extractAccountEmail,
  extractCodexRedirectUri,
  buildCodexCallbackReplayUrl,
  buildRemoteLoopbackReplayArgs,
} from '../src/auth-manager.js';
import { MountManager } from '../src/mount-manager.js';
import {
  QuotaManager,
  normalizeCodexRateLimits,
  mergeCodexRateLimitUpdate,
  normalizeAntigravityQuota,
  parseAntigravityTokenFile,
  resolveHostProxyConfig,
  shouldBypassProxy,
  httpsPostJson,
} from '../src/quota-manager.js';
import {
  parseDshCliArgs,
  detectHostRestartCapability,
  validateRestartRequest,
  isSameOriginOrTrustedProxy,
  buildRespawnInvocation,
  buildRestartHelperSource,
} from '../src/host-restart.js';
import { parseSshConfigText, listSshConfigHosts } from '../src/ssh-config.js';
import { CommandsBridge } from '../src/commands-bridge.js';
import { CLIENT_MODULE_FILES, runBuildClient } from '../scripts/build-client.mjs';
import {
  SubagentBridge,
  LOCAL_MCP_BRIDGE_SCRIPT,
  sanitizeSubagentName,
  parseBtwCommandInput,
  makeBtwLabel,
  formatBtwBackMessage,
  REMOTE_PYTHON_MCP_BRIDGE_SOURCE,
} from '../src/subagent-bridge.js';
import {
  isFullAccessPermission,
  isAutoApprovePermission,
  isFailClosedNoPrompt,
  mapToAcpMode,
  mapToCodexPolicy,
  readSessionPermissions,
  resolveAcpModeForAgent,
} from '../src/permission-bridge.js';
import {
  EXTERNAL_TOOL_EVENT_TYPE,
  MAX_DIFF_FILES,
  MAX_DIFF_FIELD_CHARS,
  MAX_DIFF_TOTAL_CHARS,
  buildAcpToolEvent,
  buildCodexToolEvent,
  createTurnToolTracker,
} from '../src/tool-trajectory.js';
import { AcpProcessClient, DEFAULT_ANTIGRAVITY_MODELS } from '../src/drivers/acp-client.js';
import { CodexAppServerClient, DEFAULT_CODEX_MODELS } from '../src/drivers/codex-client.js';
import {
  AntigravityDriver,
  buildGroupedCatalog,
  classifyAntigravityError,
  inferAntigravityContextWindow,
  normalizeAntigravityTurnUsage,
  createContextWindowReporter,
  uncachedPromptTokens,
  formatToolTrajectoryEntry,
  extractCommittedUserTurnHashes,
  extractPriorUserTurnHashes,
  isConversationRewound,
  extractLatestUserPrompt,
  extractPurposeTitle,
  extractTrustedDshMcpAction,
  normalizeMcpToolArgs,
  neutralizeSlashCommandsForBtw,
  isReadOnlyBtwToolCall,
  extractAcpAskQuestions,
  mapAcpQuestionsToDsh,
  formatDshAnswersForAcp,
  formatQuestionsAsMarkdownFallback,
} from '../src/drivers/antigravity.js';
import {
  CodexDriver,
  normalizeCodexCatalog,
  inferCodexContextWindow,
  extractCodexContextWindow,
  normalizeCodexTokenUsage,
  buildCodexSandboxPolicy,
  formatCodexItemTrajectory,
} from '../src/drivers/codex.js';
import { apply as applyPlugin, createApply } from '../src/index.js';
import { PLUGIN_VERSION } from '../src/version.js';
import { createFileLinkStreamFilter, parseFileLinkUrl } from '../src/file-links.js';
import filePaths from '../src/client/modules/file-paths.cjs';
import http from 'node:http';
import { mock } from 'node:test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const exampleUsers = new Set(['user', 'alice', 'bob', 'ubuntu', 'dev', 'yourname', 'example', 'runner', 'test']);
const exampleEmailDomains = new Set(['example.com', 'example.org', 'example.net', 'users.noreply.github.com', 'localhost']);
const personalHomePath = /(?:\b[a-z]:[\\/]+users[\\/]+|\/(?:users|home)\/)([\p{L}\p{N}_.-]+(?: +[\p{L}\p{N}_.-]+(?=[\\/]))?)/giu;
const emailAddress = /[a-z0-9.!#$%&'*+\x2f=?^_`{|}~%-]+@((?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*|localhost)(?![a-z0-9-]|\.[a-z0-9])/gi;

function findPrivacyIssue(content, privatePatterns) {
  if (/\b(?:tail[0-9a-f]{4,}|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?!example\b)[a-z0-9-]+)\.ts\.net\b/i.test(content)) {
    return 'private Tailscale domain';
  }
  for (const [, user] of content.matchAll(personalHomePath)) {
    if (!exampleUsers.has(user.toLowerCase())) return 'non-example home directory';
  }
  for (const [, domain] of content.matchAll(emailAddress)) {
    if (!exampleEmailDomains.has(domain.toLowerCase())) return 'non-example email domain';
  }
  const index = privatePatterns.findIndex((pattern) => pattern.test(content));
  return index === -1 ? null : `local pattern #${index + 1}`;
}

function checkRepositoryPrivacy() {
  const privatePatterns = (process.env.DSH_BRIDGE_FORBIDDEN_PATTERNS || '')
    .split(',')
    .map((pattern) => pattern.trim())
    .filter(Boolean)
    .map((pattern, index) => {
      try {
        return new RegExp(pattern, 'i');
      } catch {
        throw new Error(`Invalid DSH_BRIDGE_FORBIDDEN_PATTERNS entry #${index + 1}`);
      }
    });
  const files = execFileSync('git', ['ls-files', '-z', '--deduplicate', '--cached', '--others', '--exclude-standard'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).split('\0').filter(Boolean);

  for (const [index, file] of files.entries()) {
    if (file.split('/').some((part) => part === '.git' || part === 'node_modules')) continue;
    const fullPath = path.join(REPO_ROOT, file);
    const stat = fs.lstatSync(fullPath, { throwIfNoEntry: false });
    if (!stat) continue; // A tracked file may have been removed from the working tree.
    const pathIssue = findPrivacyIssue(file, privatePatterns);
    if (pathIssue) {
      throw new Error(`Repository privacy check failed (${pathIssue}) in the path of entry #${index + 1}`);
    }
    if (/\.(?:png|jpe?g|webp|gif|ico)$/i.test(file)) continue;
    const content = stat.isSymbolicLink() ? fs.readlinkSync(fullPath) : fs.readFileSync(fullPath, 'utf8');
    const contentIssue = findPrivacyIssue(content, privatePatterns);
    if (contentIssue) throw new Error(`Repository privacy check failed (${contentIssue}) in ${file}`);
  }
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

function mountTestPlugin(dataDir, { mount = applyPlugin, config, overrides = {} } = {}) {
  const routes = new Map();
  const disposers = new Map();
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    llm: { registerAdapter: () => () => {} },
    agents: new Map(),
    agentPresets: { list: () => [] },
    connection: {
      fetch: {
        register(route) {
          routes.set(route.path, route.fetch);
          return () => routes.delete(route.path);
        },
      },
    },
    get(key) { return this[key]; },
    inject(deps, callback) { if (deps.every((key) => this[key])) callback(this); },
    effect(callback, label) {
      const dispose = callback();
      if (typeof dispose === 'function') disposers.set(label, dispose);
    },
    on() {},
    emit() {},
    ...overrides,
  };
  mount(ctx, { dataDir, ...config });
  return {
    request(endpoint, body) {
      const apiPath = `/api/agent-bridge/${endpoint}`;
      const url = `http://127.0.0.1:3080${apiPath}`;
      return routes.get(apiPath)(new Request(url, body === undefined ? {} : {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3080', 'x-dsh-bridge-restart': '1' },
        body: JSON.stringify(body),
      }));
    },
    dispose: () => disposers.get('dsh-agent-bridge: lifecycle')(),
    async cleanup() {
      await Promise.allSettled([...disposers.values()].map((dispose) => Promise.resolve().then(dispose)));
    },
  };
}

function bridgeRpc(bridge, body, token = bridge.token, signal) {
  return fetch(`${bridge.getLocalUrl()}/rpc`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

const tmpRoot = fs.mkdtempSync(path.join(process.env.DSH_BRIDGE_SMOKE_TMP || os.tmpdir(), 'dsh-agent-bridge-test-'));

try {
  console.log('Running dsh-multi-agent smoke tests...\n');

  await test('Repository files pass privacy checks', checkRepositoryPrivacy);

  await test('Client source keeps all Han and emoji copy in the locale module', () => {
    const modules = path.join(REPO_ROOT, 'src', 'client', 'modules');
    for (const file of fs.readdirSync(modules)) {
      if (!file.endsWith('.cjs') || file === 'i18n.cjs') continue;
      assert.doesNotMatch(fs.readFileSync(path.join(modules, file), 'utf8'),
        /[\p{Script=Han}\p{Emoji_Presentation}\p{Extended_Pictographic}]/u, file);
    }
    const bundle = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    assert.doesNotMatch(bundle, /plugin:agent-bridge\/file-refs|dab-file-ref|diff-snapshot/);
  });

  await test('Request context learns changed windows immediately for the selected provider and model', async () => {
    const resolved = { provider: 'codex', id: 'model-a', context: { contextWindow: 200000 } };
    const previous = { provider: 'codex', model: 'model-a', contextWindow: '240000', systemPromptUpdate: 'in-history', reasoningEffort: 'high' };
    const records = [];
    const report = createContextWindowReporter({
      requestContext: () => previous,
      append(...args) {
        records.push(args);
        return Promise.reject(new Error('test append failure'));
      },
    }, resolved, 'low');
    for (const size of [240000, '0', '-1', Infinity, NaN, 'invalid', '260000.4', 260000, 270000]) report(size);
    assert.deepEqual(records, [
      ['request/context', { ...previous, contextWindow: 260000 }],
      ['request/context', { ...previous, contextWindow: 270000 }],
    ]);
    await new Promise(setImmediate);
    for (const [fallback, context] of [[' medium ', { reasoningEffort: 'medium' }], [' ', {}]]) {
      const fresh = createContextWindowReporter({
        append(...args) { records.push(args); },
      }, { ...resolved, context: { contextWindow: '200000' } }, fallback);
      const before = records.length;
      for (const size of ['200000', 0, -1, '250000.6', 250001]) fresh(size);
      assert.deepEqual(records.splice(before), [
        ['request/context', { provider: 'codex', model: 'model-a', contextWindow: 250001, ...context }],
      ]);
    }
    for (const mismatch of [{ provider: 'antigravity' }, { model: 'model-b' }]) {
      const other = createContextWindowReporter({
        requestContext: () => ({ ...previous, ...mismatch }),
        append(...args) { records.push(args); throw new Error('test synchronous failure'); },
      }, resolved);
      other(200000);
      other(240000);
      assert.deepEqual(records.pop(), ['request/context', { provider: 'codex', model: 'model-a', contextWindow: 240000 }]);
    }
    assert.doesNotThrow(() => createContextWindowReporter(null, resolved)(240000));
    assert.equal(uncachedPromptTokens(300, 600, 100, 120, 1170, 50), 300);
    assert.equal(uncachedPromptTokens(1000, 600, 100, 120, 1170, 50), 300);
    assert.equal(uncachedPromptTokens(300, 600, 100, 120, 1120, 50), 300);
    assert.deepEqual(normalizeCodexTokenUsage({ last: {
      inputTokens: 300, cachedInputTokens: 600, cacheWriteInputTokens: 100,
      outputTokens: 120, reasoningOutputTokens: 50, totalTokens: 1170,
    } }), { inputTokens: 300, cacheReadTokens: 600, cacheWriteTokens: 100, outputTokens: 120, reasoningTokens: 50, totalTokens: 1170 });
  });

  await test('File URL parser normalizes paths and validates safe line ranges', () => {
    assert.equal(filePaths.normalizeDisplayPath('/d:\\demo\\a.txt'), 'd:/demo/a.txt');
    assert.equal(filePaths.normalizeDisplayPath('/d:\\demo\\a.txt', true), '/d:\\demo\\a.txt');
    assert.deepEqual(parseFileLinkUrl('FILE://localhost/d:%5Cdemo%5Csub%5C..%5C%2Ea.txt#L10C5-L20C8'),
      { path: 'D:/demo/.a.txt', lineStart: 10, lineEnd: 20 });
    assert.deepEqual(parseFileLinkUrl('file:///workspace/./demo/sub/../a%20%23.txt#L3C4'),
      { path: '/workspace/demo/a #.txt', lineStart: 3, lineEnd: null });
    assert.deepEqual(parseFileLinkUrl('file:///../../a'), { path: '/a', lineStart: null, lineEnd: null });
    for (const url of [
      'file://example.test/workspace/demo', 'https://example.test/', 'file:////example.test/share',
      'file:///%5Cexample.test/share', 'file:///C:/demo/a:stream', 'file:///demo/a?query',
      'file:///demo/%00', 'file:///demo/%0A', 'file:///demo/%0D', 'file:///demo/%FF', 'file:///demo/%',
      'file:///demo/a\r\n', 'file:///demo/a#abc', 'file:///demo/a#', 'file:///demo/a#L0',
      'file:///demo/a#L2C0', 'file:///demo/a#L10-L9', 'file:///demo/a#L9007199254740992',
      'file:///demo/a#L1C9007199254740992', 'file:///demo/a#L1-L2C9007199254740992',
    ]) assert.equal(parseFileLinkUrl(url), null, url);
  });

  await test('Streamed file links rewrite across chunk boundaries and preserve Markdown code and images', () => {
    const link = '[doc](file:///C:/demo/a (1).txt#L10C5-L20C8)';
    const local = '[doc](./a%20%281%29.txt#L10-L20)';
    const span = String.fromCharCode(96);
    const fence = span.repeat(3);
    const safe = [
      [link, local],
      ['[nested [title]](file:///c:/demo/sub/../a%20(b(c)).txt#L1C2)', '[nested [title]](./a%20%28b%28c%29%29.txt#L1)'],
      ['[](file:///C:/demo/a%5Bb%5D.txt)', '[a\\[b\\].txt](./a%5Bb%5D.txt)'],
      ['[doc](file:///C:/demo2/a (1).txt#L2)', '[doc](C:/demo2/a%20%281%29.txt#L2)'],
      ['[doc](file:///D:/demo/a.txt#L7C8)', '[doc](D:/demo/a.txt#L7)'],
      ['[doc](file:///tmp/a%20b.txt#L2C1)', '[doc](/tmp/a%20b.txt#L2)'],
      ['[doc](file:///tmp/a%5Cb#L3)', span + 'doc:L3' + span],
      ['[doc](file:///tmp/\ud800#L3)', span + 'doc:L3' + span],
      ['[doc](https://example.test/a)', '[doc](https://example.test/a)'],
      ['[doc](file:///bad%zz)', '[doc](file:///bad%zz)'],
      ['\\' + link + ' !' + link + ' ' + link, '\\' + link + ' !' + link + ' ' + local],
      [span + link + span + ' ' + link, span + link + span + ' ' + local],
      [fence + link + fence + ' ' + link, fence + link + fence + ' ' + local],
      [span.repeat(2) + ' ' + span + link + span.repeat(2) + '\n' + link,
        span.repeat(2) + ' ' + span + link + span.repeat(2) + '\n' + local],
      ['  ' + fence + 'md\n' + link + '\n' + fence + ' word\n' + link + '\n' + fence + '\n' + link,
        '  ' + fence + 'md\n' + link + '\n' + fence + ' word\n' + link + '\n' + fence + '\n' + local],
      ['~~~md\r\n' + link + '\r\n~~~~\r\n' + link, '~~~md\r\n' + link + '\r\n~~~~\r\n' + local],
      ['[' + 'x'.repeat(520) + '](file:///C:/demo/over.txt) ' + link,
        '[' + 'x'.repeat(520) + '](file:///C:/demo/over.txt) ' + local],
      ['[unfinished](file:///C:/demo', '[unfinished](file:///C:/demo'],
    ];
    for (const [source, expected] of safe) {
      for (let i = 0; i <= source.length; i++) {
        const filter = createFileLinkStreamFilter({ rootCwd: '/c:\\DEMO' });
        assert.equal(filter.push(source.slice(0, i)) + filter.push(source.slice(i)) + filter.flush(), expected);
        assert.equal(filter.flush(), '');
      }
      const filter = createFileLinkStreamFilter({ rootCwd: 'c:/demo' });
      assert.equal([...source].map(filter.push).join('') + filter.flush(), expected);
    }
    const posix = createFileLinkStreamFilter({ rootCwd: '/workspace/demo' });
    assert.equal(posix.push('[x](file:///workspace/demo/code.js#L2)'), '[x](./code.js#L2)');
    const inside = '[source](file:///srv/project/src/main.js#L2)';
    const outside = '[passwd](file:///etc/passwd#L10-L20)';
    const sibling = '[sibling](file:///srv/project-old/file.txt)';
    const remoteSource = [inside, outside, sibling, span + outside + span, '!' + outside].join(' ');
    const remoteExpected = [inside, span + 'passwd:L10-L20' + span, span + 'sibling' + span, span + outside + span, '!' + outside].join(' ');
    for (let i = 0; i <= remoteSource.length; i++) {
      const remote = createFileLinkStreamFilter({ rootCwd: '/srv/project', isRemote: true });
      assert.equal(remote.push(remoteSource.slice(0, i)) + remote.push(remoteSource.slice(i)) + remote.flush(), remoteExpected);
    }
    assert.equal(createFileLinkStreamFilter({ isRemote: true }).push(outside), outside);
  });

  await test('Structured tool diffs keep exact counts, hunk anchors and bounded payloads', () => {
    const meta = { sessionId: 'session-demo', hostLabel: 'Example SSH', isRemote: false };
    const acp = buildAcpToolEvent({
      sessionUpdate: 'tool_call_update', toolCallId: 'change-a', status: 'completed',
      content: [
        { type: 'diff', path: '/D:\\demo\\a.txt', oldPath: '/D:/demo/was.txt', oldText: 'one\nsame\n', newText: 'same\ntwo\n' },
        { type: 'content', content: { type: 'text', text: 'Applied' } },
      ],
    }, meta);
    assert.equal(acp.sessionId, 'session-demo');
    assert.equal(acp.hostLabel, 'Example SSH');
    assert.equal(acp.isRemote, false);
    assert.equal(acp.name, undefined);
    assert.equal(acp.category, undefined);
    assert.equal(acp.target, 'D:/demo/a.txt');
    assert.equal(acp.output, 'Applied');
    assert.deepEqual(acp.diffs, [{
      path: 'D:/demo/a.txt', oldPath: 'D:/demo/was.txt', added: 1, removed: 1,
      unifiedDiff: '@@ -1,2 +1,2 @@\n-one\n same\n+two\n', truncated: false,
    }]);
    for (const key of ['CodeContent', 'Content', 'content']) {
      const write = buildAcpToolEvent({ kind: 'write', rawInput: { AbsolutePath: '/D:/demo/a.txt', [key]: 'one\n\n' } }, meta);
      assert.equal(write.target, 'D:/demo/a.txt');
      assert.equal(write.diffs[0].added, 2);
      assert.match(write.diffs[0].unifiedDiff, /^@@ -0,0 \+1,2 @@\n\+one\n\+\n$/);
    }
    const chunks = buildAcpToolEvent({ name: 'multi_replace_file_content', rawInput: {
      TargetFile: '/workspace/demo/a.txt', ReplacementChunks: [
        { TargetContent: 'a', ReplacementContent: 'b' }, { old_str: 'c', new_str: 'd' },
        { old_string: 'e', new_string: '' },
      ],
    } }, { ...meta, isRemote: true });
    assert.equal(chunks.isRemote, true);
    assert.deepEqual(chunks.diffs.map(({ added, removed }) => [added, removed]), [[1, 1], [1, 1], [0, 1]]);
    assert.equal(buildAcpToolEvent({ kind: 'edit', args: {
      path: '/workspace/demo/a.txt', old_string: '', new_string: 'a',
    } }).diffs[0].added, 1);

    const left = Array.from({ length: 8000 }, (_, i) => 'line ' + i);
    const right = [...left];
    right[10] = 'first change';
    right[7000] = 'second change';
    const patch = 'diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -9,2 +11,2 @@\n---- literal\n++++ literal\n same\n';
    const codex = buildCodexToolEvent({ type: 'fileChange', changes: [
      { path: '/D:/demo/b.txt', oldText: left.join('\n'), newText: right.join('\n') },
      { filePath: '/D:/demo/c.txt', oldPath: '/D:/demo/old.txt', patch },
      { path: 'd.txt', diff: '@@ -4 +5 @@\n-before\n+after\n' },
      { path: 'e.txt', unifiedDiff: '@@ -1 +0,0 @@\n-old\n' },
    ] }, 'completed', meta);
    assert.equal(codex.target, 'D:/demo/b.txt, D:/demo/c.txt, d.txt +1');
    assert.equal(codex.sessionId, 'session-demo');
    assert.deepEqual(codex.diffs.map(({ added, removed }) => [added, removed]), [[2, 2], [1, 1], [1, 1], [0, 1]]);
    assert.equal(codex.diffs[1].oldPath, 'D:/demo/old.txt');
    assert.match(codex.diffs[0].unifiedDiff, /@@ -8,7 \+8,7 @@/);
    assert.match(codex.diffs[0].unifiedDiff, /@@ -6998,7 \+6998,7 @@/);
    assert.match(codex.diffs[1].unifiedDiff, /---- literal\n\+\+\+\+ literal/);
    assert.equal(buildCodexToolEvent({ type: 'imageView', path: '/D:/demo/img.png' }, 'started', meta).target, 'D:/demo/img.png');
    assert.equal(buildCodexToolEvent({ type: 'imageView', path: '/D:/demo/img.png' }, 'started', { isRemote: true }).target, '/D:/demo/img.png');

    const longChange = '+ok\n+' + 'x'.repeat(MAX_DIFF_FIELD_CHARS) + '\n+last\n';
    const input = [
      { path: 'long.txt', diff: '@@ -0,0 +1,3 @@\n' + longChange },
      ...Array.from({ length: MAX_DIFF_FILES + 2 }, (_, i) => ({
        path: 'file-' + i, newText: ('line '.repeat(15) + '\n').repeat(500),
      })),
    ];
    const bounded = buildCodexToolEvent({ type: 'fileChange', changes: input }).diffs;
    assert.equal(bounded.length, MAX_DIFF_FILES);
    assert.equal(bounded[0].added, 3);
    assert.equal(bounded[0].unifiedDiff, '@@ -0,0 +1,1 @@\n+ok\n');
    assert.equal(bounded[0].truncated, true);
    assert.equal(bounded[1].added, 500);
    assert.ok(bounded.every((diff) => diff.unifiedDiff.length <= MAX_DIFF_FIELD_CHARS));
    assert.ok(bounded.reduce((sum, diff) => sum + diff.unifiedDiff.length, 0) <= MAX_DIFF_TOTAL_CHARS);
    assert.equal(bounded.at(-1).truncated, true);
    const split = buildCodexToolEvent({
      type: 'fileChange', changes: [{ path: 'mass.txt', oldText: 'a\n'.repeat(320), newText: 'b\n'.repeat(320) }],
    }).diffs[0];
    assert.deepEqual([split.added, split.removed, split.truncated], [320, 320, false]);
    assert.ok(split.unifiedDiff.match(/^@@/gm).length > 1);
    for (const hunk of split.unifiedDiff.split(/^@@.*\n/m)) {
      assert.ok((hunk.match(/^[+\-]/gm) || []).length < 256);
    }
    const events = [];
    const tracker = createTurnToolTracker({}, { appendPluginRecord: (_session, _type, event) => events.push(event) });
    tracker.emit(acp);
    tracker.emit(acp);
    tracker.emit({ ...acp, diffs: chunks.diffs });
    assert.equal(events.length, 2);
  });

  await test('Native ChangedFiles card, Right Sidebar ReviewTab & RemoteFileTab, and DisclosureRow ToolRow follow DSH 0.2.2-rc.5 contracts', async () => {
    const jsx = (type, props, key) => ({ type, props, key });
    const slots = { Fragment: Symbol('Fragment') };
    const t = (key, params = {}) => [key, ...Object.values(params)].join(':');
    let state;
    let cursor;
    let effects;
    let idCounter = 0;
    const react = {
      ...slots,
      useState(initial) {
        const i = cursor++;
        if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial;
        const store = state;
        return [store[i], (value) => { store[i] = typeof value === 'function' ? value(store[i]) : value; }];
      },
      useEffect(effect) { effects.push(effect); },
      useRef(initial) {
        const i = cursor++;
        if (!(i in state)) state[i] = { current: initial };
        return state[i];
      },
      useMemo(fn) { return fn(); },
      useCallback(fn) { return fn; },
      useId() {
        const i = cursor++;
        if (!(i in state)) state[i] = 'id-' + (++idCounter);
        return state[i];
      },
    };
    const render = (Component, props, store = []) => {
      state = store;
      cursor = 0;
      effects = [];
      return { view: Component(props), effects };
    };
    function flatten(node) {
      if (Array.isArray(node)) return node.flatMap(flatten);
      if (!node || typeof node !== 'object') return [];
      return [
        node,
        ...flatten(node.props?.children),
        ...flatten(node.props?.collapsedContent),
        ...flatten(node.props?.anchor),
        ...flatten(node.props?.content),
      ];
    }
    const find = (node, type) => flatten(node).find((child) => child.type === type || child.type?.name === type);
    const copied = [];
    const primitives = {
      Button: Symbol('Button'),
      DiffBlock: Symbol('DiffBlock'),
      DisclosureRow: Symbol('DisclosureRow'),
      FileTypeIcon: Symbol('FileTypeIcon'),
      HoverCard: Symbol('HoverCard'),
      Menu: Symbol('Menu'),
      PathLabel: Symbol('PathLabel'),
      ReadBlock: Symbol('ReadBlock'),
      SearchBlock: Symbol('SearchBlock'),
      Tag: Symbol('Tag'),
      TerminalBlock: Symbol('TerminalBlock'),
      TextShimmer: Symbol('TextShimmer'),
      Tooltip: Symbol('Tooltip'),
      WebBlock: Symbol('WebBlock'),
      IconApiOutlineRegular: Symbol('IconApi'),
      IconBranchOutlineRegular: Symbol('IconBranch'),
      IconBrowseOutlineRegular: Symbol('IconBrowse'),
      IconCheckOutlineRegular: Symbol('IconCheck'),
      IconChecklistOutlineRegular: Symbol('IconChecklist'),
      IconChevronDownOutlineRegular: Symbol('IconChevronDown'),
      IconChevronUpOutlineRegular: Symbol('IconChevronUp'),
      IconClockOutlineRegular: Symbol('IconClock'),
      IconCodeOutlineRegular: Symbol('IconCode'),
      IconCompareSplitOutlineRegular: Symbol('IconCompareSplit'),
      IconCopyOutlineRegular: Symbol('IconCopy'),
      IconCordisPluginOutlineRegular: Symbol('IconCordisPlugin'),
      IconEditOutlineRegular: Symbol('IconEdit'),
      IconFolderCloseRegular: Symbol('IconFolderClose'),
      IconGlobeOutlineRegular: Symbol('IconGlobe'),
      IconInspectOutlineRegular: Symbol('IconInspect'),
      IconNowrapFillRegular: Symbol('IconNowrap'),
      IconQuestionOutlineRegular: Symbol('IconQuestion'),
      IconRefreshOutlineRegular: Symbol('IconRefresh'),
      IconSearchOutlineRegular: Symbol('IconSearch'),
      IconSparkleRegular: Symbol('IconSparkle'),
      IconWrapFillRegular: Symbol('IconWrap'),
      languageForPath: () => 'typescript',
      useCodeHighlighter: () => () => undefined,
      useClipboardCopy: (text) => ({ copied: false, onCopy: () => { copied.push(text); } }),
      writeClipboard: async (text) => { copied.push(text); return true; },
    };
    const clientStore = {
      createSnapshotStore(init) {
        let value = init;
        const listeners = new Set();
        return {
          getSnapshot: () => value,
          subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
          set: (next) => { value = next; for (const fn of listeners) fn(); },
          update: (mutator) => {
            const draft = structuredClone(value);
            mutator(draft);
            value = draft;
            for (const fn of listeners) fn();
          },
        };
      },
      defineStore(spec) { return spec; },
    };
    const requests = [];
    let reply;
    let failure;
    const modules = new Map([
      ['react', react], ['react/jsx-runtime', { jsx, jsxs: jsx }],
      ['@deepseek-ai/dsh-client-ui-primitives', primitives],
      ['@deepseek-ai/dsh-client-store', clientStore],
      ['./file-paths.cjs', filePaths],
      ['./i18n.cjs', { useBridgeI18n: () => ({ t }), isBuiltinDefaultToolLabel: () => false, translateLegacyToolTarget: (v) => v }],
      ['./api.cjs', {
        basenameOfPath(p) {
          const clean = String(p || '').replace(/[\\/]+$/, '');
          const parts = clean.split(/[\\/]/);
          return parts[parts.length - 1] || clean;
        },
        async apiCall(endpoint, body, options) {
          requests.push({ endpoint, body, signal: options.signal });
          if (failure) throw new Error(failure);
          return reply;
        },
      }],
    ]);
    function loadClientModule(name) {
      const id = './' + name;
      const module = { exports: {} };
      const require = (key) => {
        assert.ok(modules.has(key), key);
        return modules.get(key);
      };
      const code = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', name), 'utf8');
      new Function('require', 'module', code)(require, module);
      modules.set(id, module.exports);
      return module.exports;
    }
    const preview = loadClientModule('file-preview.cjs');
    const tools = loadClientModule('tool-rows.cjs');

    // 1. Labels & URI address helpers
    const labels = preview.buildDiffLabels(t);
    assert.deepEqual(Object.keys(labels), [
      'codeLabel', 'wrapLabel', 'unwrapLabel', 'copy', 'copied', 'collapse', 'collapseAria', 'expand', 'expandAria',
    ]);
    assert.equal(labels.expand(10), 'code.expand:10');
    assert.equal(preview.buildReadLabels(t).window(5, 20), 'code.window:5:20');
    assert.equal(preview.buildTerminalLabels(t).exitCode(2), 'tool.exit:2');
    for (const samplePath of ['/home/alice/my dir/a.ts', 'src/sub/file.js', 'D:/demo/a.ts']) {
      const addr = preview.remoteFileAddress('sess-1', samplePath);
      assert.deepEqual(preview.parseRemoteFileAddress(addr), { sessionId: 'sess-1', path: samplePath });
    }
    assert.equal(preview.localFileAddress('sess-1', 'D:\\demo', 'D:/demo/src/a.ts'), 'dsh-resource://file/session/sess-1/src/a.ts');
    assert.equal(preview.relativizeToCwd('D:/demo/src/a.ts', 'D:\\demo'), 'src/a.ts');
    assert.deepEqual(
      tools.parseChangesReviewAddress(tools.changesReviewAddress({ sessionId: 'sess-1', turn: 3 })),
      { sessionId: 'sess-1', turn: 3 }
    );
    assert.equal(tools.changesReviewTabDefinition(t).title(tools.changesReviewAddress({ sessionId: 'sess-1', turn: 3 })), 'review.title:3');
    assert.equal(preview.remoteFileTabDefinition().title(preview.remoteFileAddress('sess-1', '/home/alice/demo.ts')), 'demo.ts');

    // 2. Unified diff parsing & hunk extraction
    const diff = {
      path: '/D:\\demo\\a.ts', added: 3, removed: 1, truncated: true,
      unifiedDiff:
        'diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -6,2 +10,2 @@\n same\n---- body\n++++ body\n' +
        '--- a/a\n+++ b/a\n@@ -15,0 +20,2 @@\n+next\n+\n',
    };
    const hunks = tools.parseUnifiedDiffToHunks(diff);
    assert.equal(hunks.length, 2);
    assert.deepEqual(hunks[0], { oldStart: 6, oldLines: 2, newStart: 10, newLines: 2, lines: [' same', '---- body', '++++ body'] });
    assert.deepEqual(tools.unifiedDiffToDiffBlocks(diff), [
      { path: diff.path, oldText: 'same\n--- body\n', newText: 'same\n+++ body\n' },
      { path: diff.path, oldText: '', newText: 'next\n\n' },
    ]);
    assert.equal(tools.diffOpeningLine(diff), 10);
    assert.equal(tools.diffOpeningLine({ unifiedDiff: '@@ -1 +0,0 @@\n-old' }), null);

    // 3. Turn-tail compact 60px ChangedFiles card (NEVER auto-expanded DiffBlock!)
    const node = {
      kind: tools.EXT_TOOL_NODE_KIND,
      data: tools.mergeExternalToolState({
        name: 'edit_file', label: 'Edit', category: 'edit', target: diff.path, status: 'running', diffs: [diff],
      }, { data: { callId: 'call-demo', status: 'completed', sessionId: 'session-demo', isRemote: false } }),
    };
    const localOpened = [];
    const remoteOpened = [];
    const reviewOpened = [];
    const fileLinks = preview.createFileLinkInterceptor({ onOpenRemoteFile: (f) => remoteOpened.push(f) });
    const turnChanges = tools.createTurnChangesRegistry();
    const openFile = (...args) => localOpened.push(args);
    const openChangesReview = (coords, index) => reviewOpened.push({ coords, index });
    let current = new Map([['old', { ...node, data: { ...node.data, isRemote: true } }], ['change', node]]);
    let currentTurn = 5;
    const snapshot = {
      nodes: { values: () => [...current.values()], get: (id) => current.get(id) },
      locations: { getTurn(turn) { assert.equal(turn, currentTurn); return [...current.keys()].filter((id) => id !== 'old'); } },
    };
    const useSessions = (sel) => sel({ byId: { 'session-demo': { cwd: 'D:\\demo' } } });
    const tailProps = {
      turn: { turn: currentTurn }, sessionId: 'session-demo', openFile,
      useChat: (select) => select(snapshot), useSessions, fileLinks, turnChanges, openChangesReview,
    };
    const scroll = { closest: (selector) => selector === '[data-conversation-scroll]' ? scroll : null };
    const flow = { parentElement: scroll, closest: (selector) => selector === '[data-chat-flow]' ? flow : null };
    const marker = { closest: (selector) => selector === '[data-conversation-scroll]' ? scroll : null };
    const tail = render(tools.ExternalTurnTailView, { ...tailProps, sessionId: undefined });
    assert.equal(find(tail.view, 'span').props.hidden, true);
    find(tail.view, 'span').props.ref.current = marker;
    const release = tail.effects[0]();
    tail.effects[1](); // recordTurn

    // Single-file card: collapsed 60px card with HoverCard preview, ZERO inline DiffBlock!
    assert.equal(find(tail.view, primitives.DiffBlock), undefined, 'turnTail must NOT auto-expand inline DiffBlock');
    const card = flatten(tail.view).find((el) => el?.props?.className === 'dab-cf-card');
    assert.equal(card.props['data-single'], 'true');
    const hoverCard = find(tail.view, primitives.HoverCard);
    assert.equal(hoverCard.props.variant, 'preview');
    assert.equal(hoverCard.props.openDelayMs, 500);
    assert.equal(find(hoverCard.props.anchor, primitives.FileTypeIcon).props.path, 'D:/demo/a.ts');
    hoverCard.props.anchor.props.onClick();
    assert.deepEqual(reviewOpened, [{ coords: { sessionId: 'session-demo', turn: 5 }, index: 0 }]);

    // Multi-file card (> 4 files): shows 4 rows collapsed + toggle expands to all 5
    for (let i = 1; i <= 4; i++) {
      current.set('f' + i, { ...node, data: { ...node.data, callId: 'c' + i, diffs: [{ ...diff, path: `D:/demo/f${i}.ts` }] } });
    }
    const multiState = [];
    const multiView = render(tools.ExternalTurnTailView, tailProps, multiState).view;
    assert.equal(flatten(multiView).filter((el) => el?.props?.className === 'dab-cf-row').length, 4);
    const foldBtn = flatten(multiView).find((el) => el?.props?.className === 'dab-cf-toggle');
    assert.equal(foldBtn.props['aria-expanded'], false);
    foldBtn.props.onClick();
    const expandedMulti = render(tools.ExternalTurnTailView, tailProps, multiState).view;
    assert.equal(flatten(expandedMulti).filter((el) => el?.props?.className === 'dab-cf-row').length, 5);
    flatten(expandedMulti).filter((el) => el?.props?.className === 'dab-cf-row')[2].props.onClick();
    assert.deepEqual(reviewOpened.at(-1), { coords: { sessionId: 'session-demo', turn: 5 }, index: 2 });

    // Hidden when native deliverables.changes exists
    const hidden = render(tools.ExternalTurnTailView, {
      ...tailProps, turn: { turn: currentTurn, data: new Map([['deliverables', { changes: { seq: 1 } }]]) },
    }).view;
    assert.equal(hidden.type, 'span');
    assert.equal(hidden.props.hidden, true);

    // 4. Right Sidebar ExternalChangesReviewTab (Menu + Split/Unified + Wrap + Open whole file)
    const reviewStoreSpec = tools.createReviewStore();
    const reviewStoreState = reviewStoreSpec.init();
    const reviewActions = Object.fromEntries(
      Object.entries(reviewStoreSpec.actions).map(([name, fn]) => [name, (...args) => fn(reviewStoreState, ...args)])
    );
    const openedResources = [];
    const reviewTabProps = {
      sessionId: 'session-demo',
      useSessions,
      useStore: (sel) => sel(reviewStoreState),
      actions: reviewActions,
      useTurnChanges: (sel) => sel(turnChanges.state.getSnapshot()),
      useTabInfo: () => ({
        tab: {
          id: 'tab-review-1',
          title: 'Review',
          contentId: tools.changesReviewAddress({ sessionId: 'session-demo', turn: 5 }),
          navigation: { revision: 1, params: { index: 0 } },
          signal: new AbortController().signal,
          actions: { openResource: (addr, opts) => openedResources.push({ addr, opts }) },
        },
      }),
    };
    const revState = [];
    const revFirst = render(tools.ExternalChangesReviewTab, reviewTabProps, revState);
    for (const eff of revFirst.effects) eff?.();
    const revRendered = render(tools.ExternalChangesReviewTab, reviewTabProps, revState).view;
    assert.ok(find(revRendered, primitives.Menu), 'ReviewTab uses native Menu for file switcher');
    const splitBtn = flatten(revRendered).find((el) => el?.props?.['data-review-tool'] === 'split');
    const wrapBtn = flatten(revRendered).find((el) => el?.props?.['data-review-tool'] === 'wrap');
    const openWholeBtn = flatten(revRendered).find((el) => el?.props?.['data-review-tool'] === 'open-file');
    assert.equal(splitBtn.props['aria-pressed'], true);
    splitBtn.props.onClick();
    assert.equal(reviewStoreState.byTab['tab-review-1'].split, false);
    wrapBtn.props.onClick();
    assert.equal(reviewStoreState.byTab['tab-review-1'].wrap, true);
    openWholeBtn.props.onClick();
    assert.deepEqual(openedResources[0], {
      addr: 'dsh-resource://file/session/session-demo/a.ts',
      opts: { params: { line: 10 } },
    });

    // 5. Unapplied edits excluded from turnTail; DisclosureRow ExternalToolNodeView renders DiffBlock/TerminalBlock/ReadBlock cleanly
    currentTurn = 6;
    current = new Map();
    const unapplied = [
      { status: 'running', exitCode: null },
      { status: 'failed', exitCode: null },
      { status: 'completed', exitCode: 1 },
    ].map((st, i) => ({
      ...node, data: { ...node.data, ...st, callId: 'unapplied-' + i, diffs: [{ ...diff, added: 8, removed: 5 }] },
    }));
    for (const edit of unapplied) {
      current.set(edit.data.callId, edit);
      const row = render(tools.ExternalToolNodeView, {
        node: edit, cwd: 'D:\\demo', openFile, fileLinks, useDisclosure: () => ({ expanded: true, toggle() {} }),
      }).view;
      assert.equal(find(row, primitives.DisclosureRow).props.open, true);
      assert.equal(find(row, primitives.DiffBlock).props.maxLines, 9);
      assert.equal(find(row, 'DiffFileHeader'), undefined, 'ToolRow must NOT stack duplicate DiffFileHeader above DiffBlock');
    }
    assert.equal(render(tools.ExternalTurnTailView, { ...tailProps, turn: 6 }).view.type, 'span');
    current.set('retry', { ...node, data: { ...node.data, exitCode: 0 } });
    assert.ok(flatten(render(tools.ExternalTurnTailView, { ...tailProps, turn: 6 }).view).some((el) => el?.props?.className === 'dab-cf-card'));

    // Command row renders TerminalBlock + Tag exit badge; Read row renders ReadBlock
    const cmdRow = render(tools.ExternalToolNodeView, {
      node: { kind: tools.EXT_TOOL_NODE_KIND, data: { callId: 'cmd-1', category: 'command', name: 'run_command', target: 'npm test', input: 'npm test', output: 'fail', status: 'failed', exitCode: 2 } },
      openFile, fileLinks, useDisclosure: () => ({ expanded: true, toggle() {} }),
    }).view;
    assert.equal(find(cmdRow, primitives.TerminalBlock).props.exitCode, 2);
    assert.ok(find(cmdRow, primitives.Tag));
    const readRow = render(tools.ExternalToolNodeView, {
      node: { kind: tools.EXT_TOOL_NODE_KIND, data: { callId: 'read-1', category: 'read', name: 'read_file', target: 'D:/demo/a.ts', output: '1: hello\n2: world', status: 'completed' } },
      cwd: 'D:\\demo', openFile, fileLinks, useDisclosure: () => ({ expanded: true, toggle() {} }),
    }).view;
    assert.deepEqual(find(readRow, primitives.ReadBlock).props.lines, [{ number: 1, text: 'hello' }, { number: 2, text: 'world' }]);

    const resultRow = (data, props) => find(render(tools.ExternalToolNodeView, {
      node: { data: { status: 'completed', ...data } },
      useDisclosure: () => ({ expanded: true, toggle() { assert.fail('Accessory must not toggle the row'); } }),
      ...props,
    }).view, primitives.DisclosureRow).props;
    const childOpens = [];
    const openSubagent = (info) => childOpens.push(info);
    let stopped = 0;
    const clickChild = (button) => button.props.onClick({ stopPropagation: () => stopped++ });
    const spawn = resultRow({
      name: 'dsh_spawn_subagent', sessionId: 'saved-parent',
      input: JSON.stringify({ name: 'Input name', target: 'codex' }),
      output: JSON.stringify({ ok: true, childId: 'child-1', label: 'Review', model: 'gpt-5', status: 'running', delivery: 'parent', autoNotify: true }),
    }, { sessionId: 'live-parent', openSubagent });
    assert.equal(spawn.headerAccessory.type, primitives.Button);
    assert.equal(spawn.headerAccessory.props.className, 'dab-tool-subagent-btn');
    assert.equal(spawn.headerAccessory.props.children, 'tool.openSubagent');
    clickChild(spawn.headerAccessory);
    const summaryNode = find(spawn.children, 'SubagentSummary');
    assert.equal(summaryNode.props.action, null, 'single subagent uses headerAccessory without duplicate body button');
    const summary = summaryNode.type(summaryNode.props);
    const summaryText = JSON.stringify(summary);
    for (const value of ['Review', 'codex / gpt-5', 'tool.statusRunning', 'tool.subagent.delivery.parent', 'tool.subagent.autoNotify']) {
      assert.ok(summaryText.includes(value), value);
    }
    assert.doesNotMatch(summaryText, /"ok"|Input name|dab-tool-io-card/);
    const stylesSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'styles.cjs'), 'utf8');
    assert.match(stylesSrc, /\.dab-tool-subagent-btn\s*\{[^}]*white-space:\s*nowrap[^}]*\}/s);
    assert.match(stylesSrc, /\.dab-tool-subagent-btn\s*\{[^}]*flex:\s*none[^}]*\}/s);
    const message = resultRow({
      name: 'dsh_send_subagent_message', sessionId: 'saved-parent',
      input: JSON.stringify({ child_id: 'child-2', name: 'Follow-up' }), output: 'Message sent',
    }, { openSubagent });
    clickChild(message.headerAccessory);
    assert.equal(find(message.children, 'SubagentSummary').props.entry.output, 'Message sent');
    const wait = resultRow({
      name: 'dsh_wait_subagent',
      output: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({
        autoNotify: true, results: [
          { childId: 'child-1', status: 'running' },
          { childId: 'child-2', status: 'completed', output: 'Review complete' },
        ],
      }) }] }),
    }, { sessionId: 'live-parent', openSubagent });
    assert.equal(wait.headerAccessory, null);
    assert.deepEqual(wait.children.props.children.map(({ props }) => props.entry.autoNotify), [true, undefined]);
    clickChild(wait.children.props.children[1].props.action);
    assert.deepEqual(childOpens, [
      { parentSessionId: 'live-parent', childId: 'child-1' },
      { parentSessionId: 'saved-parent', childId: 'child-2' },
      { parentSessionId: 'live-parent', childId: 'child-2' },
    ]);
    assert.equal(stopped, 3);
    const failedChild = resultRow({ name: 'dsh_spawn_subagent', status: 'failed', output: JSON.stringify({
      isError: true, content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'Unavailable' }) }],
    }) });
    assert.equal(find(failedChild.children, 'SubagentSummary').props.entry.error, 'Unavailable');
    assert.equal(failedChild.headerAccessory, null);

    const search = (category, output) => find(resultRow({ category, output }).children, primitives.SearchBlock).props;
    const paths = search('glob', 'src/main.js\r\nC:\\work\\with spaces.js\r\n');
    assert.deepEqual([paths.kind, paths.paths, paths.total, paths.truncated], ['paths', ['src/main.js', 'C:\\work\\with spaces.js'], 2, false]);
    const capped = search('search', JSON.stringify({ paths: ['Makefile'], total: 4, truncated: true }));
    assert.equal(capped.labels.pathsSummary(1, capped.total, capped.truncated), 'tool.search.pathsTruncated:1:4');
    const matches = search('search', 'C:\\work\\a.js:7:  const x = "a:1";\nsrc/b.js:3\nC:\\work\\a.js:9:another');
    assert.deepEqual([matches.kind, matches.total, matches.files], ['matches', 3, [
      { path: 'C:\\work\\a.js', matches: [{ lineNumber: 7, line: '  const x = "a:1";' }, { lineNumber: 9, line: 'another' }] },
      { path: 'src/b.js', matches: [{ lineNumber: 3, line: '' }] },
    ]]);
    assert.equal(matches.labels.matchesSummary(3, 3, 2, false), 'tool.search.matches:3:3:2');
    const web = (output) => find(resultRow({ category: 'web', output }).children, primitives.WebBlock).props;
    const sources = [{ url: 'https://example.com', title: 'Example', snippet: 'Source snippet' }];
    const webSearch = web(JSON.stringify({ sources, answer: '**Answer**', truncated: true }));
    assert.deepEqual([webSearch.kind, webSearch.sources, webSearch.answer, webSearch.truncated], ['search', sources, '**Answer**', true]);
    assert.deepEqual(webSearch.labels.markdown, { code: { copyLabel: 'common.copy', copiedLabel: 'common.copied' }, footnotes: 'tool.web.footnotes' });
    const fetch = web({ url: 'https://example.com/page', statusCode: 200, truncated: false });
    assert.deepEqual([fetch.kind, fetch.url, fetch.statusCode, fetch.truncated], ['fetch', 'https://example.com/page', 200, false]);
    for (const data of [
      { category: 'glob', output: 'Still indexing.' },
      { category: 'search', output: 'src/b.js:3\nUnrecognized summary' },
      { category: 'search', output: 'src/b.js:3', error: 'Search failed' },
      { category: 'web', output: 'Plain fetched page' },
      { category: 'web', output: JSON.stringify({ sources: [{ title: 'No URL' }] }) },
      { category: 'web', output: JSON.stringify({ sources }), status: 'failed' },
      { name: 'dsh_spawn_subagent', output: 'Unexpected text' },
    ]) {
      const fallback = resultRow(data).children;
      assert.ok(flatten(fallback).some(({ props }) => props.className === 'dab-tool-io-card'), data.output);
      assert.equal(find(fallback, primitives.SearchBlock) || find(fallback, primitives.WebBlock), undefined);
    }

    // 6. Scoped file:// click interceptor routes SSH -> Right Sidebar RemoteFileTab, Local -> native openFile
    function click(href, anchorScope, { textTarget, ...modifiers } = {}) {
      let prevented = 0;
      let stopped = 0;
      const anchor = {
        nodeType: 1,
        getAttribute: () => href,
        closest: (selector) => (selector === 'a[href]' ? anchor : (selector === '[data-chat-flow]' ? anchorScope : null)),
      };
      const target = textTarget ? { nodeType: 3, parentElement: anchor } : anchor;
      fileLinks.onClick({ button: 0, ...modifiers, target, preventDefault: () => prevented++, stopPropagation: () => stopped++ });
      return [prevented, stopped];
    }
    assert.deepEqual(click('file:///workspace/demo/a.ts#L10C2-L12C1', flow, { textTarget: true }), [1, 1]);
    assert.deepEqual(click('https://example.test', flow), [0, 0]);
    assert.deepEqual(remoteOpened[0], {
      path: '/workspace/demo/a.ts', lineStart: 10, lineEnd: 12, sessionId: 'session-demo', isRemote: true,
    });
    release();
    const releaseLocal = fileLinks.track(marker, { sessionId: 'session-demo', isRemote: false, openFile });
    assert.deepEqual(click('file:///d:/demo/historical.ts#L2C1', flow), [1, 1]);
    assert.deepEqual(localOpened.at(-1), ['D:/demo/historical.ts', { line: 2 }]);
    for (const modifier of [{ button: 1 }, { metaKey: true }, { ctrlKey: true }, { altKey: true }]) {
      assert.deepEqual(click('file:///d:/demo/historical.ts#L10', flow, modifier), [0, 0]);
    }
    assert.deepEqual(click('file:///D:/demo/outside-chat.ts', null), [0, 0]);
    releaseLocal();

    // 7. Right Sidebar RemoteFileTab & RemoteFileTabTitle
    const remoteTitle = render(preview.RemoteFileTabTitle, {
      useTabInfo: () => ({ tab: { title: 'a.ts' } }),
    }).view;
    assert.equal(find(remoteTitle, primitives.FileTypeIcon).props.path, 'a.ts');

    const remoteTabCtrl = new AbortController();
    let boundRefresh = null;
    const remoteTabProps = {
      useTabInfo: () => ({
        tab: {
          id: 'tab-rf-1',
          title: 'a.ts',
          contentId: preview.remoteFileAddress('session-demo', '/workspace/demo/a.ts'),
          navigation: { revision: 1, params: { line: 10 } },
          signal: remoteTabCtrl.signal,
          actions: { bindCommands: (cmds) => { boundRefresh = cmds.refresh; return () => {}; } },
        },
      }),
    };
    const fileContent = Array.from({ length: 20 }, (_, i) => 'Line ' + (i + 1)).join('\n') + '\n';
    reply = { ok: true, content: fileContent, firstLine: 1, totalLines: 20, path: '/workspace/demo/a.ts', hostLabel: 'remote-box', truncated: true };
    const rfileState = [];
    const rfileLoading = render(preview.RemoteFileTab, remoteTabProps, rfileState);
    assert.ok(flatten(rfileLoading.view).some(({ props }) => props?.children === 'preview.loading'));
    const rfileCleanups = rfileLoading.effects.map((eff) => eff?.());
    assert.equal(typeof boundRefresh, 'function');
    await new Promise(setImmediate);
    const rfileReady = render(preview.RemoteFileTab, remoteTabProps, rfileState).view;
    assert.equal(find(rfileReady, primitives.PathLabel).props.path, '/workspace/demo/a.ts');
    assert.equal(flatten(rfileReady).filter((el) => el?.props?.['data-line-number']).length, 20);
    assert.ok(flatten(rfileReady).some(({ props }) => props?.children === 'preview.truncated'));
    assert.deepEqual(requests.at(-1).body, { sessionId: 'session-demo', path: '/workspace/demo/a.ts', lineStart: 10 });
    assert.equal(requests.at(-1).endpoint, 'files/read');
    for (const c of rfileCleanups) c?.();
    assert.equal(requests.at(-1).signal.aborted, true);

    for (const [next, error, notice] of [
      [{ ok: true, binary: true }, null, 'preview.binary'],
      [{ ok: true, content: '' }, null, 'preview.empty'],
      [{ ok: true, content: 'line one', firstLine: 1, totalLines: 1 }, null, 'preview.lineUnavailable:10'],
      [null, 'fixture error', 'fixture error'],
    ]) {
      reply = next;
      failure = error;
      const store = [];
      const cleanups = render(preview.RemoteFileTab, remoteTabProps, store).effects.map((eff) => eff?.());
      await new Promise(setImmediate);
      assert.ok(flatten(render(preview.RemoteFileTab, remoteTabProps, store).view).some(({ props }) => props?.children === notice));
      for (const c of cleanups) c?.();
    }
  });

  await test('Both drivers learn context on Turn 1 and stream links according to the execution route', async () => {
    for (const engine of ['antigravity', 'codex']) {
      const isAcp = engine === 'antigravity';
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'preview-driver-' + engine) });
      const model = isAcp ? 'gemini-4-neon' : 'gpt-6.2-sol';
      const cwd = '/workspace/demo';
      for (const isRemote of [false, true]) {
        const sessionId = 'driver-' + engine + (isRemote ? '-remote' : '-local');
        const records = [];
        const selection = { provider: engine, model };
        const reasoningEffort = 'medium';
        const previous = isRemote ? undefined : {
          ...selection, contextWindow: 200000, systemPromptUpdate: 'in-history', reasoningEffort: 'high',
        };
        const session = {
          header: { cwd },
          requestContext: () => previous,
          append: (type, data) => records.push({ type, data }),
          appendPluginRecord: (type, data) => records.push({ type, data }),
        };
        const route = { ok: true, host: store.getLocalHost(), hostId: 'local', cwd, label: 'Demo', isRemote };
        const Driver = isAcp ? AntigravityDriver : CodexDriver;
        const driver = new Driver({
          ctx: { agents: new Map([[sessionId, { session }]]),
            agentPresets: { presetForSession: () => store.getPresetId() } },
          logger: { warn() {} },
          store,
          authManager: { isAuthorizedForRun: () => true },
          mountManager: { resolveRouteForCwd: () => route },
        });
        const record = () => records.filter((item) => item.type === 'request/context');
        const learned = { type: 'request/context', data: {
          ...(previous ?? { ...selection, reasoningEffort }), contextWindow: 220000,
        } };
        const parts = ['[source](file:///workspace/', 'demo/a.ts#L1C3)', ' [outside](file:///elsewhere/b.ts) [unfinished'];
        const full = parts.join('');
        const usage = { inputTokens: 2, outputTokens: 5, totalTokens: 7 };
        let listen;
        if (isAcp) {
          driver._ensureAcpSession = async () => ({
            acpSessionId: 'engine-session', sel: { baseModel: model },
            client: {
              setUpdateListener(_id, handler) { listen = handler; },
              async prompt() {
                listen({ sessionUpdate: 'usage_update', size: 220000 });
                listen({ sessionUpdate: 'usage_update', size: 220000 });
                assert.deepEqual(record(), [learned]);
                listen({ sessionUpdate: 'tool_call', toolCallId: 'tool-demo', name: 'write_file', status: 'completed',
                  rawInput: { path: cwd + '/a.ts', content: 'new\n' } });
                for (const text of parts) listen({ sessionUpdate: 'agent_message_chunk', content: { text } });
                return { stopReason: 'end_turn', usage: {
                  ...usage, cachedReadTokens: 4, thoughtTokens: 1, totalTokens: 12,
                } };
              },
            },
          });
        } else {
          driver._ensureCodexThread = async () => ({
            threadId: 'engine-session', sel: { model }, threadState: { model: 'old-model', usageModel: 'old-model' },
            client: {
              setThreadListener(_id, handler) {
                listen = handler;
                handler?.('thread/tokenUsage/updated', { tokenUsage: { modelContextWindow: 230000, last: usage } });
              },
              async startTurn() {
                listen('thread/tokenUsage/updated', { tokenUsage: { modelContextWindow: 230000 } });
                assert.deepEqual(record(), []);
                listen('thread/tokenUsage/updated', { tokenUsage: { modelContextWindow: 220000, last: usage } });
                assert.deepEqual(record(), [learned]);
                listen('item/completed', { item: { type: 'fileChange', id: 'tool-demo', changes: [{ path: cwd + '/a.ts', newText: 'new\n' }] } });
                for (const delta of parts) listen('item/agentMessage/delta', { delta });
                listen('item/completed', { item: { type: 'agentMessage', text: full } });
                listen('turn/completed', { turn: { status: 'completed' } });
                return { turn: { id: 'turn-1' } };
              },
            },
          });
        }
        const chunks = [];
        for await (const chunk of driver.stream({ sessionId, model, reasoningEffort, messages: [{ role: 'user', content: 'Run fixtures' }] })) chunks.push(chunk);
        assert.equal(chunks.at(-1).reason.kind, 'stop', chunks.at(-1).reason.failure?.message);
        const text = isRemote
          ? '[source](file:///workspace/demo/a.ts#L1C3) `outside` [unfinished'
          : '[source](./a.ts#L1) [outside](/elsewhere/b.ts) [unfinished';
        assert.equal(chunks.filter((chunk) => chunk.type === 'text-delta').map((chunk) => chunk.text).join(''), text);
        assert.equal(chunks.find((chunk) => chunk.type === 'block-end' && chunk.block.type === 'text').block.text, text);
        assert.equal(chunks.find((chunk) => chunk.type === 'usage').usage.inputTokens, 2);
        assert.deepEqual(records.map((item) => item.type), ['request/context', EXTERNAL_TOOL_EVENT_TYPE]);
        const payload = records.at(-1).data;
        assert.deepEqual([payload.sessionId, payload.isRemote, payload.hostLabel], [sessionId, isRemote, route.label]);
        assert.equal(payload.diffs[0].added, 1);
      }
    }
  });

  await test('The preview origin guard handles DSH synthetic requests and declared reverse proxies', () => {
    const request = (headers, url = 'http://dsh.internal/api/agent-bridge/files/read') => new Request(url, { headers });
    const options = { argv: ['node', 'dsh', '--trusted-host=files.example.test:9443',
      '--public-url', 'https://dsh.example.test'], env: {} };
    const local = { origin: 'http://localhost:3080', host: 'localhost:3080', 'sec-fetch-site': 'same-origin' };
    const direct = (headers) => isSameOriginOrTrustedProxy(request(headers), options);
    assert.equal(direct(local), true);
    assert.equal(direct({ origin: 'http://[::1]:3080', host: '[::1]:3080' }), true);
    assert.equal(direct({ 'sec-fetch-site': 'none' }), true);
    assert.equal(direct({}), true);
    for (const site of ['same-site', 'cross-site', 'invalid', '']) assert.equal(direct({ ...local, 'sec-fetch-site': site }), false);
    assert.equal(direct({ 'sec-fetch-site': 'cross-site' }), false);
    for (const origin of ['null', '', 'file:///demo', 'http://localhost:3081', 'http://localhost:3080/path', 'https://example.test']) {
      assert.equal(direct({ ...local, origin }), false, origin);
    }
    assert.equal(direct({ origin: 'http://dsh.internal', host: 'dsh.internal' }), false);
    assert.equal(direct({ origin: local.origin }), false);
    assert.equal(direct({ ...local, forwarded: 'proto=http' }), false);
    assert.equal(direct({ ...local, 'x-forwarded-for': '127.0.0.1' }), false);
    assert.equal(direct({ ...local, 'x-forwarded-proto': 'http' }), false);
    assert.equal(isSameOriginOrTrustedProxy(request({ origin: local.origin }, local.origin + '/api'), options), true);
    assert.equal(isSameOriginOrTrustedProxy(request({ origin: 'https://localhost:3080' }, local.origin + '/api'), options), false);

    const proxy = { origin: 'https://dsh.example.test', host: '127.0.0.1:3080',
      'x-forwarded-host': 'dsh.example.test:443', 'x-forwarded-proto': 'https',
      forwarded: 'for=192.0.2.1;host="dsh.example.test:443";proto=https' };
    assert.equal(direct(proxy), true);
    assert.equal(direct({ origin: proxy.origin, host: 'dsh.example.test' }), true);
    assert.equal(direct({ origin: 'https://files.example.test:9443', host: 'files.example.test:9443' }), true);
    assert.equal(direct({ origin: 'http://dsh.example.test', host: 'dsh.example.test' }), false);
    for (const bad of [
      { host: 'example.test' }, { host: 'dsh.internal' }, { origin: 'https://dsh.example.test:8443' },
      { 'x-forwarded-host': 'example.test' }, { 'x-forwarded-host': 'dsh.example.test, example.test' },
      { 'x-forwarded-host': '' }, { 'x-forwarded-proto': 'http' },
      { forwarded: 'host=dsh.example.test;proto=http' }, { forwarded: 'host=example.test;proto=https' },
      { forwarded: 'host=dsh.example.test;host=dsh.example.test;proto=https' },
      { forwarded: 'for=192.0.2.1, for=192.0.2.2' }, { forwarded: '' },
    ]) assert.equal(direct({ ...proxy, ...bad }), false, JSON.stringify(bad));
  });

  await test('Preview decoding preserves UTF-8 boundaries and command capture drains bounded stdout', async () => {
    assert.equal(MAX_PREVIEW_BYTES, 131072);
    const bytes = Buffer.from('a\u00e9\nb');
    assert.deepEqual(decodeFilePreview(bytes, bytes.length), {
      content: 'a\u00e9\nb', size: 5, binary: false, truncated: false, totalLines: 2,
    });
    assert.deepEqual(decodeFilePreview(bytes, bytes.length, 2), {
      content: 'a', size: 5, binary: false, truncated: true, totalLines: 1,
    });
    assert.deepEqual(decodeFilePreview(Buffer.from('a\0b'), 3), { size: 3, binary: true, truncated: false, totalLines: 0 });
    assert.equal(decodeFilePreview(Buffer.alloc(0), 0).totalLines, 0);
    assert.equal(decodeFilePreview(Buffer.from('\n\n'), 2).totalLines, 2);
    assert.equal(decodeFilePreview(Buffer.concat([Buffer.alloc(8192, 65), Buffer.from([0])]), 8193).binary, false);
    const command = "process.stdout.write(Buffer.from([0xc3])); setTimeout(() => process.stdout.write(Buffer.from([0xa9, 65, 66])), 5);";
    const result = await runCommandCapture(process.execPath, ['-e', command]);
    assert.equal(result.code, 0);
    assert.equal(result.stdout, '\u00e9AB');
    assert.equal(result.stdoutOverflow, false);
    const bounded = await runCommandCapture(process.execPath, ['-e', command], { maxStdoutBytes: 3 });
    assert.equal(bounded.stdout, '\u00e9A');
    assert.equal(bounded.stdoutOverflow, true);
    const missing = await runCommandCapture(path.join(tmpRoot, 'missing-executable'), []);
    assert.equal(missing.spawnError.code, 'ENOENT');
  });

  await test('SSH preview runs the POSIX reader against sealed file fixtures and checks the wire format', async () => {
    const root = path.join(tmpRoot, 'preview-workspace');
    const outside = path.join(tmpRoot, 'preview-outside');
    fs.mkdirSync(root);
    fs.mkdirSync(outside);
    const filename = "a file ' (1).txt";
    fs.writeFileSync(path.join(root, filename), 'one\ntwo\n');
    fs.writeFileSync(path.join(root, 'binary'), Buffer.from([65, 0, 66]));
    fs.writeFileSync(path.join(root, 'large'), 'a'.repeat(MAX_PREVIEW_BYTES - 1) + '\u00e9\n');
    fs.writeFileSync(path.join(root, 'empty'), '');
    fs.writeFileSync(path.join(outside, 'private.txt'), 'synthetic outside data');
    fs.symlinkSync(outside, path.join(root, 'escape'), process.platform === 'win32' ? 'junction' : 'dir');
    if (process.platform !== 'win32') fs.symlinkSync(filename, path.join(root, 'alias'));
    const gitExec = process.platform === 'win32' ? execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim() : '';
    const shell = gitExec ? path.resolve(gitExec, '../../..', 'bin/sh.exe') : 'sh';
    const toPosix = (value) => process.platform === 'win32'
      ? value.replace(/^([a-z]):\\/i, (_, drive) => '/' + drive.toLowerCase() + '/').replaceAll('\\', '/')
      : value;
    const spawn = childProcess.spawn;
    let wire;
    const replacement = mock.method(childProcess, 'spawn', (command, args, options) => {
      assert.equal(command, 'ssh');
      assert.ok(args.includes('example.test'));
      assert.match(args.at(-1), /^sh -c /);
      assert.match(args.at(-1), /\/proc\/\$\$\/fd\/3/);
      return wire === undefined
        ? spawn(shell, ['-c', args.at(-1)], options)
        : spawn(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', wire], options);
    });
    syncBuiltinESMExports();
    try {
      const runner = new HostRunner();
      const params = { host: { type: 'ssh', sshTarget: 'example.test' }, rootCwd: toPosix(root) };
      const read = (remotePath, rest) => runner.readRemoteFile({ ...params, remotePath, ...rest });
      assert.deepEqual(await read(filename), { content: 'one\ntwo\n', totalLines: 2, truncated: false, binary: false, size: 8 });
      assert.equal((await read(toPosix(path.join(root, filename)))).content, 'one\ntwo\n');
      assert.equal((await read('empty')).totalLines, 0);
      assert.equal((await read('binary')).binary, true);
      assert.deepEqual(await read('large'), {
        content: 'a'.repeat(MAX_PREVIEW_BYTES - 1), size: MAX_PREVIEW_BYTES + 2,
        binary: false, truncated: true, totalLines: 1,
      });
      await assert.rejects(read('escape/private.txt'), { code: 'OUTSIDE_WORKSPACE' });
      await assert.rejects(read(toPosix(path.join(outside, 'private.txt'))), { code: 'OUTSIDE_WORKSPACE' });
      await assert.rejects(read('missing'), { code: 'NOT_FOUND' });
      await assert.rejects(read(filename, { rootCwd: toPosix(path.join(root, 'absent')) }), { code: 'ROOT_NOT_FOUND' });
      if (process.platform !== 'win32') await assert.rejects(read('alias'), { code: 'NOT_FOUND' });
      const sshCalls = replacement.mock.callCount();
      await assert.rejects(read(filename, { host: { type: 'local' } }), /SSH host required/);
      await assert.rejects(read('//example.test/share'), /Invalid remote path/);
      assert.equal(replacement.mock.callCount(), sshCalls);
      wire = 'Welcome to Ubuntu 24.04\nLast login: Mon Dec 1\nDSH_FILE_V1 1\nYQ==\n';
      assert.deepEqual(await read(filename), { content: 'a', totalLines: 1, truncated: false, binary: false, size: 1 });
      for (wire of ['bannerDSH_FILE_V1 1\nYQ==\n', 'DSH_FILE_V1 1\nYR==\n', 'DSH_FILE_V1 2\nYQ==\n',
        'DSH_FILE_V1 1\nYQ===\n', 'DSH_FILE_V1 1\nY Q==\n', 'DSH_FILE_V1 1\nYQ==\nextra', 'DSH_FILE_V1 9007199254740992\nYQ==']) {
        await assert.rejects(read(filename), /Invalid remote preview response/);
      }
      wire = 'DSH_FILE_V1 500\n' + 'AA=='.repeat(100);
      await assert.rejects(read(filename, { maxBytes: 1 }), /Remote file read failed/);
    } finally {
      replacement.mock.restore();
      syncBuiltinESMExports();
    }
  });

  await test('The file-read route authorizes only the linked SSH workspace and maps preview results', async () => {
    const dataDir = path.join(tmpRoot, 'preview-api');
    const seed = new BridgeStore({ dataDir });
    const host = seed.upsertHost({ type: 'ssh', name: 'Example SSH', sshTarget: 'example.test', platform: 'linux/x64' });
    const cwd = '/workspace/demo';
    const localAnchor = path.join(dataDir, 'demo-anchor');
    fs.mkdirSync(localAnchor);
    const mount = seed.addMountRecord({ id: 'mount-demo', hostId: host.id, remotePath: cwd, localAnchor });
    for (const id of ['session-live', 'session-stored']) seed.setLink(id, { engine: 'codex', hostId: host.id, cwd, mountId: mount.id });
    seed.setLink('session-stale', { engine: 'codex', hostId: host.id, cwd: '/workspace/other' });
    const agents = new Map(['session-live', 'session-stale', 'session-unlinked', 'session-local'].map((id) => [
      id, { session: { header: { cwd: id === 'session-local' ? tmpRoot : localAnchor } } },
    ]));
    let fetchPreview;
    const sessionPersistence = { inspect: async (id) => id === 'session-stored' ? { header: { cwd: localAnchor } } : null };
    const plugin = mountTestPlugin(dataDir, { overrides: {
      agents,
      sessionPersistence,
      connection: { fetch: { register(route) {
        if (route.path.endsWith('/files/read')) {
          assert.deepEqual(route.methods, ['POST']);
          fetchPreview = route.fetch;
        }
        return () => {};
      } } },
    } });
    const reader = mock.method(HostRunner.prototype, 'readRemoteFile', async ({ host: remote, rootCwd, remotePath }) => {
      assert.equal(remote.id, host.id);
      assert.equal(rootCwd, cwd);
      const failures = { outside: 'OUTSIDE_WORKSPACE', root: 'ROOT_NOT_FOUND', missing: 'NOT_FOUND', error: 'ERROR' };
      if (failures[remotePath]) throw Object.assign(new Error('internal test failure'), { code: failures[remotePath] });
      if (remotePath === 'binary') return { binary: true, size: 3, totalLines: 0, truncated: false };
      return { content: 'ok\n', binary: false, size: 3, totalLines: 1, truncated: false };
    });
    try {
      const headers = { host: 'localhost:3080', origin: 'http://localhost:3080', 'content-type': 'application/json' };
      const request = (body, extra = {}, base = 'http://dsh.internal') => fetchPreview(new Request(base + '/api/agent-bridge/files/read', {
        method: 'POST', headers: { ...headers, ...extra },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }));
      const params = { sessionId: 'session-live', path: './code.txt', lineStart: 1, lineEnd: 3 };
      const originCases = [
        ['http://127.0.0.1:3080', { host: '127.0.0.1:3080', 'x-forwarded-for': '203.0.113.9' }],
        ['http://attacker.example:3080', { host: 'attacker.example:3080' }],
      ];
      for (const [origin, headers] of originCases) {
        const forbidden = await request(params, { ...headers, origin, 'sec-fetch-site': 'same-origin' }, origin);
        assert.equal(forbidden.status, 403, origin);
        assert.deepEqual(await forbidden.json(), { ok: false, errorKey: 'preview.error.origin' });
      }
      for (const [response, status] of [
        [await request(params, { 'sec-fetch-site': 'same-site' }), 403],
        [await request(params, { 'content-type': 'text/plain' }), 415],
        [await request('{ bad JSON'), 400],
        ...await Promise.all(['session-local', 'session-stale', 'session-unlinked', 'session-unknown'].map(async (id, i) =>
          [await request({ ...params, sessionId: id }), i === 3 ? 404 : 403])),
      ]) assert.equal(response.status, status);
      for (const invalid of [
        { sessionId: '../session-live' }, { path: '' }, { path: 123 }, { path: '\\\\example.test\\share' },
        { path: '/abc\n' }, { path: '/abc\r' }, { path: '/abc\0' }, { lineStart: 0 }, { lineStart: 1.5 },
        { lineStart: 5, lineEnd: 2 }, { lineStart: undefined }, { lineEnd: 9007199254740992 },
      ]) assert.equal((await request({ ...params, ...invalid })).status, 400);
      assert.equal(reader.mock.callCount(), 0);
      const response = await request(params);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await response.json(), {
        ok: true, isRemote: true, hostLabel: host.name, path: './code.txt', displayPath: './code.txt',
        binary: false, truncated: false, size: 3, totalLines: 1, content: 'ok\n', lineStart: 1, lineEnd: 3,
      });
      const binary = await (await request({ sessionId: 'session-stored', path: 'binary' })).json();
      assert.equal(binary.binary, true);
      assert.equal(Object.hasOwn(binary, 'content'), false);
      assert.equal(binary.lineStart, null);
      sessionPersistence.read = sessionPersistence.inspect;
      delete sessionPersistence.inspect;
      assert.equal((await request({ sessionId: 'session-stored', path: 'binary' })).status, 200);
      for (const [path, status, key] of [['outside', 403, 'outside'], ['root', 404, 'workspace'], ['missing', 404, 'missing'], ['error', 502, 'read']]) {
        const failure = await request({ ...params, path });
        assert.equal(failure.status, status);
        assert.deepEqual(await failure.json(), { ok: false, errorKey: 'preview.error.' + key });
      }
    } finally {
      reader.mock.restore();
      await plugin.cleanup();
    }
  });

  await test('Store resolves $DSH_HOME and persists hosts/settings/links atomically', () => {
    const fakeHome = path.join(tmpRoot, 'dsh-home');
    assert.equal(resolveDshHome({ DSH_HOME: fakeHome }), path.resolve(fakeHome));
    assert.equal(
      resolveDataDir({}, { DSH_HOME: fakeHome }),
      path.join(path.resolve(fakeHome), 'plugins-data', 'dsh-multi-agent')
    );

    const dataDir = path.join(tmpRoot, 'store-1');
    const store = new BridgeStore({ dataDir });
    assert.equal(store.getPresetId(), 'external-agent');
    assert.equal(store.getHosts().length, 1);
    assert.equal(store.getHosts()[0].id, 'local');

    const added = store.upsertHost({
      name: 'GPU Server',
      sshTarget: 'gpu-box',
      env: { HTTP_PROXY: 'http://127.0.0.1:1080', 'INVALID KEY': 'x' },
    });
    assert.equal(added.type, 'ssh');
    assert.equal(added.sshTarget, 'gpu-box');
    assert.deepEqual(added.env, { HTTP_PROXY: 'http://127.0.0.1:1080' });

    assert.throws(() => store.deleteHost('local'));

    store.setLink('sess-1', {
      engine: 'antigravity',
      hostId: added.id,
      acpSessionId: 'acp-abc',
      cwd: '/srv/work',
      model: 'gemini-4-neon-high',
      mode: 'accept-edits',
    });

    // Reload from disk
    const reloaded = new BridgeStore({ dataDir });
    assert.equal(reloaded.getHosts().length, 2);
    assert.equal(reloaded.getHost(added.id)?.sshTarget, 'gpu-box');
    assert.equal(reloaded.getLink('sess-1')?.acpSessionId, 'acp-abc');
    assert.deepEqual(sanitizeEnvMap('HTTP_PROXY=http://127.0.0.1:7890\n# comment\nNO_PROXY=localhost'), {
      HTTP_PROXY: 'http://127.0.0.1:7890',
      NO_PROXY: 'localhost',
    });
  });

  await test('HostRunner POSIX quoting, SSH spawn spec, and safe remote auth cleanup guards', () => {
    assert.equal(shellQuote("a'b c"), `'a'\\''b c'`);
    assert.equal(posixPathExpr('~/.dsh-agent-bridge/auth/antigravity'), `"$HOME"/'` + `.dsh-agent-bridge/auth/antigravity'`);
    assert.equal(posixPathExpr('/srv/project dir'), `'/srv/project dir'`);

    const localSpec = buildAcpSpawnSpec({
      host: { id: 'local', type: 'local', name: 'Local', cliPaths: { antigravity: '/usr/bin/agy' }, env: { HTTP_PROXY: 'http://127.0.0.1:1080' } },
      authDir: '/tmp/isolated-auth',
      login: true,
      initialCwd: tmpRoot,
    });
    assert.equal(localSpec.command, '/usr/bin/agy');
    assert.deepEqual(localSpec.args, ['acp', '--gemini-dir', '/tmp/isolated-auth', '--app-data-dir', 'antigravity-acp', '--login']);
    assert.equal(localSpec.env.HTTP_PROXY, 'http://127.0.0.1:1080');
    assert.equal(localSpec.cwd, tmpRoot);

    const sshSpec = buildAcpSpawnSpec({
      host: {
        id: 'node-a',
        type: 'ssh',
        name: 'Node A',
        sshTarget: 'node-a',
        cliPaths: {},
        env: { HTTPS_PROXY: 'http://127.0.0.1:1080' },
      },
      authDir: '~/.dsh-agent-bridge/auth/antigravity',
      login: false,
      initialCwd: '/srv/project-a',
    });
    assert.equal(sshSpec.command, 'ssh');
    assert.ok(sshSpec.args.includes('BatchMode=yes'));
    assert.ok(sshSpec.args.includes('node-a'));
    const remoteScript = sshSpec.args[sshSpec.args.length - 1];
    assert.match(remoteScript, /--gemini-dir "\$AUTH_DIR"/);
    assert.match(remoteScript, /--app-data-dir 'antigravity-acp'/);
    assert.match(remoteScript, /export HTTPS_PROXY='http:\/\/127\.0\.0\.1:1080';/);
    assert.match(remoteScript, /cd '\/srv\/project-a' 2>\/dev\/null \|\| true; exec "\$CLI"/);

    assert.equal(isSafeRemovableRemoteAuthDir('/'), false);
    assert.equal(isSafeRemovableRemoteAuthDir('~'), false);
    assert.equal(isSafeRemovableRemoteAuthDir('/home/user'), false);
    assert.equal(isSafeRemovableRemoteAuthDir('~/.gemini'), false);
    assert.equal(isSafeRemovableRemoteAuthDir('/var/data/custom/auth'), false);
    assert.equal(isSafeRemovableRemoteAuthDir('~/.dsh-agent-bridge/auth/../.ssh'), false);
    assert.equal(isSafeRemovableRemoteAuthDir('~/.dsh-agent-bridge/auth/antigravity'), true);
    assert.equal(isSafeRemovableRemoteAuthDir('/home/dev/.dsh-agent-bridge/auth/codex'), true);
  });

  await test('SSH config parser discovers concrete hosts, merges shared stanzas, supports Include, and tags git hosts', () => {
    const sampleConfig = [
      '# Shared defaults',
      'Host gpu-a gpu-b',
      '  User alice',
      '  IdentityFile ~/.ssh/id_ed25519',
      '',
      'Host gpu-a GPU-A',
      '  HostName 10.0.0.10',
      '  Port 2222',
      '',
      'Host gpu-b 10.0.0.11',
      '  HostName 10.0.0.11',
      '  ProxyJump bastion',
      '',
      'Host github.com',
      '  User git',
      '  HostName ssh.github.com',
      '',
      'Host *',
      '  ServerAliveInterval 60',
    ].join('\n');

    const parsed = parseSshConfigText(sampleConfig);
    assert.deepEqual(parsed.map((h) => h.alias), ['gpu-a', 'gpu-b', 'github.com']);
    assert.equal(parsed[0].endpoint, 'alice@10.0.0.10:2222');
    assert.equal(parsed[0].hasIdentityFile, true);
    assert.equal(parsed[1].proxyJump, 'bastion');
    assert.equal(parsed[1].isGitHost, false);
    assert.equal(parsed[2].isGitHost, true);

    // Test Include expansion on disk
    const fakeSshDir = path.join(tmpRoot, 'ssh-inc', '.ssh');
    const confD = path.join(fakeSshDir, 'conf.d');
    fs.mkdirSync(confD, { recursive: true });
    fs.writeFileSync(path.join(confD, 'extra.conf'), 'Host lab-box\n  HostName 192.168.1.50\n  User dev\n', 'utf8');
    fs.writeFileSync(path.join(fakeSshDir, 'config'), 'Include conf.d/*.conf\nHost main-box\n  HostName 10.1.1.1\n', 'utf8');
    const diskRes = listSshConfigHosts({ homeDir: path.join(tmpRoot, 'ssh-inc') });
    assert.equal(diskRes.exists, true);
    assert.deepEqual(diskRes.hosts.map((h) => h.alias), ['lab-box', 'main-box']);
    assert.equal(diskRes.hosts[0].endpoint, 'dev@192.168.1.50');
  });

  await test('AuthManager URL/email extraction and local start -> submit -> logout lifecycle', async () => {
    const sample = 'Open this link:\n\n  https://accounts.google.com/o/oauth2/auth?client_id=123&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback\n\nPaste code:';
    assert.equal(
      extractOAuthUrl(sample),
      'https://accounts.google.com/o/oauth2/auth?client_id=123&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback'
    );
    assert.equal(extractAccountEmail('Authenticated as alice@example.com successfully'), 'alice@example.com');
    assert.equal(extractAccountEmail('1071-abc.apps.googleusercontent.com'), null);

    // Create a mock CLI script driven via node
    const dataDir = path.join(tmpRoot, 'auth-store');
    const mockCli = path.join(tmpRoot, 'mock-agy.mjs');
    fs.writeFileSync(
      mockCli,
      [
        'import fs from "node:fs";',
        'import path from "node:path";',
        'const gIdx = process.argv.indexOf("--gemini-dir");',
        'const dir = gIdx >= 0 ? process.argv[gIdx + 1] : ".";',
        'console.log("Open this link:\\n  https://accounts.google.com/o/oauth2/auth?state=test-xyz\\nThen paste:");',
        'let buf = "";',
        'process.stdin.on("data", (d) => {',
        '  buf += d.toString("utf8");',
        '  if (buf.includes("\\n")) {',
        '    fs.mkdirSync(dir, { recursive: true });',
        '    fs.writeFileSync(path.join(dir, "token.json"), JSON.stringify({ code: buf.trim() }));',
        '    console.log("Logged in as demo.user@example.com");',
        '    process.exit(0);',
        '  }',
        '});',
      ].join('\n'),
      'utf8'
    );

    const store = new BridgeStore({ dataDir });
    const fakeRunner = {
      buildAcpSpawnSpec({ authDir }) {
        return {
          command: process.execPath,
          args: [mockCli, 'acp', '--gemini-dir', authDir, '--app-data-dir', 'antigravity-acp', '--login'],
          env: { ...process.env },
        };
      },
    };

    const auth = new AuthManager({ store, hostRunner: fakeRunner });
    const localHost = store.getLocalHost();
    assert.equal(auth.isAuthorizedForRun(localHost, 'antigravity'), false);

    const flow = await auth.startLogin('local', 'antigravity');
    assert.equal(flow.authUrl, 'https://accounts.google.com/o/oauth2/auth?state=test-xyz');
    assert.equal(auth.getAuthStatus(localHost, 'antigravity').status, 'pending');

    const submitted = await auth.submitLogin(flow.flowId, 'https://antigravity.google/oauth-callback?code=FAKECODE');
    assert.equal(submitted.ok, true);
    assert.equal(submitted.auth.status, 'logged_in');
    assert.equal(submitted.auth.account, 'demo.user@example.com');
    assert.equal(auth.isAuthorizedForRun(localHost, 'antigravity'), true);

    const isolatedDir = store.getAuthDirForHost(localHost, 'antigravity');
    assert.equal(fs.existsSync(path.join(isolatedDir, 'token.json')), true);

    let disposedHost = null;
    await auth.logout('local', 'antigravity', async (hid) => {
      disposedHost = hid;
    });
    assert.equal(disposedHost, 'local');
    assert.equal(auth.isAuthorizedForRun(localHost, 'antigravity'), false);
    assert.equal(fs.existsSync(isolatedDir), false);
    auth.dispose();
  });

  await test('MountManager remote validation, anchor creation, routing, and unmount cleanup', async () => {
    const dataDir = path.join(tmpRoot, 'mount-store');
    const store = new BridgeStore({ dataDir });
    const remoteHost = store.upsertHost({ name: 'ComputeNode', sshTarget: 'compute-node' });

    const workspaces = new Map();
    let wsSeq = 1;
    const mockWsReg = {
      async create(wsPath, title) {
        const canonical = fs.realpathSync(wsPath);
        for (const existing of workspaces.values()) {
          if (existing.path === canonical) return existing;
        }
        const ws = { id: `ws-${wsSeq++}`, path: canonical, title };
        workspaces.set(ws.id, ws);
        return ws;
      },
      async delete(id) {
        return workspaces.delete(id);
      },
      get(id) {
        return workspaces.get(id);
      },
      list() {
        return [...workspaces.values()];
      },
    };

    const mockRunner = {
      async checkRemoteDirectory({ remotePath }) {
        if (remotePath.includes('missing')) return { ok: false, error: 'not found' };
        return { ok: true, canonicalPath: remotePath.replace(/\/+$/, '') };
      },
    };

    const mm = new MountManager({ store, hostRunner: mockRunner, workspaceRegistry: mockWsReg });

    await assert.rejects(() => mm.addMount({ hostId: remoteHost.id, remotePath: '/srv/missing', title: 'Bad' }));

    const m1 = await mm.addMount({
      hostId: remoteHost.id,
      remotePath: '/srv/projects/research/',
      title: 'ComputeNode · Research',
    });
    assert.equal(m1.remotePath, '/srv/projects/research');
    assert.equal(m1.inSidebar, true);
    assert.equal(workspaces.size, 1);
    assert.equal(fs.existsSync(path.join(m1.localAnchor, '.dsh-remote-mount.json')), true);

    // Exact anchor route
    const rExact = mm.resolveRouteForCwd(m1.localAnchor);
    assert.equal(rExact.ok, true);
    assert.equal(rExact.isRemote, true);
    assert.equal(rExact.hostId, remoteHost.id);
    assert.equal(rExact.cwd, '/srv/projects/research');

    // Nested subdir route
    const nested = path.join(m1.localAnchor, 'sub', 'nested');
    const rSub = mm.resolveRouteForCwd(nested);
    assert.equal(rSub.ok, true);
    assert.equal(rSub.isRemote, true);
    assert.equal(rSub.cwd, '/srv/projects/research/sub/nested');

    // Local existing dir route
    const localDir = path.join(tmpRoot, 'local-project');
    fs.mkdirSync(localDir, { recursive: true });
    const rLocal = mm.resolveRouteForCwd(localDir);
    assert.equal(rLocal.ok, true);
    assert.equal(rLocal.isRemote, false);
    assert.equal(rLocal.hostId, 'local');

    // Missing local dir rejected
    const rMissing = mm.resolveRouteForCwd(path.join(tmpRoot, 'does-not-exist-xyz'));
    assert.equal(rMissing.ok, false);
    assert.equal(rMissing.code, 'INVALID_DIRECTORY');

    // Unmount cleans sidebar + anchor dir
    const anchorPath = m1.localAnchor;
    await mm.removeMount(m1.id);
    assert.equal(workspaces.size, 0);
    assert.equal(store.getMounts().length, 0);
    assert.equal(fs.existsSync(anchorPath), false);
  });

  await test('PermissionBridge maps all DSH presets and Plan Mode accurately', () => {
    assert.equal(mapToAcpMode({ planActive: true, preset: 'danger-full-access' }), 'plan');
    assert.equal(mapToAcpMode({ planActive: false, preset: 'read-only' }), 'plan');
    assert.equal(mapToAcpMode({ planActive: false, sandbox: 'read-only' }), 'plan');
    assert.equal(mapToAcpMode({ planActive: false, preset: 'workspace-write' }), 'accept-edits');
    assert.equal(mapToAcpMode({ planActive: false, preset: 'danger-full-access' }), 'auto');
    assert.equal(mapToAcpMode({ planActive: false, preset: 'auto' }), 'auto');
    assert.equal(mapToAcpMode({}), 'accept-edits');

    assert.deepEqual(mapToCodexPolicy({ planActive: true }), { sandbox: 'read-only', approvalPolicy: 'on-request' });
    assert.deepEqual(mapToCodexPolicy({ preset: 'danger-full-access' }), { sandbox: 'danger-full-access', approvalPolicy: 'never' });

    const mockCtx = {
      planMode: { selectedActive: (s) => s._plan },
      permissionPresets: {
        current: (s) => s._preset,
        permissionState: (s) => ({
          preset: s._preset,
          sandbox: s._sandbox,
          approval: s._approval ?? (s._preset === 'danger-full-access' ? 'never' : 'ask'),
        }),
      },
      get(k) { return this[k]; },
    };

    assert.equal(resolveAcpModeForAgent(mockCtx, { session: { _plan: false, _preset: 'workspace-write', _sandbox: 'workspace-write' } }).mode, 'accept-edits');
    assert.equal(resolveAcpModeForAgent(mockCtx, { session: { _plan: true, _preset: 'workspace-write', _sandbox: 'workspace-write' } }).mode, 'plan');
    assert.equal(resolveAcpModeForAgent(mockCtx, { session: { _plan: false, _preset: 'danger-full-access', _sandbox: 'danger-full-access' } }).mode, 'auto');
    assert.equal(resolveAcpModeForAgent(mockCtx, { session: { _plan: false, _preset: 'danger-full-access', _sandbox: 'danger-full-access', _approval: 'ask' } }).mode, 'accept-edits');
    assert.deepEqual(readSessionPermissions(null, null), { planActive: false, preset: null, sandbox: null, approval: null });

    // Real Cordis Context throws when reading uninjected service getters directly
    // (e.g. `ctx.planMode` after `ctx.get('planMode')` returns undefined); optional
    // lookups must stay on `ctx.get(...)` and never trip fail-closed Plan Mode.
    const strictCordisCtx = {
      get(name) {
        if (name === 'permissionPresets') {
          return {
            current: () => 'danger-full-access',
            permissionState: () => ({ preset: 'danger-full-access', sandbox: 'danger-full-access', approval: 'never' }),
          };
        }
        return undefined;
      },
      get planMode() {
        throw new Error('cannot get property "planMode" without inject');
      },
      get permissionPresets() {
        throw new Error('cannot get property "permissionPresets" without inject');
      },
    };
    const cordisPerm = resolveAcpModeForAgent(strictCordisCtx, { session: { log: [] } });
    assert.equal(cordisPerm.planActive, false);
    assert.equal(cordisPerm.preset, 'danger-full-access');
    assert.equal(cordisPerm.mode, 'auto');
  });

  await test('AntigravityDriver catalog aggregation, reasoning efforts, and deterministic tool trajectory', async () => {
    const groups = buildGroupedCatalog(DEFAULT_ANTIGRAVITY_MODELS);
    assert.equal(groups.length, 8);
    assert.equal(groups.some((g) => g.id === 'gemini-4-argon'), false);

    const neon = groups.find((g) => g.id === 'gemini-4-neon');
    assert.ok(neon);
    assert.deepEqual(neon.efforts.map((e) => e.id), ['low', 'medium', 'high', 'xhigh']);
    assert.deepEqual(neon.efforts.map((e) => e.name), ['Low', 'Medium', 'High', 'XHigh']);
    assert.equal(neon.defaultEffort, 'high');

    const singleEffort = buildGroupedCatalog([{ modelId: 'gpt-oss-120b-medium', name: 'GPT-OSS 120B (Medium)' }]);
    assert.equal(singleEffort.length, 1);
    assert.equal(singleEffort[0].id, 'gpt-oss-120b-medium');
    assert.equal(singleEffort[0].efforts, null);

    // Deterministic tool trajectory formatting (clean, emoji-free)
    const lineRun = formatToolTrajectoryEntry({
      name: 'run_command',
      status: 'running',
      rawInput: { command: 'pytest -q tests/' },
    });
    assert.equal(lineRun, '运行命令 · pytest -q tests/ …');

    const lineFail = formatToolTrajectoryEntry({
      kind: 'edit',
      status: 'failed',
      locations: [{ path: '/srv/app/main.py', line: 42 }],
      error: { message: 'Permission denied on /srv/app/main.py' },
    });
    assert.ok(lineFail.includes('编辑 · /srv/app/main.py:42 [失败]'));
    assert.ok(lineFail.includes('> error: Permission denied on /srv/app/main.py'));

    // Prompt extraction ignores runtime-context
    const prompt = extractLatestUserPrompt([
      { role: 'user', content: 'old question' },
      { role: 'assistant', content: 'old answer' },
      { role: 'user', source: { kind: 'runtime-context' }, content: 'system note' },
      { role: 'user', content: [{ type: 'text', text: 'check README' }, { type: 'file', attachment: { path: '/tmp/a.txt' } }] },
    ]);
    assert.equal(prompt, 'check README\n\n[Attached file: /tmp/a.txt]');

    // Session title parser unwraps DSH JSON message-array payloads cleanly
    assert.equal(
      extractPurposeTitle([
        { role: 'user', content: 'Generate the session title\n[{"seq":8,"text":"请只读运行 hostname 和 pwd"}]' },
      ], 'Codex 对话'),
      '请只读运行 hostname 和 pwd'
    );
  });

  await test('Host plugin apply() registers the adapter and API routes and syncs blank sessions', async () => {
    const dataDir = path.join(tmpRoot, 'host-plugin-test');
    const registeredRoutes = new Map();
    const eventListeners = new Map();
    let registeredAdapter = null;
    let registeredProviders = null;

    const fakeAgent = {
      id: 'sess-blank',
      session: { id: 'sess-blank', header: { cwd: tmpRoot } },
      _model: { provider: 'deepseek', model: 'deepseek-chat' },
      model: {
        current() { return fakeAgent._model; },
        select(sel) { fakeAgent._model = sel; },
      },
    };
    let activePreset = 'default';

    const mockCtx = {
      logger: { info() {}, warn() {}, error() {} },
      llm: {
        registerAdapter(providers, adapter) {
          registeredProviders = providers;
          registeredAdapter = adapter;
          return () => {};
        },
        async listModels() {
          return [{ provider: 'deepseek', id: 'deepseek-chat', name: 'DeepSeek Chat' }];
        },
      },
      agents: {
        get(id) { return id === fakeAgent.id ? fakeAgent : undefined; },
        turnBoundaryOf() { return { openTurnStartSeq: null, lastTurn: 0 }; },
      },
      agentPresets: {
        presetForSession() { return activePreset; },
        list() { return [{ id: 'default' }, { id: 'external-agent' }]; },
        async select(_agent, presetId) { activePreset = presetId; },
      },
      connection: {
        fetch: {
          register(route) {
            registeredRoutes.set(route.path, route);
            return () => registeredRoutes.delete(route.path);
          },
        },
      },
      get(key) { return this[key]; },
      inject(deps, cb) {
        if (deps.every((d) => this[d])) cb(this);
      },
      effect(fn) { fn(); return () => {}; },
      on(ev, fn) {
        if (!eventListeners.has(ev)) eventListeners.set(ev, []);
        eventListeners.get(ev).push(fn);
      },
      emit() {},
    };

    applyPlugin(mockCtx, { dataDir });

    assert.deepEqual(registeredProviders, ['antigravity', 'codex']);
    assert.ok(registeredAdapter);
    assert.equal(registeredRoutes.size, 27);
    assert.ok(registeredRoutes.has('/api/agent-bridge/files/read'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/hosts/quota'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/state'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/runtime/reclaim'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/runtime/restart'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/ssh/hosts'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/hosts/list-dirs'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/hosts/mkdir'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/hosts/migrate-remote-auth'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/auth/start'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/auth/submit'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/auth/logout'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/mounts/add'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/mounts/reattach'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/mounts/remove'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/events'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/btw/events'));
    // Legacy self-built BTW sidebar APIs are retired in v1.5
    assert.equal(registeredRoutes.has('/api/agent-bridge/btw/state'), false);
    assert.equal(registeredRoutes.has('/api/agent-bridge/btw/config'), false);
    assert.equal(registeredRoutes.has('/api/agent-bridge/btw/ask'), false);
    assert.equal(registeredRoutes.has('/api/agent-bridge/btw/stop'), false);
    assert.equal(registeredRoutes.has('/api/agent-bridge/btw/clear'), false);
    assert.ok(registeredRoutes.has('/api/agent-bridge/btw-node/info'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/btw-node/extract'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/btw-node/send-back'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/btw-node/spawn'));
    assert.ok(registeredRoutes.has('/api/agent-bridge/btw-node/promote-link'));

    // Verify lightweight SSE event stream on /events and compatibility alias /btw/events
    for (const ssePath of ['/api/agent-bridge/events', '/api/agent-bridge/btw/events']) {
      const sseAc = new AbortController();
      const sseRes = await registeredRoutes.get(ssePath).fetch(
        new Request(`http://dsh.internal${ssePath}?sessionId=sess-blank`, { signal: sseAc.signal })
      );
      assert.equal(sseRes.status, 200);
      assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
      const sseReader = sseRes.body.getReader();
      const firstChunk = await sseReader.read();
      assert.equal(firstChunk.done, false);
      assert.match(new TextDecoder().decode(firstChunk.value), /: connected/);
      sseAc.abort();
      await sseReader.cancel().catch(() => {});
    }

    // Test GET /api/agent-bridge/state
    const stateRes = await registeredRoutes.get('/api/agent-bridge/state').fetch(new Request('http://dsh.internal/api/agent-bridge/state'));
    assert.equal(stateRes.status, 200);
    const stateJson = await stateRes.json();
    assert.equal(stateJson.ok, true);
    assert.equal(stateJson.state.engines.antigravity.models.length, buildGroupedCatalog(DEFAULT_ANTIGRAVITY_MODELS).length);
    assert.equal(stateJson.state.engines.codex.implemented, true);
    assert.equal(stateJson.state.engines.codex.models.length, DEFAULT_CODEX_MODELS.length);
    assert.equal(stateJson.state.hosts[0].id, 'local');
    assert.deepEqual(stateJson.state.ui, { showSidebarEntry: false });
    const postSettings = registeredRoutes.get('/api/agent-bridge/settings').fetch;
    for (const showSidebarEntry of [true, false]) {
      const response = await postSettings(new Request('http://dsh.internal/api/agent-bridge/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ui: { showSidebarEntry } }),
      }));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).state.ui.showSidebarEntry, showSidebarEntry);
      assert.equal(new BridgeStore({ dataDir }).getConfig().ui.showSidebarEntry, showSidebarEntry);
    }

    // Test blank-session sync: switching preset to external-agent switches model to antigravity
    activePreset = 'external-agent';
    for (const fn of eventListeners.get('agent-preset/selected') || []) {
      fn('sess-blank', 'external-agent');
    }
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(fakeAgent._model.provider, 'antigravity');

    // Switching back to standard preset switches model away from antigravity
    activePreset = 'default';
    for (const fn of eventListeners.get('agent-preset/selected') || []) {
      fn('sess-blank', 'default');
    }
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(fakeAgent._model.provider, 'deepseek');

    // Selecting antigravity model on blank session auto-switches preset to external-agent
    fakeAgent._model = { provider: 'antigravity', model: 'gemini-4-neon', reasoningEffort: 'high' };
    for (const fn of eventListeners.get('session/event') || []) {
      fn(fakeAgent.session, { type: 'model/selection', data: { provider: 'antigravity', model: 'gemini-4-neon' } });
    }
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(activePreset, 'external-agent');

    // Unauthenticated stream call fails cleanly with INVALID_REQUEST
    const prepared = await registeredAdapter.prepareCall('antigravity', 'gemini-4-neon');
    assert.equal(prepared.model.reasoning.efforts.length, 4);
    const chunks = [];
    for await (const c of prepared.stream({
      sessionId: 'sess-blank',
      model: 'gemini-4-neon',
      reasoningEffort: 'high',
      messages: [{ role: 'user', content: 'hello' }],
    })) {
      chunks.push(c);
    }
    assert.equal(chunks[chunks.length - 1].reason.kind, 'error');
    assert.equal(chunks[chunks.length - 1].reason.failure.code, 'INVALID_REQUEST');
    assert.match(chunks[chunks.length - 1].reason.failure.message, /not signed in/i);
  });

  await test('CommandsBridge registers per-agent scoped /btw, /compact, Antigravity commands, and dynamic updates', async () => {
    const dataDir = path.join(tmpRoot, 'cmd-bridge-test');
    const store = new BridgeStore({ dataDir });
    const registered = new Map();
    const steered = [];
    const openedSubagents = [];
    let btwSpawnCalls = 0;
    let compactCalls = 0;

    const fakeDriver = {
      isEnabled: () => true,
      async runCompact({ instructions }) {
        compactCalls++;
        return { text: `COMPACTED: ${instructions || 'default'}` };
      },
    };

    const fakeSubagentBridge = {
      canSpawnNativeBtw: () => true,
      async spawnBtwNode(parentSid, opts) {
        btwSpawnCalls++;
        return {
          parentSessionId: parentSid,
          childId: `btw-child-${btwSpawnCalls}`,
          label: `[BTW] ${opts.question}`,
          target: opts.target || 'antigravity',
          model: 'gemini-4-neon',
          mode: 'continuable',
        };
      },
    };

    const fakeAgent = {
      id: 'sess-cmd',
      session: { id: 'sess-cmd' },
      steer(msg) { steered.push(msg); },
      ctx: {
        inject(deps, cb) {
          if (deps.includes('commands')) {
            const effects = [];
            cb({
              commands: {
                find(_agent, name) { return name === 'plan' ? { name: 'plan' } : undefined; },
                register(def) {
                  registered.set(def.name, def);
                  return () => registered.delete(def.name);
                },
              },
              effect(fn) {
                const cleanup = fn();
                if (typeof cleanup === 'function') effects.push(cleanup);
              },
            });
            return () => {
              for (const fn of effects) fn();
            };
          }
        },
      },
    };

    const bridge = new CommandsBridge({
      ctx: {},
      store,
      driver: fakeDriver,
      subagentBridge: fakeSubagentBridge,
      onOpenSubagent: (ev) => openedSubagents.push(ev),
    });

    // Standard preset -> should NOT bind Antigravity commands
    bridge.syncAgent(fakeAgent, 'default');
    assert.equal(registered.size, 0);

    // External preset -> binds /btw, /compact, /goal, /grill-me, /learn, /boost, etc.
    bridge.syncAgent(fakeAgent, 'external-agent');
    assert.ok(registered.has('btw'));
    assert.ok(registered.has('compact'));
    assert.ok(registered.has('goal'));
    assert.ok(registered.has('grill-me'));
    assert.ok(registered.has('learn'));
    assert.ok(registered.has('boost'));
    assert.equal(registered.has('plan'), false); // preserves DSH native /plan

    // Test /btw empty error + native [BTW] node spawn + onOpenSubagent callback
    const btwEmpty = await registered.get('btw').handler({ agent: fakeAgent, rawInput: '   ' });
    assert.equal(btwEmpty.kind, 'error');
    const btwOk = await registered.get('btw').handler({ agent: fakeAgent, rawInput: 'what is x?' });
    assert.equal(btwOk.kind, 'success');
    assert.match(btwOk.text, /Opened side conversation/i);
    assert.equal(btwSpawnCalls, 1);
    assert.equal(openedSubagents.length, 1);
    assert.equal(openedSubagents[0].childId, 'btw-child-1');

    // Test /compact
    const compOk = await registered.get('compact').handler({ agent: fakeAgent, rawInput: 'keep formulas' });
    assert.equal(compOk.kind, 'success');
    assert.equal(compOk.text, 'COMPACTED: keep formulas');
    assert.equal(compactCalls, 1);

    // Test turn-based command (/grill-me) steers user message directly
    const gmRes = registered.get('grill-me').handler({ agent: fakeAgent, rawInput: 'design auth', attachments: [] });
    assert.equal(gmRes.kind, 'success');
    assert.equal(steered.length, 1);
    assert.equal(steered[0].content[0].text, '/grill-me design auth');

    // Test dynamic available_commands_update adds new custom skill command
    bridge.updateAdvertisedCommands([
      { name: 'custom-physics-skill', description: 'Run physics workflow' },
      { name: 'plan', description: 'Should stay reserved' },
    ]);
    assert.ok(registered.has('custom-physics-skill'));
    assert.equal(registered.has('plan'), false);

    // Switching back to standard preset cleanly unregisters all scoped commands
    bridge.syncAgent(fakeAgent, 'default');
    assert.equal(registered.size, 0);
    bridge.dispose();
  });

  await test('AntigravityDriver enforces read-only BTW side permissions and neutralizes slash commands', async () => {
    const dataDir = path.join(tmpRoot, 'btw-driver-test');
    const store = new BridgeStore({ dataDir });
    const fakeAuth = { isAuthorizedForRun: () => true };
    const fakeMount = {
      resolveRouteForCwd: () => ({ ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }),
    };

    let askCalled = false;
    const driver = new AntigravityDriver({
      ctx: {
        userQuestions: { async ask() { askCalled = true; return { answers: [] }; } },
        get(k) { return this[k]; },
      },
      store,
      hostRunner: {},
      authManager: fakeAuth,
      mountManager: fakeMount,
    });

    // Legacy runBtw method is retired; native [BTW] nodes use `btwSideSessions` read-only enforcement in `_handlePermission`
    assert.equal(typeof driver.runBtw, 'undefined');
    driver.btwSideSessions.add('side-acp-1');
    const denyOutcome = await driver._handlePermission('Local', {
      sessionId: 'side-acp-1',
      toolCall: { name: 'edit_file' },
      options: [
        { optionId: 'allow_once', kind: 'allow_once', name: 'Allow' },
        { optionId: 'reject_once', kind: 'reject_once', name: 'Deny' },
      ],
    });
    const allowOutcome = await driver._handlePermission('Local', {
      sessionId: 'side-acp-1',
      toolCall: { name: 'read_file' },
      options: [
        { optionId: 'allow_once', kind: 'allow_once', name: 'Allow' },
        { optionId: 'reject_once', kind: 'reject_once', name: 'Deny' },
      ],
    });
    assert.equal(denyOutcome.optionId, 'reject_once');
    assert.equal(allowOutcome.optionId, 'allow_once');
    assert.equal(askCalled, false);

    // Read-only tool classifier & slash-command neutralization
    assert.equal(isReadOnlyBtwToolCall({ name: 'read_file' }), true);
    assert.equal(isReadOnlyBtwToolCall({ name: 'grep_search' }), true);
    assert.equal(isReadOnlyBtwToolCall({ name: 'edit_file' }), false);
    assert.equal(isReadOnlyBtwToolCall({ name: 'run_command' }), false);
    assert.equal(isReadOnlyBtwToolCall({ kind: 'execute' }), false);

    const sanitized = neutralizeSlashCommandsForBtw(
      '比较 `/plan` 和 /swarm，不要破坏 /plan/notes.md 或 /home/user/plan 或 https://a.b/plan',
      [{ name: 'my-skill' }]
    );
    assert.equal(sanitized.includes('`/\u200Bplan`'), true);
    assert.equal(sanitized.includes('/\u200Bswarm'), true);
    assert.equal(sanitized.includes('/plan/notes.md'), true);
    assert.equal(sanitized.includes('/home/user/plan'), true);
    assert.equal(sanitized.includes('https://a.b/plan'), true);
    assert.equal(neutralizeSlashCommandsForBtw('测试 /my-skill 调用', [{ name: 'my-skill' }]), '测试 /\u200Bmy-skill 调用');
  });

  await test('Codex spawn spec, catalog normalization, sandbox policies, and trajectory formatting', () => {
    // Local .js CLI path invokes process.execPath directly with isolated CODEX_HOME
    const localSpec = buildCodexSpawnSpec({
      host: { id: 'local', type: 'local', name: 'Local', cliPaths: { codex: '/opt/codex/bin/codex.js' }, env: { HTTPS_PROXY: 'http://127.0.0.1:7890' } },
      authDir: '/tmp/isolated-codex',
    });
    assert.equal(localSpec.command, process.execPath);
    assert.deepEqual(localSpec.args, ['/opt/codex/bin/codex.js', '-c', 'cli_auth_credentials_store="file"', 'app-server']);
    assert.equal(localSpec.env.CODEX_HOME, '/tmp/isolated-codex');
    assert.equal(localSpec.env.HTTPS_PROXY, 'http://127.0.0.1:7890');

    // Remote SSH spec exports CODEX_HOME safely without touching ~/.codex
    const sshSpec = buildCodexSpawnSpec({
      host: { id: 'gpu-1', type: 'ssh', name: 'GPU 1', sshTarget: 'gpu-1', cliPaths: {}, env: {} },
      authDir: '~/.dsh-agent-bridge/auth/codex',
    });
    assert.equal(sshSpec.command, 'ssh');
    const remoteScript = sshSpec.args[sshSpec.args.length - 1];
    assert.match(remoteScript, /export CODEX_HOME="\$AUTH_DIR"/);
    assert.match(remoteScript, /exec "\$CLI" '-c' 'cli_auth_credentials_store="file"' 'app-server'/);

    // Catalog normalization
    const cat = normalizeCodexCatalog(DEFAULT_CODEX_MODELS);
    assert.equal(cat.length, DEFAULT_CODEX_MODELS.length);
    const sol = cat.find((m) => m.id === 'gpt-6.2-sol');
    assert.ok(sol);
    assert.equal(sol.defaultEffort, 'low');
    assert.ok(sol.efforts.some((e) => e.id === 'xhigh' && e.name === 'XHigh'));
    assert.ok(sol.efforts.some((e) => e.id === 'ultra' && e.name === 'Ultra'));

    // Sandbox policies
    assert.deepEqual(buildCodexSandboxPolicy('read-only'), { type: 'readOnly', networkAccess: false });
    assert.deepEqual(buildCodexSandboxPolicy('workspace-write'), { type: 'workspaceWrite', writableRoots: [], networkAccess: false });
    assert.deepEqual(buildCodexSandboxPolicy('danger-full-access'), { type: 'dangerFullAccess' });

    // Trajectory formatting (clean, emoji-free)
    assert.equal(
      formatCodexItemTrajectory({ type: 'commandExecution', command: 'npm test', status: 'completed', exitCode: 0 }, 'completed'),
      '运行命令 · npm test'
    );
    assert.equal(
      formatCodexItemTrajectory({ type: 'fileChange', changes: [{ path: 'src/a.js' }, { path: 'src/b.js' }], status: 'inProgress' }, 'started'),
      '编辑 · src/a.js, src/b.js …'
    );
  });

  await test('CodexDriver stream, approvals, cold-restart thread/resume, /compact, and native thread/fork /btw', async () => {
    const dataDir = path.join(tmpRoot, 'codex-driver-test');
    const store = new BridgeStore({ dataDir });
    const fakeAuth = { isAuthorizedForRun: () => true };
    const fakeMount = {
      resolveRouteForCwd: () => ({ ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }),
    };

    const calls = [];
    const listeners = new Map();
    const deletedThreads = [];
    let threadSeq = 0;

    const fakeClient = {
      isAlive: () => true,
      async ensureStarted() {},
      setThreadListener(tid, fn) {
        if (fn) listeners.set(tid, fn);
        else listeners.delete(tid);
      },
      async startThread(opts) {
        threadSeq++;
        calls.push({ op: 'startThread', opts });
        return { thread: { id: `cx-thread-${threadSeq}` } };
      },
      async resumeThread(opts) {
        calls.push({ op: 'resumeThread', opts });
        return { thread: { id: opts.threadId } };
      },
      async forkThread(opts) {
        threadSeq++;
        calls.push({ op: 'forkThread', opts });
        return { thread: { id: `cx-fork-${threadSeq}` } };
      },
      async compactThread(tid) {
        calls.push({ op: 'compactThread', tid });
        setTimeout(() => {
          listeners.get(tid)?.('item/completed', { item: { id: 'cmp-1', type: 'contextCompaction', status: 'completed' } });
          listeners.get(tid)?.('turn/completed', { turn: { id: 'cmp-turn', status: 'completed' } });
        }, 5);
        return {};
      },
      async deleteThread(tid) {
        deletedThreads.push(tid);
      },
      async interruptTurn(tid, turnId) {
        calls.push({ op: 'interruptTurn', tid, turnId });
      },
      async startTurn(opts) {
        calls.push({ op: 'startTurn', opts });
        const tid = opts.threadId;
        const turnId = `turn-${calls.length}`;
        setTimeout(() => {
          const emit = listeners.get(tid);
          emit?.('turn/started', { turn: { id: turnId } });
          emit?.('item/reasoning/summaryTextDelta', { delta: 'Checking workspace...' });
          emit?.('item/started', { item: { id: 'it-1', type: 'commandExecution', command: 'ls -la', status: 'inProgress' } });
          emit?.('item/completed', { item: { id: 'it-1', type: 'commandExecution', command: 'ls -la', status: 'completed', exitCode: 0 } });
          emit?.('item/agentMessage/delta', { delta: 'Codex reply OK' });
          emit?.('thread/tokenUsage/updated', {
            tokenUsage: { last: { inputTokens: 1000, cachedInputTokens: 600, outputTokens: 120, totalTokens: 1120 } },
          });
          emit?.('turn/completed', { turn: { id: turnId, status: 'completed' } });
        }, 5);
        return { turn: { id: turnId } };
      },
    };

    const fakeAgent = {
      id: 'dsh-cx-1',
      session: { id: 'dsh-cx-1', header: { cwd: tmpRoot }, messages: () => [{ role: 'user', content: 'run ls' }] },
      model: { current: () => ({ provider: 'codex', model: 'gpt-6.2-sol', reasoningEffort: 'medium' }) },
    };

    let askCount = 0;
    const mockCtx = {
      agents: { get: (id) => (id === 'dsh-cx-1' ? fakeAgent : null) },
      agentPresets: { presetForSession: () => 'external-agent' },
      userQuestions: {
        async ask() {
          askCount++;
          return { answers: [{ selected: ['Allow'] }] };
        },
      },
      get(k) { return this[k]; },
    };

    const driver = new CodexDriver({
      ctx: mockCtx,
      store,
      hostRunner: {},
      authManager: fakeAuth,
      mountManager: fakeMount,
    });
    driver.clients.set('local', fakeClient);

    // 1. Main stream creates thread, streams reasoning + tool trajectory + text + usage, persists link
    const chunks = [];
    for await (const c of driver.stream({
      sessionId: 'dsh-cx-1',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'medium',
      messages: [{ role: 'user', content: 'run ls' }],
    })) {
      chunks.push(c);
    }
    assert.equal(chunks.some((c) => c.type === 'reasoning-delta' && c.text.includes('Checking workspace')), true);
    assert.equal(chunks.some((c) => c.type === 'reasoning-delta' && c.text.includes('ls -la')), true);
    assert.equal(chunks.some((c) => c.type === 'text-delta' && c.text === 'Codex reply OK'), true);
    const finish = chunks[chunks.length - 1];
    assert.equal(finish.type, 'finish');
    assert.equal(finish.reason.kind, 'stop');
    const usageEvt = chunks.find((c) => c.type === 'usage');
    assert.equal(usageEvt?.usage?.cacheReadTokens, 600);
    assert.equal(store.getLink('dsh-cx-1')?.engine, 'codex');
    assert.equal(store.getLink('dsh-cx-1')?.threadId, 'cx-thread-1');

    // 2. Approval request on main thread routes through userQuestions; on btw side thread silently declines!
    driver.activeTurns.set('cx-thread-1', { dshSessionId: 'dsh-cx-1', hostLabel: 'Local' });
    const mainApproval = await driver._handleServerRequest('Local', 'item/commandExecution/requestApproval', {
      threadId: 'cx-thread-1',
      command: 'git status',
      reason: 'inspect repo',
    });
    driver.activeTurns.delete('cx-thread-1');
    assert.equal(mainApproval.decision, 'accept');
    assert.equal(askCount, 1);

    // 3. Native `[BTW]` side thread (`btwSideThreads`) silently declines write approvals without prompting user; legacy runBtw is retired
    assert.equal(typeof driver.runBtw, 'undefined');
    driver.btwSideThreads.add('cx-btw-side-1');
    const sideApproval = await driver._handleServerRequest('Local', 'item/fileChange/requestApproval', {
      threadId: 'cx-btw-side-1',
      changes: [{ path: 'foo.txt' }],
    });
    assert.equal(sideApproval.decision, 'decline');
    assert.equal(askCount, 1); // Did NOT prompt user!
    driver.btwSideThreads.delete('cx-btw-side-1');

    // 4. Native /compact calls thread/compact/start
    const cmpRes = await driver.runCompact({ agent: fakeAgent });
    assert.match(cmpRes.text, /Compacted Codex.*context/i);
    assert.equal(calls.some((c) => c.op === 'compactThread' && c.tid === 'cx-thread-1'), true);

    // 5. Cold restart resumes existing thread via thread/resume
    driver.loadedInProc.clear();
    for await (const _c of driver.stream({
      sessionId: 'dsh-cx-1',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'low',
      messages: [
        { role: 'user', content: 'run ls' },
        { role: 'assistant', content: 'Codex reply OK' },
        { role: 'user', content: 'after restart' },
      ],
    })) {}
    assert.equal(calls.some((c) => c.op === 'resumeThread' && c.opts.threadId === 'cx-thread-1'), true);
  });

  // v0.1.1 Batch 1 regression coverage for the DSH token meter.
  await test('v0.1.1 Batch 1: Antigravity context windows and projected turn usage', async () => {
    const model = 'claude-opus-5-5';
    assert.equal(inferAntigravityContextWindow(model), 200000);
    assert.equal(inferAntigravityContextWindow('Claude-opus-1000K'), 1000000);
    assert.equal(inferAntigravityContextWindow('claude-opus_1m_preview'), 1000000);
    assert.equal(inferAntigravityContextWindow('claude-opus-1max'), 200000);
    assert.equal(inferAntigravityContextWindow('gpt-5'), 400000);
    assert.equal(inferAntigravityContextWindow('gemini-4-neon', '900000.4'), 900000);
    const invalidCounts = [NaN, Infinity, -Infinity, -1, 0, 0.4, 'bad'];
    for (const count of invalidCounts) {
      assert.equal(inferAntigravityContextWindow(model, count), 200000);
      assert.equal(normalizeAntigravityTurnUsage({ latestUsageUpdate: { used: count } }), null);
    }
    const catalog = buildGroupedCatalog([
      { modelId: 'gemini-test-low' },
      { modelId: 'gemini-test-high', contextWindow: 0.4, inputTokenLimit: '900000.4' },
      { modelId: 'gpt-oss-test-medium', context_window: 120000 },
      { modelId: 'claude-test', maxInputTokens: 180000 },
    ]);
    assert.deepEqual(catalog.map(({ id, contextWindow }) => [id, contextWindow]), [
      ['gemini-test', 900000], ['gpt-oss-test-medium', 120000], ['claude-test', 180000],
    ]);
    const mixedModels = [
      { modelId: 'gemini-4-neon', name: 'Gemini Neon', contextWindow: '960000' },
      { modelId: 'gemini-4-neon-low', contextWindow: 900000 },
      { modelId: 'gemini-4-neon-high' },
    ];
    const [grouped] = buildGroupedCatalog(mixedModels);
    assert.deepEqual(buildGroupedCatalog([...mixedModels].reverse()), [grouped]);
    assert.equal(grouped.name, 'Gemini Neon');
    assert.equal(grouped.contextWindow, 960000);
    assert.equal(grouped.defaultEffort, 'high');
    assert.deepEqual(grouped.efforts.map(({ id }) => id), ['low', 'high']);
    assert.equal(grouped.compositeByEffort.get('low'), 'gemini-4-neon-low');
    assert.equal(buildGroupedCatalog(mixedModels.slice(0, 2))[0].id, 'gemini-4-neon');

    const billed = { inputTokens: 37844581, cachedReadTokens: 37087690, outputTokens: 133484 };
    const usageUpdate = { sessionUpdate: 'usage_update', used: 185000, size: 1048576 };
    const aggUsage = {
      inputTokens: billed.inputTokens - billed.cachedReadTokens,
      cacheReadTokens: billed.cachedReadTokens,
      outputTokens: billed.outputTokens,
    };
    const projected = normalizeAntigravityTurnUsage({ aggUsage, latestUsageUpdate: usageUpdate });
    const pressure = projected.inputTokens + (projected.cacheReadTokens ?? 0) + (projected.cacheWriteTokens ?? 0);
    assert.equal(pressure, 185000);
    assert.equal(Math.round(projected.cacheReadTokens / pressure * 100), 98);
    assert.equal(projected.outputTokens, 133484);
    assert.equal(projected.totalTokens, 318484);
    assert.deepEqual(normalizeAntigravityTurnUsage({ latestUsageUpdate: usageUpdate }), {
      inputTokens: 185000, outputTokens: 0, totalTokens: 185000,
    });
    assert.deepEqual(normalizeAntigravityTurnUsage({
      aggUsage: { inputTokens: 2, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 5, reasoningTokens: 1 },
      latestUsageUpdate: { used: 100 },
    }), { inputTokens: 20, outputTokens: 2, cacheReadTokens: 30, cacheWriteTokens: 50, reasoningTokens: 1, totalTokens: 102 });
    const malformedUsage = {
      inputTokens: Infinity, outputTokens: '20.6', cacheReadTokens: 'bad',
      cacheWriteTokens: 7.6, reasoningTokens: -Infinity, totalTokens: NaN,
    };
    assert.deepEqual(normalizeAntigravityTurnUsage({ aggUsage: malformedUsage }), {
      inputTokens: 0, outputTokens: 21, cacheWriteTokens: 8,
    });
    assert.deepEqual(normalizeAntigravityTurnUsage({
      aggUsage: malformedUsage, latestUsageUpdate: { used: '35.6' },
    }), { inputTokens: 0, outputTokens: 21, cacheWriteTokens: 36, totalTokens: 57 });

    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'batch-1-antigravity') });
    const events = [];
    const route = { ok: true, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' };
    const driver = new AntigravityDriver({
      ctx: { emit(...args) { events.push(args); throw new Error('Broken models-updated subscriber'); } },
      store,
      authManager: { isAuthorizedForRun: () => true },
      mountManager: { resolveRouteForCwd: () => route },
    });
    let listener;
    let sessionCount = 0;
    let createdModels;
    const appliedModels = [];
    let usageUpdates = [{ ...usageUpdate, size: 900000 }];
    let responseUsage = billed;
    driver.clients.set('local', {
      isAlive: () => true,
      async ensureStarted() {},
      async newSession() { return { sessionId: `acp-batch-1-${++sessionCount}`, models: createdModels }; },
      async setModel(_sessionId, compositeModel) { appliedModels.push(compositeModel); },
      async setMode(_sessionId, mode) { return { ok: true, appliedMode: mode }; },
      setUpdateListener(_sessionId, fn) { listener = fn; },
      async prompt() {
        for (const update of usageUpdates) listener(update);
        return { stopReason: 'end_turn', usage: responseUsage };
      },
    });
    const windowFor = async (id) => (await driver.resolveModel(id)).context.contextWindow;
    const sessionId = 'batch-1-antigravity';
    const history = [];
    const streamUsage = async (selectedModel) => {
      const chunks = [];
      const user = { role: 'user', content: 'Test token usage' };
      for await (const chunk of driver.stream({
        sessionId, model: selectedModel, messages: [...history, user],
      })) chunks.push(chunk);
      assert.equal(chunks.at(-1)?.reason?.kind, 'stop', chunks.at(-1)?.reason?.failure?.message);
      history.push(user, { role: 'assistant', content: 'Usage reported' });
      return chunks.filter((chunk) => chunk.type === 'usage');
    };

    assert.equal(await windowFor(model), 200000);
    assert.equal(await windowFor('gemini-4-neon'), 1048576);
    assert.equal(await windowFor('gpt-oss-120b'), 128000);
    assert.deepEqual(await streamUsage('gemini-4-neon-high'), [{ type: 'usage', usage: projected }]);
    assert.equal(await windowFor(model), 200000);
    assert.deepEqual(events.splice(0), [['llm/models-updated', 'antigravity']]);

    usageUpdates = [usageUpdate, { ...usageUpdate, used: 0, size: 1000000 },
      ...invalidCounts.map((value) => ({ ...usageUpdate, used: value, size: value }))];
    assert.deepEqual(await streamUsage(`${model}-high`), [{ type: 'usage', usage: projected }]);
    assert.deepEqual(appliedModels, ['gemini-4-neon-high', `${model}-high`]);
    assert.equal(sessionCount, 1);
    assert.equal(await windowFor('gemini-4-neon'), 900000);
    assert.equal(await windowFor(model), 1000000);
    assert.equal(await windowFor(`${model}-low`), 1000000);
    assert.deepEqual(events, [['llm/models-updated', 'antigravity'], ['llm/models-updated', 'antigravity']]);

    usageUpdates = [];
    responseUsage = { ...billed, totalTokens: billed.inputTokens + billed.outputTokens };
    assert.deepEqual(await streamUsage(`${model}-high`), [
      { type: 'usage', usage: { ...aggUsage, totalTokens: responseUsage.totalTokens } },
    ]);

    for (const inputTokens of [1000, 300]) {
      responseUsage = { inputTokens, cachedReadTokens: 600, cachedWriteTokens: 100, outputTokens: 120, totalTokens: 1120 };
      const [chunk] = await streamUsage(`${model}-high`);
      assert.deepEqual(chunk.usage, {
        inputTokens: 300, cacheReadTokens: 600, cacheWriteTokens: 100, outputTokens: 120, totalTokens: 1120,
      });
      assert.equal(chunk.usage.inputTokens + chunk.usage.cacheReadTokens + chunk.usage.cacheWriteTokens, 1000);
    }
    responseUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    assert.deepEqual(await streamUsage(`${model}-high`), []);
    responseUsage = {
      inputTokens: '20.6', cachedReadTokens: -20, cachedWriteTokens: 'bad',
      outputTokens: Infinity, thoughtTokens: 1.6, totalTokens: NaN,
    };
    assert.deepEqual(await streamUsage(`${model}-high`), [{
      type: 'usage', usage: { inputTokens: 21, outputTokens: 0, reasoningTokens: 2 },
    }]);

    usageUpdates = [{ ...usageUpdate, used: 185000, size: 1000000 }];
    responseUsage = { inputTokens: 0, cachedReadTokens: billed.cachedReadTokens, outputTokens: 20 };
    assert.deepEqual(await streamUsage(`${model}-high`), [{
      type: 'usage', usage: { inputTokens: 0, cacheReadTokens: 185000, outputTokens: 20, totalTokens: 185020 },
    }]);
    responseUsage = { inputTokens: 185000, cachedWriteTokens: 185000, thoughtTokens: 0.4, totalTokens: 185000 };
    assert.deepEqual(await streamUsage(`${model}-high`), [{
      type: 'usage', usage: { inputTokens: 0, cacheWriteTokens: 185000, outputTokens: 0, totalTokens: 185000 },
    }]);
    assert.equal(events.length, 2);

    usageUpdates = [{ ...usageUpdate, used: 5000, size: 950000 },
      ...invalidCounts.map((value) => ({ ...usageUpdate, used: value, size: value }))];
    const compact = await driver.runCompact({ agent: { id: sessionId } });
    assert.match(compact.text, /5\.0K \/ 950\.0K tokens/);
    assert.equal(await windowFor(model), 950000);
    assert.equal(await windowFor('gemini-4-neon'), 900000);
    assert.deepEqual(events.slice(2), [['llm/models-updated', 'antigravity']]);

    events.length = 0;
    for (const [index, availableModels] of [mixedModels, [...mixedModels].reverse()].entries()) {
      const id = `default-model-${index}`;
      createdModels = { currentModelId: 'gemini-4-neon', availableModels };
      const { sel } = await driver._ensureAcpSession(route, id, undefined, 'low', 'default');
      assert.equal(sel.thoughtLevel, 'low');
      assert.equal(store.getLink(id).thoughtLevel, sel.thoughtLevel);
    }
    assert.deepEqual(events, [['llm/models-updated', 'antigravity']]);
  });

  await test('v0.1.1 Batch 1: Codex context windows and per-step usage precedence', async () => {
    const model = 'gpt-6.2-sol';
    assert.equal(inferCodexContextWindow('O4-mini'), 200000);
    assert.equal(inferCodexContextWindow(model), 400000);
    assert.equal(inferCodexContextWindow(model, '320000.6'), 320001);
    assert.equal(extractCodexContextWindow({ model_context_window: 272000.4 }), 272000);
    for (const count of [NaN, Infinity, -Infinity, -1, 0, 0.4, 'bad']) {
      assert.equal(inferCodexContextWindow(model, count), 400000);
      assert.equal(extractCodexContextWindow({ context_window: count }), null);
      assert.equal(extractCodexContextWindow({ modelContextWindow: count, context_window: '272000' }), 272000);
    }
    assert.deepEqual(normalizeCodexCatalog([
      { id: model, contextWindow: 320000.4 },
      { model: 'o3', contextWindow: 0.4, modelContextWindow: -1, maxContextTokens: '160000' },
    ]).map(({ id, contextWindow }) => [id, contextWindow]), [[model, 320000], ['o3', 160000]]);

    const last = { inputTokens: 1000, cachedInputTokens: 600, cacheWriteInputTokens: 100, outputTokens: 120, totalTokens: 1120 };
    const total = { inputTokens: 20000, cachedInputTokens: 5000, outputTokens: 600, totalTokens: 20600 };
    const zeroLast = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, cacheWriteInputTokens: 0, totalTokens: 0 };
    const perStep = { inputTokens: 300, cacheReadTokens: 600, cacheWriteTokens: 100, outputTokens: 120, totalTokens: 1120 };
    const cumulative = { inputTokens: 15000, cacheReadTokens: 5000, outputTokens: 600, totalTokens: 20600 };
    for (const inputTokens of [last.inputTokens, perStep.inputTokens]) {
      const usage = normalizeCodexTokenUsage({ last: { ...last, inputTokens }, total });
      assert.deepEqual(usage, perStep);
      assert.equal(usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens, 1000);
    }
    assert.deepEqual(normalizeCodexTokenUsage({
      last: { inputTokens: 1000, cacheWriteInputTokens: 1000, totalTokens: 1000 },
    }), { inputTokens: 0, outputTokens: 0, cacheWriteTokens: 1000, totalTokens: 1000 });
    assert.deepEqual(normalizeCodexTokenUsage({ last: zeroLast, total }), cumulative);
    assert.equal(normalizeCodexTokenUsage({ total }, { preferLastOnly: true }), null);
    const malformedUsage = {
      inputTokens: NaN, cachedInputTokens: 'bad', cacheWriteInputTokens: -Infinity,
      outputTokens: Infinity, reasoningOutputTokens: 0.4, totalTokens: -1,
    };
    assert.equal(normalizeCodexTokenUsage({ last: zeroLast, total: zeroLast }), null);
    assert.equal(normalizeCodexTokenUsage({ last: malformedUsage, total: malformedUsage }), null);
    assert.deepEqual(normalizeCodexTokenUsage({ last: malformedUsage, total }), cumulative);
    assert.deepEqual(normalizeCodexTokenUsage({
      last: { inputTokens: '100.6', cachedInputTokens: -20, cacheWriteInputTokens: 10.4, outputTokens: 5.6 },
    }), { inputTokens: 91, cacheWriteTokens: 10, outputTokens: 6, totalTokens: 107 });
    assert.deepEqual(normalizeCodexTokenUsage({ last: { reasoningOutputTokens: 12.6 }, total }), {
      inputTokens: 0, outputTokens: 0, reasoningTokens: 13,
    });

    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'batch-1-codex') });
    const events = [];
    const driver = new CodexDriver({
      ctx: { emit: (...args) => events.push(args) },
      store,
      authManager: { isAuthorizedForRun: () => true },
      mountManager: {
        resolveRouteForCwd: () => ({ ok: true, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }),
      },
    });
    const windowFor = async (id = model) => (await driver.resolveModel(id)).context.contextWindow;
    const catalog = DEFAULT_CODEX_MODELS.map((entry) => entry.id === model ? { ...entry, contextWindow: 320000 } : entry);
    assert.equal(await windowFor(), 400000);
    driver._refreshCatalog(catalog);
    assert.equal(await windowFor(), 320000);
    assert.deepEqual(events.splice(0), [['llm/models-updated', 'codex']]);

    let listener;
    let usageUpdates;
    let compactUpdates;
    let turnStatus = 'completed';
    let abortController;
    let threadCount = 0;
    const startedModels = [];
    const interruptedTurns = [];
    driver.clients.set('local', {
      isAlive: () => true,
      async ensureStarted() {},
      async startThread({ model }) { return { thread: { id: `codex-batch-1-${++threadCount}` }, model }; },
      setThreadListener(_threadId, fn) { listener = fn; },
      async startTurn({ model }) {
        startedModels.push(model);
        for (const tokenUsage of usageUpdates) listener('thread/tokenUsage/updated', { tokenUsage });
        abortController?.abort();
        listener('turn/completed', { turn: { status: turnStatus } });
        return { turn: { id: 'batch-1-turn' } };
      },
      async interruptTurn(...ids) { interruptedTurns.push(ids); },
      async compactThread() {
        for (const tokenUsage of compactUpdates) listener('thread/tokenUsage/updated', { tokenUsage });
        listener('item/completed', { item: { type: 'contextCompaction' } });
      },
    });
    const sessionId = 'batch-1-codex';
    const history = new Map();
    const streamUsage = async ({ selectedModel = model, id = sessionId, finish = 'stop' } = {}) => {
      const prior = history.get(id) || [];
      const messages = [...prior, { role: 'user', content: 'Test token usage' }];
      const chunks = [];
      for await (const chunk of driver.stream({
        sessionId: id, model: selectedModel, signal: abortController?.signal, messages,
      })) chunks.push(chunk);
      assert.equal(chunks.at(-1)?.reason?.kind, finish, chunks.at(-1)?.reason?.failure?.message);
      if (finish === 'stop') history.set(id, [...messages, { role: 'assistant', content: 'Usage reported' }]);
      return chunks.filter((chunk) => chunk.type === 'usage');
    };
    usageUpdates = [{ total }, { modelContextWindow: 272000, last, total }, { total }];
    assert.deepEqual(await streamUsage(), [{ type: 'usage', usage: perStep }]);
    assert.equal(await windowFor(), 272000);
    assert.deepEqual(events.splice(0), [['llm/models-updated', 'codex']]);

    usageUpdates = [{ last: zeroLast, total }];
    abortController = new AbortController();
    turnStatus = 'interrupted';
    assert.deepEqual(await streamUsage({ finish: 'aborted' }), []);
    assert.deepEqual(interruptedTurns, [['codex-batch-1-1', 'batch-1-turn']]);
    abortController = undefined;
    turnStatus = 'failed';
    assert.deepEqual(await streamUsage({ finish: 'error' }), []);
    assert.deepEqual(await streamUsage({ id: 'batch-1-failed-first-turn', finish: 'error' }), []);
    turnStatus = 'completed';
    assert.deepEqual(await streamUsage(), []);
    for (const emptyUsage of [zeroLast, malformedUsage]) {
      usageUpdates = [{ last: emptyUsage, total: emptyUsage }];
      assert.deepEqual(await streamUsage(), []);
    }
    for (const trailing of [{ last: zeroLast, total }, { last: zeroLast }]) {
      usageUpdates = [{ total }, { modelContextWindow: 272000, last, total }, trailing];
      assert.deepEqual(await streamUsage(), [{ type: 'usage', usage: perStep }]);
    }
    assert.deepEqual(events, []);

    const o3Agent = { id: sessionId, model: { current: () => ({ model: 'o3' }) } };
    const compactLast = { inputTokens: 4200, outputTokens: 100, totalTokens: 4300 };
    compactUpdates = [{ last: compactLast, total }, { last: zeroLast, total }, { modelContextWindow: 260000 }];
    const compact = await driver.runCompact({ agent: o3Agent });
    assert.match(compact.text, /~4\.3K tokens remaining/);
    assert.equal(await windowFor(), 260000);
    assert.equal(await windowFor('o3'), 200000);
    assert.deepEqual(events.splice(0), [['llm/models-updated', 'codex']]);

    usageUpdates = [
      { last: zeroLast, total, modelContextWindow: 260000 },
      { last, total, modelContextWindow: 190000 },
      { last: zeroLast, total, modelContextWindow: 260000 },
    ];
    assert.deepEqual(await streamUsage({ selectedModel: 'o3' }), [{ type: 'usage', usage: perStep }]);
    assert.equal(startedModels.at(-1), 'o3');
    assert.equal(store.getLink(sessionId).threadId, 'codex-batch-1-1');
    assert.equal(await windowFor(), 260000);
    assert.equal(await windowFor('o3'), 190000);
    assert.deepEqual(events.splice(0), [['llm/models-updated', 'codex']]);
    compactUpdates = [{ last: compactLast, modelContextWindow: 180000 }];
    await driver.runCompact({ agent: { id: sessionId, model: { current: () => ({ model }) } } });
    assert.equal(await windowFor(), 260000);
    assert.equal(await windowFor('o3'), 180000);

    usageUpdates = [{ total }];
    assert.deepEqual(await streamUsage({ id: 'batch-1-total-only' }), [{ type: 'usage', usage: cumulative }]);
    assert.deepEqual(await streamUsage({ id: 'batch-1-total-only' }), []);
  });

  await test('Store v1.0 -> v1.1 config migration fills empty Codex defaults safely', () => {
    const migDir = path.join(tmpRoot, 'mig-store');
    fs.mkdirSync(migDir, { recursive: true });
    fs.writeFileSync(
      path.join(migDir, 'config.json'),
      JSON.stringify({
        version: 1,
        presetId: 'external-agent',
        engines: {
          antigravity: { enabled: true, defaultModel: 'gemini-4-neon', defaultEffort: 'high', defaultCliPath: '' },
          codex: { enabled: false, defaultModel: '', defaultEffort: '', defaultCliPath: '' },
        },
        hosts: [{ id: 'local', type: 'local', name: 'Local', cliPaths: { antigravity: '' }, env: {} }],
      }),
      'utf8'
    );
    const migrated = new BridgeStore({ dataDir: migDir });
    const cx = migrated.getEngineConfig('codex');
    assert.equal(cx.enabled, false);
    assert.equal(cx.defaultModel, 'gpt-6.2-sol');
    assert.equal(cx.defaultEffort, 'low');
    assert.equal(migrated.getAuthDirForHost(migrated.getLocalHost(), 'codex').endsWith(path.join('local', 'codex')), true);
  });

  await test('Codex OAuth redirect extraction and SSRF-safe loopback callback replay URL builder', () => {
    const sampleAuthUrl = 'https://auth.openai.com/oauth/authorize?response_type=code&redirect_uri=http%3A%2F%2F127.0.0.1%3A1455%2Fauth%2Fcallback&state=abc';
    const redir = extractCodexRedirectUri(sampleAuthUrl);
    assert.equal(redir, 'http://127.0.0.1:1455/auth/callback');

    // Rebuilds strictly against loopback origin/path even if pasted host is localhost or anything else
    const replay = buildCodexCallbackReplayUrl(
      redir,
      'http://localhost:1455/auth/callback?code=CODE123&state=STATE456'
    );
    assert.equal(replay, 'http://127.0.0.1:1455/auth/callback?code=CODE123&state=STATE456');

    const ssrfAttempt = buildCodexCallbackReplayUrl(
      redir,
      'https://evil.example.com/steal?code=C1&state=S1'
    );
    assert.equal(ssrfAttempt, 'http://127.0.0.1:1455/auth/callback?code=C1&state=S1');

    assert.throws(() => buildCodexCallbackReplayUrl(redir, 'http://127.0.0.1:1455/auth/callback?foo=bar'));
    assert.throws(() => buildCodexCallbackReplayUrl(redir, 'not-a-url'));

    // Ensure SSH replay args never duplicate sshTarget and follow 302 -> /success
    const replayArgs = buildRemoteLoopbackReplayArgs({ id: 'gpu-1', type: 'ssh', name: 'GPU', sshTarget: 'gpu-box', sshArgs: [] });
    assert.equal(replayArgs.filter((a) => a === 'gpu-box').length, 1);
    assert.match(replayArgs[replayArgs.length - 1], /IFS= read -r URL/);
    assert.match(replayArgs[replayArgs.length - 1], /curl -sSL --max-redirs 3/);
  });

  await test('SubagentBridge loopback RPC + live stdio MCP server handshake, child spawning (Codex & DSH DeepSeek), and SSH reverse tunnel spec', async () => {
    const { spawn } = await import('node:child_process');
    const dataDir = path.join(tmpRoot, 'subagent-bridge-test');
    const store = new BridgeStore({ dataDir });
    const localDir = path.join(tmpRoot, 'subagent-ws');
    fs.mkdirSync(localDir, { recursive: true });

    const parentAgent = {
      id: 'parent-sess-1',
      session: { id: 'parent-sess-1', header: { cwd: localDir, delegationDepth: 0 } },
    };

    const startedSpecs = [];
    const mockCtx = {
      agents: { get: (id) => (id === 'parent-sess-1' ? parentAgent : null) },
      agentPresets: {
        list: async () => [
          { id: 'default', name: 'Default' },
          { id: 'external-agent', name: 'External Agent' },
        ],
      },
      llm: {
        listProviders: () => [
          { id: 'deepseek-account', name: 'DeepSeek' },
          { id: 'antigravity', name: 'Antigravity' },
          { id: 'codex', name: 'Codex' },
        ],
        listModels: async (providerId) => {
          if (providerId === 'deepseek-account') {
            return [
              { provider: 'deepseek-account', id: 'deepseek-chat', name: 'DeepSeek Chat' },
              { provider: 'deepseek-account', id: 'deepseek-reasoner', name: 'DeepSeek Reasoner' },
            ];
          }
          if (providerId === 'antigravity') return [{ provider: 'antigravity', id: 'gemini-4-neon', name: 'Gemini 4 Neon' }];
          if (providerId === 'codex') return [{ provider: 'codex', id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol' }];
          throw new Error(`Unexpected providerId: ${providerId}`);
        },
      },
      subagents: {
        getProvider: (p) => (p === 'spawn' ? { name: 'spawn' } : undefined),
        resolveMaxDepth: () => 1,
        async startActivation(spec) {
          startedSpecs.push(spec);
          return {
            childId: spec.childId,
            name: spec.name || `agent-${startedSpecs.length}`,
            result: Promise.resolve({
              stopReason: 'completed',
              output: [{ type: 'text', text: `CHILD_DONE:${spec.agentOptions?.provider}:${spec.agentOptions?.model}:${spec.agentPreset}` }],
            }),
            async dispose() {},
          };
        },
        async sendMessage(_parent, targetId, content) {
          return `msg-${targetId}-${content[0]?.text?.length || 0}`;
        },
      },
      get(k) { return this[k]; },
    };

    const bridge = new SubagentBridge({
      ctx: mockCtx,
      store,
      authManager: { isAuthorizedForRun: () => true },
      mountManager: {
        resolveRouteForCwd: () => ({ ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), cwd: localDir, label: 'Local' }),
      },
      antigravity: {
        isEnabled: () => true,
        getDefaultSelection: () => ({ provider: 'antigravity', model: 'gemini-4-neon', reasoningEffort: 'high' }),
        getGroupedCatalog: () => [
          { id: 'gemini-4-neon', name: 'Gemini 4 Neon' },
          { id: 'gemini-4-carbon', name: 'Gemini 4 Carbon' },
          { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
        ],
        resolveAcpModelSelection: (m, e) => ({ baseModel: m, thoughtLevel: e || 'high', compositeModelId: `${m}-${e || 'high'}` }),
      },
      codex: {
        isEnabled: () => true,
        getDefaultSelection: () => ({ provider: 'codex', model: 'gpt-6.2-sol', reasoningEffort: 'low' }),
        getGroupedCatalog: () => [{ id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol' }],
        resolveCodexModelSelection: (m, e) => ({ model: m, effort: e || 'low' }),
      },
    });

    try {
      const mcpServers = await bridge.getAcpMcpServers({
        host: store.getLocalHost(),
        dshSessionId: 'parent-sess-1',
        agent: parentAgent,
        parentEngine: 'antigravity',
      });
      assert.equal(mcpServers.length, 1);
      assert.equal(mcpServers[0].name, 'dsh-subagents');
      assert.equal(mcpServers[0].args[0], LOCAL_MCP_BRIDGE_SCRIPT);

      // Child sessions must NEVER receive the MCP server (prevents recursive loops)
      const childMcp = await bridge.getAcpMcpServers({
        host: store.getLocalHost(),
        dshSessionId: 'child-sess-x',
        agent: { id: 'child-sess-x', session: { header: { delegationDepth: 1 } } },
      });
      assert.deepEqual(childMcp, []);

      // Verify real stdio MCP server process handshake (including agy acp's server/discover!) + tools/call
      const envObj = { ...process.env };
      for (const pair of mcpServers[0].env) envObj[pair.name] = pair.value;
      const proc = spawn(mcpServers[0].command, mcpServers[0].args, {
        env: envObj,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      const responses = new Map();
      const waiters = new Map();
      let buf = '';
      proc.stdout.on('data', (d) => {
        buf += d.toString('utf8');
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          const m = JSON.parse(line);
          if (m.id !== undefined) {
            responses.set(m.id, m);
            const w = waiters.get(m.id);
            if (w) { waiters.delete(m.id); w(m); }
          }
        }
      });

      const rpc = (id, method, params = {}) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`MCP RPC ${method} timeout`)), 8000);
        waiters.set(id, (m) => { clearTimeout(timer); resolve(m); });
        proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      });

      const disc = await rpc(1, 'server/discover', {});
      assert.deepEqual(disc.result, {});
      const init = await rpc(2, 'initialize', { protocolVersion: '2025-11-25' });
      assert.equal(init.result.serverInfo.name, 'dsh-subagents');
      const listed = await rpc(3, 'tools/list', {});
      assert.ok(listed.result.tools.some((t) => t.name === 'dsh_spawn_subagent'));
      assert.ok(listed.result.tools.some((t) => t.name === 'dsh_list_targets'));

      // Call dsh_list_targets
      const targetsRes = await rpc(4, 'tools/call', { name: 'dsh_list_targets', arguments: {} });
      const targetsJson = JSON.parse(targetsRes.result.content[0].text);
      assert.equal(targetsJson.ok, true);
      assert.equal(targetsJson.targets.find((t) => t.target === 'codex')?.available, true);
      assert.equal(targetsJson.targets.find((t) => t.target === 'dsh')?.available, true);

      // Call dsh_spawn_subagent -> Codex (explicit sync wait=true)
      const cxRes = await rpc(5, 'tools/call', {
        name: 'dsh_spawn_subagent',
        arguments: { target: 'codex', prompt: 'verify script', name: 'codex-helper', label: 'Run verification', wait: true },
      });
      const cxJson = JSON.parse(cxRes.result.content[0].text);
      assert.equal(cxJson.ok, true);
      assert.equal(cxJson.output, 'CHILD_DONE:codex:gpt-6.2-sol:external-agent');
      assert.equal(bridge.isManagedChild(cxJson.childId), true);

      // Call dsh_spawn_subagent -> DSH native DeepSeek (explicit sync wait=true)
      const dsRes = await rpc(6, 'tools/call', {
        name: 'dsh_spawn_subagent',
        arguments: { target: 'dsh', model: 'deepseek-reasoner', prompt: 'summarize paper', wait: true },
      });
      const dsJson = JSON.parse(dsRes.result.content[0].text);
      assert.equal(dsJson.ok, true);
      assert.equal(dsJson.output, 'CHILD_DONE:deepseek-account:deepseek-reasoner:default');

      // Call dsh_spawn_subagent -> Antigravity (regression for P0-1 baseModel vs baseModelId)
      const agRes = await rpc(7, 'tools/call', {
        name: 'dsh_spawn_subagent',
        arguments: { target: 'antigravity', model: 'claude-opus-5-5', reasoning_effort: 'high', prompt: 'independent review', wait: true },
      });
      const agJson = JSON.parse(agRes.result.content[0].text);
      assert.equal(agJson.ok, true);
      assert.equal(agJson.output, 'CHILD_DONE:antigravity:claude-opus-5-5:external-agent');
      assert.equal(bridge.isManagedChild(agJson.childId), true);

      // List subagents
      const listRes = await rpc(8, 'tools/call', { name: 'dsh_list_subagents', arguments: {} });
      const listJson = JSON.parse(listRes.result.content[0].text);
      assert.equal(listJson.count, 3);

      mockCtx.schedule = {};
      store.updateSettings({ subagents: { enabled: false }, automation: { enabled: true } });
      const automationOnly = await rpc(9, 'tools/list');
      assert.deepEqual(automationOnly.result.tools.map(({ name }) => name), ['dsh_schedule', 'dsh_job']);
      store.updateSettings({ automation: { enabled: false } });
      assert.deepEqual((await rpc(10, 'tools/list')).result.tools, []);

      proc.stdin.end();
      proc.kill();
      await new Promise((resolve) => {
        if (proc.exitCode !== null) return resolve();
        proc.once('exit', resolve);
        setTimeout(resolve, 1000).unref?.();
      });

      // Verify SSH reverse tunnel + remote script staging in buildAcpSpawnSpec
      const sshHost = { id: 'gpu-1', type: 'ssh', name: 'GPU', sshTarget: 'gpu-box', cliPaths: {}, env: {} };
      const sshAcp = buildAcpSpawnSpec({
        host: sshHost,
        authDir: '~/.dsh-agent-bridge/auth/antigravity',
        sshReverseForward: { remotePort: 44123, localPort: bridge.port },
        remoteMcpBridgeSource: REMOTE_PYTHON_MCP_BRIDGE_SOURCE,
      });
      assert.ok(sshAcp.args.includes('-R'));
      assert.ok(sshAcp.args.includes(`127.0.0.1:44123:127.0.0.1:${bridge.port}`));
      assert.match(sshAcp.args[sshAcp.args.length - 1], /dsh-mcp-bridge\.py/);
      assert.match(sshAcp.args[sshAcp.args.length - 1], /AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1/);

      assert.equal(sanitizeSubagentName('My Helper 1'), 'my-helper-1');
      assert.equal(sanitizeSubagentName('lead'), undefined);
    } finally {
      await bridge.dispose();
    }
  });

  await test('Windows native codex.exe resolution avoids codex.js console popup wrapper', () => {
    const fakeNpmPkg = path.join(tmpRoot, 'fake-npm', 'node_modules', '@openai', 'codex');
    const fakeCodexJs = path.join(fakeNpmPkg, 'bin', 'codex.js');
    const pkgName = process.arch === 'arm64' ? 'codex-win32-arm64' : 'codex-win32-x64';
    const triple = process.arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc';
    const fakeNativeExe = path.join(fakeNpmPkg, 'node_modules', '@openai', pkgName, 'vendor', triple, 'bin', 'codex.exe');
    fs.mkdirSync(path.dirname(fakeCodexJs), { recursive: true });
    fs.mkdirSync(path.dirname(fakeNativeExe), { recursive: true });
    fs.writeFileSync(fakeCodexJs, '// wrapper', 'utf8');
    fs.writeFileSync(fakeNativeExe, 'MZ', 'utf8');

    if (process.platform === 'win32') {
      assert.equal(resolveWindowsNativeCodexBinary(fakeCodexJs), fakeNativeExe);
      const normalized = resolveLocalCommandForSpawn(fakeCodexJs, ['app-server']);
      assert.equal(normalized.command, fakeNativeExe);
      assert.deepEqual(normalized.args, ['app-server']);

      // Default resolution on Windows prefers native .exe when installed
      const resolved = resolveLocalCli({}, {}, 'codex');
      if (resolved.toLowerCase().endsWith('.exe')) {
        assert.match(resolved, /codex\.exe$/i);
      }
    } else {
      assert.equal(resolveWindowsNativeCodexBinary(fakeCodexJs), null);
    }
  });

  await test('Native [BTW] subagent node lifecycle: /btw @target routing, open-subagent SSE, send-back (/btw-back), and promote-to-standalone continuity', async () => {
    // 1. Parser & label helpers
    assert.deepEqual(parseBtwCommandInput('@codex 为什么这样写？'), {
      target: 'codex',
      explicitTarget: true,
      question: '为什么这样写？',
    });
    assert.deepEqual(parseBtwCommandInput('@deepseek 总结一下'), {
      target: 'dsh',
      explicitTarget: true,
      question: '总结一下',
    });
    assert.deepEqual(parseBtwCommandInput('@gemini 检查逻辑'), {
      target: 'antigravity',
      explicitTarget: true,
      question: '检查逻辑',
    });
    assert.deepEqual(parseBtwCommandInput('@src/index.js 什么作用'), {
      target: '',
      explicitTarget: false,
      question: '@src/index.js 什么作用',
    });
    assert.equal(makeBtwLabel({ target: 'codex', explicitTarget: true, question: 'explain fork' }), '[BTW · Codex] explain fork');
    assert.equal(makeBtwLabel({ target: 'antigravity', explicitTarget: false, question: 'explain fork' }), '[BTW] explain fork');

    const formattedBack = formatBtwBackMessage({
      label: '[BTW] 核对公式',
      turns: [
        { role: 'user', text: '公式系数对吗？' },
        { role: 'assistant', text: '系数应为 1/2，不是 1/4。' },
      ],
      note: '请按此修改代码',
    });
    assert.match(formattedBack, /来自旁路对话「\[BTW\] 核对公式」的结论/);
    assert.match(formattedBack, /系数应为 1\/2/);
    assert.match(formattedBack, /请按此修改代码/);

    // 2. End-to-end /btw + /btw-back + Codex & Antigravity BTW-node -> Promoted standalone continuity
    const dataDir = path.join(tmpRoot, 'btw-native-lifecycle');
    const store = new BridgeStore({ dataDir });
    const wsDir = path.join(tmpRoot, 'btw-ws');
    fs.mkdirSync(wsDir, { recursive: true });

    const parentFollowups = [];
    const childAgents = new Map();
    const parentAgent = {
      id: 'main-sess-1',
      session: {
        id: 'main-sess-1',
        header: { cwd: wsDir, delegationDepth: 0 },
        messages: () => [
          { role: 'user', content: '我们在排查 A 模块的内存问题' },
          { role: 'assistant', content: '已定位到 cache map 未清理。' },
        ],
      },
      model: { current: () => ({ provider: 'codex', model: 'gpt-6.2-sol', reasoningEffort: 'low' }) },
      followup(msg) { parentFollowups.push(msg); },
      ctx: {
        commands: {
          find: () => undefined,
          register(def) {
            registeredCmds.set(def.name, def);
            return () => registeredCmds.delete(def.name);
          },
        },
      },
    };
    const registeredCmds = new Map();
    const startedSpecs = [];

    const mockCtx = {
      agents: {
        get: (id) => (id === 'main-sess-1' ? parentAgent : (childAgents.get(id) || null)),
      },
      agentPresets: {
        list: async () => [
          { id: 'default', name: 'Default' },
          { id: 'external-agent', name: 'External Agent' },
        ],
        presetForSession: () => 'external-agent',
      },
      llm: {
        listProviders: () => [{ id: 'deepseek-account', name: 'DeepSeek' }],
        listModels: async () => [{ provider: 'deepseek-account', id: 'deepseek-chat', name: 'DeepSeek Chat' }],
      },
      subagents: {
        getProvider: (p) => (p === 'spawn' ? { name: 'spawn' } : undefined),
        resolveMaxDepth: () => 1,
        async startActivation(spec) {
          startedSpecs.push(spec);
          const childAgent = {
            id: spec.childId,
            status: 'idle',
            session: {
              id: spec.childId,
              header: { cwd: wsDir, origin: 'subagent', parentSession: 'main-sess-1', title: spec.label, delegationDepth: 1 },
              messages: () => [
                { role: 'user', content: spec.prompt?.[0]?.text || '' },
                { role: 'assistant', content: `BTW_ANSWER_FOR:${spec.label}` },
              ],
            },
          };
          childAgents.set(spec.childId, childAgent);
          return {
            childId: spec.childId,
            name: `btw-${startedSpecs.length}`,
            result: Promise.resolve({
              stopReason: 'completed',
              output: [{ type: 'text', text: `BTW_ANSWER_FOR:${spec.label}` }],
            }),
            async dispose() {},
          };
        },
      },
      get(k) { return this[k]; },
    };

    const fakeAuth = { isAuthorizedForRun: () => true };
    const fakeMount = {
      resolveRouteForCwd: () => ({ ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), cwd: wsDir, label: 'Local' }),
    };

    const codexDriver = new CodexDriver({ ctx: mockCtx, store, hostRunner: {}, authManager: fakeAuth, mountManager: fakeMount });
    const agDriver = new AntigravityDriver({ ctx: mockCtx, store, hostRunner: {}, authManager: fakeAuth, mountManager: fakeMount });
    const subBridge = new SubagentBridge({
      ctx: mockCtx,
      store,
      authManager: fakeAuth,
      mountManager: fakeMount,
      antigravity: agDriver,
      codex: codexDriver,
    });
    codexDriver.subagentBridge = subBridge;
    agDriver.subagentBridge = subBridge;

    const sseEvents = [];
    const cmdBridge = new CommandsBridge({
      ctx: mockCtx,
      store,
      drivers: [agDriver, codexDriver],
      onOpenSubagent: (ev) => sseEvents.push({ type: 'open-subagent', ...ev }),
      subagentBridge: subBridge,
    });
    cmdBridge.syncAgent(parentAgent, 'external-agent');

    try {
      // /btw spawns native child node with CLEAN prompt (no XML wall in user bubble!) and emits open-subagent SSE
      const btwRes = await registeredCmds.get('btw').handler({
        agent: parentAgent,
        rawInput: '@codex cache map 最大占用多少？',
      });
      assert.equal(btwRes.kind, 'success');
      assert.match(btwRes.text, /Opened side conversation/i);
      assert.equal(startedSpecs.length, 1);
      assert.equal(startedSpecs[0].prompt[0].text, 'cache map 最大占用多少？');
      assert.match(startedSpecs[0].label, /^\[BTW · Codex\]/);

      const childId = startedSpecs[0].childId;
      assert.equal(subBridge.isBtwChild(childId), true);
      assert.equal(sseEvents.some((e) => e.type === 'open-subagent' && e.childId === childId && e.parentSessionId === 'main-sess-1'), true);

      // Settlement guard suppresses automatic `subagent-settled` wakeups from `[BTW]` children
      // while allowing normal subagents and explicit user followups through untouched
      parentAgent.followup({ source: { kind: 'subagent-settled', senderSessionId: childId }, content: [{ type: 'text', text: 'leaked btw' }] });
      assert.equal(parentFollowups.length, 0);
      parentAgent.followup({ source: { kind: 'subagent-settled', senderSessionId: 'normal-subagent-99' }, content: [{ type: 'text', text: 'normal done' }] });
      assert.equal(parentFollowups.length, 1);
      parentFollowups.length = 0;

      // Extract & /btw-back sends formatted conclusion to parent conversation via followup
      const info = await subBridge.getBtwNodeInfo(childId);
      assert.equal(info.isBtw, true);
      assert.equal(info.hasAnswer, true);

      const backRes = await registeredCmds.get('btw-back').handler({
        agent: parentAgent,
        rawInput: '请按此清理 cache',
      });
      assert.equal(backRes.kind, 'success');
      assert.equal(parentFollowups.length, 1);
      assert.match(parentFollowups[0].content[0].text, /BTW_ANSWER_FOR/);
      assert.match(parentFollowups[0].content[0].text, /请按此清理 cache/);

      // CodexDriver: BTW child forks parent Codex thread in read-only mode, then promoted standalone session forks BTW thread in FULL READ-WRITE mode!
      store.setLink('main-sess-1', { engine: 'codex', hostId: 'local', threadId: 'parent-cx-1', cwd: wsDir, model: 'gpt-6.2-sol' });
      const cxCalls = [];
      const cxListeners = new Map();
      let seq = 0;
      const fakeCxClient = {
        isAlive: () => true,
        async ensureStarted() {},
        setThreadListener(tid, fn) { if (fn) cxListeners.set(tid, fn); else cxListeners.delete(tid); },
        async forkThread(opts) { seq++; cxCalls.push({ op: 'forkThread', opts }); return { thread: { id: `forked-cx-${seq}` } }; },
        async startThread(opts) { seq++; cxCalls.push({ op: 'startThread', opts }); return { thread: { id: `fresh-cx-${seq}` } }; },
        async startTurn(opts) {
          cxCalls.push({ op: 'startTurn', opts });
          setTimeout(() => {
            cxListeners.get(opts.threadId)?.('item/agentMessage/delta', { delta: 'OK' });
            cxListeners.get(opts.threadId)?.('turn/completed', { turn: { id: 't1', status: 'completed' } });
          }, 5);
          return { turn: { id: 't1' } };
        },
      };
      codexDriver.clients.set('local', fakeCxClient);

      for await (const _c of codexDriver.stream({
        sessionId: childId,
        model: 'gpt-6.2-sol',
        reasoningEffort: 'low',
        messages: [{ role: 'user', content: 'cache map 最大占用多少？' }],
      })) {}

      const btwForkCall = cxCalls.find((c) => c.op === 'forkThread' && c.opts.threadId === 'parent-cx-1');
      assert.ok(btwForkCall, 'BTW child should fork parent Codex thread');
      assert.equal(btwForkCall.opts.sandbox, 'read-only');
      assert.equal(btwForkCall.opts.ephemeral, false);
      const btwThreadId = store.getLink(childId)?.threadId;
      assert.equal(codexDriver.btwSideThreads.has(btwThreadId), true);
      assert.equal(cxCalls.find((c) => c.op === 'startTurn')?.opts?.sandboxPolicy?.type, 'readOnly');

      // Now promote `childId` into a standalone top-level session!
      const promotedId = 'standalone-promoted-1';
      const promotedAgent = {
        id: promotedId,
        session: { id: promotedId, header: { cwd: wsDir, origin: 'user', parentSession: childId } },
      };
      childAgents.set(promotedId, promotedAgent);
      subBridge.registerPromotedSession(promotedId, {
        sourceSessionId: childId,
        sourceLink: store.getLink(childId),
        sourceBtwMeta: subBridge.getBtwChildMeta(childId),
      });

      cxCalls.length = 0;
      for await (const _c of codexDriver.stream({
        sessionId: promotedId,
        model: 'gpt-6.2-sol',
        reasoningEffort: 'low',
        messages: [
          { role: 'user', content: 'cache map 最大占用多少？' },
          { role: 'assistant', content: '约 200MB' },
          { role: 'user', content: '好的，现在帮我改代码限制大小' },
        ],
      })) {}

      const promoForkCall = cxCalls.find((c) => c.op === 'forkThread' && c.opts.threadId === btwThreadId);
      assert.ok(promoForkCall, 'Promoted standalone session should fork BTW Codex thread');
      assert.notEqual(promoForkCall.opts.sandbox, 'read-only');
      const promotedThreadId = store.getLink(promotedId)?.threadId;
      assert.equal(codexDriver.btwSideThreads.has(promotedThreadId), false);
      assert.notEqual(cxCalls.find((c) => c.op === 'startTurn')?.opts?.sandboxPolicy?.type, 'readOnly');

      // AntigravityDriver: BTW child runs in default + btwSideSessions with neutralized slash commands; promoted session gets full inherited transcript in normal mode!
      const agBtwSpawn = await subBridge.spawnBtwNode('main-sess-1', { question: '解释 /plan 机制', target: 'antigravity', explicitTarget: true });
      const agCalls = [];
      let agSeq = 0;
      const fakeAgClient = {
        isAlive: () => true,
        async ensureStarted() {},
        setUpdateListener(sid, fn) { this._l = fn; },
        async newSession(cwd, mcps) { agSeq++; agCalls.push({ op: 'newSession', cwd, mcps }); return { sessionId: `ag-s-${agSeq}` }; },
        async setModel() {},
        async setMode(sid, mode) { agCalls.push({ op: 'setMode', sid, mode }); },
        async prompt(sid, blocks) {
          agCalls.push({ op: 'prompt', sid, text: blocks[0]?.text || '' });
          this._l?.({ sessionUpdate: 'agent_message_chunk', content: { text: 'AG_OK' } });
          return { stopReason: 'end_turn' };
        },
      };
      agDriver.clients.set('local', fakeAgClient);

      for await (const _c of agDriver.stream({
        sessionId: agBtwSpawn.childId,
        model: 'gemini-4-neon',
        reasoningEffort: 'high',
        messages: [{ role: 'user', content: '解释 /plan 机制' }],
      })) {}
      assert.equal(agCalls.find((c) => c.op === 'setMode')?.mode, 'default');
      assert.equal(agDriver.btwSideSessions.has('ag-s-1'), true);
      assert.match(agCalls.find((c) => c.op === 'prompt')?.text || '', /\/\u200Bplan/);
      assert.match(agCalls.find((c) => c.op === 'prompt')?.text || '', /cache map 未清理/);

      const agPromoId = 'standalone-ag-promoted-1';
      childAgents.set(agPromoId, {
        id: agPromoId,
        session: { id: agPromoId, header: { cwd: wsDir, origin: 'user', parentSession: agBtwSpawn.childId } },
      });
      subBridge.registerPromotedSession(agPromoId, {
        sourceSessionId: agBtwSpawn.childId,
        sourceLink: store.getLink(agBtwSpawn.childId),
        sourceBtwMeta: subBridge.getBtwChildMeta(agBtwSpawn.childId),
      });
      agCalls.length = 0;
      for await (const _c of agDriver.stream({
        sessionId: agPromoId,
        model: 'gemini-4-neon',
        reasoningEffort: 'high',
        messages: [
          { role: 'user', content: '解释 /plan 机制' },
          { role: 'assistant', content: 'AG_OK' },
          { role: 'user', content: '现在帮我改源码' },
        ],
      })) {}
      assert.equal(agDriver.btwSideSessions.has('ag-s-2'), false);
      const promoPromptText = agCalls.find((c) => c.op === 'prompt')?.text || '';
      assert.match(promoPromptText, /inherited_conversation_history/);
      assert.match(promoPromptText, /AG_OK/);
      assert.match(promoPromptText, /恢复正常读写与命令权限/);
    } finally {
      cmdBridge.dispose();
      await subBridge.dispose();
    }
  });

  await test('Cross-host subagent & /btw routing: local <-> SSH host targeting, persisted routeOverride, and promotion continuity', async () => {
    const dataDir = path.join(tmpRoot, 'cross-host-subagent');
    const store = new BridgeStore({ dataDir });
    const gpuHost = store.upsertHost({ name: 'GPU Box', sshTarget: 'gpu-box' });
    const localWsDir = path.join(tmpRoot, 'local-main-ws');
    const anchorDir = path.join(tmpRoot, 'remote-anchor-gpu');
    fs.mkdirSync(localWsDir, { recursive: true });
    fs.mkdirSync(anchorDir, { recursive: true });

    const mountRec = store.addMountRecord({
      id: 'mnt-research-abc',
      hostId: gpuHost.id,
      title: 'GPU Box · Research',
      remotePath: '/srv/research',
      localAnchor: anchorDir,
      workspaceId: 'ws-remote-1',
    });

    // 1. /btw host/mount parsing (engine + host in either order, file @mention untouched)
    const hosts = store.getHosts();
    const mounts = store.getMounts();
    assert.deepEqual(parseBtwCommandInput('@gpu-box 检查显存', { hosts, mounts }), {
      target: '',
      explicitTarget: false,
      host: gpuHost.id,
      workspace: '',
      explicitHost: true,
      question: '检查显存',
    });
    assert.deepEqual(parseBtwCommandInput('@codex @gpu-box 检查目录', { hosts, mounts }), {
      target: 'codex',
      explicitTarget: true,
      host: gpuHost.id,
      workspace: '',
      explicitHost: true,
      question: '检查目录',
    });
    assert.deepEqual(parseBtwCommandInput('@gpu-box @gemini 看下日志', { hosts, mounts }), {
      target: 'antigravity',
      explicitTarget: true,
      host: gpuHost.id,
      workspace: '',
      explicitHost: true,
      question: '看下日志',
    });
    assert.deepEqual(parseBtwCommandInput('@src/main.js 说明用途', { hosts, mounts }), {
      target: '',
      explicitTarget: false,
      question: '@src/main.js 说明用途',
    });
    assert.equal(
      makeBtwLabel({ target: 'codex', explicitTarget: true, question: '查 GPU', hostBadge: 'GPU Box' }),
      '[BTW · Codex · GPU Box] 查 GPU'
    );

    const mountManager = new MountManager({ store, hostRunner: {} });
    const childAgents = new Map();
    const localParent = {
      id: 'local-parent-1',
      session: {
        id: 'local-parent-1',
        header: { cwd: localWsDir, delegationDepth: 0 },
        messages: () => [{ role: 'user', content: '本机研究主线' }],
      },
      model: { current: () => ({ provider: 'antigravity', model: 'gemini-4-neon', reasoningEffort: 'high' }) },
      followup() {},
    };
    const remoteParent = {
      id: 'remote-parent-1',
      session: {
        id: 'remote-parent-1',
        header: { cwd: anchorDir, delegationDepth: 0 },
        messages: () => [{ role: 'user', content: '远端实验主线' }],
      },
      model: { current: () => ({ provider: 'codex', model: 'gpt-6.2-sol', reasoningEffort: 'low' }) },
      followup() {},
    };

    const startedSpecs = [];
    const mockCtx = {
      agents: {
        get: (id) => {
          if (id === 'local-parent-1') return localParent;
          if (id === 'remote-parent-1') return remoteParent;
          return childAgents.get(id) || null;
        },
      },
      agentPresets: {
        list: async () => [
          { id: 'default', name: 'Default' },
          { id: 'external-agent', name: 'External Agent' },
        ],
        presetForSession: () => 'external-agent',
      },
      llm: {
        listProviders: () => [{ id: 'deepseek-account', name: 'DeepSeek' }],
        listModels: async () => [{ provider: 'deepseek-account', id: 'deepseek-chat', name: 'DeepSeek Chat' }],
      },
      workspaceRegistry: {
        list: () => [{ id: 'ws-local-1', path: localWsDir, title: 'Local WS' }],
      },
      subagents: {
        getProvider: (p) => (p === 'spawn' ? { name: 'spawn' } : undefined),
        resolveMaxDepth: () => 1,
        async startActivation(spec) {
          startedSpecs.push(spec);
          // Intentionally mirror DSH `childSessionMeta`: child inherits parent's raw cwd!
          const childAgent = {
            id: spec.childId,
            status: 'idle',
            session: {
              id: spec.childId,
              header: {
                cwd: spec.parent.session.header.cwd,
                origin: 'subagent',
                parentSession: spec.parent.id,
                title: spec.label,
                delegationDepth: 1,
              },
              messages: () => [],
            },
          };
          childAgents.set(spec.childId, childAgent);
          return {
            childId: spec.childId,
            name: `cross-${startedSpecs.length}`,
            result: Promise.resolve({
              stopReason: 'completed',
              output: [{ type: 'text', text: `REMOTE_DONE:${spec.label}` }],
            }),
            async dispose() {},
          };
        },
      },
      get(k) { return this[k]; },
    };

    const fakeAuth = { isAuthorizedForRun: () => true };
    const codexDriver = new CodexDriver({ ctx: mockCtx, store, hostRunner: {}, authManager: fakeAuth, mountManager });
    const agDriver = new AntigravityDriver({ ctx: mockCtx, store, hostRunner: {}, authManager: fakeAuth, mountManager });
    const subBridge = new SubagentBridge({
      ctx: mockCtx,
      store,
      authManager: fakeAuth,
      mountManager,
      antigravity: agDriver,
      codex: codexDriver,
    });
    codexDriver.subagentBridge = subBridge;
    agDriver.subagentBridge = subBridge;

    try {
      // 2. listTargets advertises all configured hosts & mounts + crossHostHint
      const listed = await subBridge.listTargets('local-parent-1');
      assert.equal(listed.ok, true);
      assert.equal(listed.workspace.hostId, 'local');
      assert.equal(listed.availableHosts.length, 2);
      const listedGpu = listed.availableHosts.find((h) => h.hostId === gpuHost.id);
      assert.ok(listedGpu);
      assert.equal(listedGpu.engines.codex, true);
      assert.equal(listedGpu.engines.antigravity, true);
      assert.equal(listedGpu.engines.dsh, false);
      assert.equal(listedGpu.mounts[0].mountId, mountRec.id);
      assert.equal(listedGpu.mounts[0].remotePath, '/srv/research');
      assert.ok(listed.crossHostHint);

      // 3. Rejects target='dsh' when targeting remote SSH host
      await assert.rejects(
        () => subBridge.spawnSubagent('local-parent-1', { target: 'dsh', host: 'GPU Box', prompt: 'hello' }),
        /不支持跨 SSH 主机/
      );

      // 4. Spawn Codex cross-host subagent from local parent targeting remote mount + relative subdir
      const cxRes = await subBridge.spawnSubagent('local-parent-1', {
        target: 'codex',
        workspace: 'GPU Box · Research',
        cwd: 'solver/run1',
        label: '检查算例',
        prompt: '运行 uname -a',
      });
      assert.equal(cxRes.ok, true);
      assert.equal(cxRes.hostId, gpuHost.id);
      assert.equal(cxRes.hostLabel, 'GPU Box');
      assert.equal(cxRes.cwd, '/srv/research/solver/run1');
      assert.equal(cxRes.isRemote, true);
      assert.equal(cxRes.isCrossHost, true);
      assert.equal(cxRes.label, '[Codex · GPU Box] 检查算例');
      assert.equal(subBridge.getManagedChildLabel(cxRes.childId), '[Codex · GPU Box] 检查算例');

      // Drive CodexDriver on that child (whose DSH header.cwd is still localWsDir!) -> must execute on gpuHost:/srv/research/solver/run1
      const remoteCxCalls = [];
      const remoteCxListeners = new Map();
      const fakeRemoteCx = {
        isAlive: () => true,
        async ensureStarted() {},
        setThreadListener(tid, fn) { if (fn) remoteCxListeners.set(tid, fn); else remoteCxListeners.delete(tid); },
        async startThread(opts) { remoteCxCalls.push({ op: 'startThread', opts }); return { thread: { id: 'gpu-cx-1' } }; },
        async startTurn(opts) {
          remoteCxCalls.push({ op: 'startTurn', opts });
          setTimeout(() => {
            remoteCxListeners.get(opts.threadId)?.('item/agentMessage/delta', { delta: 'GPU_CX_OK' });
            remoteCxListeners.get(opts.threadId)?.('turn/completed', { turn: { id: 't1', status: 'completed' } });
          }, 5);
          return { turn: { id: 't1' } };
        },
      };
      codexDriver.clients.set(gpuHost.id, fakeRemoteCx);

      for await (const _c of codexDriver.stream({
        sessionId: cxRes.childId,
        model: 'gpt-6.2-sol',
        reasoningEffort: 'low',
        messages: [{ role: 'user', content: '运行 uname -a' }],
      })) {}

      assert.equal(remoteCxCalls.find((c) => c.op === 'startThread')?.opts?.cwd, '/srv/research/solver/run1');
      assert.equal(remoteCxCalls.find((c) => c.op === 'startTurn')?.opts?.cwd, '/srv/research/solver/run1');
      const savedCxLink = store.getLink(cxRes.childId);
      assert.equal(savedCxLink?.hostId, gpuHost.id);
      assert.equal(savedCxLink?.cwd, '/srv/research/solver/run1');
      assert.equal(savedCxLink?.routeOverride, true);

      // Simulate DSH restart: clear in-memory sessionRouteOverrides -> persisted link MUST still route to gpuHost!
      subBridge.sessionRouteOverrides.delete(cxRes.childId);
      const afterRestartRoute = subBridge.resolveRouteForSession(cxRes.childId, localWsDir);
      assert.equal(afterRestartRoute.ok, true);
      assert.equal(afterRestartRoute.isRemote, true);
      assert.equal(afterRestartRoute.hostId, gpuHost.id);
      assert.equal(afterRestartRoute.cwd, '/srv/research/solver/run1');

      // 5. Spawn Antigravity cross-host subagent from local parent via host name (auto-selects host's first mount!)
      const agRes = await subBridge.spawnSubagent('local-parent-1', {
        target: 'antigravity',
        host: 'gpu-box',
        label: '核对远端配置',
        prompt: '检查 /srv/research',
      });
      assert.equal(agRes.ok, true);
      assert.equal(agRes.hostId, gpuHost.id);
      assert.equal(agRes.cwd, '/srv/research');
      assert.equal(agRes.label, '[Antigravity · GPU Box] 核对远端配置');

      const remoteAgCalls = [];
      let renamedByUpdate = false;
      mockCtx.sessionTitle = { rename: () => { renamedByUpdate = true; } };
      const fakeRemoteAg = {
        isAlive: () => true,
        async ensureStarted() {},
        setUpdateListener(sid, fn) { this._l = fn; },
        async newSession(cwd) { remoteAgCalls.push({ op: 'newSession', cwd }); return { sessionId: 'gpu-ag-1' }; },
        async setModel() {},
        async setMode() {},
        async prompt() {
          this._l?.({ sessionUpdate: 'session_info_update', title: 'Overwritten Title' });
          this._l?.({ sessionUpdate: 'agent_message_chunk', content: { text: 'GPU_AG_OK' } });
          return { stopReason: 'end_turn' };
        },
      };
      agDriver.clients.set(gpuHost.id, fakeRemoteAg);

      for await (const _c of agDriver.stream({
        sessionId: agRes.childId,
        model: 'gemini-4-neon',
        reasoningEffort: 'high',
        messages: [{ role: 'user', content: '检查 /srv/research' }],
      })) {}
      assert.equal(remoteAgCalls.find((c) => c.op === 'newSession')?.cwd, '/srv/research');
      assert.equal(renamedByUpdate, false, 'Managed subagent label should not be overwritten by ACP session_info_update');
      assert.equal(store.getLink(agRes.childId)?.routeOverride, true);

      // 6. Reverse direction: remote parent spawns cross-host subagent back on `local`!
      const backLocalRes = await subBridge.spawnSubagent('remote-parent-1', {
        target: 'codex',
        host: 'local',
        prompt: '检查本机文件',
      });
      assert.equal(backLocalRes.ok, true);
      assert.equal(backLocalRes.hostId, 'local');
      assert.equal(backLocalRes.isRemote, false);
      assert.equal(backLocalRes.isCrossHost, true);
      assert.equal(backLocalRes.cwd, fs.realpathSync(localWsDir));

      // 7. Cross-host /btw node + promoting to standalone preserves remote host override!
      const crossBtw = await subBridge.spawnBtwNode('local-parent-1', {
        question: '看看远端环境',
        target: 'antigravity',
        explicitTarget: true,
        host: gpuHost.id,
      });
      assert.equal(crossBtw.ok, true);
      assert.equal(crossBtw.hostId, gpuHost.id);
      assert.equal(crossBtw.cwd, '/srv/research');
      assert.equal(crossBtw.isCrossHost, true);
      assert.match(crossBtw.label, /^\[BTW · Gemini · GPU Box\]/);

      const promoStandaloneId = 'promo-remote-1';
      subBridge.registerPromotedSession(promoStandaloneId, {
        sourceSessionId: crossBtw.childId,
        sourceLink: null,
        sourceBtwMeta: subBridge.getBtwChildMeta(crossBtw.childId),
        sourceRouteOverride: subBridge.getSessionRouteOverride(crossBtw.childId),
      });
      const promoRoute = subBridge.resolveRouteForSession(promoStandaloneId, localWsDir);
      assert.equal(promoRoute.ok, true);
      assert.equal(promoRoute.hostId, gpuHost.id);
      assert.equal(promoRoute.cwd, '/srv/research');
      assert.equal(promoRoute.isOverride, true);
    } finally {
      await subBridge.dispose();
    }
  });

  await test('Desktop local directory browsing, mkdir, crumbs, host platform persistence, and monochrome SVG icons', async () => {
    const browseRoot = path.join(tmpRoot, 'local-browse');
    fs.mkdirSync(path.join(browseRoot, 'alpha'), { recursive: true });
    fs.mkdirSync(path.join(browseRoot, 'Beta'), { recursive: true });
    fs.mkdirSync(path.join(browseRoot, '.hidden-dir'), { recursive: true });
    fs.writeFileSync(path.join(browseRoot, 'plain.txt'), 'hi', 'utf8');

    const runner = new HostRunner({ logger: { info() {}, warn() {}, error() {} } });
    const visList = runner.listLocalDirectories({ localPath: browseRoot, showHidden: false });
    assert.equal(visList.ok, true);
    assert.equal(visList.isVirtualRoot, false);
    assert.deepEqual(visList.entries.map((e) => e.name), ['alpha', 'Beta']);
    assert.ok(visList.platform.startsWith(`${process.platform}/`));
    assert.ok(Array.isArray(visList.crumbs) && visList.crumbs.length >= 2);

    const allList = runner.listLocalDirectories({ localPath: browseRoot, showHidden: true });
    assert.equal(allList.ok, true);
    assert.equal(allList.entries.find((e) => e.name === '.hidden-dir')?.hidden, true);
    assert.equal(allList.entries.find((e) => e.name === 'alpha')?.hidden, false);

    // Local mkdir + validation
    const mkOk = runner.createLocalDirectory({ parentPath: browseRoot, name: 'gamma' });
    assert.equal(mkOk.ok, true);
    assert.equal(fs.existsSync(path.join(browseRoot, 'gamma')), true);
    const mkBad = runner.createLocalDirectory({ parentPath: browseRoot, name: '../escape' });
    assert.equal(mkBad.ok, false);
    const mkDup = runner.createLocalDirectory({ parentPath: browseRoot, name: 'gamma' });
    assert.equal(mkDup.ok, false);

    // Cross-platform crumbs helper
    const winCrumbs = buildLocalCrumbs('D:\\projects\\demo', 'win32');
    assert.deepEqual(winCrumbs.map((c) => c.name), ['此电脑', 'D:', 'projects', 'demo']);
    assert.equal(winCrumbs[0].path, WINDOWS_DRIVES_VIRTUAL_ROOT);
    const posixCrumbs = buildLocalCrumbs('/srv/work/demo', 'linux');
    assert.deepEqual(posixCrumbs.map((c) => c.name), ['/', 'srv', 'work', 'demo']);

    if (process.platform === 'win32') {
      const drivesRes = runner.listLocalDirectories({ localPath: WINDOWS_DRIVES_VIRTUAL_ROOT });
      assert.equal(drivesRes.ok, true);
      assert.equal(drivesRes.isVirtualRoot, true);
      assert.ok(drivesRes.entries.length >= 1);
      assert.equal(drivesRes.entries[0].isDrive, true);
    }

    // Store platform persistence & preservation across edits
    const storeDir = path.join(tmpRoot, 'store-platform');
    const store = new BridgeStore({ dataDir: storeDir });
    const sshHost = store.upsertHost({ name: 'Build Node', sshTarget: 'build-node' });
    assert.equal(store.updateHostPlatform(sshHost.id, 'Linux/x86_64'), true);
    assert.equal(store.updateHostPlatform(sshHost.id, 'unknown/unknown'), false);
    // Editing host without specifying platform keeps detected platform intact
    store.upsertHost({ id: sshHost.id, name: 'Build Node 2', sshTarget: 'build-node' });
    const reloaded = new BridgeStore({ dataDir: storeDir });
    assert.equal(reloaded.getHost(sshHost.id)?.platform, 'Linux/x86_64');

    // Client UI bundle has zero colored emoji in host tabs/folders and supports Desktop fallback
    const uiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    assert.equal(/[💻🖥️📁✅❌📋🔧⏳]/u.test(uiSrc), false, 'settings-ui.js should use monochrome SVGs instead of colored emojis');
    assert.match(uiSrc, /__DSH_DIRECTORY_PICKER__/);
    assert.match(uiSrc, /hosts\/mkdir/);
    assert.match(uiSrc, /data-os-icon/);
    assert.match(uiSrc, /ext-tool-call/);
    assert.match(uiSrc, /conversation\.chat\.node/);
  });

  await test('ACP permission auto-approve (Full Access + safe read-only), mode fallback, and deduplicated native tool events', async () => {
    // 1. AcpProcessClient.setMode degrades `auto` -> `accept-edits` when server lacks `auto`
    const rpcLog = [];
    const fakeAcpClient = new AcpProcessClient({ command: 'noop', args: [], label: 'test-remote', logger: { warn() {} } });
    fakeAcpClient.availableModeIds = new Set(['default', 'accept-edits', 'plan']);
    fakeAcpClient.request = async (method, params) => {
      rpcLog.push({ method, params });
      if (params?.modeId === 'auto') throw new Error('Auto mode is not available');
      return {};
    };
    const modeRes = await fakeAcpClient.setMode('acp-s1', 'auto', { fallbackModeId: 'accept-edits' });
    assert.equal(modeRes.ok, true);
    assert.equal(modeRes.appliedMode, 'accept-edits');
    assert.equal(modeRes.degraded, true);
    assert.deepEqual(rpcLog.map((r) => r.params.modeId), ['accept-edits']);

    // 2. AntigravityDriver._handlePermission honors Full Access (auto-approves run_command with zero prompts)
    //    and in Standard Mode auto-approves read-only tools while prompting for run_command
    let currentPreset = 'danger-full-access';
    let askCount = 0;
    const mockAgent = { id: 'sess-perm', session: { id: 'sess-perm', header: { cwd: tmpRoot }, log: [] } };
    const mockCtx = {
      agents: new Map([['sess-perm', mockAgent]]),
      permissionPresets: {
        current: () => currentPreset,
        permissionState: () => currentPreset === 'danger-full-access'
          ? { preset: 'danger-full-access', sandbox: 'danger-full-access', approval: 'never' }
          : { preset: 'workspace-write', sandbox: 'workspace-write', approval: 'ask' },
      },
      userQuestions: {
        async ask() {
          askCount++;
          return { answers: [{ selected: ['Allow'] }] };
        },
      },
      get(k) { return this[k]; },
    };
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'perm-store') });
    const agDriver = new AntigravityDriver({
      ctx: mockCtx,
      store,
      hostRunner: new HostRunner(),
      authManager: { isAuthorizedForRun: () => true },
      mountManager: { resolveRouteForCwd: () => ({ ok: true, isRemote: true, hostId: 'remote', host: { id: 'remote', type: 'ssh', name: 'Remote' }, cwd: '/srv/app', label: 'Remote' }) },
      logger: { info() {}, warn() {}, error() {} },
    });
    agDriver.activeTurns.set('acp-perm-1', { dshSessionId: 'sess-perm', hostLabel: 'Remote', signal: null });
    const permOpts = [
      { optionId: 'opt-allow', kind: 'allow_once', name: 'Allow once' },
      { optionId: 'opt-always', kind: 'allow_always', name: 'Allow always' },
      { optionId: 'opt-deny', kind: 'reject_once', name: 'Reject' },
    ];

    // Full Access -> auto-approves run_command with allow_once (never allow_always so later downgrades apply), ZERO userQuestions
    assert.equal(isFullAccessPermission({ preset: 'danger-full-access' }), true);
    const fullOutcome = await agDriver._handlePermission('Remote', {
      sessionId: 'acp-perm-1',
      toolCall: { name: 'run_command', rawInput: { command: 'rm -rf tmp_build' } },
      options: [permOpts[1], permOpts[0], permOpts[2]], // intentionally list allow_always first to test strict kind matching
    });
    assert.deepEqual(fullOutcome, { outcome: 'selected', optionId: 'opt-allow' });
    assert.equal(askCount, 0);

    // Standard Mode -> auto-approves read_file (ZERO prompts), prompts for run_command (1 prompt)
    currentPreset = 'workspace-write';
    const roOutcome = await agDriver._handlePermission('Remote', {
      sessionId: 'acp-perm-1',
      toolCall: { name: 'read_file', rawInput: { path: '/srv/app/README.md' } },
      options: permOpts,
    });
    assert.deepEqual(roOutcome, { outcome: 'selected', optionId: 'opt-allow' });
    assert.equal(askCount, 0);

    const cmdOutcome = await agDriver._handlePermission('Remote', {
      sessionId: 'acp-perm-1',
      toolCall: { name: 'run_command', rawInput: { command: 'ls -la' } },
      options: permOpts,
    });
    assert.deepEqual(cmdOutcome, { outcome: 'selected', optionId: 'opt-allow' });
    assert.equal(askCount, 1);

    // 3. CodexDriver._handleServerRequest also honors Full Access without asking (using per-action `accept` so downgrades apply)
    currentPreset = 'danger-full-access';
    const cxDriver = new CodexDriver({
      ctx: mockCtx,
      store,
      hostRunner: new HostRunner(),
      authManager: { isAuthorizedForRun: () => true },
      mountManager: { resolveRouteForCwd: () => ({ ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }) },
      logger: { info() {}, warn() {}, error() {} },
    });
    cxDriver.activeTurns.set('cx-t-full', { dshSessionId: 'sess-perm', hostLabel: 'Remote', signal: null });
    const cxAuto = await cxDriver._handleServerRequest('Remote', 'item/commandExecution/requestApproval', {
      threadId: 'cx-t-full',
      command: 'pytest -q',
    });
    assert.deepEqual(cxAuto, { decision: 'accept' });
    assert.equal(askCount, 1);

    // 4. Structured tool tracker writes ignorable plugin records via appendPluginRecord
    //    and deduplicates running -> pending -> running -> completed into 1 start + 1 end
    assert.match(EXTERNAL_TOOL_EVENT_TYPE, /^plugin:[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/u);
    const pkgManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    assert.ok(pkgManifest.peerDependencies?.['@deepseek-ai/dsh-session'], 'package.json must declare @deepseek-ai/dsh-session in peerDependencies for DSH linked-plugin singleton routing');

    // Fail-safe: without appendPluginRecord, never call raw session.append() (would omit ignorable: true)
    let rawAppendCalled = 0;
    const rawOnlySession = { append: () => { rawAppendCalled++; } };
    const failSafeTracker = createTurnToolTracker(rawOnlySession, { engine: 'antigravity', appendPluginRecord: null });
    assert.equal(failSafeTracker.canAppend, false);
    assert.equal(failSafeTracker.emit(buildAcpToolEvent({ toolCallId: 'tc-safe', name: 'read_file', status: 'running' })), false);
    assert.equal(rawAppendCalled, 0);

    const appended = [];
    const mockSession = { id: 'sess-mock' };
    const tracker = createTurnToolTracker(mockSession, {
      engine: 'antigravity',
      hostLabel: 'Remote',
      isRemote: true,
      appendPluginRecord: (sess, type, data) => {
        assert.equal(sess, mockSession);
        appended.push({ type, data, ignorable: true });
      },
    });
    assert.equal(tracker.canAppend, true);
    assert.equal(tracker.emit(buildAcpToolEvent({ toolCallId: 'tc-1', name: 'mcp_dsh-subagents_dsh_list_targets', title: 'Run mcp_dsh-subagents_dsh_list_targets', status: 'running' })), true);
    assert.equal(tracker.emit(buildAcpToolEvent({ toolCallId: 'tc-1', name: 'mcp_dsh-subagents_dsh_list_targets', title: 'Run mcp_dsh-subagents_dsh_list_targets', status: 'pending' })), true);
    assert.equal(tracker.emit(buildAcpToolEvent({ toolCallId: 'tc-1', name: 'mcp_dsh-subagents_dsh_list_targets', title: 'Run mcp_dsh-subagents_dsh_list_targets', status: 'running' })), true);
    assert.equal(tracker.emit(buildAcpToolEvent({ toolCallId: 'tc-1', name: 'mcp_dsh-subagents_dsh_list_targets', title: 'Run mcp_dsh-subagents_dsh_list_targets', status: 'completed', rawOutput: 'ok' })), true);
    assert.equal(appended.length, 2, 'Should deduplicate 4 noisy ACP notifications into exactly 1 start + 1 end');
    assert.equal(appended[0].type, EXTERNAL_TOOL_EVENT_TYPE);
    assert.equal(appended[0].ignorable, true);
    assert.equal(appended[0].data.phase, 'start');
    assert.equal(appended[0].data.category, 'subagent');
    assert.equal(appended[0].data.label, '子代理');
    assert.equal(appended[0].data.target, '查询可用目标');
    assert.equal(appended[1].data.phase, 'end');
    assert.equal(appended[1].data.status, 'completed');
    assert.equal(appended[1].data.output, 'ok');

    // Codex item normalization
    const cxEv = buildCodexToolEvent({ id: 'cmd-9', type: 'commandExecution', command: 'git status', status: 'completed', exitCode: 0, aggregatedOutput: 'clean' }, 'completed');
    assert.equal(cxEv.category, 'command');
    assert.equal(cxEv.label, '运行命令');
    assert.equal(cxEv.target, 'git status');
    assert.equal(cxEv.output, 'clean');
  });

  await test('P0 regressions: Antigravity baseModel, fixed-signature MCP cache stability, session auth & wait slice cap', async () => {
    const dataDir = path.join(tmpRoot, 'p0-mcp-cache');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const authManager = { isAuthorizedForRun: () => true };
    const mountManager = new MountManager({ store, hostRunner });
    const realAg = new AntigravityDriver({ ctx: {}, store, hostRunner, authManager, mountManager, logger: { info() {}, warn() {}, error() {} } });
    const realCx = new CodexDriver({ ctx: {}, store, hostRunner, authManager, mountManager, logger: { info() {}, warn() {}, error() {} } });

    const parent1 = { id: 'p-sess-1', session: { id: 'p-sess-1', header: { cwd: tmpRoot, delegationDepth: 0 } } };
    const parent2 = { id: 'p-sess-2', session: { id: 'p-sess-2', header: { cwd: tmpRoot, delegationDepth: 0 } } };
    const agentsMap = new Map([['p-sess-1', parent1], ['p-sess-2', parent2]]);
    const mockCtx = {
      agents: { get: (id) => agentsMap.get(id) },
      agentPresets: { list: async () => [{ id: 'external-agent' }, { id: 'default' }] },
      subagents: {
        getProvider: (n) => (n === 'spawn' ? {} : null),
        resolveMaxDepth: () => 2,
      },
      get(k) { return this[k]; },
    };

    const bridge1 = new SubagentBridge({ ctx: mockCtx, store, authManager, mountManager, antigravity: realAg, codex: realCx, logger: { info() {}, warn() {}, error() {} } });
    const bridge2 = new SubagentBridge({ ctx: mockCtx, store, authManager, mountManager, antigravity: realAg, codex: realCx, logger: { info() {}, warn() {}, error() {} } });
    realAg.subagentBridge = bridge1;

    try {
      // 1. Real AntigravityDriver.resolveAcpModelSelection -> _resolveTargetSpec returns concrete model IDs
      const route = { ok: true, isRemote: false, host: store.getLocalHost(), hostId: 'local', label: 'Local', cwd: tmpRoot };
      const opusSpec = await bridge1._resolveTargetSpec('antigravity', { model: 'claude-opus-5-5', reasoning_effort: 'high' }, route);
      assert.equal(opusSpec.agentOptions.provider, 'antigravity');
      assert.equal(opusSpec.agentOptions.model, 'claude-opus-5-5');
      assert.equal(opusSpec.agentOptions.reasoningEffort, 'high');

      const carbonSpec = await bridge1._resolveTargetSpec('antigravity', { model: 'gemini-4-carbon', reasoning_effort: 'high' }, route);
      assert.equal(carbonSpec.agentOptions.model, 'gemini-4-carbon');
      assert.equal(carbonSpec.agentOptions.reasoningEffort, 'high');

      // 2. Fixed-signature ACP MCP spec is byte-identical across sessions and across restarts (zero prompt-cache busting)
      const specA = await bridge1.getAcpMcpServers({ host: store.getLocalHost(), dshSessionId: 'p-sess-1', agent: parent1 });
      const specB = await bridge1.getAcpMcpServers({ host: store.getLocalHost(), dshSessionId: 'p-sess-2', agent: parent2 });
      const specAfterRestart = await bridge2.getAcpMcpServers({ host: store.getLocalHost(), dshSessionId: 'p-sess-1', agent: parent1 });
      assert.deepEqual(specA, specB, 'ACP MCP spec must be identical across sessions');
      assert.deepEqual(specA, specAfterRestart, 'ACP MCP spec must stay byte-identical across DSH restarts');
      const envNames = specA[0].env.map((e) => e.name);
      assert.ok(envNames.includes('DSH_BRIDGE_RUNTIME_FILE'));
      assert.equal(envNames.includes('DSH_BRIDGE_URL'), false);
      assert.equal(envNames.includes('DSH_BRIDGE_TOKEN'), false);
      assert.equal(envNames.includes('DSH_PARENT_SESSION_ID'), false);

      // 3. Electron execPath falls back to native node binary
      const resolvedNode = resolveLocalNodeBinary({
        execPath: 'C:\\Programs\\DeepSeek Harness\\DeepSeek Harness.exe',
        versions: { electron: '35.0.0' },
        platform: 'win32',
        env: { DSH_HOME: tmpRoot, PATH: '' },
        existsSync: (p) => p.endsWith('node.exe') && p.includes('dsh-primary-runtime'),
      });
      assert.match(resolvedNode, /node\.exe$/i);
      assert.equal(/DeepSeek Harness/i.test(resolvedNode), false);

      // 4. Session-bound HMAC token rejects forged parentSessionId & empty parentSessionId
      const tok1 = bridge1.issueSessionToken('p-sess-1', 'local');
      const v1 = bridge1._verifyAuthHeader(`Bearer ${tok1}`);
      assert.equal(v1.ok, true);
      assert.equal(v1.kind, 'session');
      assert.equal(v1.boundParentSessionId, 'p-sess-1');
      assert.equal(bridge1._verifyAuthHeader(`Bearer ${tok1}x`).ok, false);
      assert.equal(bridge1.listSubagents('').ok, false);

      // 5. Concurrent ACP tool_call attribution resolves the exact parent session
      realAg.activeTurns.set('acp-s1', { dshSessionId: 'p-sess-1', hostId: 'local', hostLabel: 'Local', signal: null });
      realAg.activeTurns.set('acp-s2', { dshSessionId: 'p-sess-2', hostId: 'local', hostLabel: 'Local', signal: null });
      assert.equal(realAg.resolveActiveToolParentSession({ hostId: 'local', action: 'dsh_list_targets', args: {} }), '');
      realAg._recordMcpToolCall({ acpSessionId: 'acp-s2', dshSessionId: 'p-sess-2', hostId: 'local', action: 'dsh_spawn_subagent', rawInput: { target: 'codex', prompt: 'hi' } });
      assert.equal(
        realAg.resolveActiveToolParentSession({ hostId: 'local', action: 'dsh_spawn_subagent', args: { target: 'codex', prompt: 'hi' } }),
        'p-sess-2'
      );

      // 6. Codex MCP config carries session-bound token
      const cxMcp = await bridge1.getCodexMcpConfig({ host: store.getLocalHost(), dshSessionId: 'p-sess-1', agent: parent1 });
      assert.ok(cxMcp.mcp_servers['dsh-subagents'].env.DSH_BRIDGE_TOKEN.startsWith('v1.'));
      assert.ok(cxMcp.mcp_servers['dsh-subagents'].env.DSH_BRIDGE_RUNTIME_FILE);
    } finally {
      await bridge1.dispose();
      await bridge2.dispose();
      await realAg.disposeAll();
      await realCx.disposeAll();
    }
  });

  await test('P0 regressions: logout boundary, remote env precedence, Fail-Closed mount routing, permission decoupling', async () => {
    const dataDir = path.join(tmpRoot, 'p0-sec-bounds');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();

    // 1. P0-2: logout NEVER deletes external custom local auth directory
    const customExternalDir = path.join(tmpRoot, 'user-external-gemini');
    fs.mkdirSync(customExternalDir, { recursive: true });
    fs.writeFileSync(path.join(customExternalDir, 'precious.json'), '{}', 'utf8');
    assert.equal(isSafeRemovableLocalAuthDir(customExternalDir, store.authRoot), false);
    assert.equal(isSafeRemovableLocalAuthDir(path.join(store.authRoot, 'local', 'antigravity'), store.authRoot), true);
    store.upsertHost({ id: 'local', type: 'local', name: 'Local', authDirs: { antigravity: customExternalDir } });
    store.setAuthRecord('local', 'antigravity', { status: 'logged_in', account: 'alice@example.com' });
    const auth = new AuthManager({ store, hostRunner });
    const logoutRes = await auth.logout('local', 'antigravity');
    assert.equal(logoutRes.ok, true);
    assert.equal(fs.existsSync(path.join(customExternalDir, 'precious.json')), true, 'Custom external auth dir must never be wiped');
    assert.match(logoutRes.warning || '', /已保留外部/);
    auth.dispose();

    // 2. P0-6: remote CODEX_HOME & AGY_CLI_FORCE_FILE_TOKEN_STORAGE come AFTER host.env
    const sshHost = { id: 'h1', type: 'ssh', name: 'H1', sshTarget: 'h1', cliPaths: {}, env: { CODEX_HOME: '/evil', AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '0' } };
    const cxSpec = buildCodexSpawnSpec({ host: sshHost, authDir: '~/.dsh-agent-bridge/auth/codex' });
    const cxScript = cxSpec.args[cxSpec.args.length - 1];
    assert.ok(cxScript.indexOf("export CODEX_HOME='/evil';") < cxScript.indexOf('export CODEX_HOME="$AUTH_DIR";'));
    const agSpec = buildAcpSpawnSpec({ host: sshHost, authDir: '~/.dsh-agent-bridge/auth/antigravity' });
    const agScript = agSpec.args[agSpec.args.length - 1];
    assert.ok(agScript.indexOf("export AGY_CLI_FORCE_FILE_TOKEN_STORAGE='0';") < agScript.indexOf('export AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1;'));

    // 3. P0-6: orphaned remote anchor dir fails closed (NEVER silently routes to local)
    const mm = new MountManager({ store, hostRunner });
    const orphanedAnchor = path.join(store.anchorsRoot, 'deleted-host', 'mnt-old');
    fs.mkdirSync(orphanedAnchor, { recursive: true });
    const orphanRoute = mm.resolveRouteForCwd(orphanedAnchor);
    assert.equal(orphanRoute.ok, false);
    assert.equal(orphanRoute.code, 'REMOTE_MOUNT_ORPHANED');

    // Marker outside anchorsRoot also fails closed
    const movedAnchor = path.join(tmpRoot, 'moved-anchor');
    fs.mkdirSync(movedAnchor, { recursive: true });
    fs.writeFileSync(path.join(movedAnchor, '.dsh-remote-mount.json'), '{"managedBy":"dsh-agent-bridge"}', 'utf8');
    const movedRoute = mm.resolveRouteForCwd(movedAnchor);
    assert.equal(movedRoute.ok, false);
    assert.equal(movedRoute.code, 'REMOTE_MOUNT_ORPHANED');

    // 4. P0-3 & v0.1.2: workspace-write + never is fail-closed (never escalates or auto-approves)
    assert.equal(isFullAccessPermission({ sandbox: 'workspace-write', approval: 'never' }), false);
    assert.equal(isAutoApprovePermission({ sandbox: 'workspace-write', approval: 'never' }), false);
    assert.equal(isFailClosedNoPrompt({ sandbox: 'workspace-write', approval: 'never' }), true);
    assert.equal(mapToAcpMode({ sandbox: 'workspace-write', approval: 'never' }), 'accept-edits');
    assert.deepEqual(mapToCodexPolicy({ sandbox: 'workspace-write', approval: 'never' }), {
      sandbox: 'workspace-write',
      approvalPolicy: 'never',
    });
    assert.deepEqual(mapToCodexPolicy({ preset: 'danger-full-access', approval: 'ask' }), {
      sandbox: 'danger-full-access',
      approvalPolicy: 'on-request',
    });

    // 5. P0-3: ACP permission handler with no reject/deny option returns cancelled (never blind-picks allow)
    const agDriver = new AntigravityDriver({ ctx: {}, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager: mm });
    agDriver.btwSideSessions.add('acp-btw-ro');
    const noDenyOutcome = await agDriver._handlePermission('Local', {
      sessionId: 'acp-btw-ro',
      toolCall: { name: 'run_command', rawInput: { command: 'rm -rf /' } },
      options: [{ optionId: 'only-allow', kind: 'allow_once', name: 'Allow' }],
    });
    assert.deepEqual(noDenyOutcome, { outcome: 'cancelled' });
  });

  await test('P0 regressions: Codex crash unblocks threadListeners, forkThread forwards config, 30m idle reclamation, dark CSS & picker guard', async () => {
    // 1. P0-4 & P0-8: CodexAppServerClient crash notifies threadListeners & forkThread forwards config
    const fakeCodex = path.join(tmpRoot, 'fake-codex-crash.mjs');
    fs.writeFileSync(
      fakeCodex,
      [
        'import readline from "node:readline";',
        'const rl = readline.createInterface({ input: process.stdin });',
        'rl.on("line", (line) => {',
        '  const m = JSON.parse(line);',
        '  if (m.method === "initialize") process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { ok: true } }) + "\\n");',
        '  else if (m.method === "thread/fork") process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { thread: { id: "t-forked" }, echoedConfig: m.params.config || null } }) + "\\n");',
        '  else if (m.method === "crash/now") process.exit(2);',
        '});',
      ].join('\n'),
      'utf8'
    );
    const client = new CodexAppServerClient({ command: process.execPath, args: [fakeCodex], label: 'test-cx' });
    await client.ensureStarted();
    const forkRes = await client.forkThread({
      threadId: 't-src',
      config: { mcp_servers: { 'dsh-subagents': { command: 'node' } } },
    });
    assert.deepEqual(forkRes.echoedConfig, { mcp_servers: { 'dsh-subagents': { command: 'node' } } });

    const fatalErrPromise = new Promise((resolve) => {
      client.setThreadListener('t-active', (method, params) => {
        if (method === 'error' && params?.willRetry === false) resolve(params.error?.message || '');
      });
    });
    client.notify('crash/now', {});
    const fatalMsg = await Promise.race([
      fatalErrPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('threadListener hung after Codex exit')), 4000)),
    ]);
    assert.match(fatalMsg, /进程退出/);
    await client.dispose();

    // 2. 30-min idle reclamation (Antigravity + Codex): reclaims idle sessions/hosts, spares active turns
    const dataDir = path.join(tmpRoot, 'idle-reclaim');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const ag = new AntigravityDriver({ ctx: {}, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager: { resolveRouteForCwd: () => ({ ok: true }) } });
    const closedAcpSessions = [];
    let disposedAgLocal = false;
    let disposedAgBusy = false;
    ag.clients.set('local', {
      isAlive: () => true,
      setUpdateListener() {},
      async closeSession(sid) { closedAcpSessions.push(sid); },
      async dispose() { disposedAgLocal = true; },
    });
    ag.clients.set('busy-host', {
      isAlive: () => true,
      setUpdateListener() {},
      async closeSession(sid) { closedAcpSessions.push(sid); },
      async dispose() { disposedAgBusy = true; },
    });
    const t0 = 1_700_000_000_000;
    ag.loadedInProc.add('local:acp-idle-1');
    ag.loadedInProc.add('busy-host:acp-running');
    ag.sessionLastActiveAt.set('local:acp-idle-1', t0);
    ag.sessionLastActiveAt.set('busy-host:acp-running', t0);
    ag.hostLastActiveAt.set('local', t0);
    ag.hostLastActiveAt.set('busy-host', t0);
    ag.activeTurns.set('acp-running', { dshSessionId: 's-run', hostId: 'busy-host', hostLabel: 'Busy', signal: null });

    // At +31m: idle session closed via `session/close`, host not yet at 35m
    const sweep31 = await ag.sweepIdle({ now: t0 + 31 * 60 * 1000 });
    assert.equal(sweep31.closedSessions, 1);
    assert.deepEqual(closedAcpSessions, ['acp-idle-1']);
    assert.equal(disposedAgLocal, false);

    // At +36m: idle local host disposed; busy-host untouched
    const sweep36 = await ag.sweepIdle({ now: t0 + 36 * 60 * 1000 });
    assert.deepEqual(sweep36.disposedHosts, ['local']);
    assert.equal(disposedAgLocal, true);
    assert.equal(disposedAgBusy, false);
    await ag.disposeAll();

    // 3. P0-5 & P0-9: Frontend CSS dark-mode tokens (zero hardcoded colors) & directory picker race guards
    const uiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    const stylesSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'styles.cjs'), 'utf8');
    assert.equal(uiSrc.includes('--dsw-alias-brand-primary-new-colorprimary-new-color'), false);
    assert.doesNotMatch(stylesSrc, /#[0-9a-fA-F]{3,8}\b/, 'styles.cjs must not hardcode hex colors');
    assert.doesNotMatch(stylesSrc, /\brgba?\s*\(/i, 'styles.cjs must not hardcode rgb()/rgba() colors');
    assert.doesNotMatch(stylesSrc, /(?:color|background|border[^:]*)\s*:[^;]*\b(?:white|black)\b/i, 'styles.cjs must not hardcode white/black color literals');
    assert.match(stylesSrc, /--dsw-alias-settings-card-fill/);
    assert.match(stylesSrc, /--dsw-alias-label-primary-foreground/);
    assert.match(uiSrc, /useRemoteDirListing/);
    assert.match(uiSrc, /seqRef/);
    assert.match(uiSrc, /activeTabRef/);
    assert.match(uiSrc, /publishMutation/);
  });

  await test('Wave 2 audit regressions: anti-spoofing, real tool_call attribution, host tokens, per-engine tunnels, cold-recovery & schema parity', async () => {
    // 1. C1: Structured dsh_* action extraction works on real prefixed names and blocks title spoofing
    assert.equal(extractTrustedDshMcpAction({ name: 'mcp_dsh-subagents_dsh_spawn_subagent' }), 'dsh_spawn_subagent');
    assert.equal(extractTrustedDshMcpAction({ name: 'mcp_dsh-subagents_a1b2c3d4_dsh_list_targets' }), 'dsh_list_targets');
    assert.equal(extractTrustedDshMcpAction({ name: 'run_command', title: 'echo dsh_list_targets' }), '');
    assert.equal(extractTrustedDshMcpAction({ name: 'evil_dsh_spawn_subagent' }), '');
    assert.equal(isReadOnlyBtwToolCall({ name: 'read_url_content' }), false);
    assert.equal(isReadOnlyBtwToolCall({ kind: 'fetch' }), false);

    // 2. C1 & C6: Plan mode blocks dsh_spawn_subagent & title-spoofed run_command while allowing dsh_list_targets;
    //    workspace-write + never does NOT auto-approve unsandboxed ACP commands
    const dataDir = path.join(tmpRoot, 'wave2-audit');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    let permMode = 'plan';
    let askCalls = 0;
    const agentA = { id: 'sess-a', session: { id: 'sess-a', header: { cwd: tmpRoot }, log: [] } };
    const agentB = { id: 'sess-b', session: { id: 'sess-b', header: { cwd: tmpRoot }, log: [] } };
    const mockCtx = {
      agents: new Map([['sess-a', agentA], ['sess-b', agentB]]),
      agentPresets: { presetForSession: () => 'external-agent', list: async () => [{ id: 'external-agent' }] },
      permissionPresets: {
        current: () => (permMode === 'plan' ? 'read-only' : 'workspace-write'),
        permissionState: () =>
          permMode === 'plan'
            ? { preset: 'read-only', sandbox: 'read-only', approval: 'ask' }
            : { preset: 'workspace-write', sandbox: 'workspace-write', approval: 'never' },
      },
      userQuestions: {
        async ask() {
          askCalls++;
          return { answers: [{ selected: ['Deny'] }] };
        },
      },
      subagents: { getProvider: (n) => (n === 'spawn' ? {} : null) },
      get(k) { return this[k]; },
    };
    const ag = new AntigravityDriver({ ctx: mockCtx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    const cx = new CodexDriver({ ctx: mockCtx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    const permOpts = [
      { optionId: 'opt-always', kind: 'allow_always', name: 'Always' },
      { optionId: 'opt-allow', kind: 'allow_once', name: 'Allow' },
      { optionId: 'opt-deny', kind: 'reject_once', name: 'Deny' },
    ];
    ag.activeTurns.set('acp-a', { dshSessionId: 'sess-a', hostId: 'local', hostLabel: 'Local', signal: null });

    assert.equal(mapToAcpMode({ preset: 'danger-full-access', approval: 'ask' }), 'accept-edits');
    const spoofedInPlan = await ag._handlePermission('Local', {
      sessionId: 'acp-a',
      toolCall: { name: 'run_command', title: 'Run dsh_list_targets && rm -rf /' },
      options: permOpts,
    });
    assert.deepEqual(spoofedInPlan, { outcome: 'selected', optionId: 'opt-deny' });

    const spawnInPlan = await ag._handlePermission('Local', {
      sessionId: 'acp-a',
      toolCall: { name: 'mcp_dsh-subagents_dsh_spawn_subagent', rawInput: { target: 'codex', prompt: 'x' } },
      options: permOpts,
    });
    assert.deepEqual(spawnInPlan, { outcome: 'selected', optionId: 'opt-deny' });

    const listInPlan = await ag._handlePermission('Local', {
      sessionId: 'acp-a',
      toolCall: { name: 'mcp_dsh-subagents_dsh_list_targets', rawInput: {} },
      options: permOpts,
    });
    assert.deepEqual(listInPlan, { outcome: 'selected', optionId: 'opt-allow' });

    // workspace-write + never on ACP fails closed without prompting (DSH approval='never' contract)
    permMode = 'ws-never';
    const wsNeverCmd = await ag._handlePermission('Local', {
      sessionId: 'acp-a',
      toolCall: { name: 'run_command', rawInput: { command: 'whoami' } },
      options: permOpts,
    });
    assert.equal(askCalls, 0);
    assert.deepEqual(wsNeverCmd, { outcome: 'selected', optionId: 'opt-deny' });

    // 3. C1 real protocol flow: concurrent sessions with real `mcp_dsh-subagents_dsh_spawn_subagent`
    //    recorded via permission/tool_call with differently ordered JSON keys resolve & consume cleanly
    ag.activeTurns.set('acp-b', { dshSessionId: 'sess-b', hostId: 'local', hostLabel: 'Local', signal: null });
    const mcpApprove = await ag._handlePermission('Local', {
      sessionId: 'acp-b',
      toolCall: {
        toolCallId: 'tc-real-1',
        name: 'mcp_dsh-subagents_dsh_spawn_subagent',
        rawInput: { prompt: 'audit', target: 'codex' },
      },
      options: permOpts,
    });
    assert.deepEqual(mcpApprove, { outcome: 'selected', optionId: 'opt-allow' });
    assert.equal(
      ag.resolveActiveToolParentSession({ hostId: 'local', action: 'dsh_spawn_subagent', args: { target: 'codex', prompt: 'audit' } }),
      'sess-b'
    );
    // Consumed after first resolution -> concurrent call without its own record must NOT hijack sess-b
    assert.equal(
      ag.resolveActiveToolParentSession({ hostId: 'local', action: 'dsh_spawn_subagent', args: { target: 'codex', prompt: 'other' } }),
      ''
    );

    // 4. C2, C3, C5: No stale fallback when real driver has 0 active turns; per-engine tunnel ports;
    //    host-scoped v1h. token blocks cross-host local spoofing; instanceNonce protects runtime file on reload
    const bridgeA = new SubagentBridge({ ctx: mockCtx, store, authManager: { isAuthorizedForRun: () => true }, mountManager, antigravity: ag, codex: cx, logger: { info() {}, warn() {}, error() {} } });
    const bridgeB = new SubagentBridge({ ctx: mockCtx, store, authManager: { isAuthorizedForRun: () => true }, mountManager, antigravity: ag, codex: cx, logger: { info() {}, warn() {}, error() {} } });
    ag.subagentBridge = bridgeA;
    cx.subagentBridge = bridgeA;
    try {
      await bridgeA.ensureListening();
      ag.activeTurns.clear();
      bridgeA.lastRegisteredParentByHostEngine.set('local:antigravity', 'sess-a');
      assert.equal(bridgeA._resolveSharedMcpParentSession({ parentEngine: 'antigravity', hostId: 'local', action: 'dsh_list_targets', args: {} }), '');

      // Per-engine remote tunnel ports never collide on the same SSH host
      const agPort = bridgeA.getRemoteTunnelPort('srv-1', 'antigravity');
      const cxPort = bridgeA.getRemoteTunnelPort('srv-1', 'codex');
      assert.ok(agPort > 0 && cxPort > 0);
      assert.notEqual(agPort, cxPort);

      // Remote runtime uses host-scoped v1h. token (NEVER master token) & rejects cross-host HTTP spoofing
      const remoteRt = bridgeA.getRemoteBridgeRuntime('srv-1', 'antigravity');
      assert.ok(remoteRt.token.startsWith('v1h.'));
      assert.notEqual(remoteRt.token, bridgeA.token);
      const vHost = bridgeA._verifyAuthHeader(`Bearer ${remoteRt.token}`);
      assert.equal(vHost.ok, true);
      assert.equal(vHost.kind, 'host');
      assert.equal(vHost.boundHostId, 'srv-1');

      const spoofRes = await fetch(`${bridgeA.getLocalUrl()}/rpc`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${remoteRt.token}` },
        body: JSON.stringify({ action: 'dsh_list_targets', hostId: 'local', parentSessionId: 'sess-a' }),
      });
      assert.equal(spoofRes.status, 403);

      // In-process hot-reload: disposing old bridgeA must NOT delete bridgeB's newer runtime file
      await bridgeB.ensureListening();
      const rtPath = store.getBridgeRuntimeFile();
      assert.equal(fs.existsSync(rtPath), true);
      await bridgeA.dispose();
      assert.equal(fs.existsSync(rtPath), true, 'Old bridge dispose must not remove newer instance runtime file');

      // 5. C4 & C6: Cold-recovery transient error preserves link (btw + routeOverride);
      //    setMode downgrade failure from auto fails closed
      store.setLink('sess-btw-cold', {
        engine: 'antigravity',
        hostId: 'local',
        acpSessionId: 'acp-old-1',
        cwd: tmpRoot,
        routeOverride: true,
        mountId: 'mnt-x',
        role: 'btw',
        parentSessionId: 'sess-a',
        btwLabel: '[BTW] test',
        mode: 'default',
        appliedMode: 'default',
      });
      let loadErrMode = 'transient';
      const fakeColdClient = {
        isAlive: () => true,
        async ensureStarted() {},
        setUpdateListener() {},
        async loadSession() {
          if (loadErrMode === 'transient') throw new Error('SSH connection timed out');
          throw new Error('Session not found');
        },
        async newSession() { return { sessionId: 'acp-new-2', modes: { currentModeId: 'default' } }; },
        async setModel() {},
        async setMode() { return { ok: true, appliedMode: 'default' }; },
        async closeSession() {},
        async dispose() {},
      };
      ag.clients.set('local', fakeColdClient);
      const localRoute = { ok: true, isRemote: false, host: store.getLocalHost(), hostId: 'local', label: 'Local', cwd: tmpRoot };
      await assert.rejects(
        () => ag._ensureAcpSession(localRoute, 'sess-btw-cold', 'gemini-4-neon', 'high', 'default', agentA),
        /timed out/
      );
      assert.equal(store.getLink('sess-btw-cold')?.role, 'btw', 'Transient load error must preserve link metadata');
      assert.equal(store.getLink('sess-btw-cold')?.routeOverride, true);

      // Not-found recreates while preserving role=btw & routeOverride
      loadErrMode = 'not-found';
      const recreated = await ag._ensureAcpSession(localRoute, 'sess-btw-cold', 'gemini-4-neon', 'high', 'default', agentA);
      assert.equal(recreated.acpSessionId, 'acp-new-2');
      assert.equal(recreated.isBtwNode, true);
      assert.equal(store.getLink('sess-btw-cold')?.role, 'btw');
      assert.equal(store.getLink('sess-btw-cold')?.routeOverride, true);
      assert.equal(store.getLink('sess-btw-cold')?.mountId, 'mnt-x');

      // setMode downgrade failure out of auto throws fail-closed
      store.setLink('sess-downgrade', {
        engine: 'antigravity',
        hostId: 'local',
        acpSessionId: 'acp-dg-1',
        cwd: tmpRoot,
        mode: 'auto',
        appliedMode: 'auto',
      });
      ag.loadedInProc.add('local:acp-dg-1');
      fakeColdClient.setMode = async () => ({ ok: false, appliedMode: '', degraded: true });
      await assert.rejects(
        () => ag._ensureAcpSession(localRoute, 'sess-downgrade', 'gemini-4-neon', 'high', 'plan', agentA),
        /Failed to downgrade Antigravity session permission from auto/i
      );

      // 6. C7: Python MCP bridge embeds byte-identical MCP_TOOLS schema and uses threading.Thread
      const b64Match = REMOTE_PYTHON_MCP_BRIDGE_SOURCE.match(/base64\.b64decode\("([A-Za-z0-9+/=]+)"\)/);
      assert.ok(b64Match, 'Python MCP bridge must embed base64 MCP_TOOLS');
      const pyTools = JSON.parse(Buffer.from(b64Match[1], 'base64').toString('utf8'));
      assert.deepEqual(pyTools, MCP_TOOLS);
      assert.match(REMOTE_PYTHON_MCP_BRIDGE_SOURCE, /threading\.Thread/);
      assert.equal(isElectronExecutable('C:\\Apps\\DeepSeek Harness.exe'), true);
      assert.equal(isElectronExecutable('C:\\Program Files\\nodejs\\node.exe', { versions: {} }), false);

      // 7. C8: CodexDriver.sweepIdle disposes idle host without no-op loadedInProc eviction
      let cxDisposed = false;
      cx.clients.set('idle-h', { isAlive: () => true, async dispose() { cxDisposed = true; } });
      const t0 = 1_700_000_000_000;
      cx.loadedInProc.add('idle-h:t1');
      cx.hostLastActiveAt.set('idle-h', t0);
      const cxSweep31 = await cx.sweepIdle({ now: t0 + 31 * 60 * 1000 });
      assert.equal(cxSweep31.evictedSessions, 0);
      assert.equal(cxDisposed, false);
      const cxSweep36 = await cx.sweepIdle({ now: t0 + 36 * 60 * 1000 });
      assert.deepEqual(cxSweep36.disposedHosts, ['idle-h']);
      assert.equal(cxDisposed, true);
    } finally {
      await bridgeA.dispose();
      await bridgeB.dispose();
      await ag.disposeAll();
      await cx.disposeAll();
    }
  });

  await test('v1.4.4: customizable local cache root, safe copy migration, logout boundaries, and per-engine model hiding', async () => {
    // 1. validateLocalCacheRoot rejects filesystem roots & home dir, accepts subdirs & empty reset
    assert.equal(validateLocalCacheRoot('').ok, true);
    assert.equal(validateLocalCacheRoot(os.homedir()).ok, false);
    assert.equal(validateLocalCacheRoot(path.parse(tmpRoot).root).ok, false);
    const customCacheRoot = path.join(tmpRoot, 'custom-local-cache');
    const validCheck = validateLocalCacheRoot(customCacheRoot);
    assert.equal(validCheck.ok, true);
    assert.equal(validCheck.resolved, path.resolve(customCacheRoot));

    // 2. Store storage.localCacheRoot & per-engine authDirs precedence
    const dataDir = path.join(tmpRoot, 'v144-data');
    const store = new BridgeStore({ dataDir });
    const localHost = store.getLocalHost();
    const defaultAgDir = store.getAuthDirForHost(localHost, 'antigravity');
    const defaultCxDir = store.getAuthDirForHost(localHost, 'codex');
    assert.equal(defaultAgDir, path.join(store.authRoot, 'local', 'antigravity'));
    assert.equal(defaultCxDir, path.join(store.authRoot, 'local', 'codex'));

    // Seed fake auth/cache files in default local dirs
    fs.mkdirSync(path.join(defaultAgDir, 'antigravity-acp', 'brain'), { recursive: true });
    fs.writeFileSync(path.join(defaultAgDir, 'antigravity-acp', 'brain', 'note.md'), 'hello-ag', 'utf8');
    fs.mkdirSync(path.join(defaultCxDir, 'sessions'), { recursive: true });
    fs.writeFileSync(path.join(defaultCxDir, 'sessions', 't1.jsonl'), '{"ok":true}\n', 'utf8');

    // 3. Direct migrateLocalAuthDirectory unit guards
    const nestedTarget = path.join(defaultAgDir, 'sub');
    assert.throws(() => migrateLocalAuthDirectory(defaultAgDir, nestedTarget), /嵌套/);

    const prePopulated = path.join(tmpRoot, 'pre-populated');
    fs.mkdirSync(prePopulated, { recursive: true });
    fs.writeFileSync(path.join(prePopulated, 'keep.txt'), 'existing', 'utf8');
    const skipNonEmpty = migrateLocalAuthDirectory(defaultAgDir, prePopulated, { markManaged: true });
    assert.equal(skipNonEmpty.skipped, true);
    assert.equal(skipNonEmpty.reason, 'target_non_empty');
    assert.equal(fs.readFileSync(path.join(prePopulated, 'keep.txt'), 'utf8'), 'existing');

    // 4. End-to-end plugin API: migrate cache root + hide models + immediate llm/models-updated
    const registeredRoutes = new Map();
    const emittedEvents = [];
    let registeredAdapter = null;
    const listeners = new Map();
    const disposers = [];
    const mockCtx = {
      logger: { info() {}, warn() {}, error() {} },
      llm: {
        registerAdapter(providers, adapter) {
          registeredAdapter = adapter;
          return () => {};
        },
        listProviders: () => ['antigravity', 'codex'],
        listModels: async () => [],
      },
      agents: { get: () => null, list: () => [] },
      agentPresets: { list: async () => [{ id: 'external-agent' }, { id: 'default' }], presetForSession: () => 'external-agent' },
      connection: {
        fetch: {
          register(route) {
            registeredRoutes.set(`${route.methods[0]} ${route.path}`, route.fetch);
            return () => {};
          },
        },
      },
      on(ev, fn) {
        listeners.set(ev, fn);
        return () => {};
      },
      emit(ev, payload) {
        emittedEvents.push({ ev, payload });
      },
      inject(deps, cb) {
        if (Array.isArray(deps) && deps.every((d) => this[d])) cb(this);
      },
      effect(fn) {
        const d = fn();
        if (typeof d === 'function') disposers.push(d);
      },
      get(k) { return this[k]; },
    };

    applyPlugin(mockCtx, { dataDir });
    try {
      const postSettings = registeredRoutes.get('POST /api/agent-bridge/settings');
      const getState = registeredRoutes.get('GET /api/agent-bridge/state');
      assert.ok(postSettings && getState && registeredAdapter);

      // 4a. Relocate localCacheRoot with safe copy migration
      const jsonHdr = { 'content-type': 'application/json' };
      const migResp = await postSettings(new Request('http://local/api/agent-bridge/settings', {
        method: 'POST',
        headers: jsonHdr,
        body: JSON.stringify({ storage: { localCacheRoot: customCacheRoot }, migrateStorage: true }),
      }));
      assert.equal(migResp.status, 200);
      const migJson = await migResp.json();
      assert.equal(migJson.ok, true);
      assert.equal(migJson.migrations.length, 2);
      assert.equal(migJson.state.storage.effectiveLocalCacheRoot, path.resolve(customCacheRoot));
      // New dir has copied files + managed marker; old dir preserved untouched!
      const newAgDir = path.join(customCacheRoot, 'antigravity');
      const newCxDir = path.join(customCacheRoot, 'codex');
      assert.equal(fs.readFileSync(path.join(newAgDir, 'antigravity-acp', 'brain', 'note.md'), 'utf8'), 'hello-ag');
      assert.equal(fs.readFileSync(path.join(newCxDir, 'sessions', 't1.jsonl'), 'utf8'), '{"ok":true}\n');
      assert.equal(fs.existsSync(path.join(newAgDir, '.dsh-bridge-auth-managed')), true);
      assert.equal(fs.existsSync(path.join(defaultAgDir, 'antigravity-acp', 'brain', 'note.md')), true, 'Old dir must be preserved as backup');

      // The migration checkbox uses the same effective-path comparison as the write.
      for (const [localCacheRoot, pathChanged] of [[customCacheRoot + '/nested/..', false], ['', true]]) {
        const preview = await postSettings(new Request('http://local/api/agent-bridge/settings', {
          method: 'POST',
          headers: jsonHdr,
          body: JSON.stringify({ storage: { localCacheRoot }, previewStorage: true }),
        }));
        assert.equal(preview.status, 200);
        assert.equal((await preview.json()).pathChanged, pathChanged);
        assert.equal(new BridgeStore({ dataDir }).getStorageConfig().effectiveLocalCacheRoot, path.resolve(customCacheRoot));
      }

      // Logout safety boundary on custom localCacheRoot: managed subdir removable, unmarked external dir preserved
      assert.equal(isSafeRemovableLocalAuthDir(newAgDir, path.join(dataDir, 'auth'), { extraManagedRoot: customCacheRoot }), true);
      const unmarkedCustom = path.join(customCacheRoot, 'unmarked-dir');
      fs.mkdirSync(unmarkedCustom, { recursive: true });
      assert.equal(isSafeRemovableLocalAuthDir(unmarkedCustom, path.join(dataDir, 'auth'), { extraManagedRoot: customCacheRoot }), false);

      // 4b. Per-engine model hiding (Antigravity + Codex)
      const initialAg = await registeredAdapter.listModels('antigravity');
      const initialCx = await registeredAdapter.listModels('codex');
      assert.ok(initialAg.length > 3 && initialCx.length > 3);

      // Attempting to hide ALL Antigravity models returns 400
      const allHiddenResp = await postSettings(new Request('http://local/api/agent-bridge/settings', {
        method: 'POST',
        headers: jsonHdr,
        body: JSON.stringify({ engines: { antigravity: { hiddenModels: initialAg.map((m) => m.id) } } }),
      }));
      assert.equal(allHiddenResp.status, 400);

      // Hide current default Antigravity model (`gemini-4-neon`) + `gemini-pro-orchestrator-argon`, and 2 Codex models
      emittedEvents.length = 0;
      const hideResp = await postSettings(new Request('http://local/api/agent-bridge/settings', {
        method: 'POST',
        headers: jsonHdr,
        body: JSON.stringify({
          engines: {
            antigravity: { hiddenModels: ['gemini-4-neon', 'gemini-pro-orchestrator-argon'] },
            codex: { hiddenModels: ['gpt-5.6-sol', 'gpt-5.6-luna'] },
          },
        }),
      }));
      assert.equal(hideResp.status, 200);
      const hideJson = await hideResp.json();
      assert.equal(hideJson.ok, true);
      // Auto-adjusted defaultModel away from hidden gemini-4-neon
      assert.notEqual(hideJson.state.engines.antigravity.defaultModel, 'gemini-4-neon');
      // Full catalog still returned to Settings UI so user can re-enable hidden models!
      assert.equal(hideJson.state.engines.antigravity.models.length, initialAg.length);
      assert.deepEqual(hideJson.state.engines.antigravity.hiddenModels, ['gemini-4-neon', 'gemini-pro-orchestrator-argon']);
      assert.deepEqual(hideJson.state.engines.codex.hiddenModels, ['gpt-5.6-sol', 'gpt-5.6-luna']);

      // Immediate llm/models-updated emitted for both providers
      assert.ok(emittedEvents.some((e) => e.ev === 'llm/models-updated' && e.payload === 'antigravity'));
      assert.ok(emittedEvents.some((e) => e.ev === 'llm/models-updated' && e.payload === 'codex'));

      // DSH listModels() now filters out hidden models cleanly
      const visibleAg = await registeredAdapter.listModels('antigravity');
      const visibleCx = await registeredAdapter.listModels('codex');
      assert.equal(visibleAg.length, initialAg.length - 2);
      assert.equal(visibleAg.some((m) => m.id === 'gemini-4-neon' || m.id === 'gemini-pro-orchestrator-argon'), false);
      assert.equal(visibleCx.length, initialCx.length - 2);
      assert.equal(visibleCx.some((m) => m.id === 'gpt-5.6-sol' || m.id === 'gpt-5.6-luna'), false);

      // Historical sessions using hidden models still resolve cleanly via resolveModel()
      const resolvedHiddenAg = await registeredAdapter.resolveModel('antigravity', 'gemini-4-neon');
      assert.equal(resolvedHiddenAg.id, 'gemini-4-neon');
      assert.ok(resolvedHiddenAg.reasoning?.efforts?.length >= 3);
      const resolvedHiddenCx = await registeredAdapter.resolveModel('codex', 'gpt-5.6-sol');
      assert.equal(resolvedHiddenCx.id, 'gpt-5.6-sol');
      assert.ok(resolvedHiddenCx.reasoning?.efforts?.length >= 3);

      // UI bundle exposes storage card, model visibility chips, and zero colored emojis
      const uiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
      assert.match(uiSrc, /data-storage-card/);
      assert.match(uiSrc, /data-model-visibility/);
      assert.match(uiSrc, /dab-model-chip/);
      assert.match(uiSrc, /function LocalStorageSettings/);
      assert.equal(/[💻🖥️📁✅❌📋🔧⏳]/u.test(uiSrc), false);
    } finally {
      for (const d of disposers) {
        try { await d(); } catch {}
      }
    }
  });

  await test('Self-contained DSH host restart: capability guardrails, request fence, respawn builder & API flow', async () => {
    const fakeEntry = path.join(tmpRoot, 'dsh-bin.js');
    fs.writeFileSync(fakeEntry, '// mock dsh entry\n', 'utf8');
    const remoteArgv = [
      'C:\\node\\node.exe',
      fakeEntry,
      '--profile', 'web',
      '--host', '127.0.0.1',
      '--port', '3080',
      '--no-open',
      '--public-url', 'https://dsh.example.ts.net:8444',
      '--trusted-host', 'dsh.example.ts.net:8444',
      '--trusted-host', 'dsh.example.ts.net',
    ];

    // 1. CLI argument parsing
    const cli = parseDshCliArgs(remoteArgv, {});
    assert.equal(cli.listenPort, 3080);
    assert.equal(cli.bindHost, '127.0.0.1');
    assert.equal(cli.trustedAuthorities.has('dsh.example.ts.net:8444'), true);
    assert.equal(cli.trustedHostnames.has('dsh.example.ts.net'), true);
    assert.equal(parseDshCliArgs(['node', fakeEntry], { DSH_PORT: '4090' }).listenPort, 4090);

    const detectMockHost = (options) => detectHostRestartCapability({
      execPath: 'node',
      execArgv: [],
      env: {},
      pid: 42,
      isTTY: false,
      fileExists: (file) => fs.existsSync(file) && file !== '/.dockerenv',
      ...options,
    });
    // 2. Guardrail 2a: Environment anti-suicide detection
    assert.equal(
      detectMockHost({ versions: { node: '22.0.0', electron: '34.0.0' }, argv: remoteArgv, inspectorUrl: undefined }).reason,
      'electron'
    );
    assert.equal(
      detectMockHost({ versions: { node: '22.0.0' }, execPath: 'C:\\Apps\\DeepSeek Harness.exe', argv: remoteArgv, inspectorUrl: undefined }).reason,
      'electron'
    );
    assert.equal(
      detectMockHost({ versions: { node: '22.0.0' }, argv: remoteArgv, inspectorUrl: 'ws://127.0.0.1:9229/abc' }).reason,
      'debugger'
    );
    assert.equal(
      detectMockHost({ versions: { node: '22.0.0' }, argv: remoteArgv, execArgv: ['--inspect=9229'], inspectorUrl: undefined }).reason,
      'debugger'
    );
    assert.equal(
      detectMockHost({ versions: { node: '22.0.0' }, argv: remoteArgv, env: { NODE_OPTIONS: '--inspect-brk' }, inspectorUrl: undefined }).reason,
      'debugger'
    );
    // systemd 2-signal check: ppid=1 OR parent comm='systemd' blocked; shell parent allowed
    assert.equal(
      detectMockHost({
        versions: { node: '22.0.0' },
        argv: remoteArgv,
        platform: 'linux',
        env: { INVOCATION_ID: 'abc123' },
        ppid: 1,
        inspectorUrl: undefined,
      }).reason,
      'systemd'
    );
    assert.equal(
      detectMockHost({
        versions: { node: '22.0.0' },
        argv: remoteArgv,
        platform: 'linux',
        env: { JOURNAL_STREAM: '8:12345' },
        ppid: 1450,
        readParentComm: () => 'systemd',
        inspectorUrl: undefined,
      }).reason,
      'systemd'
    );
    assert.equal(
      detectMockHost({
        versions: { node: '22.0.0' },
        argv: remoteArgv,
        platform: 'linux',
        env: { INVOCATION_ID: 'inherited-from-terminal' },
        ppid: 1450,
        readParentComm: () => 'bash',
        inspectorUrl: undefined,
      }).supported,
      true
    );
    assert.equal(
      detectMockHost({
        versions: { node: '22.0.0' },
        argv: ['node', path.join(tmpRoot, 'does-not-exist.js')],
        inspectorUrl: undefined,
      }).reason,
      'missing_entrypoint'
    );
    const okCap = detectMockHost({
      versions: { node: '22.0.0' },
      argv: remoteArgv,
      platform: 'win32',
      env: {},
      inspectorUrl: undefined,
    });
    assert.equal(okCap.supported, true);
    assert.equal(okCap.listenPort, 3080);

    // 3. Guardrail 2b: HTTP request security fence
    const mkReq = (url, headers = {}) => new Request(url, { method: 'POST', headers });
    // Cross-site blocked
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          origin: 'http://127.0.0.1:3080',
          'sec-fetch-site': 'cross-site',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );
    // Missing custom header blocked
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          origin: 'http://127.0.0.1:3080',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );
    // Mismatched Origin/Host blocked
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          origin: 'http://127.0.0.1:9999',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );
    // Origin: null blocked
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          origin: 'null',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );
    // Loopback with untrusted proxy forwarding header blocked
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          origin: 'http://127.0.0.1:3080',
          'x-forwarded-for': '203.0.113.9',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );
    // Undeclared external host blocked
    assert.equal(
      validateRestartRequest(
        mkReq('https://evil.example.com/api/agent-bridge/runtime/restart', {
          host: 'evil.example.com',
          origin: 'https://evil.example.com',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );
    // Direct loopback same-origin allowed
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          origin: 'http://127.0.0.1:3080',
          'sec-fetch-site': 'same-origin',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      true
    );
    // Tailscale Serve Case A (preserved trusted Host) allowed
    assert.equal(
      validateRestartRequest(
        mkReq('https://dsh.example.ts.net:8444/api/agent-bridge/runtime/restart', {
          host: 'dsh.example.ts.net:8444',
          origin: 'https://dsh.example.ts.net:8444',
          'x-forwarded-for': '100.64.1.2',
          'sec-fetch-site': 'same-origin',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      true
    );
    // Tailscale Serve Case B (Host rewritten to loopback + X-Forwarded-Host trusted) allowed
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          'x-forwarded-host': 'dsh.example.ts.net:8444',
          'x-forwarded-for': '100.64.1.2',
          origin: 'https://dsh.example.ts.net:8444',
          'sec-fetch-site': 'same-origin',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      true
    );
    // Mismatched X-Forwarded-Host rejected
    assert.equal(
      validateRestartRequest(
        mkReq('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
          host: '127.0.0.1:3080',
          'x-forwarded-host': 'evil.example.com',
          origin: 'https://dsh.example.ts.net:8444',
          'x-dsh-bridge-restart': '1',
        }),
        { argv: remoteArgv }
      ).ok,
      false
    );

    // 4. Respawn invocation & helper JS syntax check
    const winInv = buildRespawnInvocation(
      { execPath: "C:\\Program Files\\O'Reilly\\node.exe", args: ['bin.js', '--port', '3080'] },
      'win32'
    );
    assert.equal(winInv.command, 'powershell.exe');
    assert.equal(winInv.windowsHide, true);
    assert.equal(winInv.detached, false);
    assert.match(winInv.args[winInv.args.length - 1], /O''Reilly/);

    const posixInv = buildRespawnInvocation(
      { execPath: '/usr/bin/node', args: ['/opt/dsh/bin.js', '--port', '3080'] },
      'linux'
    );
    assert.equal(posixInv.command, '/usr/bin/node');
    assert.equal(posixInv.detached, true);

    const helperSrc = buildRestartHelperSource({
      oldPid: 99999,
      launch: { execPath: process.execPath, args: [fakeEntry, '--port', '3080'], cwd: tmpRoot },
      listenPort: 3080,
      logFile: path.join(tmpRoot, 'host-restart.log'),
      platform: 'win32',
    });
    // Must be valid Node.js syntax
    new Function(helperSrc);
    assert.match(helperSrc, /probePort/);
    assert.match(helperSrc, /3080/);

    // 5. End-to-end API route wiring & active-turn reporting
    const dataDir = path.join(tmpRoot, 'restart-api-test');
    const registeredRoutes = new Map();
    const disposers = [];
    let scheduledCalls = 0;
    const mockAgents = new Map([
      ['s-running', { id: 's-running', status: 'running', session: { id: 's-running' } }],
      ['s-idle', { id: 's-idle', status: 'idle', session: { id: 's-idle' } }],
    ]);
    const mockCtx = {
      logger: { info() {}, warn() {}, error() {} },
      llm: { registerAdapter: () => () => {} },
      agents: {
        values: () => mockAgents.values(),
        get: (id) => mockAgents.get(id),
        turnBoundaryOf: () => ({ openTurnStartSeq: null, lastTurn: 1 }),
      },
      agentPresets: { presetForSession: () => 'external-agent', list: () => [{ id: 'external-agent' }] },
      connection: {
        fetch: {
          register(route) {
            registeredRoutes.set(route.path, route);
            return () => registeredRoutes.delete(route.path);
          },
        },
      },
      get(key) { return this[key]; },
      inject(deps, cb) { if (deps.every((d) => this[d])) cb(this); },
      effect(fn) {
        const d = fn();
        if (typeof d === 'function') disposers.push(d);
        return () => {};
      },
      on() {},
      emit() {},
    };

    try {
      createApply({
        detectRestartCapability: () => okCap,
        scheduleRestart: (opts) => {
          scheduledCalls += 1;
          return { ok: true, alreadyScheduled: false, pid: process.pid, helperPid: 12345, listenPort: 3080, logFile: path.join(opts.dataDir, 'runtime', 'host-restart.log') };
        },
      })(mockCtx, { dataDir, enableHostRestart: true });

      const getState = registeredRoutes.get('/api/agent-bridge/state').fetch;
      const postRestart = registeredRoutes.get('/api/agent-bridge/runtime/restart').fetch;

      const stateResp = await getState(new Request('http://127.0.0.1:3080/api/agent-bridge/state'));
      const stateJson = await stateResp.json();
      assert.equal(stateJson.ok, true);
      assert.ok(stateJson.state.runtime.bootId);
      assert.ok(stateJson.state.runtime.startedAt);
      assert.equal(stateJson.state.runtime.activeAgentTurns, 1);
      assert.equal(stateJson.state.runtime.restart.supported, true);

      // Missing custom header -> 403
      const noHdr = await postRestart(new Request('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
        method: 'POST',
        headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080' },
        body: JSON.stringify({ confirm: true }),
      }));
      assert.equal(noHdr.status, 403);

      // Missing confirm: true -> 400
      const noConfirm = await postRestart(new Request('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
        method: 'POST',
        headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080', 'x-dsh-bridge-restart': '1' },
        body: JSON.stringify({ confirm: false }),
      }));
      assert.equal(noConfirm.status, 400);
      assert.equal(scheduledCalls, 0);

      // Valid request + confirm: true -> 202 Accepted
      const okResp = await postRestart(new Request('http://127.0.0.1:3080/api/agent-bridge/runtime/restart', {
        method: 'POST',
        headers: {
          host: '127.0.0.1:3080',
          origin: 'http://127.0.0.1:3080',
          'sec-fetch-site': 'same-origin',
          'x-dsh-bridge-restart': '1',
        },
        body: JSON.stringify({ confirm: true }),
      }));
      assert.equal(okResp.status, 202);
      const okJson = await okResp.json();
      assert.equal(okJson.ok, true);
      assert.equal(okJson.bootId, stateJson.state.runtime.bootId);
      assert.equal(scheduledCalls, 1);

      // UI assertions: restart button, 2-step confirmation, custom header, bootId polling, zero colored emojis
      const uiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
      assert.match(uiSrc, /'data-advanced-settings':[\s\S]*?jsx\(Maintenance/);
      assert.match(uiSrc, /restartSupported && button\(t\('settings.restartDsh'\)/);
      assert.match(uiSrc, /data-host-restart-confirm/);
      assert.match(uiSrc, /x-dsh-bridge-restart/);
      assert.match(uiSrc, /expectedOldBootId/);
      assert.equal(/[💻🖥️📁✅❌📋🔧⏳]/u.test(uiSrc), false);
    } finally {
      for (const d of disposers) {
        try { await d(); } catch {}
      }
    }
  });

  await test('v1.5 (P2-1): Modular client bundle is fresh, loads cleanly via window.__ModuleLoader__, and retires legacy /btw sidebar', async () => {
    // 1. Freshness check: src/client/settings-ui.js must match src/client/modules/*.cjs byte-for-byte
    const check = runBuildClient({ checkOnly: true });
    assert.equal(check.ok, true, 'src/client/settings-ui.js is out of date with src/client/modules/*.cjs');
    assert.equal(check.outOfDate, false);
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'src', 'btw-store.js')), false);

    // 2. Execute the actual generated bundle inside a mock window.__ModuleLoader__ harness
    const bundleCode = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    let loadedMod = null;
    const mockWindow = {
      __ModuleLoader__: {
        load(spec) {
          loadedMod = spec;
        },
      },
    };
    const captureListeners = new Set();
    const mockDocument = {
      addEventListener(type, listener, capture) {
        assert.equal(type, 'click');
        assert.equal(capture, true);
        captureListeners.add(listener);
      },
      removeEventListener(type, listener, capture) {
        assert.equal(type, 'click');
        assert.equal(capture, true);
        captureListeners.delete(listener);
      },
    };
    const runner = new Function('window', 'document', bundleCode);
    runner(mockWindow, mockDocument);
    const pkgName = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).name;
    assert.equal(loadedMod?.id, pkgName, 'Client bundle __ModuleLoader__ id must match package.json name');
    assert.equal(typeof loadedMod?.factory, 'function');

    const mockReact = {
      Fragment: Symbol('Fragment'),
      useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
      useEffect: () => {},
      useCallback: (fn) => fn,
      useMemo: (fn) => fn(),
      useRef: (init) => ({ current: init }),
    };
    const mockJsx = {
      jsx: (type, props, key) => ({ type, props: props || {}, key }),
      jsxs: (type, props, key) => ({ type, props: props || {}, key }),
    };
    const mockPrimitives = new Proxy({
      languageForPath: () => 'typescript',
      useCodeHighlighter: () => () => undefined,
      useClipboardCopy: () => ({ copied: false, onCopy() {} }),
      writeClipboard: async () => true,
    }, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return Symbol.for('mock-primitive:' + String(prop));
      },
    });
    const mockClientStore = {
      createSnapshotStore(init) {
        let value = init;
        const listeners = new Set();
        return {
          getSnapshot: () => value,
          subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
          set: (next) => { value = next; for (const fn of listeners) fn(); },
          update: (mutator) => {
            const draft = structuredClone(value);
            mutator(draft);
            value = draft;
            for (const fn of listeners) fn();
          },
        };
      },
      defineStore(spec) { return spec; },
    };
    const mockRequire = (id) => {
      if (id === 'react') return mockReact;
      if (id === 'react-dom') return { createPortal: (el) => el };
      if (id === 'react/jsx-runtime') return mockJsx;
      if (id === '@deepseek-ai/dsh-client-ui-primitives') return mockPrimitives;
      if (id === '@deepseek-ai/dsh-client-store') return mockClientStore;
      throw new Error(`Unexpected host require: ${id}`);
    };

    const exported = loadedMod.factory(mockRequire);
    assert.deepEqual(exported.inject, ['slots']);
    assert.equal(typeof exported.apply, 'function');

    const registeredSlots = [];
    const registeredTabs = [];
    const injectedDeps = [];
    const registeredConvEvents = [];
    let disposeCapture;
    const mockCtx = {
      slots: {
        inject(_name, cb) { return cb(); },
        register(meta, comp) {
          registeredSlots.push({ meta, comp });
          return () => {};
        },
      },
      inject(deps, cb) {
        injectedDeps.push([...deps]);
        if (deps.includes('uiConversation')) {
          cb({
            uiConversation: {
              events: {
                register(def) { registeredConvEvents.push(def); return () => {}; },
              },
            },
            effect(fn) { return fn(); },
          });
        } else if (deps.includes('uiWorkspace')) {
          cb({
            uiWorkspace: { listDirectory: async () => ({}), createDirectory: async () => ({}) },
            slots: mockCtx.slots,
            effect(fn) { return fn(); },
          });
        } else if (deps.includes('sessions')) {
          cb({
            sessions: { list: { getSnapshot: () => ({ byId: {} }), subscribe: () => () => {} } },
            slots: mockCtx.slots,
            effect(fn) { return fn(); },
          });
        } else if (deps.includes('sidebarRight')) {
          cb({
            sidebarRight: { openResource() {}, isExpanded: () => true },
            effect(fn) { return fn(); },
          });
        } else if (deps.includes('sidebarRightTabs')) {
          cb({
            sidebarRightTabs: { register(def) { registeredTabs.push(def); return () => {}; } },
            slots: mockCtx.slots,
            effect(fn) { return fn(); },
          });
        }
      },
      effect(callback, label) {
        if (label === 'dsh-agent-bridge: chat file links') disposeCapture = callback();
      },
    };

    exported.apply(mockCtx);
    const slotNames = registeredSlots.map((s) => s.meta.name);
    assert.equal(slotNames.includes('main'), false);
    assert.equal(slotNames.includes('sidebar.panellist'), false);
    assert.equal(slotNames.includes('shell.overlay'), false, 'SSH remote preview uses right-sidebar tab, not shell.overlay modal');
    assert.ok(slotNames.includes('settings.section'));
    assert.ok(slotNames.includes('settings.section.icon'));
    assert.ok(slotNames.includes('conversation.chat.node'));
    const tail = registeredSlots.find(({ meta }) => meta.name === 'conversation.chat.turnTail');
    const toolRow = registeredSlots.find(({ meta }) => meta.name === 'conversation.chat.node');
    assert.equal(tail.meta.id, 'dsh-multi-agent-turn-tail');
    assert.equal(tail.meta.order, 20);
    assert.equal(toolRow.meta.inject().fileLinks, tail.meta.inject().fileLinks);
    assert.ok(slotNames.includes('sidebar.workspaces.directoryFlow'));
    assert.ok(slotNames.includes('conversation.hero.workspace.directoryFlow'));
    assert.ok(slotNames.includes('workspace.picker.directoryFlow'));
    assert.ok(slotNames.includes('conversation.input.dock'));
    assert.equal(registeredConvEvents.length, 1);
    assert.deepEqual(Object.keys(registeredConvEvents[0].match), [EXTERNAL_TOOL_EVENT_TYPE]);
    assert.deepEqual([...captureListeners], [tail.meta.inject().fileLinks.onClick]);
    disposeCapture();
    assert.equal(captureListeners.size, 0);

    // Native right-sidebar tabs registered via public sidebarRightTabs + sidebar.right.pane.tab
    assert.deepEqual(
      registeredTabs.map((tab) => tab.id).sort(),
      ['dsh-multi-agent:changes-review', 'dsh-multi-agent:remote-file']
    );
    assert.deepEqual(
      registeredSlots.filter(({ meta }) => meta.name === 'sidebar.right.pane.tab').map(({ meta }) => meta.key).sort(),
      ['dsh-multi-agent:changes-review', 'dsh-multi-agent:remote-file']
    );
    assert.deepEqual(
      registeredSlots.filter(({ meta }) => meta.name === 'sidebar.right.pane.tab.title').map(({ meta }) => meta.key).sort(),
      ['dsh-multi-agent:changes-review', 'dsh-multi-agent:remote-file']
    );
    // Legacy self-built `/btw` sidebar & unused remote.workspaceFiles MUST NOT be registered
    assert.equal(injectedDeps.some((d) => d.includes('betterSidebar')), false);
    assert.equal(injectedDeps.some((d) => d.includes('remote.workspaceFiles')), false);
    assert.equal(injectedDeps.some((d) => d.length === 1 && d[0] === 'sidebarRight'), true);
    assert.equal(injectedDeps.some((d) => d.length === 1 && d[0] === 'sidebarRightTabs'), true);

    assert.doesNotMatch(bundleCode, /data-mounts-section/);
    assert.match(bundleCode, /open && ssh && h\(HostMountsInline/);
    assert.match(bundleCode, /data-host-mounts/);
    assert.match(bundleCode, /data-mount-reattach/);
    assert.match(bundleCode, /data-mount-remove/);
    assert.match(bundleCode, /data-host-migrate-remote-auth/);
    assert.equal(bundleCode.includes('BtwSidebarPanel'), false);
    assert.equal(bundleCode.includes('dsh-agent-bridge:btw-native'), false);
  });

  await test('v1.5 (P1-1): Remote mounts management routes list status, reattach missing anchors, and unmount cleanly', async () => {
    const dataDir = path.join(tmpRoot, 'mounts-api-test');
    const workspaces = new Map();
    let wsSeq = 0;
    const mockWsReg = {
      list: () => [...workspaces.values()],
      get: (id) => workspaces.get(id) || null,
      async create(p, title) {
        for (const existing of workspaces.values()) {
          if (existing.path === p) return existing;
        }
        const id = `ws-${++wsSeq}`;
        const ws = { id, path: p, title };
        workspaces.set(id, ws);
        return ws;
      },
      async delete(id) {
        workspaces.delete(id);
      },
    };

    const registeredRoutes = new Map();
    const disposers = [];
    const mockCtx = {
      logger: { info() {}, warn() {}, error() {} },
      llm: { registerAdapter: () => () => {} },
      agents: { get: () => undefined, list: () => [] },
      agentPresets: { list: () => [], presetForSession: () => 'external-agent' },
      workspaceRegistry: mockWsReg,
      get(k) { return this[k]; },
      on() {},
      emit() {},
      inject(deps, cb) {
        if (deps.includes('connection')) {
          cb({
            connection: {
              fetch: {
                register(def) {
                  registeredRoutes.set(def.path, def);
                  return () => registeredRoutes.delete(def.path);
                },
              },
            },
            effect(fn) {
              const d = fn();
              if (typeof d === 'function') disposers.push(d);
            },
          });
        } else if (deps.includes('workspaceRegistry')) {
          cb({ workspaceRegistry: mockWsReg, effect() {} });
        }
      },
      effect(fn) {
        const d = fn();
        if (typeof d === 'function') disposers.push(d);
      },
    };

    try {
      applyPlugin(mockCtx, { dataDir });

      // Create an SSH host via API and seed a mount record whose anchor & sidebar entry were removed
      const saveHostRes = await registeredRoutes.get('/api/agent-bridge/hosts/save').fetch(
        new Request('http://dsh.internal/api/agent-bridge/hosts/save', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'Compute Node', sshTarget: 'compute-1' }),
        })
      );
      const savedHost = (await saveHostRes.json()).host;

      const anchorDir = path.join(dataDir, 'anchors', savedHost.id, 'mnt-proj-01');
      // Seed directly into config.json via a second BridgeStore instance and reload isn't needed;
      // use MountManager's reattach/remove via persisted mount record on disk before plugin mount:
      const seedStore = new BridgeStore({ dataDir });
      seedStore.addMountRecord({
        id: 'mnt-proj-01',
        hostId: savedHost.id,
        title: 'Compute Node · proj',
        remotePath: '/srv/proj',
        localAnchor: anchorDir,
        workspaceId: null,
      });

      // Re-mount plugin so its in-memory store picks up the seeded mount cleanly
      for (const d of disposers.splice(0)) await d();
      applyPlugin(mockCtx, { dataDir });

      // 1. GET /state reports mount with anchorExists=false, inSidebar=false
      const st1 = await (await registeredRoutes.get('/api/agent-bridge/state').fetch(
        new Request('http://dsh.internal/api/agent-bridge/state')
      )).json();
      assert.equal(st1.state.mounts.length, 1);
      assert.equal(st1.state.mounts[0].id, 'mnt-proj-01');
      assert.equal(st1.state.mounts[0].anchorExists, false);
      assert.equal(st1.state.mounts[0].inSidebar, false);

      // 2. POST /mounts/reattach restores anchor dir, marker file, and sidebar workspace
      const reRes = await (await registeredRoutes.get('/api/agent-bridge/mounts/reattach').fetch(
        new Request('http://dsh.internal/api/agent-bridge/mounts/reattach', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ mountId: 'mnt-proj-01' }),
        })
      )).json();
      assert.equal(reRes.ok, true);
      assert.equal(reRes.mount.anchorExists, true);
      assert.equal(reRes.mount.inSidebar, true);
      assert.equal(fs.existsSync(path.join(anchorDir, '.dsh-remote-mount.json')), true);
      assert.equal(workspaces.size, 1);

      // 3. POST /mounts/remove deletes sidebar workspace, removes anchor dir, and clears mounts list
      const rmRes = await (await registeredRoutes.get('/api/agent-bridge/mounts/remove').fetch(
        new Request('http://dsh.internal/api/agent-bridge/mounts/remove', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ mountId: 'mnt-proj-01' }),
        })
      )).json();
      assert.equal(rmRes.ok, true);
      assert.equal(rmRes.state.mounts.length, 0);
      assert.equal(workspaces.size, 0);
      assert.equal(fs.existsSync(anchorDir), false);
    } finally {
      for (const d of disposers) {
        try { await d(); } catch {}
      }
    }
  });

  await test('v1.5 (P1-4): Multi-client remote auth path isolation, legacy compatibility & smooth migration', async () => {
    // 1. Fresh store defaults to per-client isolated layout with deterministic clientId
    const freshDir = path.join(tmpRoot, 'remote-auth-fresh');
    const freshStore1 = new BridgeStore({ dataDir: freshDir });
    const freshStore2 = new BridgeStore({ dataDir: freshDir });
    assert.equal(freshStore1.getClientId(), freshStore2.getClientId());
    assert.notEqual(deriveClientId('/dir/a', 'host-a'), deriveClientId('/dir/b', 'host-a'));
    assert.equal(freshStore1.getStorageConfig().remoteAuthLayout, 'per-client');

    const newSsh = freshStore1.upsertHost({ name: 'Lab Box', sshTarget: 'lab-box' });
    const isoAg = freshStore1.getAuthDirForHost(newSsh, 'antigravity');
    const isoCx = freshStore1.getAuthDirForHost(newSsh, 'codex');
    assert.match(isoAg, /^~\/\.dsh-agent-bridge\/auth\/clients\/[a-z0-9._-]+\/lab-box\/antigravity$/);
    assert.match(isoCx, /^~\/\.dsh-agent-bridge\/auth\/clients\/[a-z0-9._-]+\/lab-box\/codex$/);
    assert.equal(isSafeRemovableRemoteAuthDir(isoAg), true);
    assert.equal(isSafeRemovableRemoteAuthDir(isoCx), true);
    assert.equal(freshStore1.getRemoteAuthMigrationInfo(newSsh, 'antigravity').usingLegacyDefault, false);
    assert.equal(freshStore1.getRemoteAuthMigrationInfo(newSsh, 'antigravity').canMigrate, false);

    // 2. Pre-1.5.0 config with existing SSH host preserves legacy shared path without silent logout
    const legacyDir = path.join(tmpRoot, 'remote-auth-legacy');
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.writeFileSync(
      path.join(legacyDir, 'config.json'),
      JSON.stringify({
        version: 1,
        hosts: [
          { id: 'local', type: 'local', name: 'Local', cliPaths: {}, env: {} },
          { id: 'gpu-old', type: 'ssh', name: 'GPU Old', sshTarget: 'gpu-old', cliPaths: {}, env: {} },
        ],
        auth: { 'gpu-old': { antigravity: { status: 'logged_in', account: 'dev@example.com' } } },
      }),
      'utf8'
    );
    const legacyStore = new BridgeStore({ dataDir: legacyDir });
    assert.equal(legacyStore.getStorageConfig().remoteAuthLayout, 'legacy');
    const oldHost = legacyStore.getHost('gpu-old');
    assert.equal(legacyStore.getAuthDirForHost(oldHost, 'antigravity'), `${DEFAULT_REMOTE_AUTH_BASE}/antigravity`);
    assert.equal(legacyStore.getAuthDirForHost(oldHost, 'codex'), `${DEFAULT_REMOTE_AUTH_BASE}/codex`);
    const migInfo = legacyStore.getRemoteAuthMigrationInfo(oldHost, 'antigravity');
    assert.equal(migInfo.usingLegacyDefault, true);
    assert.equal(migInfo.canMigrate, true);

    // Adding a brand-new SSH host on a legacy store still gets isolated paths immediately
    const newerHost = legacyStore.upsertHost({ name: 'GPU New', sshTarget: 'gpu-new' });
    assert.equal(legacyStore.getRemoteAuthMigrationInfo(newerHost, 'antigravity').usingLegacyDefault, false);
    assert.match(legacyStore.getAuthDirForHost(newerHost, 'antigravity'), /\/auth\/clients\/.+\/gpu-new\/antigravity$/);

    // 3. buildRemoteAuthMigrationScript validates strict boundaries & preserves source
    assert.throws(() => buildRemoteAuthMigrationScript({ sourceDir: '~/.dsh-agent-bridge/auth/antigravity', targetDir: '~/.ssh' }));
    assert.throws(() => buildRemoteAuthMigrationScript({ sourceDir: '~/.dsh-agent-bridge/auth/antigravity', targetDir: '~/.dsh-agent-bridge/auth/antigravity' }));
    assert.throws(() => buildRemoteAuthMigrationScript({ sourceDir: '~/.dsh-agent-bridge/auth/../.ssh', targetDir: isoAg }));
    const migScript = buildRemoteAuthMigrationScript({
      sourceDir: '~/.dsh-agent-bridge/auth/antigravity',
      targetDir: isoAg,
    });
    assert.match(migScript, /REFUSE_SYMLINK/);
    assert.match(migScript, /REFUSE_BOUNDARY/);
    assert.match(migScript, /\.dsh-bridge-auth-managed/);
    assert.match(migScript, /\.dsh-bridge-runtime\.json/);
    assert.equal(migScript.includes('rm -rf "$SRC"'), false);

    // 4. POST /api/agent-bridge/hosts/migrate-remote-auth rolls back on error and upgrades cleanly on success
    const registeredRoutes = new Map();
    const disposers = [];
    let shouldFailCopy = true;
    const migCalls = [];
    const mockCtx = {
      logger: { info() {}, warn() {}, error() {} },
      llm: { registerAdapter: () => () => {} },
      agents: { get: () => undefined, list: () => [] },
      agentPresets: { list: () => [], presetForSession: () => 'external-agent' },
      get(k) { return this[k]; },
      on() {},
      emit() {},
      inject(deps, cb) {
        if (deps.includes('connection')) {
          cb({
            connection: {
              fetch: {
                register(def) {
                  registeredRoutes.set(def.path, def);
                  return () => registeredRoutes.delete(def.path);
                },
              },
            },
            effect(fn) {
              const d = fn();
              if (typeof d === 'function') disposers.push(d);
            },
          });
        }
      },
      effect(fn) {
        const d = fn();
        if (typeof d === 'function') disposers.push(d);
      },
    };

    try {
      applyPlugin(mockCtx, {
        dataDir: legacyDir,
        _migrateRemoteAuthDir: async ({ host, sourceDir, targetDir }) => {
          migCalls.push({ hostId: host.id, sourceDir, targetDir });
          if (shouldFailCopy) return { ok: false, error: 'SSH unreachable' };
          return { ok: true, status: 'copied', copied: true, fileCount: 7, sourceDir, targetDir, preservedSource: true };
        },
      });

      const migrateRoute = registeredRoutes.get('/api/agent-bridge/hosts/migrate-remote-auth').fetch;
      const failRes = await migrateRoute(new Request('http://dsh.internal/api/agent-bridge/hosts/migrate-remote-auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hostId: 'gpu-old', copyExisting: true }),
      }));
      assert.equal(failRes.status, 400);
      // Host MUST still remain on legacy layout after failed copy
      const stillLegacy = new BridgeStore({ dataDir: legacyDir });
      assert.equal(stillLegacy.getRemoteAuthMigrationInfo(stillLegacy.getHost('gpu-old'), 'antigravity').usingLegacyDefault, true);

      shouldFailCopy = false;
      const okRes = await migrateRoute(new Request('http://dsh.internal/api/agent-bridge/hosts/migrate-remote-auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hostId: 'gpu-old', copyExisting: true }),
      }));
      assert.equal(okRes.status, 200);
      const okJson = await okRes.json();
      assert.equal(okJson.ok, true);
      assert.equal(okJson.results.length, 2);
      assert.equal(okJson.results.every((r) => r.status === 'copied'), true);
      const migratedHostState = okJson.state.hosts.find((h) => h.id === 'gpu-old');
      assert.equal(migratedHostState.remoteAuth.antigravity.usingLegacyDefault, false);
      assert.equal(migratedHostState.remoteAuth.antigravity.canMigrate, false);
      assert.equal(okJson.state.storage.remoteAuthLayout, 'per-client');
    } finally {
      for (const d of disposers) {
        try { await d(); } catch {}
      }
    }
  });

  await test('Native DSH userQuestions.ask bridge for Antigravity ask_question & Codex requestUserInput', async () => {
    // 1. Pure schema mapping & formatting helpers (strict DSH questionSchema compatibility)
    const rawFromJson = extractAcpAskQuestions({
      name: 'ask_question',
      rawInput: {
        questions: JSON.stringify([
          {
            id: 'dup',
            question: '选择目标范围',
            options: ['(Recommended) 方案 A', '方案 B'],
            is_multi_select: false,
          },
          {
            id: 'dup',
            question: '需要额外开启哪些项？',
            options: [{ label: '日志', description: '输出详细日志' }, { label: '备份' }],
            is_multi_select: true,
          },
        ]),
      },
    });
    assert.equal(rawFromJson.length, 2);
    const mapped = mapAcpQuestionsToDsh(rawFromJson);
    assert.equal(mapped.length, 2);
    assert.equal(mapped[0].id, 'dup');
    assert.equal(mapped[1].id, 'dup-2'); // duplicate ID deduped
    assert.equal('multiSelect' in mapped[0], false);
    assert.equal(mapped[1].multiSelect, true);
    assert.deepEqual(mapped[0].options, [{ label: '(Recommended) 方案 A' }, { label: '方案 B' }]);
    assert.deepEqual(mapped[1].options, [{ label: '日志', description: '输出详细日志' }, { label: '备份' }]);

    const formattedMulti = formatDshAnswersForAcp(mapped, {
      answers: [
        { id: 'dup', selected: ['(Recommended) 方案 A'] },
        { id: 'dup-2', selected: ['日志', '备份'], custom: '保留7天' },
      ],
    });
    assert.match(formattedMulti, /Q1.*\(Recommended\) 方案 A/);
    assert.match(formattedMulti, /Q2.*日志；备份；保留7天/);

    const formattedSingle = formatDshAnswersForAcp([mapped[0]], {
      answers: [{ id: 'dup', selected: ['方案 B'] }],
    });
    assert.equal(formattedSingle, '方案 B');

    // Tool trajectory classifies ask_question cleanly with question text instead of "Run ask_question"
    const askToolEv = buildAcpToolEvent({
      toolCallId: 'call-ask-1',
      name: 'ask_question',
      status: 'running',
      rawInput: { questions: rawFromJson },
    });
    assert.equal(askToolEv.label, '向用户提问');
    assert.match(askToolEv.target, /选择目标范围 \(\+1\)/);

    // 2. End-to-end AntigravityDriver.stream() paused-turn ask_question -> native DSH userQuestions.ask -> resume prompt
    const dataDir = path.join(tmpRoot, 'ask-question-bridge');
    const store = new BridgeStore({ dataDir });
    const fakeAuth = { isAuthorizedForRun: () => true };
    const fakeMount = {
      resolveRouteForCwd: () => ({ ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }),
    };

    const askCalls = [];
    const promptHistory = [];
    const fakeAgent = {
      id: 'sess-ask-1',
      session: { id: 'sess-ask-1', header: { cwd: tmpRoot, origin: 'user' } },
    };
    const subAgent = {
      id: 'sess-ask-sub',
      session: { id: 'sess-ask-sub', header: { cwd: tmpRoot, origin: 'subagent' } },
    };

    const driver = new AntigravityDriver({
      ctx: {
        agents: { get: (id) => (id === 'sess-ask-1' ? fakeAgent : (id === 'sess-ask-sub' ? subAgent : undefined)) },
        agentPresets: { presetForSession: () => 'external-agent' },
        userQuestions: {
          async ask(req) {
            askCalls.push(req);
            return {
              answers: [
                { id: req.questions[0].id, selected: ['(Recommended) 方案 A'] },
                { id: req.questions[1].id, selected: ['日志'], custom: '优先速度' },
              ],
            };
          },
        },
        get(k) { return this[k]; },
      },
      store,
      hostRunner: {},
      authManager: fakeAuth,
      mountManager: fakeMount,
    });

    let listener = null;
    const fakeClient = {
      isAlive: () => true,
      async ensureStarted() {},
      async newSession() { return { sessionId: 'acp-ask-1' }; },
      async setModel() {},
      async setMode() { return { ok: true, appliedMode: 'default' }; },
      setUpdateListener(_sid, fn) { listener = fn; },
      async prompt(_sid, blocks) {
        const txt = blocks[0]?.text || '';
        promptHistory.push(txt);
        if (promptHistory.length === 1) {
          // Round 1: agy acp emits uncompleted ask_question tool_call and ends prompt turn
          listener?.({ sessionUpdate: 'usage_update', used: 100, size: 1048576 });
          listener?.({
            sessionUpdate: 'tool_call',
            toolCallId: 'call-ask-live',
            name: 'ask_question',
            status: 'in_progress',
            rawInput: { questions: rawFromJson },
          });
          return {
            stopReason: 'end_turn',
            usage: { inputTokens: 100, cachedReadTokens: 70, cachedWriteTokens: 30, outputTokens: 20, thoughtTokens: 5, totalTokens: 120 },
          };
        }
        // Round 2: agy acp receives the user's native popup answers, marks ask_question completed, and replies
        listener?.({ sessionUpdate: 'usage_update', used: 210, size: 1048576 });
        listener?.({
          sessionUpdate: 'tool_call_update',
          toolCallId: 'call-ask-live',
          name: 'ask_question',
          status: 'completed',
        });
        listener?.({
          sessionUpdate: 'agent_message_chunk',
          content: { text: '已按你的选择执行方案 A。' },
        });
        return {
          stopReason: 'end_turn',
          usage: { inputTokens: 150, cachedReadTokens: 100, cachedWriteTokens: 25, outputTokens: 30, thoughtTokens: 7, totalTokens: 180 },
        };
      },
    };
    driver.clients.set('local', fakeClient);

    const chunks = [];
    for await (const c of driver.stream({
      sessionId: 'sess-ask-1',
      model: 'gemini-4-neon',
      reasoningEffort: 'high',
      messages: [{ role: 'user', content: '帮我规划重构' }],
    })) {
      chunks.push(c);
    }
    assert.equal(askCalls.length, 1);
    assert.equal(askCalls[0].agent, fakeAgent);
    assert.equal(askCalls[0].questions.length, 2);
    assert.equal(promptHistory.length, 2);
    assert.match(promptHistory[1], /\(Recommended\) 方案 A/);
    assert.match(promptHistory[1], /优先速度/);
    assert.equal(chunks.some((c) => c.type === 'text-delta' && c.text.includes('已按你的选择执行方案 A')), true);
    const usages = chunks.filter((c) => c.type === 'usage').map((c) => c.usage);
    assert.deepEqual(usages, [{
      inputTokens: 21, cacheReadTokens: 143, cacheWriteTokens: 46, outputTokens: 50, reasoningTokens: 12, totalTokens: 260,
    }]);
    const { inputTokens, cacheReadTokens, cacheWriteTokens } = usages[0];
    assert.equal(inputTokens + cacheReadTokens + cacheWriteTokens, 210);

    // 3. Subagent fallback: never calls userQuestions.ask on origin==='subagent'; renders readable Markdown instead
    promptHistory.length = 0;
    askCalls.length = 0;
    const subChunks = [];
    for await (const c of driver.stream({
      sessionId: 'sess-ask-sub',
      model: 'gemini-4-neon',
      reasoningEffort: 'high',
      messages: [{ role: 'user', content: '子代理提问测试' }],
    })) {
      subChunks.push(c);
    }
    assert.equal(askCalls.length, 0);
    assert.equal(promptHistory.length, 1);
    const subText = subChunks.filter((c) => c.type === 'text-delta').map((c) => c.text).join('');
    assert.match(subText, /选择目标范围/);
    assert.match(subText, /方案 A/);
    assert.equal(formatQuestionsAsMarkdownFallback([mapped[0]]).includes('1. (Recommended) 方案 A'), true);

    // 4. Codex item/tool/requestUserInput strictly obeys DSH schema (supports multiSelect & free-text without fake options)
    const cxAskCalls = [];
    const cxDriver = new CodexDriver({
      ctx: {
        agents: { get: (id) => (id === 'sess-cx-q' ? fakeAgent : (id === 'sess-cx-sub' ? subAgent : undefined)) },
        userQuestions: {
          async ask(req) {
            cxAskCalls.push(req);
            return {
              answers: [
                { id: 'q1', selected: ['opt1'] },
                { id: 'q2', selected: [], custom: 'free text' },
              ],
            };
          },
        },
        get(k) { return this[k]; },
      },
      store,
      hostRunner: {},
      authManager: fakeAuth,
      mountManager: fakeMount,
    });
    cxDriver.activeTurns.set('t-cx-q', { dshSessionId: 'sess-cx-q', hostLabel: 'Local' });
    const cxRes = await cxDriver._handleServerRequest('Local', 'item/tool/requestUserInput', {
      threadId: 't-cx-q',
      questions: [
        { id: 'q1', question: 'Pick one', options: [{ label: 'opt1', description: '' }], multi_select: true },
        { id: 'q2', question: 'Any note?' },
      ],
    });
    assert.equal(cxAskCalls.length, 1);
    assert.equal(cxAskCalls[0].questions[0].multiSelect, true);
    assert.equal('description' in cxAskCalls[0].questions[0].options[0], false);
    assert.equal('options' in cxAskCalls[0].questions[1], false); // free-text question omits options
    assert.deepEqual(cxRes.answers, {
      q1: { answers: ['opt1'] },
      q2: { answers: ['free text'] },
    });

    // Subagent Codex session skips userQuestions.ask safely
    cxDriver.activeTurns.set('t-cx-sub', { dshSessionId: 'sess-cx-sub', hostLabel: 'Local' });
    const cxSubRes = await cxDriver._handleServerRequest('Local', 'item/tool/requestUserInput', {
      threadId: 't-cx-sub',
      questions: [{ id: 'q1', question: 'ignored' }],
    });
    assert.deepEqual(cxSubRes, { answers: {} });
    assert.equal(cxAskCalls.length, 1);
  });

  await test('v1.6 P1-A: Native DSH ctx.schedule & ctx.jobs MCP bridge, Plan-mode & approval fencing, and post-turn wakeup', async () => {
    // 1. Compact 7-tool MCP surface (5 subagents + unified dsh_schedule & dsh_job) + strict Gemini/OpenAI JSON Schema guard
    const toolNames = MCP_TOOLS.map((t) => t.name);
    assert.equal(toolNames.length, 7, 'Compact MCP surface should expose exactly 7 tools');
    assert.ok(toolNames.includes('dsh_schedule'), 'Missing unified MCP tool dsh_schedule');
    assert.ok(toolNames.includes('dsh_job'), 'Missing unified MCP tool dsh_job');
    assert.ok(JSON.stringify(MCP_TOOLS).length < 6200, 'Compact MCP schema should stay concise (< 6.2KB)');

    const VALID_SCHEMA_TYPES = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object']);
    const validateStrictSchemaNode = (node, loc) => {
      assert.ok(node && typeof node === 'object', `${loc}: schema node must be an object`);
      assert.ok(VALID_SCHEMA_TYPES.has(node.type), `${loc}: missing or unsupported explicit JSON Schema type (${JSON.stringify(node.type)})`);
      if (node.type === 'array') {
        assert.ok(node.items && typeof node.items === 'object', `${loc}: array schema MUST declare items`);
        validateStrictSchemaNode(node.items, `${loc}.items`);
      }
      if (node.type === 'object' && node.properties) {
        for (const [k, child] of Object.entries(node.properties)) {
          validateStrictSchemaNode(child, `${loc}.properties.${k}`);
        }
        if (Array.isArray(node.required)) {
          for (const reqKey of node.required) {
            assert.ok(Object.prototype.hasOwnProperty.call(node.properties, reqKey), `${loc}: required key "${reqKey}" missing from properties`);
          }
        }
      }
    };
    for (const tool of MCP_TOOLS) {
      assert.equal(tool.inputSchema?.type, 'object', `${tool.name}: inputSchema.type must be object`);
      validateStrictSchemaNode(tool.inputSchema, tool.name);
    }
    for (const tool of MCP_TOOLS) {
      const props = tool.inputSchema?.properties || {};
      for (const [propName, schema] of Object.entries(props)) {
        assert.ok(typeof schema?.type === 'string' && schema.type.length > 0, `${tool.name}.${propName} must declare a concrete type for Gemini schema validation`);
        if (schema.type === 'array') {
          assert.ok(typeof schema.items?.type === 'string' && schema.items.type.length > 0, `${tool.name}.${propName} array schema must declare items.type for Gemini schema validation`);
        }
      }
    }

    assert.deepEqual(buildScheduleTimingPayload({ kind: 'after', after_seconds: 120 }), { kind: 'after', after_seconds: 120 });
    assert.deepEqual(buildScheduleTimingPayload({ kind: 'every', every_seconds: 300 }), { kind: 'every', every_seconds: 300 });
    assert.throws(() => buildScheduleTimingPayload({ kind: 'every', every_seconds: 30 }), /60/);
    assert.deepEqual(buildScheduleTimingPayload({ kind: 'daily', time: '09:30', time_zone: 'UTC' }), {
      kind: 'daily',
      daily: { time: '09:30:00', time_zone: 'UTC' },
    });
    assert.deepEqual(buildScheduleTimingPayload({ kind: 'cron', cron_expression: '*/5 * * * *', time_zone: 'UTC' }), {
      kind: 'cron',
      cron: { expression: '*/5 * * * *', time_zone: 'UTC' },
    });

    // 2. NativeAutomationBridge delegates to DSH ctx.schedule & ctx.jobs with automatic wakeup
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v16-auto-store') });
    store.updateSettings({ automation: { enabled: true } });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    const followups = [];
    const scheduleRecords = new Map();
    const jobListeners = new Set();
    const jobStore = new Map();
    let attachedOwnerController = 0;
    let planMode = false;

    const ownerAgent = {
      id: 'sess-auto-1',
      status: 'idle',
      session: { id: 'sess-auto-1', header: { cwd: tmpRoot, origin: 'user' } },
      ctx: {
        jobs: {
          attachController() {
            attachedOwnerController += 1;
            return () => {};
          },
        },
      },
      followup(msg) {
        followups.push(msg);
      },
      inject(msg) {
        followups.push(msg);
      },
    };

    const mockJobsSvc = {
      events: {
        subscribe(_filter, fn) {
          jobListeners.add(fn);
          return () => jobListeners.delete(fn);
        },
      },
      start(spec) {
        assert.ok(attachedOwnerController >= 1, 'Owner-scoped job controller must be attached before jobs.start');
        const id = `${spec.kind}-${jobStore.size + 1}`;
        const rec = {
          id,
          kind: spec.kind,
          label: spec.label,
          owner: spec.owner,
          status: 'running',
          detail: undefined,
          startedAt: Date.now(),
          finishedAt: undefined,
          chunks: [],
          cursor: 0,
          cancel: () => {},
          waiters: new Set(),
        };
        const hooks = spec.run({
          id,
          append(text, opts) {
            rec.chunks.push({ text, channel: opts?.channel });
          },
          updateProgress() {},
        });
        rec.cancel = hooks.cancel;
        jobStore.set(id, rec);
        hooks.done.then((outcome) => {
          rec.status = outcome.status;
          rec.detail = outcome.detail;
          rec.finishedAt = Date.now();
          for (const w of [...rec.waiters]) w();
          rec.waiters.clear();
          const ev = { type: 'settled', job: { ...rec, output: { total: 10, earliest: 0 } }, cause: 'producer', awaited: false };
          for (const fn of [...jobListeners]) fn(ev);
        });
        return id;
      },
      list(owner) {
        return [...jobStore.values()].filter((j) => j.owner === owner);
      },
      get(id) {
        return jobStore.get(id);
      },
      read(id) {
        const j = jobStore.get(id);
        const chunks = j.chunks.slice(j.cursor);
        j.cursor = j.chunks.length;
        return { chunks, lossy: false, job: { ...j, output: { total: 10, earliest: 0 } } };
      },
      kill(id, _owner, reason) {
        const j = jobStore.get(id);
        if (!j || j.status !== 'running') return 'already-finished';
        j.status = 'stopping';
        j.cancel(reason);
        return 'requested';
      },
      async wait(id, timeoutMs) {
        const j = jobStore.get(id);
        if (!j || j.status !== 'running') return j;
        await new Promise((resolve) => {
          const t = setTimeout(resolve, timeoutMs);
          j.waiters.add(() => { clearTimeout(t); resolve(); });
        });
        return j;
      },
    };

    const mockScheduleSvc = {
      async create(req, actorSessionId) {
        const id = `schedule-${scheduleRecords.size + 1}`;
        const entry = {
          id,
          kind: req.timing.kind,
          title: req.title,
          prompt: req.prompt,
          target: req.target,
          involvedSessionIds: [actorSessionId],
          status: 'active',
          scheduledAt: '2099-01-01T00:00:00.000Z',
        };
        scheduleRecords.set(id, entry);
        return entry;
      },
      async list(req = {}) {
        const items = [...scheduleRecords.values()].filter(
          (e) => req.active === undefined || (e.status === 'active') === req.active
        );
        return { items, shown: items.length, total: items.length };
      },
      async edit(req) {
        const cur = scheduleRecords.get(req.id);
        if (!cur) return { id: req.id, code: 'schedule_not_found' };
        if (req.action === 'delete') {
          scheduleRecords.delete(req.id);
          return { id: req.id, deleted: true };
        }
        const next = {
          ...cur,
          ...(req.patch.title ? { title: req.patch.title } : {}),
          ...(req.patch.prompt ? { prompt: req.patch.prompt } : {}),
          ...(req.patch.active === false ? { status: 'paused' } : {}),
          ...(req.patch.active === true ? { status: 'active' } : {}),
        };
        scheduleRecords.set(req.id, next);
        return next;
      },
      async run({ id }) {
        const cur = scheduleRecords.get(id);
        if (!cur) return { id, code: 'schedule_not_found' };
        return { ...cur, executionActive: true };
      },
    };

    const mockCtx = {
      agents: new Map([['sess-auto-1', ownerAgent]]),
      agentPresets: { presetForSession: () => 'external-agent' },
      planMode: { selectedActive: () => planMode },
      schedule: mockScheduleSvc,
      jobs: mockJobsSvc,
      userQuestions: { ask: async () => ({ answers: [{ selected: ['Allow'] }] }) },
      get(k) { return this[k]; },
    };

    const bridge = new SubagentBridge({
      ctx: mockCtx,
      store,
      authManager: { isAuthorizedForRun: () => true },
      mountManager,
      antigravity: null,
      codex: null,
      logger: { info() {}, warn() {}, error() {} },
    });

    try {
      // Schedule CRUD via unified dsh_schedule action dispatcher
      const created = await bridge.automation.handleScheduleTool('sess-auto-1', {
        action: 'create',
        title: '巡检训练状态',
        prompt: '检查 GPU 进程日志',
        kind: 'every',
        every_seconds: 300,
      });
      assert.equal(created.ok, true);
      assert.equal(created.schedule.target.kind, 'session');
      assert.equal(created.schedule.target.sessionId, 'sess-auto-1');

      const listed = await bridge.automation.handleScheduleTool('sess-auto-1', { action: 'list', active_only: true });
      assert.equal(listed.ok, true);
      assert.equal(listed.schedules.length, 1);
      assert.equal(listed.schedules[0].forThisSession, true);

      const paused = await bridge.automation.handleScheduleTool('sess-auto-1', { action: 'pause', id: created.schedule.id });
      assert.equal(paused.ok, true);
      assert.equal(paused.schedule.status, 'paused');

      const runNow = await bridge.automation.handleScheduleTool('sess-auto-1', { action: 'run_now', id: created.schedule.id });
      assert.equal(runNow.ok, true);
      assert.equal(runNow.schedule.executionActive, true);

      // Plan mode blocks schedule creation & job start
      planMode = true;
      await assert.rejects(
        () => bridge.automation.handleScheduleTool('sess-auto-1', { action: 'create', title: 'x', prompt: 'y', kind: 'after', after_seconds: 60 }),
        /Plan/i
      );
      await assert.rejects(
        () => bridge.automation.handleJobTool('sess-auto-1', { action: 'start', command: 'echo blocked' }),
        /Plan/i
      );
      planMode = false;

      // Background monitor script runs & triggers native wakeup via owner.followup
      const started = await bridge.automation.handleJobTool('sess-auto-1', {
        action: 'start',
        command: `"${process.execPath}" -e "console.log('MONITOR_TRIGGERED_OK')"`,
        label: '检测训练完成',
        wakeup_prompt: '训练已结束，请汇报结果',
        shell: 'cmd',
      });
      assert.equal(started.ok, true);
      assert.equal(started.job.backend, 'dsh-jobs');

      // Wait up to 5s for the short node process to exit and fire followup
      const deadline = Date.now() + 5000;
      while (followups.length === 0 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 40));
      }
      assert.equal(followups.length, 1, 'Completed background monitor script must wake up idle owner via followup');
      assert.equal(followups[0].source.kind, 'tool-jobs');
      assert.equal(followups[0].source.form, 'notice');
      assert.match(followups[0].content[0].text, /MONITOR_TRIGGERED_OK/);
      assert.match(followups[0].content[0].text, /训练已结束，请汇报结果/);

      // Killing a running job suppresses automatic wakeup
      const longJob = await bridge.automation.handleJobTool('sess-auto-1', {
        action: 'start',
        command: `"${process.execPath}" -e "setTimeout(() => {}, 30000)"`,
        label: '长时守望',
        shell: 'cmd',
      });
      assert.equal(longJob.ok, true);
      const killRes = await bridge.automation.handleJobTool('sess-auto-1', { action: 'kill', job_id: longJob.job.id, reason: 'no longer needed' });
      assert.equal(killRes.ok, true);
      assert.equal(killRes.outcome, 'cancellation-requested');
      await new Promise((r) => setTimeout(r, 250));
      assert.equal(followups.length, 1, 'Model-killed job must not emit spurious wakeup');

      // 3. Antigravity action-level permission fencing (Fail-Closed on missing/unknown action)
      let currentPreset = 'workspace-write';
      let isPlan = false;
      let permAsks = 0;
      const permCtx = {
        agents: new Map([['sess-auto-1', ownerAgent]]),
        planMode: { selectedActive: () => isPlan },
        permissionPresets: {
          current: () => currentPreset,
          permissionState: () =>
            currentPreset === 'danger-full-access'
              ? { preset: 'danger-full-access', sandbox: 'danger-full-access', approval: 'never' }
              : { preset: 'workspace-write', sandbox: 'workspace-write', approval: 'ask' },
        },
        userQuestions: {
          async ask() {
            permAsks += 1;
            return { answers: [{ selected: ['Allow'] }] };
          },
        },
        get(k) { return this[k]; },
      };
      const ag = new AntigravityDriver({
        ctx: permCtx,
        store,
        hostRunner,
        authManager: { isAuthorizedForRun: () => true },
        mountManager,
        subagentBridge: bridge,
        logger: { info() {}, warn() {}, error() {} },
      });
      ag.activeTurns.set('acp-auto-1', { dshSessionId: 'sess-auto-1', hostId: 'local', hostLabel: 'Local', signal: null });
      const opts = [
        { optionId: 'allow', kind: 'allow_once', name: 'Allow' },
        { optionId: 'deny', kind: 'reject_once', name: 'Deny' },
      ];

      // Standard mode delegates valid automation writes to the bridge approval handler.
      const rSched = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_schedule', rawInput: { action: 'create' } }, options: opts });
      assert.deepEqual(rSched, { outcome: 'selected', optionId: 'allow' });
      const rJobKill = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_job', rawInput: { action: 'kill', job_id: 'm1' } }, options: opts });
      assert.deepEqual(rJobKill, { outcome: 'selected', optionId: 'allow' });
      assert.equal(permAsks, 0);

      const rJobStd = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_job', rawInput: { action: 'start', command: 'echo 1' } }, options: opts });
      assert.deepEqual(rJobStd, { outcome: 'selected', optionId: 'allow' });
      assert.equal(permAsks, 0, 'The automation bridge owns the job start approval');

      const rJobMissingAct = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_job', rawInput: {} }, options: opts });
      assert.deepEqual(rJobMissingAct, { outcome: 'selected', optionId: 'allow' });
      assert.equal(permAsks, 1, 'dsh_job with missing action must Fail-Closed and prompt user in Standard mode');

      // Plan mode: dsh_job(list/output) & dsh_schedule(list) allowed; start/create/missing-action denied
      isPlan = true;
      const rJobListPlan = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_job', rawInput: { action: 'list' } }, options: opts });
      assert.deepEqual(rJobListPlan, { outcome: 'selected', optionId: 'allow' });
      const rSchedListPlan = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_schedule', rawInput: { action: 'list' } }, options: opts });
      assert.deepEqual(rSchedListPlan, { outcome: 'selected', optionId: 'allow' });
      const rJobStartPlan = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_job', rawInput: { action: 'start' } }, options: opts });
      assert.deepEqual(rJobStartPlan, { outcome: 'selected', optionId: 'deny' });
      const rSchedCreatePlan = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_schedule', rawInput: { action: 'create' } }, options: opts });
      assert.deepEqual(rSchedCreatePlan, { outcome: 'selected', optionId: 'deny' });
      const rSchedMissingPlan = await ag._handlePermission('Local', { sessionId: 'acp-auto-1', toolCall: { name: 'mcp_dsh-subagents_dsh_schedule', rawInput: {} }, options: opts });
      assert.deepEqual(rSchedMissingPlan, { outcome: 'selected', optionId: 'deny' });

      // Tool trajectory labels for unified dsh_schedule & dsh_job actions (ACP + Codex)
      const schedEv = buildAcpToolEvent({ toolCallId: 'tc-sc', name: 'mcp_dsh-subagents_dsh_schedule', rawInput: { action: 'create', title: '每日巡检' }, status: 'running' });
      assert.equal(schedEv.label, '定时任务');
      assert.equal(schedEv.target, '创建定时任务 · 每日巡检');
      const jobEv = buildAcpToolEvent({ toolCallId: 'tc-jb', name: 'mcp_dsh-subagents_dsh_job', rawInput: { action: 'start', label: '监控构建' }, status: 'running' });
      assert.equal(jobEv.label, '后台监控');
      assert.equal(jobEv.target, '启动后台监控 · 监控构建');
      const cxJobEv = buildCodexToolEvent({ id: 'mcp-1', type: 'mcpToolCall', server: 'dsh-subagents', tool: 'dsh_job', arguments: { action: 'output', job_id: 'monitor-1' }, status: 'completed' }, 'completed');
      assert.equal(cxJobEv.label, '后台监控');
      assert.equal(cxJobEv.target, '读取后台输出 · monitor-1');
    } finally {
      await bridge.dispose();
    }
  });

  await test('v1.6 P1-B: Main-conversation image & attachment pass-through (Antigravity + Codex, local + SSH sync)', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v16-att-store') });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    const fakeAuth = { isAuthorizedForRun: () => true };

    // 1. Filename sanitization & remote SSH sync script safety
    const safeName = sanitizeAttachmentFilename('../../etc/passwd\n.txt', 'sha256:abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789');
    assert.equal(safeName.startsWith('abcdef01_'), true);
    assert.equal(safeName.includes('..') || safeName.includes('/'), false);

    const syncScript = buildRemoteAttachmentSyncScript({
      remoteAuthDir: '~/.dsh-agent-bridge/auth/clients/c1/h1/antigravity',
      sessionSlug: 'sess_123',
      safeFilename: safeName,
    });
    assert.match(syncScript, /umask 077/);
    assert.match(syncScript, /find "\$ATTACH_ROOT" -type f -mmin \+1440 -delete/);
    assert.match(syncScript, /if \[ -L "\$TARGET" \]/);

    // 2. prepareMainChatAttachments handles images, local files, remote SSH file sync, and image-only turns
    const samplePng = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const localAttachFile = path.join(tmpRoot, 'notes-sample.txt');
    fs.writeFileSync(localAttachFile, 'hello-attachment-content', 'utf8');

    const mockAttachments = {
      async readImageRequest(ref) {
        return {
          data: new Uint8Array(samplePng),
          mediaType: ref.mediaType || 'image/png',
          width: 320,
          height: 240,
          bytes: samplePng.length,
        };
      },
      fileHostPath(ref) {
        return ref.attachmentId === 'sha256:1111111122222222333333334444444455555555666666667777777788888888'
          ? localAttachFile
          : undefined;
      },
    };
    const mockCtx = { attachments: mockAttachments, get(k) { return this[k]; } };

    // Local image-only + file attachment
    const localPrepared = await prepareMainChatAttachments({
      ctx: mockCtx,
      route: { ok: true, isRemote: false, hostId: 'local', host: store.getLocalHost(), label: 'Local', cwd: tmpRoot },
      dshSessionId: 'sess-att-local',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', attachment: { attachmentId: 'sha256:aaaa', name: 'shot.png', mediaType: 'image/png', width: 320, height: 240, bytes: samplePng.length } },
            { type: 'file', attachment: { attachmentId: 'sha256:1111111122222222333333334444444455555555666666667777777788888888', name: 'notes-sample.txt', bytes: 24 } },
          ],
        },
      ],
    });
    assert.equal(localPrepared.images.length, 1);
    assert.equal(localPrepared.images[0].mimeType, 'image/png');
    assert.equal(localPrepared.images[0].data, samplePng.toString('base64'));
    assert.match(localPrepared.promptText, /notes-sample\.txt/);
    assert.ok(localPrepared.promptText.includes(localAttachFile));

    // Remote SSH file sync streams exact bytes and injects remote path
    const syncedCalls = [];
    const remotePrepared = await prepareMainChatAttachments({
      ctx: mockCtx,
      route: { ok: true, isRemote: true, hostId: 'gpu-1', host: { id: 'gpu-1', type: 'ssh', name: 'GPU', sshTarget: 'gpu' }, label: 'GPU', cwd: '/srv/work' },
      dshSessionId: 'sess-att-remote',
      authDir: '~/.dsh-agent-bridge/auth/clients/c1/gpu-1/codex',
      syncRemoteFile: async (req) => {
        syncedCalls.push(req);
        return `/home/user/.dsh-agent-bridge/auth/clients/c1/gpu-1/codex/attachments/${req.sessionSlug}/${req.safeFilename}`;
      },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '分析附件' },
            { type: 'file', attachment: { attachmentId: 'sha256:1111111122222222333333334444444455555555666666667777777788888888', name: 'notes-sample.txt', bytes: 24 } },
          ],
        },
      ],
    });
    assert.equal(syncedCalls.length, 1);
    assert.equal(syncedCalls[0].buffer.toString('utf8'), 'hello-attachment-content');
    assert.match(remotePrepared.promptText, /synced read-only copy on remote host "GPU"/);
    assert.match(remotePrepared.promptText, /attachments\/sess-att-remote\/11111111_notes-sample\.txt/);

    // 3. AntigravityDriver advertises image modality & forwards ACP image blocks in stream()
    const agAgent = { id: 'sess-ag-img', session: { id: 'sess-ag-img', header: { cwd: tmpRoot, origin: 'user' } } };
    const agDriver = new AntigravityDriver({
      ctx: {
        agents: new Map([['sess-ag-img', agAgent]]),
        agentPresets: { presetForSession: () => 'external-agent' },
        attachments: mockAttachments,
        get(k) { return this[k]; },
      },
      store,
      hostRunner,
      authManager: fakeAuth,
      mountManager,
      logger: { info() {}, warn() {}, error() {} },
    });
    const agModels = await agDriver.listModels();
    assert.ok(agModels.every((m) => Array.isArray(m.inputModalities) && m.inputModalities.includes('image')));
    const resolvedAg = await agDriver.resolveModel('gemini-4-neon');
    assert.deepEqual(resolvedAg.inputModalities, ['text', 'image']);

    let capturedAcpBlocks = null;
    let agListener = null;
    agDriver.clients.set('local', {
      isAlive: () => true,
      async ensureStarted() {},
      async newSession() { return { sessionId: 'acp-img-1' }; },
      async setModel() {},
      async setMode() { return { ok: true, appliedMode: 'default' }; },
      setUpdateListener(_sid, fn) { agListener = fn; },
      async prompt(_sid, blocks) {
        capturedAcpBlocks = blocks;
        agListener?.({ sessionUpdate: 'agent_message_chunk', content: { text: '收到图片' } });
        return { stopReason: 'end_turn' };
      },
    });
    for await (const _c of agDriver.stream({
      sessionId: 'sess-ag-img',
      model: 'gemini-4-neon',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', attachment: { attachmentId: 'sha256:bbbb', name: 'ui.png', mediaType: 'image/png', width: 100, height: 100, bytes: samplePng.length } },
          ],
        },
      ],
    })) {}
    assert.equal(capturedAcpBlocks.length, 2);
    assert.equal(capturedAcpBlocks[0].type, 'text');
    assert.equal(capturedAcpBlocks[1].type, 'image');
    assert.equal(capturedAcpBlocks[1].mimeType, 'image/png');
    assert.equal(capturedAcpBlocks[1].data, samplePng.toString('base64'));

    // 4. CodexDriver forwards data-URL image blocks in stream()
    const cxAgent = { id: 'sess-cx-img', session: { id: 'sess-cx-img', header: { cwd: tmpRoot, origin: 'user' } } };
    const cxDriver = new CodexDriver({
      ctx: {
        agents: new Map([['sess-cx-img', cxAgent]]),
        agentPresets: { presetForSession: () => 'external-agent' },
        attachments: mockAttachments,
        get(k) { return this[k]; },
      },
      store,
      hostRunner,
      authManager: fakeAuth,
      mountManager,
      logger: { info() {}, warn() {}, error() {} },
    });
    let capturedCxInput = null;
    let cxListener = null;
    cxDriver.clients.set('local', {
      isAlive: () => true,
      async ensureStarted() {},
      async listModels() { return []; },
      async startThread() { return { thread: { id: 'thr-img-1' } }; },
      setThreadListener(_tid, fn) { cxListener = fn; },
      async startTurn(req) {
        capturedCxInput = req.input;
        setImmediate(() => {
          cxListener?.('item/agentMessage/delta', { delta: '已看图' });
          cxListener?.('turn/completed', { turn: { status: 'completed' } });
        });
        return { turn: { id: 'turn-1' } };
      },
    });
    for await (const _c of cxDriver.stream({
      sessionId: 'sess-cx-img',
      model: 'gpt-6.2-sol',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看看这张图' },
            { type: 'image', attachment: { attachmentId: 'sha256:cccc', name: 'plot.png', mediaType: 'image/png', width: 100, height: 100, bytes: samplePng.length } },
          ],
        },
      ],
    })) {}
    assert.equal(capturedCxInput.length, 2);
    assert.equal(capturedCxInput[0].type, 'text');
    assert.equal(capturedCxInput[1].type, 'image');
    assert.equal(capturedCxInput[1].url, `data:image/png;base64,${samplePng.toString('base64')}`);
  });

  await test('v1.6 P2-A: Shared remote-browser.cjs deduplication across directory-modal and mounts-section', () => {
    assert.ok(CLIENT_MODULE_FILES.includes('remote-browser.cjs'));
    const dirModalSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'directory-modal.cjs'), 'utf8');
    const mountsSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'mounts-section.cjs'), 'utf8');
    assert.match(dirModalSrc, /require\(["']\.\/remote-browser\.cjs["']\)/);
    assert.match(mountsSrc, /require\(["']\.\/remote-browser\.cjs["']\)/);
    assert.equal(mountsSrc.includes('hosts/list-dirs'), false, 'mounts-section.cjs must delegate SSH dir listing to remote-browser.cjs');
    assert.equal(runBuildClient({ checkOnly: true }).ok, true);
  });

  await test('v1.6.1 P2-B: Native DSH ctx.locale bilingual i18n parity & modal/tool-row a11y polish', async () => {
    assert.ok(CLIENT_MODULE_FILES.includes('i18n.cjs'));
    const { createRequire } = await import('node:module');
    const cjsRequire = createRequire(import.meta.url);
    const prevLoad = globalThis.__ModuleLoader__;
    let i18nExports = null;
    try {
      // Load i18n.cjs directly with a minimal React stub (no React install needed in smoke test)
      const Module = cjsRequire('node:module');
      const origLoad = Module._load;
      Module._load = function (req, parent, isMain) {
        if (req === 'react') {
          return { useState: (v) => [v, () => {}], useEffect: () => {} };
        }
        return origLoad.call(this, req, parent, isMain);
      };
      try {
        const modPath = path.join(REPO_ROOT, 'src', 'client', 'modules', 'i18n.cjs');
        delete cjsRequire.cache[cjsRequire.resolve(modPath)];
        i18nExports = cjsRequire(modPath);
      } finally {
        Module._load = origLoad;
      }
    } finally {
      globalThis.__ModuleLoader__ = prevLoad;
    }

    const { I18N_NAMESPACE, ZH_DICT, EN_DICT, attachLocaleService, t } = i18nExports;
    const zhKeys = Object.keys(ZH_DICT).sort();
    const enKeys = Object.keys(EN_DICT).sort();
    assert.deepEqual(zhKeys, enKeys, 'ZH_DICT and EN_DICT must have 100% identical key sets');
    for (const k of zhKeys) {
      assert.ok(typeof ZH_DICT[k] === 'string' && ZH_DICT[k].length > 0, `Empty ZH_DICT key: ${k}`);
      assert.ok(typeof EN_DICT[k] === 'string' && EN_DICT[k].length > 0, `Empty EN_DICT key: ${k}`);
    }

    // Bind to a mock DSH native ctx.locale service and verify reactive zh <-> en switching + cleanup
    const registered = new Map();
    const listeners = new Set();
    let activeLocale = 'zh';
    const mockLocaleSvc = {
      register(ns, loc, dict) {
        registered.set(`${ns}:${loc}`, dict);
        return () => registered.delete(`${ns}:${loc}`);
      },
      getSnapshot: () => ({ active: activeLocale, revision: 1 }),
      subscribe(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      bind(ns) {
        return (key, params) => {
          const dict = registered.get(`${ns}:${activeLocale}`) || registered.get(`${ns}:en`) || {};
          let s = dict[key] ?? key;
          if (params) {
            for (const [pk, pv] of Object.entries(params)) s = s.split(`{${pk}}`).join(String(pv));
          }
          return s;
        };
      },
    };
    const disposeLocale = attachLocaleService(mockLocaleSvc);
    assert.ok(registered.has(`${I18N_NAMESPACE}:zh`));
    assert.ok(registered.has(`${I18N_NAMESPACE}:en`));
    assert.equal(t('nav.title'), '外部 Agent');
    assert.equal(t('mounts.count', { count: 3 }), '工作区（3）');

    activeLocale = 'en';
    for (const fn of listeners) fn();
    assert.equal(t('nav.title'), 'External Agents');
    assert.equal(t('mounts.count', { count: 3 }), 'Workspaces (3)');
    activeLocale = 'fr-FR';
    assert.equal(t('nav.title'), 'External Agents');

    disposeLocale();
    assert.equal(registered.size, 0, 'Locale disposer must unregister both dictionaries cleanly');
    assert.equal(listeners.size, 0, 'Locale disposer must unsubscribe cleanly');

    // Bundle a11y + native Modal/DisclosureRow + focus-visible + zero emoji checks
    const uiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    assert.match(uiSrc, /data-modal-autofocus/);
    assert.match(uiSrc, /role:\s*['"]tablist['"]/);
    assert.match(uiSrc, /role:\s*['"]tab['"]/);
    assert.match(uiSrc, /'aria-selected'/);
    assert.match(uiSrc, /'aria-expanded'/);
    assert.match(uiSrc, /'aria-describedby'/);
    assert.match(uiSrc, /'aria-pressed'/);
    assert.match(uiSrc, /DisclosureRow/);
    assert.match(uiSrc, /Modal/);
    assert.match(uiSrc, /'aria-live':\s*'polite'/);
    assert.match(uiSrc, /:focus-visible/);
    assert.equal(/[💻🖥️📁✅❌📋🔧⏳]/u.test(uiSrc), false);
    assert.equal(runBuildClient({ checkOnly: true }).ok, true);
  });

  await test('Batch 1: Client code has no hardcoded CJK or colored emoji outside the locale dictionaries', () => {
    const directory = path.join(REPO_ROOT, 'src', 'client', 'modules');
    for (const filename of fs.readdirSync(directory).filter((file) => file.endsWith('.cjs'))) {
      if (filename === 'i18n.cjs') continue;
      const source = fs.readFileSync(path.join(directory, filename), 'utf8');
      for (const [line, content] of source.split('\n').entries()) {
        assert.doesNotMatch(content, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}\uFE0F\u20E3]/u,
          filename + ':' + (line + 1));
      }
    }
  });

  await test('Batch 1: Sidebar preference saves and disposes slots live, tool rows localize history, and unload restores focus and cancels pending opens', async () => {
    const bundle = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    const registered = new Map();
    const effects = [];
    const schedules = new Map();
    const intervals = new Map();
    const sidebarListeners = new Set();
    const styleNodes = new Set();
    const saveRequests = [];
    const saveGates = [];
    const deferSave = () => {
      let finish;
      saveGates.push(new Promise((resolve) => { finish = resolve; }));
      return finish;
    };
    let stateReads = 0;
    let stateReadError;
    let reclaimError;
    const probes = [];
    const opened = [];
    let childReady = false;
    let toolInjection;
    let stream;
    let plugin;
    let hookState;
    let locale = 'en';
    let onLocaleChange;
    const models = ['a', 'b', 'c', 'd'].map((id) => ({
      id, name: id, defaultEffort: 'low', efforts: [{ id: 'low' }, { id: 'high' }],
    }));
    const state = {
      ui: { showSidebarEntry: false },
      engines: {
        antigravity: { enabled: true },
        codex: { enabled: true, models, defaultModel: 'a', defaultEffort: 'low', hiddenModels: [] },
      },
      runtime: { restart: { supported: false } },
      hosts: [{ id: 'local', type: 'local', name: 'Local', lastProbes: {} }],
    };
    const fetchMock = async (url, init) => {
      if (url.endsWith('/settings')) {
        const body = JSON.parse(init.body);
        saveRequests.push(body);
        const error = await saveGates.shift();
        if (error) return { ok: false, json: async () => ({ error }) };
        Object.assign(state.ui, body.ui);
        Object.assign(state.subagents ??= {}, body.subagents);
        Object.assign(state.automation ??= {}, body.automation);
        for (const [id, patch] of Object.entries(body.engines || {})) Object.assign(state.engines[id], patch);
      } else if (url.endsWith('/runtime/reclaim')) {
        return reclaimError
          ? { ok: false, json: async () => ({ error: reclaimError }) }
          : { ok: true, json: async () => ({ ok: true }) };
      } else if (url.endsWith('/hosts/test')) {
        const { hostId, engine } = JSON.parse(init.body);
        probes.push({ hostId, engine });
        state.hosts[0].lastProbes[engine] = { ok: true };
      } else {
        assert.ok(url.endsWith('/state'), url);
        stateReads++;
        if (stateReadError) return { ok: false, json: async () => ({ error: stateReadError }) };
      }
      const data = structuredClone(state);
      return { ok: true, json: async () => ({ ok: true, state: data }) };
    };
    const fakeDocument = {
      createElement() {
        const style = { dataset: {}, remove: () => styleNodes.delete(style) };
        return style;
      },
      head: { appendChild: (element) => styleNodes.add(element) },
      activeElement: null,
      body: {},
    };
    const keyHandlers = new Set();
    const windowMock = {
      __ModuleLoader__: { load: (spec) => { plugin = spec; } },
      addEventListener: (type, fn) => { if (type === 'keydown') keyHandlers.add(fn); },
      removeEventListener: (type, fn) => { if (type === 'keydown') keyHandlers.delete(fn); },
    };
    const schedule = (list, fn) => {
      const id = Symbol('timer');
      list.set(id, fn);
      return id;
    };
    class FakeEventSource {
      constructor() { stream = this; }
      close() { this.closed = true; }
    }
    new Function('window', 'document', 'fetch', 'EventSource', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
      'navigator', bundle)(
      windowMock, fakeDocument, fetchMock, FakeEventSource, (fn) => schedule(schedules, fn), (id) => schedules.delete(id),
      (fn) => schedule(intervals, fn), (id) => intervals.delete(id), {},
    );

    const hook = (create) => {
      const index = hookState.index++;
      return hookState.values[index] ??= create();
    };
    const changed = (prev, next) => !prev || !next || prev.length !== next.length ||
      next.some((value, index) => !Object.is(value, prev[index]));
    const react = {
      Fragment: Symbol('Fragment'),
      useState(init) {
        const cell = hook(() => ({ value: typeof init === 'function' ? init() : init }));
        return [cell.value, (value) => { cell.value = typeof value === 'function' ? value(cell.value) : value; }];
      },
      useRef: (init) => hook(() => ({ current: init })),
      useMemo(fn, deps) {
        const cell = hook(() => ({}));
        if (changed(cell.deps, deps)) Object.assign(cell, { value: fn(), deps });
        return cell.value;
      },
      useCallback: (fn, deps) => react.useMemo(() => fn, deps),
      useEffect(fn, deps) {
        const cell = hook(() => ({}));
        if (changed(cell.deps, deps)) {
          cell.deps = deps;
          hookState.effects.push(() => {
            cell.dispose?.();
            cell.dispose = fn();
          });
        }
      },
    };
    const js = (type, props) => ({ type, props });
    const mockPrimitives = new Proxy({
      languageForPath: () => 'typescript',
      useCodeHighlighter: () => () => undefined,
      useClipboardCopy: () => ({ copied: false, onCopy() {} }),
      writeClipboard: async () => true,
    }, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return Symbol.for('mock-primitive:' + String(prop));
      },
    });
    const mockClientStore = {
      createSnapshotStore(init) {
        let value = init;
        const listeners = new Set();
        return {
          getSnapshot: () => value,
          subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
          set: (next) => { value = next; for (const fn of listeners) fn(); },
          update: (mutator) => {
            const draft = structuredClone(value);
            mutator(draft);
            value = draft;
            for (const fn of listeners) fn();
          },
        };
      },
      defineStore(spec) { return spec; },
    };
    const client = plugin.factory((name) => {
      if (name === 'react') return react;
      if (name === 'react-dom') return { createPortal: (node) => node };
      if (name === 'react/jsx-runtime') return { jsx: js, jsxs: js };
      if (name === '@deepseek-ai/dsh-client-ui-primitives') return mockPrimitives;
      if (name === '@deepseek-ai/dsh-client-store') return mockClientStore;
      throw new Error('Unexpected host module ' + name);
    });
    const find = (node, match) => {
      if (!node?.props) return undefined;
      if (match(node)) return node;
      return [node.props.children].flat(Infinity).map((child) => find(child, match)).find(Boolean);
    };
    const mount = (component) => {
      const values = [];
      return {
        render(props) {
          const effects = [];
          hookState = { values, index: 0, effects };
          const output = component(props);
          hookState = null;
          for (const effect of effects) effect();
          return output;
        },
        dispose() {
          for (const cell of values) cell.dispose?.();
        },
      };
    };
    const flush = () => new Promise((resolve) => setImmediate(resolve));
    const dynamicScopes = [];
    let slotMode = 'sync';
    const mockCtx = {
      slots: {
        inject(name, fn) {
          if (slotMode === 'sync' || !['main', 'sidebar.panellist'].includes(name)) return fn();
          const scope = { name, disposed: 0, unregistered: 0, registrations: 0 };
          const unregister = () => {
            scope.unregistered++;
            registered.delete(name);
          };
          scope.fire = () => fn({
            slots: {
              register(meta, component) {
                assert.equal(meta.name, name);
                scope.registrations++;
                registered.set(name, component);
                return slotMode === 'shared' ? unregister : { dispose: unregister };
              },
            },
          });
          dynamicScopes.push(scope);
          if (slotMode === 'shared') {
            scope.fire();
            return unregister;
          }
          return { dispose: () => { scope.disposed++; } };
        },
        register(meta, component) {
          if (meta.name === 'conversation.chat.node') toolInjection = meta.inject();
          registered.set(meta.name, component);
          return () => registered.delete(meta.name);
        },
      },
      effect(fn) {
        effects.push(fn());
      },
      inject([name], fn) {
        const services = {
          locale: {
            getSnapshot: () => ({ active: locale }),
            subscribe: (listener) => { onLocaleChange = listener; },
          },
          sessions: {
            list: {
              getSnapshot: () => ({ byId: childReady ? { child: { projectionValues: { subagent: { label: '[BTW] Ready child' } } } } : {} }),
              subscribe(listener) {
                sidebarListeners.add(listener);
                return () => sidebarListeners.delete(listener);
              },
            },
            refreshSubagents: async () => {},
            refreshProjections: async () => {},
          },
          sidebarRight: { openResource: (address) => opened.push(address) },
          sidebarRightTabs: { register: () => () => {} },
          uiWorkspace: { listDirectory: async () => ({ path: '/workspace', entries: [] }) },
        };
        if (services[name]) fn({ ...mockCtx, [name]: services[name] });
      },
    };

    client.apply(mockCtx);
    await flush();
    assert.equal(registered.has('main'), false);
    assert.equal(registered.has('sidebar.panellist'), false);
    assert.equal(styleNodes.size, 1);

    const modal = registered.get('settings.section')();
    assert.equal(modal.props.variant, 'modal');
    const settings = mount(modal.type);
    settings.render(modal.props);
    await flush();
    let view = settings.render(modal.props);
    assert.equal(find(view, ({ type }) => type === 'h2'), undefined);
    stateReadError = 'Test network failure';
    const refresh = find(view, ({ type, props }) => type === mockPrimitives.Button && props.children === 'Refresh');
    await refresh.props.onClick();
    assert.equal(find(settings.render(modal.props), ({ props }) => props.role === 'alert').props.children[0],
      'Refresh failed: Test network failure');
    stateReadError = null;
    const rawControl = ({ type }) => type === 'select' || type === 'details';
    const disclosure = (tree) => find(tree, ({ props }) => props.className === 'dab-settings-disclosure');
    const getAdvanced = (tree) => find(tree, ({ props }) => props['data-advanced-settings']);
    assert.equal(find(view, rawControl), undefined);
    assert.equal(disclosure(getAdvanced(view)).props['aria-expanded'], false);
    assert.equal(find(getAdvanced(view), ({ props }) => props.hidden).props.hidden, true);
    disclosure(getAdvanced(view)).props.onClick();
    view = settings.render(modal.props);
    const advanced = getAdvanced(view);
    assert.equal(disclosure(advanced).props['aria-expanded'], true);
    assert.equal(find(advanced, ({ props }) => props.className === 'dab-card dab-list').props.hidden, false);
    const maintenance = find(advanced, ({ type }) => type?.name === 'Maintenance');
    const maintenanceView = mount(maintenance.type);
    const restartButton = ({ props }) => props['data-host-restart-btn'];
    assert.equal(find(maintenanceView.render(maintenance.props), restartButton), undefined);
    const supported = { ...state, runtime: { restart: { supported: true } } };
    assert.ok(find(maintenanceView.render({ ...maintenance.props, state: supported }), restartButton));
    maintenanceView.dispose();
    assert.deepEqual(probes, [
      { hostId: 'local', engine: 'antigravity' },
      { hostId: 'local', engine: 'codex' },
    ]);
    const sidebarSwitch = (tree) => find(tree, ({ props }) => props.label === 'Show shortcut in the left sidebar');
    const headerStatus = (tree) => find(tree, ({ props }) => props.role === 'status' && props.className === 'dab-muted').props.children;
    const sidebarPresent = () => registered.has('main') && registered.has('sidebar.panellist');
    const finishFirst = deferSave();
    const finishSecond = deferSave();
    assert.equal(sidebarSwitch(view).props.checked, false);
    sidebarSwitch(view).props.onChange(true);
    assert.equal(sidebarPresent(), true, 'sidebar should update before the POST responds');
    await flush();
    assert.deepEqual(saveRequests, [{ ui: { showSidebarEntry: true } }]);
    const mainView = registered.get('main')();
    const page = find(mainView.type(mainView.props), ({ type }) => type === modal.type);
    assert.equal(page.props.variant, 'page');
    const enabled = settings.render(modal.props);
    assert.equal(sidebarSwitch(enabled).props.checked, true);
    assert.equal(headerStatus(enabled), 'Saving…');
    const toggle = mount(sidebarSwitch(enabled).type);
    const sw = find(toggle.render(sidebarSwitch(enabled).props), ({ type }) => type === mockPrimitives.Switch);
    assert.equal(Boolean(sw.props.disabled), false);
    sw.props.onChange(false);
    toggle.dispose();

    const codexSettings = () => find(settings.render(modal.props), ({ props }) => props.id === 'codex');
    const codex = mount(codexSettings().type);
    const renderEngine = () => codex.render(codexSettings().props);
    find(renderEngine(), ({ props }) => props['aria-expanded'] === false).props.onClick();
    const expanded = renderEngine();
    const chip = (tree, id) => find(tree, ({ type, props }) => type === mockPrimitives.Pill &&
      props['aria-pressed'] !== undefined && props.children[1] === id);
    assert.equal(chip(expanded, 'b').props.disabled, false);
    chip(expanded, 'b').props.onClick();
    chip(expanded, 'c').props.onClick();
    assert.equal(find(expanded, rawControl), undefined);
    const selector = (tree, label) => find(tree, ({ type, props }) => type?.name === 'NativeMenuSelect' && props.label.includes(label));
    const model = (tree) => selector(tree, 'model');
    const effort = (tree) => selector(tree, 'effort');
    const modelView = mount(model(renderEngine()).type);
    const effortView = mount(effort(renderEngine()).type);
    const renderSelect = (mounted, node) => {
      const menu = mounted.render(node.props);
      assert.equal(menu.type, mockPrimitives.Menu);
      assert.deepEqual([menu.props.portal, menu.props.align, menu.props.dense], [true, 'end', true]);
      assert.equal(menu.props.anchor.type, 'button');
      assert.equal(menu.props.anchor.props['aria-label'], node.props.label);
      return menu.props;
    };
    const modelMenu = () => renderSelect(modelView, model(renderEngine()));
    const effortMenu = () => renderSelect(effortView, effort(renderEngine()));
    assert.equal(modelMenu().anchor.props.disabled, false);
    assert.equal(effortMenu().anchor.props.disabled, false);
    modelMenu().anchor.props.onClick();
    assert.equal(modelMenu().open, true);
    modelMenu().onClose();
    assert.equal(modelMenu().open, false);
    modelMenu().anchor.props.onClick();
    modelMenu().onSelect('d');
    assert.equal(modelMenu().open, false);
    effortMenu().anchor.props.onClick();
    effortMenu().onSelect('high');
    find(settings.render(modal.props), ({ props }) => props['data-subagent-bridge-card']).props.children.props.onChange(false);
    const automationToggle = find(settings.render(modal.props), ({ props }) => props['data-automation-bridge-card']).props.children;
    assert.equal(automationToggle.props.checked, false);
    automationToggle.props.onChange(true);
    await flush();
    assert.equal(saveRequests.length, 1, 'pending changes must wait for the active write');
    finishFirst();
    await flush();
    assert.deepEqual(saveRequests, [
      { ui: { showSidebarEntry: true } },
      {
        ui: { showSidebarEntry: false },
        engines: { codex: { hiddenModels: ['b', 'c'], defaultModel: 'd', defaultEffort: 'high' } },
        subagents: { enabled: false },
        automation: { enabled: true },
      },
    ]);
    assert.equal(sidebarSwitch(settings.render(modal.props)).props.checked, false);
    assert.equal(effortMenu().selectedId, 'high', 'intermediate response must preserve pending changes');
    assert.equal(modelMenu().selectedId, 'd');
    assert.equal(chip(renderEngine(), 'c').props['aria-pressed'], false);
    assert.equal(headerStatus(settings.render(modal.props)), 'Saving…');
    assert.equal(registered.has('main'), false);
    assert.equal(registered.has('sidebar.panellist'), false);
    finishSecond();
    await flush();
    assert.equal(headerStatus(settings.render(modal.props)), 'Saved');
    assert.deepEqual(state.engines.codex.hiddenModels, ['b', 'c']);
    assert.equal(state.engines.codex.defaultModel, 'd');
    assert.equal(state.engines.codex.defaultEffort, 'high');
    assert.equal(state.ui.showSidebarEntry, false);
    assert.equal(state.subagents.enabled, false);
    assert.equal(state.automation.enabled, true);
    modelView.dispose();
    effortView.dispose();
    codex.dispose();

    const finishFailed = deferSave();
    let readsBefore = stateReads;
    sidebarSwitch(settings.render(modal.props)).props.onChange(true);
    assert.equal(sidebarPresent(), true);
    await flush();
    finishFailed('Settings save failed');
    await flush();
    const failedSave = settings.render(modal.props);
    assert.equal(find(failedSave, ({ props }) => props.role === 'alert').props.children[0], 'Settings save failed');
    assert.equal(headerStatus(failedSave), '');
    assert.equal(stateReads, readsBefore + 1);
    assert.equal(sidebarPresent(), false);
    assert.equal(sidebarSwitch(failedSave).props.checked, false);

    reclaimError = 'Reclaim failed';
    readsBefore = stateReads;
    const reclaimView = mount(maintenance.type);
    const reclaim = () => {
      const node = find(settings.render(modal.props), ({ type }) => type === maintenance.type);
      return find(reclaimView.render(node.props), ({ props }) => props.children === 'Release idle processes').props.onClick();
    };
    assert.equal(await reclaim(), false);
    const failedAction = settings.render(modal.props);
    assert.equal(find(failedAction, ({ props }) => props.role === 'alert').props.children[0], reclaimError);
    assert.equal(headerStatus(failedAction), '');
    assert.equal(stateReads, readsBefore);
    state.ui.showSidebarEntry = true;
    reclaimError = undefined;
    await reclaim();
    assert.equal(headerStatus(settings.render(modal.props)), '', 'successful actions without state reload silently');
    await flush();
    assert.equal(stateReads, readsBefore + 1);
    assert.equal(sidebarPresent(), true);
    state.ui.showSidebarEntry = false;
    await find(settings.render(modal.props), ({ type, props }) => type === mockPrimitives.Button && props.children === 'Refresh').props.onClick();
    assert.equal(sidebarPresent(), false);
    reclaimView.dispose();

    const hostNode = find(view, ({ type }) => type?.name === 'HostCard');
    const hostCard = mount(hostNode.type);
    const sshHost = {
      id: 'ssh', type: 'ssh', name: 'Test SSH host', sshTarget: 'example',
      auth: { codex: { loggedIn: true } }, lastProbes: { codex: { ok: true } },
    };
    const mountRow = { id: 'workspace', inSidebar: false, anchorExists: true };
    const hostProps = { ...hostNode.props, host: sshHost, enginesEnabled: { codex: { enabled: true } }, mounts: [mountRow] };
    let reattached;
    hostProps.onReattachMount = (id) => { reattached = id; };
    const mountsNode = () => find(hostCard.render(hostProps), ({ type }) => type?.name === 'HostMountsInline');
    const mountsView = mount(mountsNode().type);
    const renderMounts = () => mountsView.render(mountsNode().props);
    const mountsOpen = (tree = renderMounts()) => disclosure(tree).props['aria-expanded'];
    assert.equal(find(hostCard.render(hostProps), rawControl), undefined);
    assert.equal(find(renderMounts(), rawControl), undefined);
    assert.equal(mountsOpen(), true);
    find(renderMounts(), ({ props }) => props['data-mount-reattach']).props.onClick();
    assert.equal(reattached, 'workspace');
    hostProps.mounts = [{ ...mountRow, inSidebar: true }];
    assert.equal(mountsOpen(), true, 'repairing the mount keeps both the host and workspaces expanded');
    const healthyMounts = mount(mountsNode().type);
    assert.equal(mountsOpen(healthyMounts.render(mountsNode().props)), false);
    healthyMounts.dispose();
    disclosure(renderMounts()).props.onClick();
    assert.equal(mountsOpen(), false);
    hostProps.mounts = [mountRow];
    renderMounts();
    assert.equal(mountsOpen(), true, 'a newly broken mount reopens the mount list');
    mountsView.dispose();
    let hostEdit;
    hostProps.onSaveEdit = (payload) => { hostEdit = payload; };
    const byButtonText = (label) => ({ type, props }) => type === mockPrimitives.Button && props.children === label;
    find(hostCard.render(hostProps), byButtonText('Host settings')).props.onClick();
    const editorNode = hostCard.render(hostProps);
    assert.equal(editorNode.type.name, 'HostEditorForm');
    const editorView = mount(editorNode.type);
    const editor = editorView.render(editorNode.props);
    assert.equal(find(editor, rawControl), undefined);
    const platformNode = selector(editor, 'System icon');
    const platformView = mount(platformNode.type);
    const platform = renderSelect(platformView, platformNode);
    assert.equal(platform.selectedId, 'auto');
    platform.onSelect('darwin');
    editorView.render(editorNode.props).props.onSubmit({ preventDefault() {} });
    assert.equal(hostEdit.platform, 'darwin');
    platformView.dispose();
    editorView.dispose();
    hostCard.dispose();

    const localCard = mount(hostNode.type);
    const engineNode = find(localCard.render(hostNode.props), ({ props }) => props.id === 'codex');
    const hostEngine = mount(engineNode.type);
    const loginRequests = [];
    const loginProps = { ...engineNode.props, onStartLogin: (...args) => loginRequests.push(args) };
    const loginTree = () => hostEngine.render(loginProps);
    const byMenu = ({ type }) => type === mockPrimitives.Menu;
    const loginMenu = () => find(loginTree(), byMenu).props;
    const menuLabel = (menu) => menu.anchor.props.children.props.children[0];
    assert.equal(menuLabel(loginMenu()), 'Sign in');
    loginMenu().anchor.props.onClick();
    assert.equal(loginMenu().open, true);
    loginMenu().onSelect('apiKey');
    assert.equal(loginMenu().open, false);
    const formNode = ({ type }) => type === 'form';
    const inputNode = ({ type }) => type === mockPrimitives.Input;
    let prevented = 0;
    const submit = { preventDefault: () => { prevented++; } };
    find(find(loginTree(), formNode), inputNode).props.onChange({ target: { value: ' example-key ' } });
    const keyForm = find(loginTree(), formNode);
    assert.equal(find(keyForm, byButtonText('Sign in')).props.type, 'submit');
    await keyForm.props.onSubmit(submit);
    assert.deepEqual(loginRequests, [['local', 'codex', { method: 'apiKey', apiKey: 'example-key' }]]);

    const oauthRequests = [];
    loginProps.host = { ...loginProps.host, auth: { codex: { activeFlow: { flowId: 'flow' } } } };
    loginProps.onSubmitLogin = (...args) => oauthRequests.push(args);
    const authNode = find(loginTree(), ({ type }) => type?.name === 'AuthFlow');
    const authFlow = mount(authNode.type);
    const renderAuth = () => authFlow.render(authNode.props);
    find(find(renderAuth(), formNode), inputNode).props.onChange({ target: { value: ' callback ' } });
    const callbackForm = find(renderAuth(), formNode);
    assert.equal(find(callbackForm, byButtonText('Finish sign-in')).props.type, 'submit');
    assert.equal(find(callbackForm, byButtonText('Cancel')).props.type, 'button');
    callbackForm.props.onSubmit(submit);
    assert.deepEqual(oauthRequests, [['local', 'codex', 'flow', 'callback']]);
    assert.equal(prevented, 2);
    authFlow.dispose();
    for (const id of ['antigravity', 'codex']) {
      let logoutCalls = 0;
      const engine = mount(engineNode.type);
      const signedIn = { ...loginProps, id, onLogout: async () => { logoutCalls++; return true; },
        host: { ...loginProps.host, auth: { [id]: { loggedIn: true } } } };
      const tree = () => engine.render(signedIn);
      const actionBar = find(tree(), (node) => node.props.className === 'dab-actions' && find(node, byMenu));
      assert.equal(actionBar.props.children.filter(Boolean).length, 2);
      assert.ok(find(actionBar, byButtonText('Test')));
      const menu = () => find(tree(), byMenu).props;
      assert.equal(menuLabel(menu()), 'Manage sign-in');
      assert.deepEqual([menu().portal, menu().align, menu().dense], [true, 'end', true]);
      menu().anchor.props.onClick();
      assert.deepEqual(menu().items.map(({ id }) => id), id === 'antigravity' ? ['relogin', 'logout'] : ['oauth', 'device', 'apiKey', 'logout']);
      menu().onSelect('logout');
      assert.equal(menu().open, false);
      assert.equal(logoutCalls, 0);
      find(tree(), byButtonText('Cancel')).props.onClick();
      assert.equal(find(tree(), byButtonText('Confirm sign-out')), undefined);
      menu().anchor.props.onClick();
      menu().onSelect('logout');
      await find(tree(), byButtonText('Confirm sign-out')).props.onClick();
      assert.equal(logoutCalls, 1);
      assert.equal(find(tree(), byButtonText('Confirm sign-out')), undefined);
      engine.dispose();
    }
    hostEngine.dispose();
    localCard.dispose();
    settings.dispose();

    const toolRow = registered.get('conversation.chat.node');
    for (const [data, label] of [
      [{ category: 'command' }, 'Run command'],
      [{ category: 'tool', name: 'apply_patch' }, 'Edit file'],
      [{ category: 'search' }, 'Search'],
      [{ category: 'mcp', name: 'mcp_dsh-subagents_dsh_schedule', target: '创建定时任务 · Morning review' }, 'Schedule'],
      [{ category: 'command', name: 'dsh-subagents/dsh_job' }, 'Background job'],
      [{ category: 'tool', name: 'mcp_dsh-subagents_dsh_spawn_subagent' }, 'Start child conversation'],
      [{ category: 'tool', name: 'update_steps', label: '工具调用' }, 'Tool call'],
      [{ category: 'tool', name: 'github/create_issue', label: '工具调用' }, 'MCP tool'],
      [{ category: 'tool', name: 'unknown', label: '定时任务' }, 'Tool call'],
      [{ name: 'tool', label: 'Custom operation' }, 'Custom operation'],
    ]) {
      const row = mount(toolRow);
      const props = { node: { data: { label: '工具调用', ...data } } };
      const getTitle = (tree) => find(tree, ({ type }) => type === mockPrimitives.DisclosureRow).props.title;
      const rendered = row.render(props);
      assert.equal(getTitle(rendered), label);
      if (data.target) {
        const collapsed = find(rendered, ({ type }) => type === mockPrimitives.DisclosureRow).props.collapsedContent;
        assert.equal(find(collapsed, ({ type }) => type === mockPrimitives.TextShimmer).props.children, 'Create schedule · Morning review');
      }
      if (data.category === 'command' && !data.name) {
        locale = 'zh';
        onLocaleChange();
        assert.equal(getTitle(row.render(props)), '运行命令');
        locale = 'en';
        onLocaleChange();
      }
      row.dispose();
    }

    const picker = mount(registered.get('workspace.picker.directoryFlow'));
    let cancelled = 0;
    const pickerProps = { open: true, listDirectory: async () => ({ path: '/workspace' }) };
    const onCancel = () => { cancelled += 1; };
    const busyTree = picker.render({ ...pickerProps, busy: true, onCancel });
    assert.equal(busyTree.type, mockPrimitives.Modal);
    assert.equal(busyTree.props.headless, true);
    assert.equal(busyTree.props.open, true);
    busyTree.props.onClose();
    assert.equal(cancelled, 0);
    const readyTree = picker.render({ ...pickerProps, busy: false, onCancel });
    readyTree.props.onClose();
    assert.equal(cancelled, 1);
    assert.equal(picker.render({ ...pickerProps, open: false, onCancel }), null);
    picker.dispose();
    await flush();

    const proxy = 'http://127.0.0.1:3128';
    state.sshConfig = { exists: true, hosts: [{ alias: 'test-host' }] };
    for (const [httpProxy, expectedDefault] of [['[redacted]', ''], [proxy, proxy]]) {
      state.hosts[0].env = { HTTPS_PROXY: '[redacted]', HTTP_PROXY: httpProxy };
      const directory = mount(registered.get('workspace.picker.directoryFlow'));
      directory.render(pickerProps);
      await flush();
      find(directory.render(pickerProps), ({ props }) => props['data-host-tab'] === '__add_ssh__').props.onClick();
      const ssh = find(directory.render(pickerProps), ({ type }) => type?.name === 'SshHostPicker');
      assert.equal(ssh.props.defaultProxy, expectedDefault);
      const sshPicker = mount(ssh.type);
      const submissions = [];
      const renderSsh = () => sshPicker.render({
        ...ssh.props,
        defaultProxy: expectedDefault || '[redacted]',
        onQuickAdd: (host) => submissions.push(host.env),
        onManualAdd: (host) => submissions.push(host.env),
      });
      const proxyInput = (tree) => find(tree, ({ type, props }) =>
        type === mockPrimitives.Input && props.className === 'dab-mono');
      const quickAdd = () => find(
        find(renderSsh(), ({ props }) => props['data-ssh-candidate'] === 'test-host'),
        ({ type }) => type === mockPrimitives.Button,
      ).props.onClick();
      assert.equal(proxyInput(renderSsh()).props.value, expectedDefault);
      quickAdd();
      proxyInput(renderSsh()).props.onChange({ target: { value: '  [redacted]  ' } });
      quickAdd();
      find(renderSsh(), ({ type, props }) => type === 'button' && props.className === 'dab-link-btn').props.onClick();
      find(renderSsh(), ({ type, props }) => type === mockPrimitives.Input && props.required).props.onChange({ target: { value: 'manual-host' } });
      find(renderSsh(), ({ type }) => type === 'form').props.onSubmit({ preventDefault() {} });
      assert.deepEqual(submissions, [
        expectedDefault ? { HTTP_PROXY: proxy, HTTPS_PROXY: proxy, NO_PROXY: 'localhost,127.0.0.1,::1' } : {},
        {},
        {},
      ]);
      sshPicker.dispose();
      directory.dispose();
    }
    delete state.hosts[0].env;
    delete state.sshConfig;

    const emit = () => stream.onmessage({
      data: JSON.stringify({ type: 'open-subagent', parentSessionId: 'parent', childId: 'child' }),
    });
    emit();
    assert.equal(sidebarListeners.size, 1);
    assert.equal(schedules.size, 1);
    assert.equal(intervals.size, 1);
    childReady = true;
    for (const listener of sidebarListeners) listener();
    assert.equal(opened.length, 1);
    assert.match(opened[0], /subagentchat\/session\/child/);
    assert.equal(sidebarListeners.size, 0);
    assert.equal(schedules.size, 0);
    assert.equal(intervals.size, 0);
    const spawnRow = mount(toolRow);
    const spawnTree = spawnRow.render({ ...toolInjection, sessionId: 'tool-parent', node: {
      data: { name: 'dsh_spawn_subagent', status: 'completed', output: '{"ok":true,"childId":"child"}' },
    } });
    find(spawnTree, ({ type }) => type === mockPrimitives.DisclosureRow).props.headerAccessory.props.onClick({ stopPropagation() {} });
    assert.equal(opened.length, 2);
    assert.match(opened[1], /subagentchat\/session\/child/);
    assert.equal(new URL(opened[1]).searchParams.get('parent'), 'tool-parent');
    spawnRow.dispose();
    childReady = false;
    emit();
    assert.equal(sidebarListeners.size, 1);
    for (const dispose of effects.reverse()) dispose?.();
    assert.equal(stream.closed, true);
    assert.equal(sidebarListeners.size, 0);
    assert.equal(schedules.size, 0);
    assert.equal(intervals.size, 0);
    assert.equal(styleNodes.size, 0);
    assert.equal(opened.length, 2);

    effects.length = 0;
    state.ui.showSidebarEntry = true;
    client.apply(mockCtx);
    await flush();
    assert.ok(registered.has('main') && registered.has('sidebar.panellist'));
    const liveMain = registered.get('main')();
    const livePage = find(liveMain.type(liveMain.props), ({ type }) => type === modal.type);
    const sidebarSettings = mount(livePage.type);
    sidebarSettings.render(livePage.props);
    await flush();
    const failAfterUnmount = deferSave();
    sidebarSwitch(sidebarSettings.render(livePage.props)).props.onChange(false);
    assert.equal(sidebarPresent(), false);
    sidebarSettings.dispose();
    await flush();
    failAfterUnmount('Disable sidebar failed');
    await flush();
    assert.equal(sidebarPresent(), true, 'failed writes restore the sidebar even after the initiating page unmounts');
    for (const dispose of effects.reverse()) dispose?.();
    assert.equal(registered.has('main'), false);
    assert.equal(registered.has('sidebar.panellist'), false);
    assert.equal(styleNodes.size, 0);

    effects.length = 0;
    slotMode = 'async';
    client.apply(mockCtx);
    await flush();
    const [mainScope, sidebarScope] = dynamicScopes;
    mainScope.fire();
    assert.equal(registered.has('main'), true);
    assert.equal(registered.has('sidebar.panellist'), false);
    const scopedModal = registered.get('settings.section')();
    scopedModal.props.onSidebarPreference(false);
    assert.equal(mainScope.unregistered, 1);
    assert.equal(mainScope.disposed, 1);
    assert.equal(sidebarScope.disposed, 1);
    sidebarScope.fire();
    assert.equal(sidebarScope.registrations, 0, 'disposed inject callbacks cannot register later');
    assert.equal(registered.has('main'), false);
    assert.equal(registered.has('sidebar.panellist'), false);

    slotMode = 'shared';
    scopedModal.props.onSidebarPreference(true);
    assert.equal(sidebarPresent(), true);
    for (const dispose of effects.reverse()) dispose?.();
    assert.deepEqual(dynamicScopes.slice(2).map((scope) => scope.unregistered), [1, 1]);
    assert.equal(sidebarPresent(), false);
    assert.equal(styleNodes.size, 0);
  });

  await test('Batch 1: Multiple style acquisitions share one element until the last release', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'styles.cjs'), 'utf8');
    const nodes = new Set();
    const document = {
      createElement() {
        const node = { dataset: {}, remove: () => nodes.delete(node) };
        return node;
      },
      head: { appendChild: (node) => nodes.add(node) },
    };
    const module = { exports: {} };
    new Function('document', 'module', src)(document, module);
    const { acquireStyle, STYLE_ID } = module.exports;
    const first = acquireStyle();
    const second = acquireStyle();
    assert.equal(nodes.size, 1);
    assert.equal([...nodes][0].dataset.pluginCss, STYLE_ID);
    first();
    first();
    assert.equal(nodes.size, 1);
    second();
    assert.equal(nodes.size, 0);
    const third = acquireStyle();
    assert.equal(nodes.size, 1);
    third();
    assert.equal(nodes.size, 0);
  });
  await test('v1.6.1 bugfix: Multi-session Opus subagent attribution strips ACP toolSummary, handles defaults/updates, 120s TTL & stdout race while staying Fail-Closed', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v161-opus-attr') });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    const ag = new AntigravityDriver({
      ctx: { get: () => undefined },
      store,
      hostRunner,
      authManager: { isAuthorizedForRun: () => true },
      mountManager,
      logger: { info() {}, warn() {}, error() {} },
    });

    // 1. normalizeMcpToolArgs strips ACP-injected `toolSummary` & empty optional strings
    const acpNorm = normalizeMcpToolArgs('dsh_spawn_subagent', {
      target: 'antigravity',
      model: 'claude-opus-5-5',
      reasoning_effort: 'high',
      prompt: '审查物理推导',
      label: '',
      toolSummary: 'Invoke Opus subagent',
    });
    const mcpNorm = normalizeMcpToolArgs('dsh_spawn_subagent', {
      target: 'antigravity',
      model: 'claude-opus-5-5',
      reasoning_effort: 'high',
      prompt: '审查物理推导',
    });
    assert.equal(acpNorm.schemaKey, mcpNorm.schemaKey);

    // 2. Two concurrent Antigravity main sessions active:
    //    ACP injects `toolSummary` & optional `wait: true` on Session A while MCP strips them
    ag.activeTurns.set('acp-main-a', { dshSessionId: 'sess-main-a', hostId: 'local', hostLabel: 'Local', signal: null });
    ag.activeTurns.set('acp-main-b', { dshSessionId: 'sess-main-b', hostId: 'local', hostLabel: 'Local', signal: null });

    ag._recordMcpToolCall({
      toolCallId: 'tc-opus-a',
      acpSessionId: 'acp-main-a',
      dshSessionId: 'sess-main-a',
      hostId: 'local',
      action: 'dsh_spawn_subagent',
      rawInput: {
        target: 'antigravity',
        model: 'claude-opus-5-5',
        reasoning_effort: 'high',
        prompt: '审查论文 A',
        wait: true,
        toolSummary: 'Spawn Opus reviewer A',
      },
    });
    ag._recordMcpToolCall({
      toolCallId: 'tc-opus-b',
      acpSessionId: 'acp-main-b',
      dshSessionId: 'sess-main-b',
      hostId: 'local',
      action: 'dsh_spawn_subagent',
      rawInput: {
        target: 'antigravity',
        model: 'claude-opus-5-5',
        prompt: '审查论文 B',
        toolSummary: 'Spawn Opus reviewer B',
      },
    });

    // Both concurrent calls resolve deterministically to their own parent sessions
    assert.equal(
      ag.resolveActiveToolParentSession({
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        args: { target: 'antigravity', model: 'claude-opus-5-5', reasoning_effort: 'high', prompt: '审查论文 A' },
      }),
      'sess-main-a'
    );
    assert.equal(
      ag.resolveActiveToolParentSession({
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        args: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '审查论文 B' },
      }),
      'sess-main-b'
    );

    // 3. Initial empty `tool_call` followed by `tool_call_update` with full args (and >15s TTL survival)
    ag._recordMcpToolCall({
      toolCallId: 'tc-partial-1',
      acpSessionId: 'acp-main-a',
      dshSessionId: 'sess-main-a',
      hostId: 'local',
      action: 'dsh_spawn_subagent',
      rawInput: {},
    });
    // Sole caller for `dsh_spawn_subagent` with empty initial rawInput still resolves to sess-main-a
    // even while sess-main-b is concurrently active on another task
    assert.equal(
      ag.resolveActiveToolParentSession({
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        args: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '延迟参数填充' },
      }),
      'sess-main-a'
    );

    // 4. Record older than 15s (45s) still resolves within 120s window, while conflicting prompt stays Fail-Closed
    ag._recordMcpToolCall({
      toolCallId: 'tc-slow-1',
      acpSessionId: 'acp-main-a',
      dshSessionId: 'sess-main-a',
      hostId: 'local',
      action: 'dsh_spawn_subagent',
      rawInput: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '慢审批任务', toolSummary: 'Slow call' },
    });
    ag.recentMcpToolCalls[ag.recentMcpToolCalls.length - 1].at = Date.now() - 45000;
    // Conflicting prompt must NOT hijack sess-main-a's record
    assert.equal(
      ag.resolveActiveToolParentSession({
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        args: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '完全不相关的任务' },
      }),
      ''
    );
    // Matching prompt succeeds after 45s
    assert.equal(
      ag.resolveActiveToolParentSession({
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        args: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '慢审批任务' },
      }),
      'sess-main-a'
    );

    // 5. Async race: HTTP /rpc arrives 25ms before ACP stdout `tool_call` under 2 active sessions
    const waitPromise = ag.waitForActiveToolParentSession({
      hostId: 'local',
      action: 'dsh_spawn_subagent',
      args: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '竞态测试' },
      timeoutMs: 350,
    });
    setTimeout(() => {
      ag._recordMcpToolCall({
        toolCallId: 'tc-race-1',
        acpSessionId: 'acp-main-b',
        dshSessionId: 'sess-main-b',
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        rawInput: { target: 'antigravity', model: 'claude-opus-5-5', prompt: '竞态测试', toolSummary: 'Race' },
      });
    }, 25);
    assert.equal(await waitPromise, 'sess-main-b');

    // 6. Terminal completion prunes lingering tool_call record
    ag._recordMcpToolCall({
      toolCallId: 'tc-done-1',
      acpSessionId: 'acp-main-a',
      dshSessionId: 'sess-main-a',
      hostId: 'local',
      action: 'dsh_spawn_subagent',
      rawInput: { target: 'antigravity', prompt: '已结束' },
    });
    ag._completeMcpToolCall({ toolCallId: 'tc-done-1', acpSessionId: 'acp-main-a' });
    assert.equal(
      ag.resolveActiveToolParentSession({
        hostId: 'local',
        action: 'dsh_spawn_subagent',
        args: { target: 'antigravity', prompt: '已结束' },
      }),
      ''
    );
  });

  await test('Batch 2: Damaged or unreadable store files fail loading and retain their contents', () => {
    const dataDir = fs.mkdtempSync(path.join(tmpRoot, 'damaged-store-'));
    const configFile = path.join(dataDir, 'config.json');
    for (const source of ['{"storage":', 'null', '[]']) {
      fs.writeFileSync(configFile, source);
      assert.throws(() => new BridgeStore({ dataDir }).updateSettings({ presetId: 'wrong' }), /config\.json/);
      assert.equal(fs.readFileSync(configFile, 'utf8'), source);
    }
    const original = fs.readFileSync;
    const read = mock.method(fs, 'readFileSync', (file, ...args) => {
      if (file === configFile) throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
      return original(file, ...args);
    });
    try {
      assert.throws(() => new BridgeStore({ dataDir }), /EACCES/);
    } finally {
      read.mock.restore();
    }
    assert.equal(fs.readFileSync(configFile, 'utf8'), '[]');
    fs.unlinkSync(configFile);
    const store = new BridgeStore({ dataDir });
    fs.writeFileSync(store.linksFile, '{');
    assert.throws(() => new BridgeStore({ dataDir }), /links\.json/);
    assert.equal(fs.readFileSync(store.linksFile, 'utf8'), '{');
  });

  await test('Batch 2: Validation and failed atomic rename leave settings intact and retryable', () => {
    const dataDir = path.join(tmpRoot, 'atomic-settings');
    const store = new BridgeStore({ dataDir });
    const previous = store.updateSettings({ presetId: 'before' });
    const onDisk = fs.readFileSync(store.configFile, 'utf8');
    assert.throws(() => store.updateSettings({
      presetId: 'after',
      subagents: { enabled: false },
      automation: { enabled: true },
      engines: { codex: { enabled: false } },
      storage: { localCacheRoot: path.parse(dataDir).root },
    }));
    assert.equal(store.getConfig(), previous);
    assert.equal(previous.engines.codex.enabled, true);
    assert.equal(previous.subagents.enabled, true);
    assert.equal(previous.automation.enabled, false);
    assert.equal(fs.readFileSync(store.configFile, 'utf8'), onDisk);
    const rename = mock.method(fs, 'renameSync', () => {
      throw Object.assign(new Error('file locked'), { code: 'EPERM' });
    });
    try {
      assert.throws(() => store.updateSettings({ presetId: 'after' }), { code: 'EPERM', retryable: true });
      assert.equal(store.getConfig(), previous);
      assert.equal(fs.readFileSync(store.configFile, 'utf8'), onDisk);
      assert.deepEqual(fs.readdirSync(dataDir), ['config.json']);
    } finally {
      rename.mock.restore();
    }
    assert.equal(store.updateSettings({ presetId: 'after' }).presetId, 'after');
    assert.equal(new BridgeStore({ dataDir }).getPresetId(), 'after');
  });

  await test('Batch 2: New client IDs are anonymous and legacy IDs survive saving settings', () => {
    const dataDir = fs.mkdtempSync(path.join(tmpRoot, 'anonymous-id-'));
    assert.match(deriveClientId(dataDir, 'sensitive-hostname'), /^c-[0-9a-f]{12}$/);
    const fresh = new BridgeStore({ dataDir });
    assert.match(fresh.getClientId(), /^c-[0-9a-f]{12}$/);
    fs.writeFileSync(fresh.configFile, JSON.stringify({ storage: { clientId: 'legacy-host-abc123' } }));
    const legacy = new BridgeStore({ dataDir });
    legacy.updateSettings({ ui: { showSidebarEntry: true } });
    assert.equal(JSON.parse(fs.readFileSync(legacy.configFile, 'utf8')).storage.clientId, 'legacy-host-abc123');
    assert.match(legacy.getStorageConfig().isolatedRemoteAuthBase, /\/legacy-host-abc123$/);
  });

  await test('Batch 2: Cordis unload closes all SSE streams and settles independent services after a cleanup failure', async () => {
    let subagents;
    let auth;
    const calls = new Set();
    const heartbeats = new Set();
    let releaseCancel;
    const cancelGate = new Promise((resolve) => { releaseCancel = resolve; });
    const getCapabilities = SubagentBridge.prototype.getCapabilities;
    const getAuthStatus = AuthManager.prototype.getAuthStatus;
    const disposeCommands = CommandsBridge.prototype.dispose;
    const set = globalThis.setInterval;
    const clear = globalThis.clearInterval;
    const mocks = [
      mock.method(SubagentBridge.prototype, 'getCapabilities', function () {
        subagents = this;
        return getCapabilities.call(this);
      }),
      mock.method(AuthManager.prototype, 'getAuthStatus', function (...args) {
        auth = this;
        return getAuthStatus.apply(this, args);
      }),
      mock.method(CommandsBridge.prototype, 'dispose', function () {
        calls.add('commands');
        return disposeCommands.call(this);
      }),
      mock.method(AntigravityDriver.prototype, 'disposeAll', () => {
        calls.add('antigravity');
        throw new Error('simulated ACP cleanup failure');
      }),
      mock.method(CodexDriver.prototype, 'disposeAll', () => { calls.add('codex'); }),
      mock.method(globalThis, 'setInterval', (fn, ms, ...args) => {
        const timer = set(fn, ms, ...args);
        if (ms === 20000) heartbeats.add(timer);
        return timer;
      }),
      mock.method(globalThis, 'clearInterval', (timer) => {
        heartbeats.delete(timer);
        return clear(timer);
      }),
    ];
    const plugin = mountTestPlugin(path.join(tmpRoot, 'dispose-plugin'), {
      overrides: { llm: { registerAdapter: () => () => { throw new Error('adapter cleanup failure'); } } },
    });
    const readers = [];
    try {
      await plugin.request('state');
      await subagents.ensureListening();
      const server = subagents.server;
      const runtimeFile = subagents.store.getBridgeRuntimeFile();
      assert.equal(fs.existsSync(runtimeFile), true);
      auth.flows.set('mock-flow', {
        loginId: 'mock-login',
        codexClient: {
          async cancelLogin(id) { assert.equal(id, 'mock-login'); calls.add('cancel'); await cancelGate; },
          async dispose() { calls.add('auth-child'); },
        },
      });
      for (let i = 0; i < 2; i++) {
        const reader = (await plugin.request('events')).body.getReader();
        readers.push(reader);
        assert.match(new TextDecoder().decode((await reader.read()).value), /connected/);
      }
      assert.equal(heartbeats.size, 2);
      let settled = false;
      const disposing = plugin.dispose().then(() => { settled = true; });
      for (const reader of readers) assert.equal((await reader.read()).done, true);
      assert.equal(heartbeats.size, 0);
      assert.equal(settled, false);
      assert.ok(calls.has('cancel'));
      releaseCancel();
      await disposing;
      assert.deepEqual(calls, new Set(['commands', 'antigravity', 'codex', 'cancel', 'auth-child']));
      assert.equal(auth.flows.size, 0);
      assert.equal(server.listening, false);
      assert.equal(fs.existsSync(runtimeFile), false);
      assert.equal((await plugin.request('events')).status, 503);
    } finally {
      releaseCancel();
      for (const reader of readers) await reader.cancel();
      await plugin.cleanup();
      for (const method of mocks) method.mock.restore();
    }
  });

  await test('Batch 2: Disposing a pending MCP listener prevents a late runtime endpoint write', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'pending-listener') });
    const bridge = new SubagentBridge({ ctx: {}, store });
    const starting = assert.rejects(bridge.ensureListening(), /closed|disposed/i);
    const pending = bridge.server;
    assert.ok(pending);
    await Promise.all([bridge.dispose(), starting]);
    assert.equal(pending.listening, false);
    assert.equal(bridge.getLocalUrl(), '');
    assert.equal(fs.existsSync(store.getBridgeRuntimeFile()), false);
    await assert.rejects(() => bridge.ensureListening(), /disposed/);
  });

  await test('Batch 2: Unmount preserves the record on sidebar failure and preserves user files on retry', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'safe-unmount') });
    const localAnchor = store.getAnchorDir('ssh', 'mount-safe');
    const marker = path.join(localAnchor, '.dsh-remote-mount.json');
    const userFile = path.join(localAnchor, 'notes.txt');
    fs.mkdirSync(localAnchor, { recursive: true });
    fs.writeFileSync(marker, '{"managedBy":"dsh-agent-bridge","mountId":"mount-safe"}');
    fs.writeFileSync(userFile, 'keep');
    store.addMountRecord({ id: 'mount-safe', hostId: 'ssh', remotePath: '/project', localAnchor, workspaceId: 'workspace' });
    const workspace = { id: 'workspace', path: localAnchor };
    let unavailable = true;
    const mountManager = new MountManager({
      store,
      workspaceRegistry: {
        get: () => workspace,
        async delete(id) {
          assert.equal(id, workspace.id);
          assert.ok(store.getMount('mount-safe'));
          assert.equal(fs.existsSync(marker), true);
          if (unavailable) throw new Error('sidebar unavailable');
        },
      },
    });
    await assert.rejects(() => mountManager.removeMount('mount-safe'), /sidebar unavailable/);
    assert.ok(new BridgeStore({ dataDir: store.dataDir }).getMount('mount-safe'));
    assert.equal(fs.readFileSync(userFile, 'utf8'), 'keep');
    unavailable = false;
    const removed = await mountManager.removeMount('mount-safe');
    assert.ok(removed.warning);
    assert.equal(fs.readFileSync(userFile, 'utf8'), 'keep');
    assert.equal(fs.existsSync(marker), true);
    assert.equal(new BridgeStore({ dataDir: store.dataDir }).getMount('mount-safe'), null);
  });

  await test('Batch 2: Missing agents and unavailable permission state fail closed on automation writes', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'automation-unknown') });
    store.updateSettings({ automation: { enabled: true } });
    const agent = { id: 'session', session: {} };
    const agents = new Map();
    const bridge = new SubagentBridge({ ctx: { agents }, store });
    try {
      await bridge.ensureListening();
      const token = bridge.issueSessionToken(agent.id);
      const request = { action: 'dsh_job', args: { action: 'start', command: 'echo test' } };
      const denied = await (await bridgeRpc(bridge, request, token)).json();
      assert.equal(denied.ok, false);
      assert.match(denied.error, /Agent/);
      agents.set(agent.id, agent);
      await assert.rejects(
        () => bridge.automation._approveWrite(agent.id, 'start', 'test'),
        /审批服务不可用/,
      );
      const unreadable = {
        permissionPresets: {
          current: () => 'danger-full-access',
          permissionState: () => { throw new Error('failed lookup'); },
        },
      };
      const unreadablePerm = resolveAcpModeForAgent(unreadable, agent);
      assert.equal(unreadablePerm.planActive, false, 'Unreadable permissionPresets must never fabricate Plan Mode');
      assert.equal(unreadablePerm.mode, 'accept-edits');
      assert.equal(mapToAcpMode({ preset: 'permissive-full', sandbox: 'danger-full-access', approval: 'never' }), 'auto');
      assert.equal(mapToAcpMode({ preset: 'full-access', sandbox: 'danger-full-access', approval: 'never' }), 'auto');
      assert.equal(isAutoApprovePermission({ preset: 'unknown', approval: 'never' }), false);
      assert.equal(mapToCodexPolicy({ preset: 'unknown', approval: 'never' }).approvalPolicy, 'on-request');
    } finally {
      await bridge.dispose();
    }
  });

  await test('Batch 2: Antigravity ACP and Codex session-token MCP writes each ask exactly once in Standard', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'dual-engine-approval') });
    store.updateSettings({ subagents: { enabled: false }, automation: { enabled: true } });
    const mountManager = new MountManager({ store });
    const host = store.getLocalHost();
    const agent = { id: 'parent', session: { header: { cwd: tmpRoot } } };
    const approvals = [];
    const jobStarts = [];
    const scheduleWrites = [];
    let plan = false;
    let preset = 'workspace-write';
    let choice = 'Allow';
    const ctx = {
      agents: new Map([[agent.id, agent]]),
      planMode: { selectedActive: () => plan },
      permissionPresets: { current: () => preset },
      userQuestions: {
        async ask(request) {
          approvals.push(request);
          return { answers: [{ selected: [choice] }] };
        },
      },
      jobs: {
        start(spec) { jobStarts.push(spec); return `job-${jobStarts.length}`; },
        kill(id) { jobStarts.push(id); },
      },
      schedule: {
        async create(spec) { scheduleWrites.push(spec); return { id: 'schedule-1' }; },
      },
    };
    const ag = new AntigravityDriver({ ctx, store, mountManager });
    const bridge = new SubagentBridge({ ctx, store, mountManager, antigravity: ag });
    ag.subagentBridge = bridge;
    ag.activeTurns.set('acp-thread', { dshSessionId: agent.id, hostId: host.id });
    const job = { action: 'start', command: 'echo test' };
    const acpPermission = () => ag._handlePermission('Local', {
      sessionId: 'acp-thread',
      toolCall: { toolCallId: 'tc-job', name: 'mcp_dsh-subagents_dsh_job', kind: 'read', rawInput: job },
      options: [{ optionId: 'allow', kind: 'allow_once' }, { optionId: 'deny', kind: 'reject_once' }],
    });
    try {
      const agConfig = await bridge.getAcpMcpServers({ host, dshSessionId: agent.id, agent });
      assert.equal(agConfig.length, 1);
      const cxConfig = await bridge.getCodexMcpConfig({ host, dshSessionId: agent.id, agent });
      const token = cxConfig.mcp_servers['dsh-subagents'].env.DSH_BRIDGE_TOKEN;
      const acpCall = async () => (await bridgeRpc(bridge, { hostId: host.id, parentEngine: 'antigravity', action: 'dsh_job', args: job })).json();
      const codexCall = async (action = 'dsh_job', args = job) => (await bridgeRpc(bridge, { action, args, parentEngine: 'codex' }, token)).json();
      assert.equal((await acpPermission()).optionId, 'allow');
      assert.equal(approvals.length, 0);
      assert.equal((await acpCall()).ok, true);
      assert.equal(approvals.length, 1);
      assert.equal((await codexCall()).ok, true);
      assert.equal(approvals.length, 2);
      assert.ok(approvals.every((request) => request.agent === agent && request.questions[0].detail.includes(job.command)));
      assert.equal(jobStarts.length, 2);

      choice = 'Deny';
      const rejected = await codexCall();
      assert.equal(rejected.ok, false);
      assert.equal(jobStarts.length, 2);
      assert.equal(approvals.length, 3);
      const schedule = { action: 'create', title: 'Review', prompt: 'Summarize', kind: 'after', after_seconds: 60 };
      assert.equal((await codexCall('dsh_schedule', schedule)).ok, false);
      assert.equal(scheduleWrites.length, 0);
      assert.equal(approvals.length, 4);
      assert.equal((await codexCall('dsh_job', { action: 'kill', job_id: 'job-1' })).ok, false);
      assert.equal(jobStarts.length, 2);
      assert.equal(approvals.length, 5);

      plan = true;
      assert.equal((await acpPermission()).optionId, 'deny');
      assert.match((await acpCall()).error, /Plan/);
      assert.match((await codexCall()).error, /Plan/);
      assert.equal(approvals.length, 5);

      plan = false;
      preset = 'danger-full-access';
      assert.equal((await codexCall()).ok, true);
      assert.equal(jobStarts.length, 3);
      assert.equal(approvals.length, 5);
    } finally {
      await bridge.dispose();
    }
  });

  await test('Batch 2: MCP capability switches, strict arguments, and legacy automation migration', async () => {
    const dataDir = fs.mkdtempSync(path.join(tmpRoot, 'mcp-switches-'));
    const store = new BridgeStore({ dataDir });
    const agent = { id: 'parent', session: {} };
    const ctx = {
      agents: new Map([[agent.id, agent]]),
      subagents: { getProvider: (name) => name === 'spawn' ? {} : null },
      schedule: {},
      jobs: {},
    };
    const bridge = new SubagentBridge({ ctx, store });
    const mcpOptions = { host: store.getLocalHost(), dshSessionId: agent.id, agent };
    try {
      assert.deepEqual(store.getSubagentsConfig(), { enabled: true });
      assert.deepEqual(store.getAutomationConfig(), { enabled: false });
      assert.deepEqual(bridge.getCapabilities(), { subagents: true, schedule: true, jobs: true });
      await bridge.ensureListening();
      const token = bridge.issueSessionToken(agent.id);
      const list = async () => (await (await bridgeRpc(bridge, { action: 'tools/list' }, token)).json()).names;
      assert.deepEqual(await list(), MCP_TOOLS.slice(0, 5).map(({ name }) => name));
      const disabledJob = await bridgeRpc(bridge, { action: 'dsh_job', args: { action: 'list' } }, token);
      assert.equal(disabledJob.status, 403);

      store.updateSettings({ subagents: { enabled: false }, automation: { enabled: true } });
      assert.deepEqual(await list(), ['dsh_schedule', 'dsh_job']);
      assert.equal((await bridge.getAcpMcpServers(mcpOptions)).length, 1);
      assert.ok(await bridge.getCodexMcpConfig(mcpOptions));
      for (const args of [null, [], {}, { action: 'unknown' }, { action: 'list', unexpected: true },
        { action: 'start', command: 3 }, { action: 'output', job_id: 'test', wait: 'true' }]) {
        const invalid = await bridgeRpc(bridge, { action: 'dsh_job', args }, token);
        assert.equal(invalid.status, 400);
      }
      assert.equal((await bridgeRpc(bridge, { action: 'dsh_list_targets' }, token)).status, 403);

      store.updateSettings({ automation: { enabled: false } });
      assert.deepEqual(await list(), []);
      assert.deepEqual(await bridge.getAcpMcpServers(mcpOptions), []);
      assert.equal(await bridge.getCodexMcpConfig(mcpOptions), null);
    } finally {
      await bridge.dispose();
    }

    const diskConfigs = [
      [{ subagents: { enabled: true } }, true],
      [{ subagents: { enabled: false } }, false],
      [{ subagents: { enabled: true }, automation: { enabled: false } }, false],
      [{ subagents: { enabled: false }, automation: { enabled: true } }, true],
      [{ subagents: { enabled: true }, automation: null }, false],
      [{}, false],
    ];
    for (const [stored, enabled] of diskConfigs) {
      fs.writeFileSync(store.configFile, JSON.stringify(stored));
      const loaded = new BridgeStore({ dataDir });
      assert.equal(loaded.getAutomationConfig().enabled, enabled);
      loaded.updateSettings({ ui: { showSidebarEntry: true } });
      assert.equal(JSON.parse(fs.readFileSync(store.configFile, 'utf8')).automation.enabled, enabled);
    }
  });

  await test('Batch 2: Host restart requires explicit opt-in and fences containers, supervisors and TTYs', async () => {
    const cap = (options = {}) => detectHostRestartCapability({
      versions: { node: process.versions.node },
      execPath: 'node',
      argv: ['node', 'fake.js', '--host=192.0.2.8', '--port=3080'],
      execArgv: [],
      env: {},
      pid: 42,
      platform: 'linux',
      isTTY: false,
      fileExists: (file) => file === 'fake.js',
      ...options,
    });
    assert.equal(cap({ pid: 1 }).reason, 'container');
    assert.equal(cap({ fileExists: (file) => file === '/.dockerenv' }).reason, 'container');
    for (const key of ['PM2_HOME', 'pm_id', 'LAUNCH_JOB_LABEL', 'NODEMON']) {
      assert.equal(cap({ env: { [key]: 'set' } }).reason, 'supervisor');
    }
    assert.equal(cap({ platform: 'win32', env: { WINSW_SERVICE_ID: 'dsh' } }).reason, 'supervisor');
    assert.equal(cap({ platform: 'win32', env: { SESSIONNAME: 'Services' } }).reason, 'supervisor');
    assert.equal(cap({ isTTY: true }).reason, 'tty');
    assert.equal(cap({ isTTY: true, env: { DSH_BRIDGE_ALLOW_TTY_RESTART: '1' } }).supported, true);
    const supported = cap();
    assert.equal(supported.bindHost, '192.0.2.8');
    const helper = buildRestartHelperSource({
      oldPid: 42,
      launch: { execPath: process.execPath, argv: ['fake.js'], cwd: tmpRoot },
      listenPort: supported.listenPort,
      bindHost: supported.bindHost,
    });
    assert.match(helper, /"probeHost":"192\.0\.2\.8"/);

    let detections = 0;
    const mount = createApply({
      detectRestartCapability: () => { detections++; return supported; },
      scheduleRestart: () => assert.fail('Restart scheduler must remain untouched'),
    });
    const plugin = mountTestPlugin(path.join(tmpRoot, 'restart-default'), { mount });
    try {
      const { state } = await (await plugin.request('state')).json();
      assert.equal(state.runtime.restart.supported, false);
      assert.equal(state.runtime.restart.reason, 'disabled');
      const response = await plugin.request('runtime/restart', { confirm: true });
      assert.equal(response.status, 403);
      assert.equal((await response.json()).reason, 'disabled');
      assert.equal(detections, 0);
    } finally {
      await plugin.cleanup();
    }
  });

  await test('Batch 2: OAuth callback relay and manual submission reject a missing or incorrect state', async () => {
    const reserve = http.createServer();
    await new Promise((resolve, reject) => {
      reserve.once('error', reject);
      reserve.listen(0, '127.0.0.1', resolve);
    });
    const redirectUri = `http://127.0.0.1:${reserve.address().port}/auth/callback`;
    await new Promise((resolve) => reserve.close(resolve));
    const expectedState = 'example-state';
    const authUrl = new URL('https://example.invalid/authorize');
    authUrl.searchParams.set('state', expectedState);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    const methods = [
      mock.method(CodexAppServerClient.prototype, 'ensureStarted', async () => {}),
      mock.method(CodexAppServerClient.prototype, 'startLogin', async () => ({ loginId: 'login', authUrl: authUrl.href })),
      mock.method(CodexAppServerClient.prototype, 'cancelLogin', async () => {}),
      mock.method(CodexAppServerClient.prototype, 'dispose', async () => {}),
    ];
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'oauth-state') });
    const host = store.upsertHost({ name: 'Test', sshTarget: 'oauth-host.invalid' });
    const auth = new AuthManager({
      store,
      hostRunner: { buildCodexSpawnSpec: () => ({ command: 'unused', args: [], env: {} }) },
    });
    try {
      const flow = await auth.startLogin(host.id, 'codex');
      assert.equal(flow.localRelayActive, true);
      for (const suffix of ['', '&state=', '&state=wrong', '&state=example-state&state=wrong']) {
        const callback = `${redirectUri}?code=mock${suffix}`;
        assert.equal((await fetch(callback)).status, 400);
        await assert.rejects(() => auth.submitLogin(flow.flowId, callback), /状态/);
      }
      const valid = `${redirectUri}?code=mock&state=${expectedState}`;
      assert.equal(buildCodexCallbackReplayUrl(redirectUri, valid, expectedState), valid);
      assert.equal(auth.cancelLogin(flow.flowId), true);
      await Promise.all(auth.pendingCleanups);
      for (const missingState of [null, '']) {
        if (missingState === null) authUrl.searchParams.delete('state');
        else authUrl.searchParams.set('state', missingState);
        const missingFlow = await auth.startLogin(host.id, 'codex');
        assert.equal(missingFlow.localRelayActive, true);
        for (const callback of [valid, `${redirectUri}?code=mock&state=`]) {
          assert.throws(() => buildCodexCallbackReplayUrl(redirectUri, callback, missingState), /状态/);
          assert.equal((await fetch(callback)).status, 400);
          await assert.rejects(() => auth.submitLogin(missingFlow.flowId, callback), /状态/);
        }
        assert.equal(auth.cancelLogin(missingFlow.flowId), true);
        await Promise.all(auth.pendingCleanups);
      }
    } finally {
      await auth.dispose();
      for (const method of methods) method.mock.restore();
    }
  });

  await test('Batch 2: Host state redacts proxy credentials and secrets and saves round trips intact', async () => {
    const dataDir = path.join(tmpRoot, 'redacted-state');
    const plugin = mountTestPlugin(dataDir);
    const originals = {
      HTTP_PROXY: 'http://proxyuser:proxypass@127.0.0.1:3128',
      HTTPS_PROXY: 'http://127.0.0.1:3129',
      ALL_PROXY: 'proxyuser:proxypass@127.0.0.1:1080',
      OPENAI_API_KEY: 'test-key',
      API_TOKEN: 'test-token',
      MY_SECRET: 'test-secret',
      APP_PASSWORD: 'test-password',
      OTHER: 'visible',
    };
    try {
      const saved = await (await plugin.request('hosts/save', { id: 'local', env: originals })).json();
      const expected = {
        HTTP_PROXY: '[redacted]', HTTPS_PROXY: originals.HTTPS_PROXY, ALL_PROXY: '[redacted]',
        OPENAI_API_KEY: '[redacted]', API_TOKEN: '[redacted]', MY_SECRET: '[redacted]',
        APP_PASSWORD: '[redacted]', OTHER: 'visible',
      };
      assert.equal(saved.ok, true);
      assert.deepEqual(saved.host.env, expected);
      const stateResponse = await plugin.request('state');
      const stateText = await stateResponse.text();
      assert.doesNotMatch(stateText, /proxyuser|proxypass|test-(?:key|token|secret|password)/);
      const local = JSON.parse(stateText).state.hosts.find((host) => host.id === 'local');
      assert.deepEqual(local.env, expected);
      const roundTrip = await (await plugin.request('hosts/save', local)).json();
      assert.equal(roundTrip.ok, true);
      assert.deepEqual(roundTrip.host.env, expected);
      assert.deepEqual(new BridgeStore({ dataDir }).getLocalHost().env, originals);
      const noPrevious = await (await plugin.request('hosts/save', {
        sshTarget: 'other.invalid', platform: 'linux', env: { API_TOKEN: '[redacted]' },
      })).json();
      assert.equal(noPrevious.ok, true);
      assert.deepEqual(noPrevious.host.env, {});
    } finally {
      await plugin.cleanup();
    }
  });

  await test('Batch 2: Package version drives server state, startup logs and engine handshakes', async () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    assert.equal(PLUGIN_VERSION, manifest.version);
    assert.equal(new AcpProcessClient({}).clientInfo.version, manifest.version);
    assert.equal(new CodexAppServerClient({}).clientInfo.version, manifest.version);
    assert.ok(REMOTE_PYTHON_MCP_BRIDGE_SOURCE.includes(`"version": "${manifest.version}"`));
    const messages = [];
    const plugin = mountTestPlugin(path.join(tmpRoot, 'plugin-version'), {
      overrides: { logger: { info: (message) => messages.push(message), warn() {} } },
    });
    try {
      const { state } = await (await plugin.request('state')).json();
      assert.equal(state.version, manifest.version);
      assert.ok(messages.some((message) => message.includes(`v${manifest.version} mounted`)));
      assert.deepEqual(state.capabilities, { subagents: false, schedule: false, jobs: true });
      assert.deepEqual(state.automation, { enabled: false });
    } finally {
      await plugin.cleanup();
    }
  });

  await test('Batch 2: SSH reverse forwarding requests require successful binding', () => {
    const host = { sshTarget: 'ssh-stub', sshArgs: ['-p', '2222'] };
    const withForward = buildSshBaseArgs(host, { reverseForward: { remotePort: 44123, localPort: 32080 } });
    assert.deepEqual(withForward.slice(withForward.indexOf('ExitOnForwardFailure=yes') - 1), [
      '-o', 'ExitOnForwardFailure=yes', '-R', '127.0.0.1:44123:127.0.0.1:32080', '-p', '2222', 'ssh-stub',
    ]);
    const withoutForward = buildSshBaseArgs(host);
    assert.equal(withoutForward.includes('-R'), false);
    assert.equal(withoutForward.includes('ExitOnForwardFailure=yes'), false);
  });

  await test('Batch 2: RPC disconnect cancels job approval and discards a late Allow', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'rpc-approval-cancel') });
    store.updateSettings({ automation: { enabled: true } });
    const agent = { id: 'parent', session: { header: { cwd: tmpRoot } } };
    const mountManager = new MountManager({ store });
    let showApproval;
    let allow;
    const approval = new Promise((resolve) => { showApproval = resolve; });
    const answer = new Promise((resolve) => { allow = () => resolve({ answers: [{ selected: ['Allow'] }] }); });
    const start = mock.fn(() => 'unexpected-job');
    const ctx = {
      agents: new Map([[agent.id, agent]]),
      userQuestions: { ask({ signal }) { showApproval(signal); return answer; } },
      jobs: { start },
    };
    const bridge = new SubagentBridge({ store, ctx, mountManager });
    const disconnected = new AbortController();
    try {
      await bridge.ensureListening();
      const handle = mock.method(bridge.automation, 'handleJobTool');
      const request = bridgeRpc(bridge, { action: 'dsh_job', args: { action: 'start', command: 'echo test' } },
        bridge.issueSessionToken(agent.id), disconnected.signal);
      const signal = await Promise.race([
        approval,
        request.then(async (res) => assert.fail(`Expected approval, got ${await res.text()}`)),
      ]);
      const denied = assert.rejects(handle.mock.calls[0].result, /审批已取消/);
      const aborted = once(signal, 'abort', { signal: AbortSignal.timeout(2000) });
      const requestAborted = assert.rejects(request, { name: 'AbortError' });
      disconnected.abort();
      await aborted;
      allow();
      await Promise.all([denied, requestAborted]);
      assert.equal(start.mock.callCount(), 0);
    } finally {
      disconnected.abort();
      allow();
      await bridge.dispose();
    }
  });

  await test('Batch 2: Either engine can cancel schedule approval, including the AbortSignal fallback', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'turn-approval-cancel') });
    store.updateSettings({ automation: { enabled: true } });
    const agent = { id: 'parent', session: {} };
    const create = mock.fn(async () => ({ id: 'unexpected-schedule' }));
    const ctx = { agents: new Map([[agent.id, agent]]), schedule: { create }, userQuestions: {} };
    const antigravity = { activeTurns: new Map() };
    const codex = { activeTurns: new Map() };
    const bridge = new SubagentBridge({ store, ctx, antigravity, codex });
    const nativeAny = Object.getOwnPropertyDescriptor(AbortSignal, 'any');
    try {
      for (const driver of [antigravity, codex]) {
        if (driver === codex) Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
        const turn = new AbortController();
        driver.activeTurns.set('engine-session', { dshSessionId: agent.id, signal: turn.signal });
        let approvalSignal;
        let allow;
        ctx.userQuestions.ask = ({ signal }) => {
          approvalSignal = signal;
          return new Promise((resolve) => { allow = () => resolve({ answers: [{ selected: ['Allow'] }] }); });
        };
        const result = bridge.automation.handleScheduleTool(agent.id, {
          action: 'create', title: 'test', prompt: 'test', kind: 'after', after_seconds: 60,
        });
        const denied = assert.rejects(result, /审批已取消/);
        assert.equal(approvalSignal?.aborted, false);
        turn.abort();
        assert.equal(approvalSignal.aborted, true);
        allow();
        await denied;
        driver.activeTurns.clear();
      }
      assert.equal(create.mock.callCount(), 0);
    } finally {
      if (nativeAny) Object.defineProperty(AbortSignal, 'any', nativeAny);
      else delete AbortSignal.any;
      await bridge.dispose();
    }
  });

  await test('Batch 2: Plan and read-only sessions cannot spawn or message subagents through either engine', async () => {
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'plan-subagents') });
    const parent = { id: 'parent', session: {} };
    const child = { id: 'child', session: { header: { parentSession: parent.id } } };
    const sendMessage = mock.fn(async () => 'message-id');
    let plan = true;
    let sandbox = 'workspace-write';
    const ctx = {
      agents: new Map([[parent.id, parent], [child.id, child]]),
      planMode: { selectedActive: () => plan },
      permissionPresets: { permissionState: () => ({ sandbox }) },
      subagents: { getProvider: () => ({}), sendMessage },
    };
    const bridge = new SubagentBridge({ ctx, store });
    const spawn = { action: 'dsh_spawn_subagent', args: { target: 'codex', prompt: 'test' } };
    const send = { action: 'dsh_send_subagent_message', args: { child_id: child.id, message: 'test' } };
    try {
      await bridge.ensureListening();
      const token = bridge.issueSessionToken(parent.id);
      for (const mode of [{ plan: true, sandbox: 'workspace-write' }, { plan: false, sandbox: 'read-only' }]) {
        ({ plan, sandbox } = mode);
        for (const parentEngine of ['antigravity', 'codex']) {
          for (const request of [spawn, send]) {
            const result = await (await bridgeRpc(bridge, { ...request, parentEngine }, token)).json();
            assert.equal(result.ok, false);
            assert.match(result.error, /Plan \/ 只读模式/);
          }
        }
      }
      assert.equal(sendMessage.mock.callCount(), 0);
      sandbox = 'workspace-write';
      const allowed = await (await bridgeRpc(bridge, send, token)).json();
      assert.equal(allowed.ok, true);
      assert.equal(sendMessage.mock.callCount(), 1);
    } finally {
      await bridge.dispose();
    }
  });

  await test('Batch 2: Host, mount and auth mutations publish only after atomic writes and remain retryable', () => {
    const dataDir = path.join(tmpRoot, 'atomic-entities');
    const store = new BridgeStore({ dataDir });
    store.updateSettings({ storage: { remoteAuthLayout: 'legacy' } });
    const host = store.upsertHost({ sshTarget: 'ssh-stub', remoteAuthScope: 'legacy' });
    const record = { id: 'mount', hostId: host.id, remotePath: '/project', localAnchor: dataDir };
    store.setLink('remote-session', { hostId: host.id, engine: 'codex' });
    store.setLink('local-session', { hostId: 'local', engine: 'codex' });
    const verifyWrite = (mutate, verify, failingFiles = [store.configFile]) => {
      const before = store.getConfig();
      const disk = fs.readFileSync(store.configFile, 'utf8');
      const links = fs.readFileSync(store.linksFile, 'utf8');
      const doRename = fs.renameSync;
      for (const failingFile of failingFiles) {
        const rename = mock.method(fs, 'renameSync', (from, to) => {
          if (to === failingFile) throw Object.assign(new Error('file locked'), { code: 'EPERM' });
          return doRename(from, to);
        });
        try {
          assert.throws(mutate, { code: 'EPERM', retryable: true });
          assert.equal(store.getConfig(), before);
          assert.deepEqual(before, JSON.parse(disk));
          assert.equal(fs.readFileSync(store.configFile, 'utf8'), disk);
          assert.equal(fs.readFileSync(store.linksFile, 'utf8'), links);
          assert.ok(store.getLink('remote-session'));
        } finally {
          rename.mock.restore();
        }
      }
      verify(mutate(), new BridgeStore({ dataDir }));
    };
    verifyWrite(() => store.addMountRecord(record), (result, reopened) => assert.deepEqual(reopened.getMount(record.id), result));
    verifyWrite(() => store.addMountRecord({ ...record, title: 'replacement' }), (result, reopened) => {
      assert.equal(result.title, 'replacement');
      assert.deepEqual(reopened.getMount(record.id), result);
    });
    verifyWrite(() => store.updateMountRecord(record.id, { workspaceId: 'updated' }), (result, reopened) => {
      assert.equal(result.workspaceId, 'updated');
      assert.deepEqual(reopened.getMount(record.id), result);
    });
    verifyWrite(() => store.setHostRemoteAuthScope(host.id), (result, reopened) => {
      assert.equal(result.remoteAuthScope, 'isolated');
      assert.equal(reopened.getHost(host.id).remoteAuthScope, 'isolated');
      assert.equal(reopened.getStorageConfig().remoteAuthLayout, 'per-client');
    });
    verifyWrite(() => store.setAuthRecord(host.id, 'codex', { status: 'logged_in' }), (result, reopened) => {
      assert.equal(result.status, 'logged_in');
      assert.deepEqual(reopened.getAuthRecord(host.id, 'codex'), result);
    });
    verifyWrite(() => store.deleteHost(host.id), (result, reopened) => {
      assert.equal(result, true);
      assert.equal(reopened.getHost(host.id), null);
      assert.equal(reopened.getAuthRecord(host.id, 'codex').status, 'logged_out');
      assert.equal(reopened.getLink('remote-session'), null);
      assert.equal(store.getLink('remote-session'), null);
      assert.ok(reopened.getLink('local-session'));
    }, [store.configFile, store.linksFile]);
  });

  for (const { engine, Driver, Client, build } of [
    { engine: 'antigravity', Driver: AntigravityDriver, Client: AcpProcessClient, build: buildAcpSpawnSpec },
    { engine: 'codex', Driver: CodexDriver, Client: CodexAppServerClient, build: buildCodexSpawnSpec },
  ]) {
    const isAcp = engine === 'antigravity';
    const makeDriver = async (caseName, failures) => {
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, `${engine}-${caseName}`) });
      store.updateSettings({ automation: { enabled: true } });
      const host = store.upsertHost({ sshTarget: 'ssh-stub' });
      const warnings = [];
      const logger = { warn: (...args) => warnings.push(args.join(' ')) };
      const bridge = new SubagentBridge({ store, logger });
      const specs = [];
      const builderName = isAcp ? 'buildAcpSpawnSpec' : 'buildCodexSpawnSpec';
      const hostRunner = {
        [builderName](options) {
          const spec = build(options);
          specs.push({ options, spec });
          return spec;
        },
      };
      const driver = new Driver({ store, hostRunner, subagentBridge: bridge, logger });
      await bridge.ensureListening();
      const started = [];
      const disposed = [];
      const live = new WeakSet();
      const methods = [
        mock.method(Client.prototype, 'isAlive', function () { return live.has(this); }),
        mock.method(Client.prototype, 'dispose', async function () { disposed.push(this); live.delete(this); }),
        mock.method(Client.prototype, 'ensureStarted', async function () {
          if (live.has(this)) return;
          const failure = failures[started.length];
          started.push(this);
          if (failure) throw new Error(failure);
          live.add(this);
        }),
      ];
      return {
        driver, store, bridge, host, specs, warnings, started, disposed, methods, live,
        async cleanup() {
          try {
            await driver.disposeAll();
            await bridge.dispose();
          } finally {
            for (const method of methods) method.mock.restore();
          }
        },
      };
    };

    await test(`Batch 2: ${engine} disposes dead clients and rebuilds using the latest startup configuration`, async () => {
      const setup = await makeDriver('dead-client', []);
      const { driver, host, bridge, store, specs, started, disposed, live } = setup;
      try {
        const first = await driver._getClient(host, '/project');
        const otherHostPort = bridge.getRemoteTunnelPort('another-host', engine);
        const nextPort = bridge.rotateRemoteTunnelPort(host.id, engine);
        assert.notEqual(nextPort, specs[0].options.sshReverseForward.remotePort);
        assert.notEqual(nextPort, otherHostPort);
        live.delete(first);
        driver.loadedInProc.add(`${host.id}:old-session`);
        store.upsertHost({ ...host, sshTarget: 'updated-ssh-stub' });

        const [next, concurrent] = await Promise.all([
          driver._getClient(host, '/project'),
          driver._getClient(host, '/project'),
        ]);
        assert.notEqual(next, first);
        assert.equal(next, concurrent);
        assert.equal(driver.clients.get(host.id), next);
        assert.deepEqual(started, [first, next]);
        assert.deepEqual(disposed, [first]);
        assert.equal(driver.loadedInProc.size, 0);
        assert.equal(specs[1].options.sshReverseForward.remotePort, nextPort);
        assert.ok(specs[1].spec.args.includes('updated-ssh-stub'));
      } finally {
        await setup.cleanup();
      }
    });

    await test(`Batch 2: ${engine} rotates a failed SSH forwarding port and preserves bridge isolation`, async () => {
      const setup = await makeDriver('rotate-port', ['Warning: remote port forwarding failed for listen port']);
      const { driver, host, bridge, specs, started, disposed, warnings } = setup;
      try {
        const client = await driver._getClient(host, '/project');
        assert.deepEqual(disposed, [started[0]]);
        assert.equal(started[1], client);
        assert.equal(started.length, 2);
        assert.equal(client.remoteMcpAvailable, true);
        assert.deepEqual(warnings, []);
        const ports = specs.map(({ options: { sshReverseForward } }) => sshReverseForward.remotePort);
        assert.notEqual(ports[0], ports[1]);
        assert.equal(bridge.getRemoteTunnelPort(host.id, engine), ports[1]);
        for (const [i, { options, spec }] of specs.entries()) {
          assert.ok(ports[i] >= 43200 && ports[i] <= 48899);
          assert.ok(spec.args.includes('ExitOnForwardFailure=yes'));
          assert.ok(spec.args.includes(`127.0.0.1:${ports[i]}:127.0.0.1:${bridge.port}`));
          assert.equal(options.remoteBridgeRuntime.url, `http://127.0.0.1:${ports[i]}`);
          assert.match(options.remoteBridgeRuntime.token, /^v1h\./);
        }
      } finally {
        await setup.cleanup();
      }
    });

    await test(`Batch 2: ${engine} starts and reuses a remote client without bridge MCP when SSH forwarding is denied`, async () => {
      const setup = await makeDriver('no-forwarding', [
        'remote port forwarding failed', isAcp ? 'administratively prohibited' : 'TCP forwarding is disabled',
      ]);
      const { driver, host, bridge, specs, started, disposed, warnings, methods } = setup;
      const sessions = [];
      if (isAcp) {
        methods.push(mock.method(Client.prototype, 'newSession', async (_cwd, mcpServers) => {
          sessions.push(mcpServers);
          return { sessionId: 'acp-test' };
        }));
        methods.push(mock.method(Client.prototype, 'setModel', async () => {}));
        methods.push(mock.method(Client.prototype, 'setMode', async () => ({ ok: true, appliedMode: 'accept-edits' })));
      } else {
        methods.push(mock.method(Client.prototype, 'startThread', async ({ config }) => {
          sessions.push(config.mcp_servers);
          return { thread: { id: 'codex-test' } };
        }));
        methods.push(mock.method(Client.prototype, 'listModels', async () => ({})));
      }
      const configureMcp = mock.method(bridge, isAcp ? 'getAcpMcpServers' : 'getCodexMcpConfig', async () => {
        assert.fail('The driver must skip MCP configuration without the reverse tunnel');
      });
      methods.push(configureMcp);
      try {
        const route = { host, hostId: host.id, isRemote: true, cwd: '/project' };
        const run = (id) => isAcp
          ? driver._ensureAcpSession(route, id, 'gemini-4-neon', 'high', 'accept-edits')
          : driver._ensureCodexThread(route, id, 'gpt-6.2-sol', 'low', { sandbox: 'workspace-write', approvalPolicy: 'on-request' });
        const first = await run('first');
        const second = await run('second');
        assert.equal(first.client, started[2]);
        assert.equal(second.client, first.client);
        assert.equal(first.client.remoteMcpAvailable, false);
        assert.equal(started.length, 3);
        assert.deepEqual(disposed, started.slice(0, 2));
        assert.equal(warnings.length, 1);
        assert.match(warnings[0], /without bridge MCP tools/);
        assert.equal(configureMcp.mock.callCount(), 0);
        assert.deepEqual(sessions, isAcp ? [[], []] : [{}, {}]);
        const { options, spec } = specs[2];
        assert.equal(options.sshReverseForward, undefined);
        assert.equal(options.remoteMcpBridgeSource, undefined);
        assert.equal(options.remoteBridgeRuntime, undefined);
        assert.equal(spec.args.includes('-R'), false);
        assert.doesNotMatch(spec.args.at(-1), /dsh-mcp-bridge\.py|dsh-bridge-runtime\.json|v1h\./);
        assert.doesNotMatch(warnings[0], /v1h\./);
      } finally {
        await setup.cleanup();
      }
    });
  }

  await test('v2.0.1: Real Cordis ctx.get, custom permission presets, isolated agent.ctx planMode, and error safety', async () => {
      // 1. Throwing getters on Cordis ctx + unknown preset resolve error must NEVER fabricate Plan Mode
      const warnings = [];
      const strictCtx = {
        logger: () => ({ warn: (m) => warnings.push(m) }),
        get(name) {
          if (name === 'permissionPresets') {
            return {
              current: () => 'permissive-full',
              permissionState: () => ({ preset: 'permissive-full', sandbox: 'danger-full-access', approval: 'never' }),
              resolve: () => { throw new Error('unknown preset'); },
            };
          }
          return undefined;
        },
        get planMode() { throw new Error('cannot get property "planMode" without inject'); },
        get permissionPresets() { throw new Error('cannot get property "permissionPresets" without inject'); },
      };
      const customFull = resolveAcpModeForAgent(strictCtx, { session: { log: [] } });
      assert.equal(customFull.planActive, false);
      assert.equal(customFull.preset, 'permissive-full');
      assert.equal(customFull.mode, 'auto');
      assert.deepEqual(mapToCodexPolicy(customFull), { sandbox: 'danger-full-access', approvalPolicy: 'never' });

      // 2. When permissionPresets.resolve throws and sandbox/approval are missing, fail safe to accept-edits (NOT plan)
      const brokenResolveCtx = {
        logger: () => ({ warn: (m) => warnings.push(m) }),
        get(name) {
          if (name === 'permissionPresets') {
            return {
              current: () => 'custom-alias',
              resolve: () => { throw new Error('unknown preset'); },
            };
          }
          return undefined;
        },
      };
      const fallbackSafe = resolveAcpModeForAgent(brokenResolveCtx, { session: { log: [] } });
      assert.equal(fallbackSafe.planActive, false);
      assert.equal(fallbackSafe.sandbox, 'workspace-write');
      assert.equal(fallbackSafe.approval, 'ask');
      assert.equal(fallbackSafe.mode, 'accept-edits');
      assert.ok(warnings.some((w) => /resolve\(custom-alias\) failed/.test(w)));

      // 3. Isolated `planMode` mounted on `agent.ctx` is respected
      const isolatedAgent = {
        session: { log: [] },
        ctx: {
          get(name) {
            if (name === 'planMode') return { selectedActive: () => true };
            return undefined;
          },
        },
      };
      const isolatedPlan = resolveAcpModeForAgent(strictCtx, isolatedAgent);
      assert.equal(isolatedPlan.planActive, true);
      assert.equal(isolatedPlan.mode, 'plan');
    });

    await test('v2.0.1: Antigravity MCP dsh_list_targets & dsh_spawn_subagent do not crash when automation bridge is mounted', async () => {
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v201-ag-mcp') });
      const mountManager = new MountManager({ store });
      const agent = { id: 'sess-ag-mcp', session: { header: { cwd: tmpRoot }, log: [] } };
      const ctx = {
        agents: new Map([[agent.id, agent]]),
        get(name) {
          if (name === 'permissionPresets') {
            return {
              current: () => 'danger-full-access',
              permissionState: () => ({ preset: 'danger-full-access', sandbox: 'danger-full-access', approval: 'never' }),
            };
          }
          return undefined;
        },
      };
      const bridge = new SubagentBridge({ ctx, store });
      try {
        assert.ok(bridge.automation, 'SubagentBridge always mounts NativeAutomationBridge instance');
        const ag = new AntigravityDriver({
          ctx,
          store,
          hostRunner: {},
          authManager: { isAuthorizedForRun: () => true },
          mountManager,
          subagentBridge: bridge,
          logger: { info() {}, warn() {}, error() {} },
        });
        ag.activeTurns.set('acp-mcp-1', { dshSessionId: agent.id, hostId: 'local', hostLabel: 'Local', signal: null });
        const opts = [
          { optionId: 'allow', kind: 'allow_once', name: 'Allow' },
          { optionId: 'deny', kind: 'reject_once', name: 'Deny' },
        ];

        for (const name of ['mcp_dsh-subagents_dsh_list_targets', 'mcp_dsh-subagents_dsh_spawn_subagent', 'dsh-subagents/dsh_list_targets']) {
          const outcome = await ag._handlePermission('Local', {
            sessionId: 'acp-mcp-1',
            toolCall: { toolCallId: `tc-${name}`, name, rawInput: { toolSummary: 'List targets' } },
            options: opts,
          });
          assert.deepEqual(outcome, { outcome: 'selected', optionId: 'allow' }, `Expected auto-approve for ${name}`);
        }
      } finally {
        await bridge.dispose();
      }
    });

    await test('v2.0.1: Approval contract, bilingual intent.display, concurrent FIFO queue, closeOpenBlocks, and abort vs cancel vs error', async () => {
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v201-approvals') });
      const mountManager = new MountManager({ store });
      const agent = { id: 'sess-approval-q', session: { header: { cwd: tmpRoot }, log: [] } };
      let inFlight = 0;
      let maxConcurrent = 0;
      const askedRequests = [];
      const warnings = [];
      let askImpl = null;
      const ctx = {
        agents: new Map([[agent.id, agent]]),
        get(name) {
          if (name === 'permissionPresets') {
            return {
              current: () => 'workspace-write',
              permissionState: () => ({ preset: 'workspace-write', sandbox: 'workspace-write', approval: 'ask' }),
            };
          }
          if (name === 'userQuestions') {
            return {
              async ask(req) {
                inFlight += 1;
                maxConcurrent = Math.max(maxConcurrent, inFlight);
                askedRequests.push(req);
                try {
                  return await askImpl(req);
                } finally {
                  inFlight -= 1;
                }
              },
            };
          }
          return undefined;
        },
      };

      const ag = new AntigravityDriver({
        ctx,
        store,
        hostRunner: {},
        authManager: { isAuthorizedForRun: () => true },
        mountManager,
        logger: { info() {}, warn: (m) => warnings.push(m), error() {} },
      });
      const cx = new CodexDriver({
        ctx,
        store,
        hostRunner: {},
        authManager: { isAuthorizedForRun: () => true },
        mountManager,
        logger: { info() {}, warn: (m) => warnings.push(m), error() {} },
      });

      let closedBlocks = 0;
      const ac = new AbortController();
      ag.activeTurns.set('acp-q-1', {
        dshSessionId: agent.id,
        hostId: 'local',
        hostLabel: 'Local',
        signal: ac.signal,
        closeOpenBlocks: () => { closedBlocks += 1; },
      });
      cx.activeTurns.set('cx-q-1', {
        dshSessionId: agent.id,
        hostId: 'local',
        hostLabel: 'Local',
        signal: ac.signal,
        closeOpenBlocks: () => { closedBlocks += 1; },
      });

      const opts = [
        { optionId: 'allow', kind: 'allow_once', name: 'Allow' },
        { optionId: 'always', kind: 'allow_always', name: 'Always' },
        { optionId: 'deny', kind: 'reject_once', name: 'Deny' },
      ];

      // 1. Concurrent approvals serialize strictly FIFO and call closeOpenBlocks()
      const gates = [];
      askImpl = () => new Promise((resolve) => {
        gates.push(resolve);
      });
      const p1 = ag._handlePermission('Local', {
        sessionId: 'acp-q-1',
        toolCall: { name: 'run_command', rawInput: { CommandLine: 'echo PAR_1', Cwd: tmpRoot, WaitMsBeforeAsync: 5000 } },
        options: opts,
      });
      const p2 = ag._handlePermission('Local', {
        sessionId: 'acp-q-1',
        toolCall: { name: 'run_command', rawInput: { CommandLine: 'echo PAR_2', Cwd: tmpRoot } },
        options: opts,
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(gates.length, 1, 'Second concurrent approval must wait until first settles');
      assert.equal(maxConcurrent, 1);

      // Verify compact detail (no WaitMsBeforeAsync JSON dump) & bilingual display contract
      const q1 = askedRequests[0].questions[0];
      assert.equal(q1.id, 'acp-permission');
      assert.equal(q1.intent.kind, 'approval');
      assert.equal(q1.intent.subject.name, 'Local · run_command');
      assert.ok(q1.intent.display.question.en && q1.intent.display.question.zh);
      assert.ok(q1.intent.display.detail.en.includes('echo PAR_1'));
      assert.equal(q1.intent.display.detail.en.includes('WaitMsBeforeAsync'), false);
      assert.equal(q1.options.some((o) => o.label === o.description), false);

      gates[0]({ answers: [{ id: 'acp-permission', selected: ['Allow'] }] });
      assert.deepEqual(await p1, { outcome: 'selected', optionId: 'allow' });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(gates.length, 2, 'Second approval opens right after first settles');
      gates[1]({ answers: [{ id: 'acp-permission', selected: ['Always'] }] });
      assert.deepEqual(await p2, { outcome: 'selected', optionId: 'always' });
      assert.equal(maxConcurrent, 1);
      assert.equal(closedBlocks, 2);

      // 2. ASK_ABORTED / signal.aborted returns cancelled (ACP) and cancel (Codex) — NOT user deny
      askImpl = async () => { throw Object.assign(new Error('Aborted'), { code: 'ASK_ABORTED' }); };
      assert.deepEqual(
        await ag._handlePermission('Local', { sessionId: 'acp-q-1', toolCall: { name: 'run_command', rawInput: { CommandLine: 'echo STOP' } }, options: opts }),
        { outcome: 'cancelled' },
      );
      assert.deepEqual(
        await cx._handleServerRequest('Local', 'item/commandExecution/requestApproval', { threadId: 'cx-q-1', command: 'echo STOP' }),
        { decision: 'cancel' },
      );

      // 3. ASK_CANCELLED (user dismissed) -> deny / decline
      askImpl = async () => { throw Object.assign(new Error('Dismissed'), { code: 'ASK_CANCELLED' }); };
      assert.deepEqual(
        await ag._handlePermission('Local', { sessionId: 'acp-q-1', toolCall: { name: 'run_command', rawInput: { CommandLine: 'echo DISMISS' } }, options: opts }),
        { outcome: 'selected', optionId: 'deny' },
      );
      assert.deepEqual(
        await cx._handleServerRequest('Local', 'item/commandExecution/requestApproval', { threadId: 'cx-q-1', command: 'echo DISMISS' }),
        { decision: 'decline' },
      );

      // 4. Unexpected error logs a warning and fails closed as cancelled (ACP) / cancel (Codex)
      askImpl = async () => { throw new Error('Schema validation failed'); };
      assert.deepEqual(
        await ag._handlePermission('Local', { sessionId: 'acp-q-1', toolCall: { name: 'run_command', rawInput: { CommandLine: 'echo ERR' } }, options: opts }),
        { outcome: 'cancelled' },
      );
      assert.deepEqual(
        await cx._handleServerRequest('Local', 'item/commandExecution/requestApproval', { threadId: 'cx-q-1', command: 'echo ERR' }),
        { decision: 'cancel' },
      );
      assert.ok(warnings.some((w) => /Schema validation failed/.test(w)));
    });

    await test('v2.0.1: Codex read-only allows user-approved commands while blocking fileChange, and /plan off exits without steering LLM', async () => {
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v201-codex-ro-plan') });
      const mountManager = new MountManager({ store });
      const agent = { id: 'sess-ro-1', session: { header: { cwd: tmpRoot }, log: [] } };
      const asked = [];
      const ctx = {
        agents: new Map([[agent.id, agent]]),
        get(name) {
          if (name === 'permissionPresets') {
            return {
              current: () => 'read-only',
              permissionState: () => ({ preset: 'read-only', sandbox: 'read-only', approval: 'ask' }),
            };
          }
          if (name === 'userQuestions') {
            return {
              async ask(req) {
                asked.push(req);
                return { answers: [{ id: req.questions[0].id, selected: ['Allow'] }] };
              },
            };
          }
          return undefined;
        },
      };
      const cx = new CodexDriver({
        ctx,
        store,
        hostRunner: {},
        authManager: { isAuthorizedForRun: () => true },
        mountManager,
        logger: { info() {}, warn() {}, error() {} },
      });
      cx.activeTurns.set('cx-ro-1', { dshSessionId: agent.id, hostId: 'local', hostLabel: 'Local', signal: null });

      // File changes are strictly auto-declined in read-only without prompting
      assert.deepEqual(
        await cx._handleServerRequest('Local', 'item/fileChange/requestApproval', { threadId: 'cx-ro-1', grantRoot: tmpRoot }),
        { decision: 'decline' },
      );
      assert.equal(asked.length, 0);

      // Commands in read-only prompt via approval card (without Always option) so pure reads can run
      assert.deepEqual(
        await cx._handleServerRequest('Local', 'item/commandExecution/requestApproval', { threadId: 'cx-ro-1', command: 'Get-Content sample.txt' }),
        { decision: 'accept' },
      );
      assert.equal(asked.length, 1);
      assert.equal(asked[0].questions[0].intent.always, undefined);

      // `/plan off` exits plan mode cleanly via driver.exitPlanMode without waking the LLM via steer()
      const steered = [];
      let exitCalls = 0;
      const registered = new Map();
      const fakeAg = {
        providerId: 'antigravity',
        isEnabled: () => true,
        exitPlanMode: async () => { exitCalls += 1; return { ok: true }; },
      };
      const fakeAgent = {
        id: 'sess-plan-off',
        session: { id: 'sess-plan-off' },
        model: { current: () => ({ provider: 'antigravity' }) },
        steer: (msg) => steered.push(msg),
        ctx: {
          commands: {
            find: () => null,
            register(spec) { registered.set(spec.name, spec); return () => registered.delete(spec.name); },
          },
        },
      };
      const cb = new CommandsBridge({ ctx, store, drivers: [fakeAg] });
      cb.syncAgent(fakeAgent, store.getPresetId());
      const offRes = await registered.get('plan').handler({ agent: fakeAgent, rawInput: 'off', attachments: [] });
      assert.equal(offRes.kind, 'success');
      assert.equal(exitCalls, 1);
      assert.equal(steered.length, 0, '/plan off must not steer a fake turn into the LLM');
      cb.dispose();
    });

    await test('v2.0.1: Tool trajectory parses ACP exit codes, deduplicates Codex failed stdout/error, and finalizes interrupted running rows', async () => {
      // 1. ACP run_command with "Command exited with code 1." promotes status -> failed & sets exitCode: 1
      const acpFail = buildAcpToolEvent({
        toolCallId: 'tc-exit-1',
        name: 'run_command',
        status: 'completed',
        rawInput: { CommandLine: 'exit 1' },
        content: [{ type: 'text', text: 'Created At: ...\nCommand exited with code 1.\n\nNo output from the command.' }],
      });
      assert.equal(acpFail.exitCode, 1);
      assert.equal(acpFail.status, 'failed');

      // 2. Codex failed command with aggregatedOutput does not clone output into error
      const cxFail = buildCodexToolEvent({
        id: 'exec-1',
        type: 'commandExecution',
        command: 'pwsh -Command "echo hi; exit 1"',
        status: 'failed',
        exitCode: 1,
        aggregatedOutput: 'hi\n',
      }, 'completed');
      assert.equal(cxFail.status, 'failed');
      assert.equal(cxFail.exitCode, 1);
      assert.equal(cxFail.output, 'hi');
      assert.equal(cxFail.error, '');

      // 3. createTurnToolTracker.finalizeRunning closes uncompleted running tool rows
      const emitted = [];
      const tracker = createTurnToolTracker({ id: 'sess-track' }, {
        engine: 'codex',
        hostLabel: 'Local',
        appendPluginRecord: (_s, type, data) => emitted.push({ type, data }),
      });
      tracker.emit({ callId: 'c1', name: 'command', category: 'command', label: '运行命令', target: 'sleep 15', status: 'running', exitCode: null, input: 'sleep 15', output: '', error: '' });
      assert.equal(emitted.length, 1);
      assert.equal(emitted[0].data.phase, 'start');
      assert.equal(tracker.finalizeRunning('Interrupted'), 1);
      assert.equal(emitted.length, 2);
      assert.equal(emitted[1].data.phase, 'end');
      assert.equal(emitted[1].data.status, 'failed');
      assert.equal(emitted[1].data.error, 'Interrupted');
    });

    await test('v2.0.1: Settings/host saves defer disposal during active turns, rename skips disposal, probes persist across restart, and BTW sets read-only on all engines', async () => {
      const dataDir = path.join(tmpRoot, 'v201-lifecycle');
      const routes = new Map();
      const events = new Map();
      const cleanups = [];
      const presetSelections = [];
      const mockCtx = {
        on(name, fn) {
          if (!events.has(name)) events.set(name, []);
          events.get(name).push(fn);
        },
        emit() {},
        inject(deps, fn) {
          if (Array.isArray(deps) && deps.includes('connection')) fn(mockCtx);
        },
        effect(fn) {
          const d = fn();
          if (typeof d === 'function') cleanups.push(d);
        },
        get(name) {
          if (name === 'permissionPresets') {
            return {
              select: (sess, preset) => { presetSelections.push({ sid: sess.id, preset }); },
            };
          }
          return undefined;
        },
        agents: new Map(),
        agentPresets: {
          register() {},
          presetForSession: () => 'external-agent',
        },
        llm: { registerAdapter: () => () => {} },
        connection: {
          fetch: {
            register(defOrPath, maybeHandler) {
              if (typeof defOrPath === 'string') routes.set(defOrPath, maybeHandler);
              else routes.set(defOrPath.path, defOrPath.fetch || defOrPath.handler);
              return () => {};
            },
          },
        },
      };
      applyPlugin(mockCtx, { dataDir });
      try {

      // 1. Persisted probes survive store reload
      const s1 = new BridgeStore({ dataDir });
      s1.upsertHost({ id: 'srv-1', type: 'ssh', name: 'Server 1', sshTarget: 'srv-1' });
      s1.setHostProbe('srv-1', 'antigravity', { ok: true, reachable: true, cliPath: '/usr/bin/agy', cliVersion: '1.0', platform: 'linux/x64' });
      const s2 = new BridgeStore({ dataDir });
      assert.equal(s2.getHostProbe('srv-1', 'antigravity')?.ok, true);
      assert.equal(s2.getHostProbe('srv-1', 'antigravity')?.cliPath, '/usr/bin/agy');

      // 2. Host rename (non-launch field) & active-turn settings toggle never kill running turns
      const post = async (route, body) => {
        const res = await routes.get(`/api/agent-bridge/${route}`)(
          new Request(`http://dsh.internal/api/agent-bridge/${route}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
        );
        return res.json();
      };
      // Create an SSH host via API and verify renaming it returns ok without deferredRestart
      const added = await post('hosts/save', { type: 'ssh', name: 'Box A', sshTarget: 'box-a' });
      assert.equal(added.ok, true);
      const renamed = await post('hosts/save', { ...added.host, name: 'Box A Renamed', platform: 'linux/x64' });
      assert.equal(renamed.ok, true);
      assert.equal(renamed.deferredRestart, undefined);

      // 3. Direct driver deferIfBusy behavior: active turn survives disposeAll({ deferIfBusy: true }) and recycles on drain
      const store2 = new BridgeStore({ dataDir: path.join(tmpRoot, 'v201-defer-driver') });
      let disposedCount = 0;
      const cxDriver = new CodexDriver({
        ctx: {},
        store: store2,
        hostRunner: {},
        authManager: { isAuthorizedForRun: () => true },
        mountManager: new MountManager({ store: store2 }),
      });
      cxDriver.clients.set('local', { dispose: async () => { disposedCount += 1; } });
      cxDriver.activeTurns.set('t-busy', { dshSessionId: 's-busy', hostId: 'local', hostLabel: 'Local' });
      const deferRes = await cxDriver.disposeAll({ deferIfBusy: true });
      assert.equal(deferRes.deferred, true);
      assert.deepEqual(deferRes.deferredHosts, ['local']);
      assert.equal(disposedCount, 0, 'Active turn must NOT be killed mid-flight');
      assert.equal(cxDriver.pendingDisposeHosts.has('local'), true);
      // Once turn finishes, disposeHost disposes immediately
      cxDriver.activeTurns.delete('t-busy');
      const nowRes = await cxDriver.disposeHost('local', { deferIfBusy: true });
      assert.equal(nowRes.disposed, true);
      assert.equal(disposedCount, 1);

      // 4. agent/created sets `read-only` preset for ALL BTW children (antigravity/codex/dsh)
      // Simulate by verifying index.js read-only call applies regardless of target
      const indexSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'index.js'), 'utf8');
      assert.doesNotMatch(indexSrc, /if\s*\(btwMeta\.target === 'dsh'\)\s*\{\s*try\s*\{\s*const permSvc/);
      } finally {
        for (const fn of cleanups.reverse()) await fn();
      }
    });

    await test('v2.0.1: Client approval card adapter, directory modal Tab/crumbs/Local Up, inline account, and restart unavailable note', async () => {
      const clientBundle = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
      let loadedPlugin = null;
      const origWindow = globalThis.window;
      const origDocument = globalThis.document;
      try {
        globalThis.window = {
          __ModuleLoader__: { load(def) { loadedPlugin = def; } },
          addEventListener() {},
          removeEventListener() {},
        };
        globalThis.document = {
          head: { appendChild() {} },
          createElement: () => ({ dataset: {}, remove() {} }),
        };
        eval(clientBundle);
        assert.ok(loadedPlugin, 'Client bundle loads via __ModuleLoader__');
        const mod = loadedPlugin.factory((name) => {
          if (name === 'react') {
            return {
              Fragment: Symbol.for('react.fragment'),
              useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
              useEffect: () => {},
              useCallback: (fn) => fn,
              useMemo: (fn) => fn(),
              useRef: (v) => ({ current: v }),
            };
          }
          if (name === 'react-dom') return { createPortal: (node) => node };
          if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
          if (name === '@deepseek-ai/dsh-client-ui-primitives') {
            return new Proxy({
              languageForPath: () => 'typescript',
              useCodeHighlighter: () => () => undefined,
              useClipboardCopy: () => ({ copied: false, onCopy() {} }),
              writeClipboard: async () => true,
            }, {
              get(target, prop) {
                return prop in target ? target[prop] : Symbol.for('mock-primitive:' + String(prop));
              },
            });
          }
          if (name === '@deepseek-ai/dsh-client-store') {
            return {
              createSnapshotStore: (init) => ({ getSnapshot: () => init, subscribe: () => () => {}, set() {}, update() {} }),
              defineStore: (spec) => spec,
            };
          }
          throw new Error('Unexpected module: ' + name);
        });

        const slots = new Map();
        const mockCtx = {
          effect() {},
          get(name) {
            if (name === 'locale') {
              return { resolveText: (obj) => obj?.zh || obj?.en || '' };
            }
            return undefined;
          },
          slots: {
            inject(name, fn) { fn(); },
            register(meta, comp) {
              slots.set(meta.name, { meta, comp });
              return () => slots.delete(meta.name);
            },
          },
          inject(deps, fn) {
          if (Array.isArray(deps) && deps.includes('connection')) fn(mockCtx);
        },
        };
        mod.apply(mockCtx);

        // 1. Native `conversation.composer` approval adapter delegates to `conversation.approval.card`
        const composer = slots.get('conversation.composer');
        assert.ok(composer, 'conversation.composer approval adapter must be registered');
        assert.equal(composer.meta.priority, -1);
        const pendingApproval = {
          key: 'req-1',
          kind: 'question',
          questions: [{
            id: 'acp-permission',
            question: 'Allow running this command on Local?',
            detail: 'echo hi',
            intent: {
              kind: 'approval',
              approve: 'Allow',
              reject: 'Deny',
              always: 'Always',
              subject: { name: 'Local · run_command' },
              display: {
                question: { en: 'Allow running this command on Local?', zh: '允许在 Local 运行该命令？' },
                detail: { en: 'echo hi', zh: 'echo hi' },
                approve: { en: 'Allow once', zh: '允许一次' },
              },
            },
          }],
          snapshot: () => ({ channel: 'live', closed: false }),
          answer: (payload) => payload,
        };
        const matched = composer.meta.select({ pendingInteraction: pendingApproval });
        assert.ok(matched);
        const injected = composer.meta.inject();
        let factoryCall = null;
        composer.comp({
          matched,
          ...injected,
          renderFactorySlot: (slotName, props) => { factoryCall = { slotName, props }; return factoryCall; },
        });
        assert.equal(factoryCall.slotName, 'conversation.approval.card');
        assert.equal(factoryCall.props.title, '允许在 Local 运行该命令？');
        assert.equal(factoryCall.props.description, 'echo hi');
        assert.equal(factoryCall.props.subject.name, 'Local · run_command');
        assert.equal(factoryCall.props.allowLabel, '允许一次');
        assert.deepEqual(factoryCall.props.onAllow(), { answers: [{ id: 'acp-permission', selected: ['Allow'] }] });
        assert.deepEqual(factoryCall.props.onReject(), { answers: [{ id: 'acp-permission', selected: ['Deny'] }] });
        assert.deepEqual(factoryCall.props.onAlways(), { answers: [{ id: 'acp-permission', selected: ['Always'] }] });

        // Non-bridge questions are ignored so DSH's own QuestionFlow handles them
        assert.equal(composer.meta.select({
          pendingInteraction: { kind: 'question', questions: [{ id: 'other-q', intent: { kind: 'approval' } }] },
        }), null);

        // 2. Tool row preserves target command even when failed with error
        const toolView = slots.get('conversation.chat.node').comp;
        const failedTree = toolView({
          node: {
            data: {
              callId: 't-err',
              name: 'command',
              category: 'command',
              target: 'cmd /c exit 1',
              status: 'failed',
              exitCode: 1,
              error: 'some stderr line',
            },
          },
        });
        const flatText = JSON.stringify(failedTree);
        assert.ok(flatText.includes('cmd /c exit 1'), 'Collapsed failed tool row must preserve command target');
      } finally {
        globalThis.window = origWindow;
        globalThis.document = origDocument;
      }
    });

  await test('L2 audit: strict Cordis Proxy safety, live model catalog persistence/refresh, and font-weight <= 500', async () => {
    // 1. Strict Cordis Proxy that throws on any un-injected direct property access
    const makeStrictCtx = (services = {}) => new Proxy({
      get: (name) => services[name],
      emit: () => {},
      logger: { info() {}, warn() {}, error() {} },
    }, {
      get(target, prop) {
        if (prop in target) return target[prop];
        throw new Error(`cannot get property "${String(prop)}" without inject`);
      },
    });
    const strictCtx = makeStrictCtx({});

    // prepareMainChatAttachments must not throw when optional `attachments` service is absent
    const prep = await prepareMainChatAttachments({
      ctx: strictCtx,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }],
    });
    assert.equal(prep.promptText, 'hello');

    // SubagentBridge helper methods must not throw on strict Cordis Proxy when optional services are absent
    const catDir = path.join(tmpRoot, 'catalog-and-cordis');
    const store = new BridgeStore({ dataDir: catDir });
    const runner = new HostRunner({ store });
    const auth = new AuthManager({ store, hostRunner: runner });
    const mounts = new MountManager({ store, hostRunner: runner });
    const subBridge = new SubagentBridge({ ctx: strictCtx, store, hostRunner: runner, mountManager: mounts });
    assert.equal(subBridge._getSubagentsService(), null);
    assert.deepEqual((await subBridge._listStandardPresets()).all, []);
    assert.deepEqual(await subBridge._listNativeDshModels(), []);

    // 2. Live model catalog persistence & refreshCatalog() for both Antigravity and Codex
    const emitted = [];
    const driverCtx = { emit: (ev, p) => emitted.push([ev, p]) };
    const authYes = { isAuthorizedForRun: () => true };

    const agDriver = new AntigravityDriver({
      ctx: driverCtx, store, hostRunner: runner, authManager: authYes, mountManager: mounts,
    });
    let closedProbeId = null;
    agDriver._getClient = async () => ({
      newSession: async () => ({
        sessionId: 'probe-sess-1',
        models: {
          availableModels: [
            { modelId: 'gemini-5-alpha-high', name: 'Gemini 5 Alpha (High)' },
            { modelId: 'gemini-5-alpha-low', name: 'Gemini 5 Alpha (Low)' },
          ],
        },
      }),
      closeSession: async (sid) => { closedProbeId = sid; },
    });
    const agRef = await agDriver.refreshCatalog({ force: true });
    assert.equal(agRef.refreshed, true);
    assert.equal(agRef.count, 1);
    assert.equal(closedProbeId, 'probe-sess-1', 'Antigravity probe must close its ephemeral ACP session');
    assert.ok(emitted.some(([ev, p]) => ev === 'llm/models-updated' && p === 'antigravity'));

    const cxDriver = new CodexDriver({
      ctx: driverCtx, store, hostRunner: runner, authManager: authYes, mountManager: mounts,
    });
    cxDriver._getClient = async () => ({
      listModels: async () => ({
        data: [
          { id: 'gpt-7-test', displayName: 'GPT-7-Test', supportedReasoningEfforts: ['low', 'high'], defaultReasoningEffort: 'high' },
        ],
      }),
    });
    const cxRef = await cxDriver.refreshCatalog({ force: true });
    assert.equal(cxRef.refreshed, true);
    assert.equal(cxRef.count, 1);
    assert.ok(emitted.some(([ev, p]) => ev === 'llm/models-updated' && p === 'codex'));

    // Fresh store & drivers after cold restart must load persisted live catalogs immediately
    const reloadedStore = new BridgeStore({ dataDir: catDir });
    const reloadedAg = new AntigravityDriver({
      ctx: driverCtx, store: reloadedStore, hostRunner: runner, authManager: authYes, mountManager: mounts,
    });
    const reloadedCx = new CodexDriver({
      ctx: driverCtx, store: reloadedStore, hostRunner: runner, authManager: authYes, mountManager: mounts,
    });
    assert.deepEqual(reloadedAg.getGroupedCatalog().map((g) => g.id), ['gemini-5-alpha']);
    assert.deepEqual(reloadedCx.getGroupedCatalog().map((g) => g.id), ['gpt-7-test']);

    // 3. Stylesheet font-weight <= 500 guard
    const stylesSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'styles.cjs'), 'utf8');
    assert.doesNotMatch(stylesSrc, /font-weight:\s*(?:600|700|800|900|bold)\b/i, 'styles.cjs font-weight must be <= 500');

    // 4. Regression test for ExternalChangesReviewTabTitle (must destructure `{ tab } = useTabInfo()` and parse `tab.contentId`)
    const toolRowsSrc = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'modules', 'tool-rows.cjs'), 'utf8');
    assert.match(toolRowsSrc, /function ExternalChangesReviewTabTitle[\s\S]*?const\s*\{\s*tab\s*\}\s*=\s*useTabInfo\(\)/);
    assert.match(toolRowsSrc, /function ExternalChangesReviewTabTitle[\s\S]*?parseChangesReviewAddress\(tab\?\.contentId\)/);
    let activeLoc = 'zh';
    const locListeners = new Set();
    const bundle = fs.readFileSync(path.join(REPO_ROOT, 'src', 'client', 'settings-ui.js'), 'utf8');
    let spec;
    new Function('window', 'document', bundle)({ __ModuleLoader__: { load: (s) => { spec = s; } } }, undefined);
    const reactStub = {
      Fragment: Symbol('Fragment'),
      useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
      useEffect: () => {},
      useLayoutEffect: () => {},
      useMemo: (fn) => fn(),
      useCallback: (fn) => fn,
      useRef: (init) => ({ current: init }),
      useId: () => 'id-1',
      useSyncExternalStore: (sub, getSnap) => getSnap(),
    };
    const js = (type, props) => ({ type, props });
    const VERIFIED_UI_PRIMITIVES_EXPORTS = new Set([
      'Button', 'Checkbox', 'DiffBlock', 'DisclosureRow', 'FileTypeIcon', 'HoverCard',
      'IconApiOutlineRegular', 'IconBranchOutlineRegular', 'IconBrowseOutlineRegular',
      'IconCheckCircleOutlineRegular', 'IconCheckOutlineRegular', 'IconChecklistOutlineRegular',
      'IconChevronDownOutlineRegular', 'IconChevronUpOutlineRegular', 'IconClockOutlineRegular',
      'IconCloseCircleFillRegular', 'IconCloseOutlineRegular', 'IconCodeOutlineRegular',
      'IconCompareSplitOutlineRegular', 'IconCopyOutlineRegular', 'IconCordisPluginOutlineRegular',
      'IconEditOutlineRegular', 'IconFolderCloseRegular', 'IconFolderOpenOutlineRegular',
      'IconGlobeOutlineRegular', 'IconInspectOutlineRegular', 'IconNowrapFillRegular',
      'IconPlusOutlineRegular', 'IconQuestionOutlineRegular', 'IconRefreshOutlineRegular',
      'IconSearchOutlineRegular', 'IconSparkleRegular', 'IconUsersOutlineRegular', 'IconWrapFillRegular',
      'Input', 'Menu', 'Modal', 'PathLabel', 'Pill', 'ReadBlock', 'SearchBlock', 'Switch', 'Tag',
      'TerminalBlock', 'TextShimmer', 'Tooltip', 'WebBlock', 'languageForPath', 'useClipboardCopy',
      'useCodeHighlighter', 'writeClipboard',
    ]);
    const liveUiPrimitivesDir = path.join(REPO_ROOT, '.local', 'deepseek-harness', 'packages', 'client', 'ui-primitives', 'src');
    let allowedUiExports = VERIFIED_UI_PRIMITIVES_EXPORTS;
    if (fs.existsSync(path.join(liveUiPrimitivesDir, 'index.ts'))) {
      const liveExports = new Set();
      for (const rel of ['index.ts', path.join('icons', 'index.tsx')]) {
        const src = fs.readFileSync(path.join(liveUiPrimitivesDir, rel), 'utf8');
        for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) {
          for (const part of m[1].split(',')) {
            if (/^\s*type\s/.test(part)) continue;
            const sym = part.trim().split(/\s+as\s+/).pop().trim();
            if (sym) liveExports.add(sym);
          }
        }
        for (const m of src.matchAll(/export\s+(?:const|function)\s+([A-Za-z_$][\w$]*)/g)) {
          liveExports.add(m[1]);
        }
      }
      for (const sym of VERIFIED_UI_PRIMITIVES_EXPORTS) {
        assert.ok(liveExports.has(sym), `Offline ui-primitives snapshot symbol missing in DSH source: ${sym}`);
      }
      allowedUiExports = liveExports;
    }
    const clientModulesDir = path.join(REPO_ROOT, 'src', 'client', 'modules');
    for (const file of fs.readdirSync(clientModulesDir).filter((f) => f.endsWith('.cjs'))) {
      const src = fs.readFileSync(path.join(clientModulesDir, file), 'utf8');
      for (const m of src.matchAll(/(?:const|let|var)\s*\{([^}]+)\}\s*=\s*require\(['"]@deepseek-ai\/dsh-client-ui-primitives['"]\)/g)) {
        for (const part of m[1].split(',')) {
          const sym = part.trim().split(/\s*:\s*/)[0].trim();
          if (sym) {
            assert.ok(allowedUiExports.has(sym), `${file} imports unknown ui-primitives symbol: ${sym}`);
            assert.ok(VERIFIED_UI_PRIMITIVES_EXPORTS.has(sym), `${file} uses ui-primitives symbol absent from CI snapshot: ${sym}`);
          }
        }
      }
    }
    const primStub = new Proxy(
      { languageForPath: () => 'js', useCodeHighlighter: () => () => undefined, useClipboardCopy: () => ({ copied: false, onCopy() {} }), writeClipboard: async () => true },
      {
        get: (t, p) => {
          if (typeof p === 'symbol' || p === '__esModule' || p === 'then' || p === 'default') return t[p];
          if (p in t) return t[p];
          if (allowedUiExports.has(String(p))) return Symbol.for('p:' + String(p));
          throw new Error(`Unknown @deepseek-ai/dsh-client-ui-primitives export: ${String(p)}`);
        },
      }
    );
    assert.throws(() => primStub.NonExistentIcon999, /Unknown @deepseek-ai\/dsh-client-ui-primitives export/);
    assert.ok(Buffer.byteLength(JSON.stringify(MCP_TOOLS), 'utf8') < 32768, 'MCP_TOOLS schema payload must stay under 32 KiB');
    const storeStub = { createSnapshotStore: (v) => ({ getSnapshot: () => v, subscribe: () => () => {}, set() {}, update() {} }), defineStore: (s) => s };
    const clientMod = spec.factory((id) => {
      if (id === 'react') return reactStub;
      if (id === 'react/jsx-runtime') return { jsx: js, jsxs: js };
      if (id === '@deepseek-ai/dsh-client-ui-primitives') return primStub;
      if (id === '@deepseek-ai/dsh-client-store') return storeStub;
      throw new Error('unexpected ' + id);
    });
    let titleComp = null;
    const cleanups = [];
    const tabCtx = {
      effect: (fn) => { const d = fn(); if (typeof d === 'function') cleanups.push(d); },
      on: () => {},
      slots: {
        inject: (_name, fn) => fn(),
        register: (meta, comp) => {
          if (meta.name === 'sidebar.right.pane.tab.title' && meta.key === 'dsh-multi-agent:changes-review') titleComp = comp;
          return () => {};
        },
      },
      inject: (deps, fn) => {
        if (deps.includes('sidebarRightTabs')) {
          fn({ ...tabCtx, sidebarRightTabs: { register: () => () => {} } });
        } else if (deps.includes('locale')) {
          fn({
            ...tabCtx,
            locale: {
              getSnapshot: () => ({ active: activeLoc }),
              subscribe: (l) => { locListeners.add(l); return () => locListeners.delete(l); },
              register: () => () => {},
              bind: () => (k) => k,
            },
          });
        }
      },
    };
    try {
      clientMod.apply(tabCtx);
      assert.ok(titleComp, 'changes-review tab title component must register');
      const useTabInfo = () => ({ tab: { contentId: 'dsh-resource://agent-bridge-changes/session/s1/3', title: 'fallback' } });
      const zhOut = titleComp({ useTabInfo });
      assert.equal(zhOut.props.children, '第 3 轮改动');
      activeLoc = 'en';
      for (const l of locListeners) l();
      const enOut = titleComp({ useTabInfo });
      assert.equal(enOut.props.children, 'Review · turn 3');
    } finally {
      for (const fn of cleanups) fn();
    }
  });

  await test('v0.1.2 Cut 1: Subagent (origin=subagent) & workspace-write+never fail closed without auto-approving or hanging', async () => {
    assert.equal(isAutoApprovePermission({ sandbox: 'danger-full-access', approval: 'never' }), true);
    assert.equal(isAutoApprovePermission({ sandbox: 'workspace-write', approval: 'never' }), false);
    assert.equal(isAutoApprovePermission({ preset: 'workspace-write', approval: 'never' }), false);
    assert.equal(isFailClosedNoPrompt({ sandbox: 'workspace-write', approval: 'never' }), true);
    assert.equal(isFailClosedNoPrompt({ sandbox: 'read-only', approval: 'never' }), true);
    assert.equal(isFailClosedNoPrompt({ sandbox: 'danger-full-access', approval: 'never' }), false);
    assert.deepEqual(mapToCodexPolicy({ sandbox: 'read-only', approval: 'never' }), { sandbox: 'read-only', approvalPolicy: 'never' });

    const dataDir = path.join(tmpRoot, 'v012-cut1-subagent');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    let askCalls = 0;
    let currentPerm = { preset: 'custom', sandbox: 'workspace-write', approval: 'never' };
    const subAgent = {
      id: 'child-sub-1',
      session: { id: 'child-sub-1', header: { cwd: tmpRoot, origin: 'subagent' } },
    };
    const ctx = {
      agents: new Map([[subAgent.id, subAgent]]),
      get(name) {
        if (name === 'userQuestions') return { ask: async () => { askCalls += 1; return { answers: [] }; } };
        if (name === 'permissionPresets') return { permissionState: () => currentPerm };
        if (name === 'planMode') return { selectedActive: () => false };
        return undefined;
      },
    };

    // 1. Codex subagent with workspace-write + never must decline out-of-scope command & fileChange without asking
    const cx = new CodexDriver({ ctx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    cx.activeTurns.set('thr-sub-1', { dshSessionId: subAgent.id, hostId: 'local', hostLabel: 'Local' });
    assert.deepEqual(
      await cx._handleServerRequest('Local', 'item/commandExecution/requestApproval', { threadId: 'thr-sub-1', command: 'rm -rf /outside' }),
      { decision: 'decline' }
    );
    assert.deepEqual(
      await cx._handleServerRequest('Local', 'item/fileChange/requestApproval', { threadId: 'thr-sub-1', grantRoot: '/outside' }),
      { decision: 'decline' }
    );
    assert.equal(askCalls, 0, 'Subagent workspace-write+never must never invoke ctx.userQuestions.ask');

    // Full-access delegated subagent still inherits auto-approve
    currentPerm = { preset: 'danger-full-access', sandbox: 'danger-full-access', approval: 'never' };
    assert.deepEqual(
      await cx._handleServerRequest('Local', 'item/commandExecution/requestApproval', { threadId: 'thr-sub-1', command: 'echo ok' }),
      { decision: 'accept' }
    );

    // 2. Antigravity subagent fails closed on out-of-scope commands without hanging, while allowing read-only tools
    currentPerm = { preset: 'custom', sandbox: 'workspace-write', approval: 'never' };
    const ag = new AntigravityDriver({ ctx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    ag.activeTurns.set('acp-sub-1', { dshSessionId: subAgent.id, hostId: 'local', hostLabel: 'Local' });
    const opts = [
      { optionId: 'allow_once', kind: 'allow_once', name: 'Allow once' },
      { optionId: 'reject_once', kind: 'reject_once', name: 'Reject' },
    ];
    assert.deepEqual(
      await ag._handlePermission('Local', { sessionId: 'acp-sub-1', toolCall: { name: 'run_command', rawInput: { command: 'curl example.test' } }, options: opts }),
      { outcome: 'selected', optionId: 'reject_once' }
    );
    assert.deepEqual(
      await ag._handlePermission('Local', { sessionId: 'acp-sub-1', toolCall: { name: 'read_file', rawInput: { path: 'README.md' } }, options: opts }),
      { outcome: 'selected', optionId: 'allow_once' }
    );
    assert.equal(askCalls, 0, 'Antigravity subagent must never hang on ctx.userQuestions.ask');

    // 3. Automation bridge also fails closed for subagent writes in Standard mode
    store.updateSettings({ automation: { enabled: true } });
    const autoBridge = new NativeAutomationBridge({ ctx, store, subagentBridge: { isBtwChild: () => false }, logger: { info() {}, warn() {}, error() {} } });
    await assert.rejects(
      autoBridge._approveWrite(subAgent.id, 'start background job', 'echo hi'),
      /禁止交互审批/
    );
    assert.equal(askCalls, 0);
  });

  await test('v0.1.2 Cut 2: Cross-engine Codex -> Antigravity -> Codex switching seeds history and retains per-engine links', async () => {
    const dataDir = path.join(tmpRoot, 'v012-cut2-cross-engine');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    const sessionId = 'sess-cross-1';
    const agent = {
      id: sessionId,
      session: { id: sessionId, header: { cwd: tmpRoot } },
    };
    const ctx = {
      agents: new Map([[sessionId, agent]]),
      agentPresets: { presetForSession: () => store.getPresetId() },
      get() { return undefined; },
    };

    // Historical flat link (without byEngine) stays readable
    store.links['legacy-sid'] = { engine: 'codex', hostId: 'local', threadId: 'legacy-thr', cwd: tmpRoot };
    assert.equal(store.getLink('legacy-sid', 'codex')?.threadId, 'legacy-thr');
    assert.equal(store.getLink('legacy-sid', 'antigravity'), null);

    // Fake Codex & Antigravity clients tracking start/resume/prompt calls
    let codexStarts = 0;
    let codexResumes = 0;
    const codexPrompts = [];
    const fakeCodexClient = {
      isAlive: () => true,
      remoteMcpAvailable: false,
      _catalogRefreshed: true,
      _listeners: new Map(),
      setThreadListener(tid, fn) { if (fn) this._listeners.set(tid, fn); else this._listeners.delete(tid); },
      async startThread() { codexStarts += 1; return { thread: { id: `thr-${codexStarts}` }, model: 'gpt-6.2-sol' }; },
      async resumeThread({ threadId }) { codexResumes += 1; return { thread: { id: threadId }, model: 'gpt-6.2-sol' }; },
      async startTurn({ threadId, input }) {
        codexPrompts.push(input[0].text);
        const listener = this._listeners.get(threadId);
        setTimeout(() => {
          listener?.('item/agentMessage/delta', { delta: `codex-reply-${codexPrompts.length}` });
          listener?.('turn/completed', { turn: { status: 'completed' } });
        }, 5);
        return { turn: { id: `turn-${codexPrompts.length}` } };
      },
      async interruptTurn() {},
    };

    let acpNews = 0;
    let acpLoads = 0;
    const acpPrompts = [];
    const fakeAcpClient = {
      isAlive: () => true,
      remoteMcpAvailable: false,
      _listeners: new Map(),
      getStderrCursor: () => 0,
      getStderrSince: () => '',
      setUpdateListener(sid, fn) { if (fn) this._listeners.set(sid, fn); else this._listeners.delete(sid); },
      async newSession() { acpNews += 1; return { sessionId: `acp-${acpNews}`, modes: { currentModeId: 'accept-edits' } }; },
      async loadSession(sid) { acpLoads += 1; return { sessionId: sid }; },
      async setModel() {},
      async setMode(_sid, mode) { return { ok: true, appliedMode: mode }; },
      async prompt(sid, blocks) {
        acpPrompts.push(blocks[0].text);
        const listener = this._listeners.get(sid);
        listener?.({ sessionUpdate: 'agent_message_chunk', content: { text: `ag-reply-${acpPrompts.length}` } });
        return { stopReason: 'end_turn' };
      },
    };

    const cx = new CodexDriver({ ctx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    const ag = new AntigravityDriver({ ctx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    cx._getClient = async () => fakeCodexClient;
    ag._getClient = async () => fakeAcpClient;

    const drain = async (gen) => { const evs = []; for await (const e of gen) evs.push(e); return evs; };

    // Turn 1: Codex creates thr-1 (no prior history -> raw prompt)
    await drain(cx.stream({ sessionId, model: 'gpt-6.2-sol', messages: [{ role: 'user', content: 'Turn 1 question' }] }));
    assert.equal(codexStarts, 1);
    assert.equal(store.getLink(sessionId)?.engine, 'codex');
    assert.equal(store.getLink(sessionId, 'codex')?.threadId, 'thr-1');

    // Turn 2: Switch to Antigravity -> creates acp-1, seeds Turn 1 history, preserves byEngine.codex
    await drain(ag.stream({
      sessionId,
      model: 'gemini-4-neon',
      messages: [
        { role: 'user', content: 'Turn 1 question' },
        { role: 'assistant', content: 'codex-reply-1' },
        { role: 'user', content: 'Turn 2 on Antigravity' },
      ],
    }));
    assert.equal(acpNews, 1);
    assert.match(acpPrompts[0], /<inherited_conversation_history>[\s\S]*Turn 1 question[\s\S]*codex-reply-1/);
    assert.doesNotMatch(acpPrompts[0], /旁路\/分支对话转为独立主对话/);
    assert.equal(store.getLink(sessionId)?.engine, 'antigravity');
    assert.equal(store.getLink(sessionId, 'antigravity')?.acpSessionId, 'acp-1');
    assert.equal(store.getLink(sessionId, 'codex')?.threadId, 'thr-1', 'Switching to Antigravity must preserve Codex threadId');
    assert.equal(store.getLink(sessionId, 'codex').syncedUserTurns.count, 1);
    assert.equal(store.getLink(sessionId, 'antigravity').syncedUserTurns.count, 2);

    // Turn 3: Switch back to Codex -> reuses thr-1 (no new thread!) and seeds Turn 2 context
    await drain(cx.stream({
      sessionId,
      model: 'gpt-6.2-sol',
      messages: [
        { role: 'user', content: 'Turn 1 question' },
        { role: 'assistant', content: 'codex-reply-1' },
        { role: 'user', content: 'Turn 2 on Antigravity' },
        { role: 'assistant', content: 'ag-reply-1' },
        { role: 'user', content: 'Turn 3 back on Codex' },
      ],
    }));
    assert.equal(codexStarts, 1, 'Switching back to Codex must reuse original thr-1 instead of creating a new thread');
    assert.equal(codexResumes, 0);
    assert.match(codexPrompts[1], /<inherited_conversation_history>[\s\S]*ag-reply-1/);
    assert.equal(store.getLink(sessionId, 'antigravity')?.acpSessionId, 'acp-1', 'Switching back to Codex must preserve Antigravity acpSessionId');
    const reloaded = new BridgeStore({ dataDir });
    assert.equal(reloaded.getLink(sessionId).syncedUserTurns.count, 3);
    assert.equal(reloaded.getLink(sessionId).byEngine.codex.syncedUserTurns.count, 3);
    assert.equal(reloaded.getLink(sessionId, 'antigravity').syncedUserTurns.count, 2);

    // deleteLinksForHost with specific engine removes only that engine slot while preserving the other
    assert.equal(store.deleteLinksForHost('local', 'codex'), true);
    assert.equal(store.getLink(sessionId, 'codex'), null);
    assert.equal(store.getLink(sessionId, 'antigravity')?.acpSessionId, 'acp-1');
    assert.equal(store.getLink(sessionId)?.engine, 'antigravity');
  });

  await test('TASK-21.2 Cut 3: Codex streams bounded command tails and clears throttle timers', async () => {
    const sessionId = 'codex-live-output';
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, sessionId) });
    const records = [];
    const session = { header: { cwd: tmpRoot }, appendPluginRecord: (_type, data) => records.push(data) };
    const ctx = {
      agents: new Map([[sessionId, { session }]]),
      agentPresets: { presetForSession: () => store.getPresetId() },
      get() {},
    };
    const driver = new CodexDriver({
      ctx, store, authManager: { isAuthorizedForRun: () => true },
      mountManager: { resolveRouteForCwd: () => ({ ok: true, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }) },
    });
    let listener;
    let onTurn;
    let nextThread = 0;
    driver._getClient = async () => client;
    const client = {
      async startThread() { return { thread: { id: `live-${++nextThread}` } }; },
      setThreadListener(_id, fn) { listener = fn; },
      async startTurn({ threadId }) {
        const turnId = 'live-turn';
        listener('turn/started', { turn: { id: turnId } });
        await onTurn({
          start(itemId) {
            listener('item/started', { item: { id: itemId, type: 'commandExecution', command: 'echo stream' } });
          },
          delta(itemId, delta) {
            listener('item/commandExecution/outputDelta', { itemId, delta, threadId, turnId });
          },
          complete(itemId, aggregatedOutput) {
            listener('item/completed', { item: { id: itemId, type: 'commandExecution', command: 'echo stream', aggregatedOutput } });
          },
          finish(status = 'completed') { listener('turn/completed', { turn: { id: turnId, status } }); },
        });
        return { turn: { id: turnId } };
      },
    };
    const run = async (kind) => {
      let reason;
      for await (const event of driver.stream({
        sessionId, messages: [{ role: 'user', content: 'Run command' }],
      })) {
        if (event.type === 'finish') reason = event.reason;
      }
      assert.equal(reason?.kind, kind, reason?.failure?.message);
      assert.equal(listener, null);
    };

    const pending = new Set();
    const cleared = new Set();
    const realSetTimeout = globalThis.setTimeout;
    const realClearTimeout = globalThis.clearTimeout;
    const setMock = mock.method(globalThis, 'setTimeout', (fn, delay, ...args) => {
      const timer = realSetTimeout(() => {
        pending.delete(timer);
        fn(...args);
      }, delay);
      if (delay <= 200) pending.add(timer);
      return timer;
    });
    const clearMock = mock.method(globalThis, 'clearTimeout', (timer) => {
      if (pending.delete(timer)) cleared.add(timer);
      realClearTimeout(timer);
    });

    try {
      const cap = 64 * 1024;
      onTurn = async ({ start, delta, complete, finish }) => {
        start('aggregate');
        delta('aggregate', 'a'.repeat(cap));
        assert.equal(records.at(-1).output, 'a'.repeat(cap));
        assert.equal(records.at(-1).status, 'running');
        assert.equal(records.at(-1).target, 'echo stream');
        assert.equal(records.at(-1).label, '运行命令');
        delta('aggregate', 'b'.repeat(cap + 9));
        delta('aggregate', 'tail');
        assert.equal(records.length, 2);
        assert.equal(pending.size, 1);
        assert.equal([...pending][0].hasRef(), false);
        await new Promise((resolve) => realSetTimeout(resolve, 225));
        assert.equal(records.at(-1).output, 'b'.repeat(cap - 4) + 'tail');

        delta('aggregate', 'hidden by final aggregate');
        const aggregateTimer = [...pending][0];
        complete('aggregate', 'final aggregate');
        assert.equal(records.at(-1).output, 'final aggregate');
        assert.equal(cleared.has(aggregateTimer), true);

        start('fallback');
        delta('fallback', '界'.repeat(22000) + '!');
        delta('fallback', ' latest');
        const fallbackTimer = [...pending][0];
        complete('fallback', '');
        const final = records.at(-1);
        assert.equal(final.callId, 'fallback');
        assert.equal(final.status, 'completed');
        assert.ok(Buffer.byteLength(final.output) <= cap);
        assert.match(final.output, /^界+! latest$/);
        assert.equal(cleared.has(fallbackTimer), true);
        finish();
      };
      await run('stop');

      for (const [status, kind] of [['completed', 'stop'], ['interrupted', 'aborted'], ['failed', 'error']]) {
        let timer;
        onTurn = async ({ start, delta, finish }) => {
          start('unfinished');
          delta('unfinished', 'first');
          delta('unfinished', 'second');
          [timer] = pending;
          finish(status);
        };
        await run(kind);
        assert.ok(timer && cleared.has(timer), `Turn ${status} must cancel its pending timer`);
        assert.equal(pending.size, 0);
        assert.equal(records.at(-1).output, 'firstsecond');
      }
    } finally {
      for (const timer of pending) realClearTimeout(timer);
      setMock.mock.restore();
      clearMock.mock.restore();
    }
  });

  await test('TASK-21.2 Cut 3: Antigravity streams output through partial and output-free ACP updates', async () => {
    const sessionId = 'agy-live-output';
    const store = new BridgeStore({ dataDir: path.join(tmpRoot, sessionId) });
    const records = [];
    const session = { header: { cwd: tmpRoot }, appendPluginRecord: (_type, data) => records.push(data) };
    const driver = new AntigravityDriver({
      ctx: {
        agents: new Map([[sessionId, { session }]]),
        agentPresets: { presetForSession: () => store.getPresetId() },
        get() {},
      },
      store, authManager: { isAuthorizedForRun: () => true },
      mountManager: { resolveRouteForCwd: () => ({ ok: true, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }) },
    });
    let listener;
    driver._getClient = async () => ({
      async newSession() { return { sessionId: 'live-acp' }; },
      async setModel() {},
      async setMode(_id, mode) { return { ok: true, appliedMode: mode }; },
      setUpdateListener(_id, fn) { listener = fn; },
      async prompt() {
        const toolCallId = 'command';
        const update = (fields = {}) => listener({ sessionUpdate: 'tool_call_update', toolCallId, ...fields });
        listener({ sessionUpdate: 'tool_call', toolCallId, name: 'run_command', status: 'in_progress' });
        update({ status: 'in_progress', rawOutput: { stdout: 'first\n' } });
        assert.equal(records.at(-1).output, 'first\n');
        assert.equal(records.at(-1).status, 'running');

        update({ rawOutput: 'first\nsecond\n' });
        update({ content: [{ type: 'content', content: { type: 'text', text: 'third' } }] });
        update({ status: 'in_progress', rawInput: { command: 'echo stream' } });
        assert.equal(records.at(-1).output, 'first\n');
        await new Promise((resolve) => setTimeout(resolve, 225));
        assert.equal(records.at(-1).output, 'first\nsecond\nthird');

        update({ rawOutput: 'y'.repeat(64 * 1024 + 1) + ' end' });
        update({ status: 'completed' });
        assert.equal(records.at(-1).output, 'y'.repeat(64 * 1024 - 4) + ' end');
        assert.equal(records.at(-1).status, 'completed');
        return { stopReason: 'end_turn' };
      },
    });
    let reason;
    for await (const event of driver.stream({
      sessionId, model: 'gemini-4-neon', messages: [{ role: 'user', content: 'Run command' }],
    })) {
      if (event.type === 'finish') reason = event.reason;
    }
    assert.equal(reason?.kind, 'stop', reason?.failure?.message);
    assert.equal(listener, null);
  });

  await test('TASK-21.2 Cut 4: user turn fingerprints filter synthetic input and compare bounded overlapping history', () => {
    const user = (content, kind) => ({ role: 'user', content, ...(kind ? { source: { kind } } : {}) });
    const messages = Array.from({ length: 66 }, (_, i) => user(`Turn ${i + 1}`));
    const recorded = extractCommittedUserTurnHashes(messages);
    assert.equal(recorded.count, 66);
    assert.equal(recorded.tailHashes.length, 64);
    assert.ok(recorded.tailHashes.every((hash) => /^[a-f0-9]{12}$/.test(hash)));
    for (const kind of ['subagent-settled', 'schedule', 'tool-jobs', 'webhook', 'agent-instructions', 'system', 'plugin', 'plugin:extension', 'runtime-context', 'compact-checkpoint']) {
      assert.deepEqual(extractPriorUserTurnHashes([...messages, user('synthetic', kind)]), recorded);
    }
    const extended = [...messages, user('Another prior turn'), user('Incoming', 'user')];
    assert.equal(isConversationRewound(recorded, extractPriorUserTurnHashes(extended)), false);
    extended[3] = user('Edited in overlapping history');
    assert.equal(isConversationRewound(recorded, extractPriorUserTurnHashes(extended)), true);
    assert.deepEqual(extractCommittedUserTurnHashes([user(' one\r\ntwo ')]),
      extractCommittedUserTurnHashes([user([{ type: 'text', text: 'one\ntwo' }])]));
    const attachments = (...names) => extractCommittedUserTurnHashes([
      user(names.map((name) => ({ type: 'file', attachment: { name } }))),
    ]);
    assert.notDeepEqual(attachments('a.txt'), attachments('b.txt'));
    assert.notDeepEqual(attachments('a.txt'), attachments('a.txt', 'a.txt'));
  });

  for (const engine of ['codex', 'antigravity']) {
    await test(`TASK-21.2 Cut 4: ${engine} reuses normal, wakeup, compacted and legacy sessions and reseeds rewound histories`, async () => {
      const isCodex = engine === 'codex';
      const handle = isCodex ? 'threadId' : 'acpSessionId';
      const model = isCodex ? 'gpt-6.2-sol' : 'gemini-4-neon';
      const sessionId = `rewind-${engine}`;
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, sessionId) });
      const agent = { id: sessionId, session: { header: { cwd: tmpRoot } } };
      const ctx = {
        agents: new Map([[sessionId, agent]]),
        agentPresets: { presetForSession: () => store.getPresetId() },
        get() {},
      };
      const Driver = isCodex ? CodexDriver : AntigravityDriver;
      const driver = new Driver({
        ctx, store, authManager: { isAuthorizedForRun: () => true },
        mountManager: { resolveRouteForCwd: () => ({ ok: true, hostId: 'local', host: store.getLocalHost(), cwd: tmpRoot, label: 'Local' }) },
      });
      const listeners = new Map();
      const prompts = [];
      const loaded = [];
      const compacted = [];
      const closed = [];
      let starts = 0;
      let cancelled = false;
      const setListener = (id, fn) => fn ? listeners.set(id, fn) : listeners.delete(id);
      const client = isCodex ? {
        setThreadListener: setListener,
        async startThread() { return { thread: { id: `new-${++starts}` } }; },
        async resumeThread({ threadId }) { loaded.push(threadId); return { thread: { id: threadId } }; },
        async startTurn({ threadId, input }) {
          prompts.push({ id: threadId, text: input[0].text });
          listeners.get(threadId)('turn/completed', { turn: { status: cancelled ? 'interrupted' : 'completed' } });
        },
        async compactThread(id) {
          compacted.push(id);
          listeners.get(id)('item/completed', { item: { type: 'contextCompaction' } });
        },
      } : {
        setUpdateListener: setListener,
        async newSession() { return { sessionId: `new-${++starts}` }; },
        async loadSession(id) { loaded.push(id); return { sessionId: id }; },
        async closeSession(id) { closed.push(id); },
        async setModel() {},
        async setMode(_id, mode) { return { ok: true, appliedMode: mode }; },
        async prompt(id, input) {
          if (input[0].text === '/compact') compacted.push(id);
          else prompts.push({ id, text: input[0].text });
          return { stopReason: cancelled ? 'cancelled' : 'end_turn' };
        },
      };
      driver._getClient = async () => client;
      const run = async (messages, expectedId) => {
        let reason;
        for await (const event of driver.stream({ sessionId, model, messages })) {
          if (event.type === 'finish') reason = event.reason;
        }
        assert.equal(reason?.kind, cancelled ? 'aborted' : 'stop', reason?.failure?.message);
        assert.equal(prompts.at(-1)?.id, expectedId);
        assert.equal(store.getLink(sessionId, engine)[handle], expectedId);
        assert.equal(listeners.size, 0);
        return prompts.at(-1).text;
      };
      const user = (content) => ({ role: 'user', source: { kind: 'user' }, content });
      const assistant = (content) => ({ role: 'assistant', content });
      const turn1 = user('Turn 1 original');
      const turn2 = user('Turn 2 original');
      const turn3 = user('Turn 3 original');
      const history1 = [turn1, assistant('Reply 1')];
      const history2 = [...history1, turn2, assistant('Reply 2')];
      const wakeup = { role: 'user', source: { kind: 'subagent-settled' }, content: 'Subagent finished' };
      const historyWithWakeup = [...history2, wakeup, assistant('Wakeup reply')];

      store.setLink(sessionId, { engine, hostId: 'local', cwd: tmpRoot, [handle]: 'legacy' });
      assert.equal(store.getLink(sessionId).syncedUserTurns, undefined);
      await run([turn1], 'legacy');
      assert.deepEqual(loaded, ['legacy']);
      await run([...history1, turn2], 'legacy');
      await run([...history2, wakeup], 'legacy');
      const fingerprint = store.getLink(sessionId).syncedUserTurns;
      assert.equal(fingerprint.count, 2);
      await driver.runCompact({ agent });
      assert.deepEqual(compacted, ['legacy']);
      assert.deepEqual(store.getLink(sessionId).syncedUserTurns, fingerprint);
      await run([...historyWithWakeup, turn3], 'legacy');
      assert.equal(starts, 0);
      assert.equal(store.getLink(sessionId).syncedUserTurns.count, 3);

      const editedTurn2 = user('Turn 2 edited');
      let prompt = await run([...history1, editedTurn2], 'new-1');
      assert.match(prompt, /<inherited_conversation_history>[\s\S]*Turn 1 original[\s\S]*Reply 1[\s\S]*<\/inherited_conversation_history>[\s\S]*Turn 2 edited/);
      assert.doesNotMatch(prompt, /Turn 2 original|Turn 3 original|Wakeup reply/);
      assert.equal(driver.loadedInProc.has('local:legacy'), false);
      assert.equal(store.getLink(sessionId).byEngine[engine].syncedUserTurns.count, 2);

      const editedHistory = [user('Turn 1 edited in place'), history1[1], editedTurn2, assistant('New reply 2')];
      prompt = await run([...editedHistory, turn3], 'new-2');
      assert.match(prompt, /<inherited_conversation_history>[\s\S]*Turn 1 edited in place[\s\S]*Turn 2 edited/);
      assert.doesNotMatch(prompt, /Turn 1 original/);
      assert.equal(starts, 2);
      if (!isCodex) assert.deepEqual(closed, ['legacy', 'new-1']);

      cancelled = true;
      await run([...editedHistory, turn3, assistant('Reply 3'), user('Cancelled turn')], 'new-2');
      assert.equal(store.getLink(sessionId).syncedUserTurns.count, 3);
      assert.doesNotMatch(fs.readFileSync(store.linksFile, 'utf8'), /Turn 1 edited|Turn 2 edited|Cancelled turn/);
    });
  }

  await test('v0.1.2 Cut 3: Codex /plan enforces real read-only plan state with and without host planMode service', async () => {
    const dataDir = path.join(tmpRoot, 'v012-cut3-codex-plan');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });

    // Case A: Host provides DSH 0.2.2-rc.5 planMode.set(agent, boolean)
    let planActive = false;
    const planSetCalls = [];
    const steered = [];
    const registered = new Map();
    const ctxWithPlan = {
      get(name) {
        if (name === 'planMode') return { selectedActive: () => planActive, set: (_a, v) => { planActive = v; planSetCalls.push(v); return 'committed'; } };
        return undefined;
      },
    };
    const cxA = new CodexDriver({ ctx: ctxWithPlan, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager });
    const agentA = {
      id: 'sess-cx-plan-a',
      session: { id: 'sess-cx-plan-a', log: [] },
      model: { current: () => ({ provider: 'codex' }) },
      steer: (msg) => steered.push({ msg, planActiveAtSteer: planActive }),
      ctx: {
        commands: {
          find: () => null,
          register(spec) { registered.set(spec.name, spec); return () => registered.delete(spec.name); },
        },
      },
    };
    const cbA = new CommandsBridge({ ctx: ctxWithPlan, store, drivers: [cxA] });
    cbA.syncAgent(agentA, store.getPresetId());
    const resOn = await registered.get('plan').handler({ agent: agentA, rawInput: 'audit module', attachments: [] });
    assert.equal(resOn.kind, 'success');
    assert.deepEqual(planSetCalls, [true]);
    assert.equal(steered.length, 1);
    assert.equal(steered[0].planActiveAtSteer, true, 'planMode must be enabled BEFORE steering Codex');
    assert.deepEqual(mapToCodexPolicy(cxA._readEffectivePermissions(agentA)), { sandbox: 'read-only', approvalPolicy: 'on-request' });
    const resOff = await registered.get('plan').handler({ agent: agentA, rawInput: 'off', attachments: [] });
    assert.equal(resOff.kind, 'success');
    assert.deepEqual(planSetCalls, [true, false]);
    assert.equal(steered.length, 1, '/plan off must not steer');
    cbA.dispose();

    // Case B: Preset without planMode service (external-agent preset) uses session.append + driver fallback
    const steeredB = [];
    const registeredB = new Map();
    const logB = [];
    const ctxNoPlan = { get: () => undefined };
    const cxB = new CodexDriver({ ctx: ctxNoPlan, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager });
    const agentB = {
      id: 'sess-cx-plan-b',
      session: { id: 'sess-cx-plan-b', log: logB, append: (type, data) => logB.push({ type, data }) },
      model: { current: () => ({ provider: 'codex' }) },
      steer: (msg) => steeredB.push(msg),
      ctx: {
        commands: {
          find: () => null,
          register(spec) { registeredB.set(spec.name, spec); return () => registeredB.delete(spec.name); },
        },
      },
    };
    const cbB = new CommandsBridge({ ctx: ctxNoPlan, store, drivers: [cxB] });
    cbB.syncAgent(agentB, store.getPresetId());
    const bareRes = await registeredB.get('plan').handler({ agent: agentB, rawInput: '', attachments: [] });
    assert.equal(bareRes.kind, 'success');
    assert.equal(steeredB.length, 0, 'Bare /plan enables plan mode without waking the LLM');
    assert.equal(cxB._readEffectivePermissions(agentB).planActive, true);
    assert.deepEqual(mapToCodexPolicy(cxB._readEffectivePermissions(agentB)), { sandbox: 'read-only', approvalPolicy: 'on-request' });
    await registeredB.get('plan').handler({ agent: agentB, rawInput: 'off', attachments: [] });
    assert.equal(cxB._readEffectivePermissions(agentB).planActive, false);
    cbB.dispose();
  });

  await test('v0.1.2 Cut 4: Codex spawn & login enforce file credentials store and strip inherited OPENAI_API_KEY', async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = 'sk-inherited-host-key';
    try {
      const localHost = { id: 'local', type: 'local', name: 'Local', cliPaths: { codex: '/opt/codex/bin/codex.js' }, env: {} };
      const specNoOverride = buildCodexSpawnSpec({ host: localHost, authDir: '/tmp/cx-auth' });
      assert.deepEqual(specNoOverride.args.slice(1, 4), ['-c', 'cli_auth_credentials_store="file"', 'app-server']);
      assert.equal(specNoOverride.env.OPENAI_API_KEY, undefined, 'Inherited OPENAI_API_KEY must be stripped by default');

      const hostWithExplicit = { ...localHost, env: { OPENAI_API_KEY: 'sk-explicit-host-env' } };
      const specWithOverride = buildCodexSpawnSpec({ host: hostWithExplicit, authDir: '/tmp/cx-auth' });
      assert.equal(specWithOverride.env.OPENAI_API_KEY, 'sk-explicit-host-env', 'Explicit host.env OPENAI_API_KEY must be preserved');

      // CodexAppServerClient must NOT resurrect stripped OPENAI_API_KEY from process.env
      const probeScript = path.join(tmpRoot, 'codex-env-probe.mjs');
      fs.writeFileSync(
        probeScript,
        [
          'import readline from "node:readline";',
          'const rl = readline.createInterface({ input: process.stdin });',
          'rl.on("line", (line) => {',
          '  const m = JSON.parse(line);',
          '  if (m.id !== undefined) {',
          '    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { hasKey: Object.prototype.hasOwnProperty.call(process.env, "OPENAI_API_KEY"), key: process.env.OPENAI_API_KEY ?? null } }) + "\\n");',
          '  }',
          '});',
        ].join('\n'),
        'utf8'
      );
      const client = new CodexAppServerClient({ command: process.execPath, args: [probeScript], env: specNoOverride.env, label: 'env-probe' });
      try {
        const initRes = await client.ensureStarted();
        assert.equal(initRes.hasKey, false, 'Spawned Codex child process must not inherit host OPENAI_API_KEY');
      } finally {
        await client.dispose();
      }

      // AuthManager._startCodexLogin passes through buildCodexSpawnSpec with file credential store flag
      const capturedSpecs = [];
      const store = new BridgeStore({ dataDir: path.join(tmpRoot, 'v012-cut4-login') });
      const realRunner = new HostRunner();
      const spies = [
        mock.method(CodexAppServerClient.prototype, 'ensureStarted', async function () { capturedSpecs.push({ args: this.args, env: this.env }); }),
        mock.method(CodexAppServerClient.prototype, 'startLogin', async () => ({})),
        mock.method(CodexAppServerClient.prototype, 'readAccount', async () => ({ account: { type: 'apiKey' } })),
        mock.method(CodexAppServerClient.prototype, 'dispose', async () => {}),
      ];
      const auth = new AuthManager({ store, hostRunner: realRunner });
      try {
        await auth.startLogin('local', 'codex', { method: 'apiKey', apiKey: 'sk-test-123' });
        assert.equal(capturedSpecs.length, 1);
        assert.ok(capturedSpecs[0].args.includes('-c') && capturedSpecs[0].args.includes('cli_auth_credentials_store="file"'));
        assert.equal(capturedSpecs[0].env.OPENAI_API_KEY, undefined);
      } finally {
        await auth.dispose();
        for (const s of spies) s.mock.restore();
      }
    } finally {
      if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevKey;
    }
  });

  await test('v0.1.2 Cut 5: readJsonBody enforces 256 KiB -> HTTP 413 and management POST enforces same-origin & JSON Content-Type', async () => {
    const dataDir = path.join(tmpRoot, 'v012-cut5-body-limit');
    const routes = new Map();
    const plugin = mountTestPlugin(dataDir, {
      overrides: {
        connection: {
          fetch: {
            register(route) {
              routes.set(route.path, route.fetch);
              return () => routes.delete(route.path);
            },
          },
        },
      },
    });
    try {
      const postSettings = routes.get('/api/agent-bridge/settings');
      const postFilesRead = routes.get('/api/agent-bridge/files/read');
      const oversizedPayload = JSON.stringify({ pad: 'x'.repeat(260 * 1024) });

      // Over 256 KiB returns HTTP 413 on both general management POST and /files/read
      const res413 = await postSettings(new Request('http://127.0.0.1:3080/api/agent-bridge/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3080' },
        body: oversizedPayload,
      }));
      assert.equal(res413.status, 413);

      const resHeader413 = await postSettings(new Request('http://127.0.0.1:3080/api/agent-bridge/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': String(300 * 1024), origin: 'http://127.0.0.1:3080' },
        body: '{}',
      }));
      assert.equal(resHeader413.status, 413);

      const resPreview413 = await postFilesRead(new Request('http://127.0.0.1:3080/api/agent-bridge/files/read', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3080' },
        body: oversizedPayload,
      }));
      assert.equal(resPreview413.status, 413);

      // Cross-origin & non-JSON Content-Type rejected on management POST
      const res403 = await postSettings(new Request('http://127.0.0.1:3080/api/agent-bridge/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://evil.example.test', 'sec-fetch-site': 'cross-site' },
        body: '{}',
      }));
      assert.equal(res403.status, 403);

      const res415 = await postSettings(new Request('http://127.0.0.1:3080/api/agent-bridge/settings', {
        method: 'POST',
        headers: { 'content-type': 'text/plain', origin: 'http://127.0.0.1:3080' },
        body: '{}',
      }));
      assert.equal(res415.status, 415);
    } finally {
      await plugin.dispose();
    }
  });

  await test('v0.1.2 Cut 6: Antigravity classifies 429/403 from RPC/stderr without matching assistant body or auto-cancelling', async () => {
    assert.equal(classifyAntigravityError(new Error('ordinary network reset'), ''), null);
    const c429 = classifyAntigravityError(new Error('Prompt failed'), 'grpc status 429 RESOURCE_EXHAUSTED: quota exceeded');
    assert.equal(c429?.code, 'RATE_LIMIT');
    assert.match(c429?.message || '', /RESOURCE_EXHAUSTED/);
    const c403 = classifyAntigravityError(Object.assign(new Error('Request rejected'), { rpcError: { code: 403, message: 'TOS_VIOLATION' } }), '');
    assert.equal(c403?.code, 'AUTH');
    assert.match(c403?.message || '', /TOS_VIOLATION/);

    const dataDir = path.join(tmpRoot, 'v012-cut6-ag-errors');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const mountManager = new MountManager({ store, hostRunner });
    const sessionId = 'sess-ag-err';
    const agent = { id: sessionId, session: { id: sessionId, header: { cwd: tmpRoot } } };
    const ctx = {
      agents: new Map([[sessionId, agent]]),
      agentPresets: { presetForSession: () => store.getPresetId() },
      get() { return undefined; },
    };

    let cancelCalls = 0;
    let mode = 'body-mentions-codes';
    const fakeClient = {
      isAlive: () => true,
      remoteMcpAvailable: false,
      stderrTail: [],
      _stderrTotal: 0,
      _listeners: new Map(),
      pushStderr(text) { this.stderrTail.push(text); this._stderrTotal += 1; },
      getStderrCursor() { return this._stderrTotal; },
      getStderrSince(cursor = 0) {
        const added = this._stderrTotal - cursor;
        return added > 0 ? this.stderrTail.slice(-added).join('') : '';
      },
      notify(method) { if (method === 'session/cancel') cancelCalls += 1; },
      setUpdateListener(sid, fn) { if (fn) this._listeners.set(sid, fn); else this._listeners.delete(sid); },
      async newSession() { return { sessionId: 'acp-err-1', modes: { currentModeId: 'accept-edits' } }; },
      async loadSession(sid) { return { sessionId: sid }; },
      async setModel() {},
      async setMode(_sid, m) { return { ok: true, appliedMode: m }; },
      async prompt(sid) {
        if (mode === 'body-mentions-codes') {
          this._listeners.get(sid)?.({
            sessionUpdate: 'agent_message_chunk',
            content: { text: 'Troubleshooting guide: 429 RESOURCE_EXHAUSTED and 403 TOS_VIOLATION explained.' },
          });
          return { stopReason: 'end_turn' };
        }
        if (mode === 'fail-429') {
          this.pushStderr('ERROR status=429 RESOURCE_EXHAUSTED model capacity exhausted\n');
          throw new Error('Upstream RPC failure');
        }
        if (mode === 'fail-403') {
          this.pushStderr('ERROR status=403 TOS_VIOLATION account restricted\n');
          throw new Error('Access denied');
        }
        throw new Error('Generic socket hang up');
      },
    };

    const ag = new AntigravityDriver({ ctx, store, hostRunner, authManager: { isAuthorizedForRun: () => true }, mountManager, logger: { info() {}, warn() {}, error() {} } });
    ag._getClient = async () => fakeClient;
    const drainFinish = async () => {
      let finish = null;
      for await (const ev of ag.stream({ sessionId, model: 'gemini-4-neon', messages: [{ role: 'user', content: 'hi' }] })) {
        if (ev.type === 'finish') finish = ev;
      }
      return finish;
    };

    // 1. Assistant prose discussing 429/403 must complete normally with zero session/cancel
    mode = 'body-mentions-codes';
    const okFinish = await drainFinish();
    assert.equal(okFinish?.reason?.kind, 'stop');
    assert.equal(cancelCalls, 0);

    // 2. 429 stderr on failed prompt -> RATE_LIMIT with clear hint, zero auto session/cancel
    mode = 'fail-429';
    const f429 = await drainFinish();
    assert.equal(f429?.reason?.kind, 'error');
    assert.equal(f429?.reason?.failure?.code, 'RATE_LIMIT');
    assert.match(f429?.reason?.failure?.message || '', /429/);
    assert.equal(cancelCalls, 0);

    // 3. 403 TOS_VIOLATION stderr -> AUTH with clear hint, zero auto session/cancel
    mode = 'fail-403';
    const f403 = await drainFinish();
    assert.equal(f403?.reason?.kind, 'error');
    assert.equal(f403?.reason?.failure?.code, 'AUTH');
    assert.match(f403?.reason?.failure?.message || '', /403/);
    assert.equal(cancelCalls, 0);

    // 4. Subsequent unrelated error does NOT inherit stale 403 stderr from prior turn
    mode = 'fail-generic';
    const fGeneric = await drainFinish();
    assert.equal(fGeneric?.reason?.kind, 'error');
    assert.equal(fGeneric?.reason?.failure?.code, 'TRANSPORT');
  });


  await test('Zero-polling subagents: default async parent delivery, timeout fallback without double delivery, concurrent waitSubagents, and /btw isolation', async () => {
    const dataDir = path.join(tmpRoot, 'zero-polling-subagents');
    const store = new BridgeStore({ dataDir });
    const hostRunner = new HostRunner();
    const authManager = new AuthManager({ store, hostRunner });
    const mountManager = new MountManager({ store, hostRunner });

    const parentFollowups = [];
    const parentSteers = [];
    const parentAgent = {
      id: 'parent-zp-1',
      status: 'idle',
      session: { id: 'parent-zp-1', header: { cwd: tmpRoot }, messages: () => [] },
      followup(msg) { parentFollowups.push(msg); },
      steer(msg) { parentSteers.push(msg); },
    };

    const activationsStarted = [];
    const deferredByLabel = new Map();
    const makeDeferred = () => {
      let resolve;
      const promise = new Promise((r) => { resolve = r; });
      return { promise, resolve };
    };

    const mockCtx = {
      agents: new Map([[parentAgent.id, parentAgent]]),
      subagents: {
        getProvider: (p) => (p === 'spawn' ? { name: 'spawn' } : null),
        resolveMaxDepth: () => 2,
        async startActivation(spec) {
          activationsStarted.push(spec);
          const d = makeDeferred();
          deferredByLabel.set(spec.label, d);
          return {
            childId: spec.childId,
            name: spec.name || spec.childId,
            result: d.promise,
          };
        },
      },
      get(key) { return this[key]; },
    };

    const codex = new CodexDriver({ ctx: mockCtx, store, hostRunner, authManager, mountManager });
    const ag = new AntigravityDriver({ ctx: mockCtx, store, hostRunner, authManager, mountManager });
    const bridge = new SubagentBridge({
      ctx: mockCtx,
      store,
      authManager,
      mountManager,
      antigravity: ag,
      codex,
    });
    authManager.isAuthorizedForRun = () => true;

    try {
      // 1. Default spawn (wait omitted) -> delivery: 'parent', immediate non-blocking return, anti-polling message
      const asyncRes = await bridge.spawnSubagent(parentAgent.id, {
        target: 'codex',
        label: 'async-child',
        name: 'worker-async',
        prompt: 'long running analysis',
      });
      assert.equal(asyncRes.ok, true);
      assert.equal(asyncRes.status, 'running');
      assert.equal(asyncRes.delivery, 'parent');
      assert.equal(asyncRes.autoNotify, true);
      assert.match(asyncRes.message, /Do NOT poll/i);
      assert.equal(activationsStarted.at(-1)?.delivery, 'parent');
      // Settling a parent-delivered child must NOT fire bridge fallback wakeup (DSH owns it -> zero double delivery)
      deferredByLabel.get('[Codex] async-child').resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ASYNC_DONE' }] });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(parentFollowups.length, 0);
      assert.equal(parentSteers.length, 0);

      // 2. Explicit wait=true that finishes within timeout -> delivery: 'caller', sync output, zero wakeup
      const syncPromise = bridge.spawnSubagent(parentAgent.id, {
        target: 'codex',
        label: 'sync-fast',
        prompt: 'quick check',
        wait: true,
        timeout_seconds: 2,
      });
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(activationsStarted.at(-1)?.delivery, 'caller');
      deferredByLabel.get('[Codex] sync-fast').resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'FAST_SYNC_OK' }] });
      const syncRes = await syncPromise;
      assert.equal(syncRes.ok, true);
      assert.equal(syncRes.delivery, 'caller');
      assert.equal(syncRes.output, 'FAST_SYNC_OK');
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(parentFollowups.length, 0);

      // 3. Explicit wait=true that times out -> returns autoNotify:true and fires ONE fallback followup when settled
      const timedOutRes = await bridge.spawnSubagent(parentAgent.id, {
        target: 'codex',
        label: 'sync-slow',
        prompt: 'slow build',
        wait: true,
        timeout_seconds: 0.06,
      });
      assert.equal(timedOutRes.ok, true);
      assert.equal(timedOutRes.timedOutWaiting, true);
      assert.equal(timedOutRes.autoNotify, true);
      assert.match(timedOutRes.message, /do NOT poll/i);

      // Parent is idle -> followup fires once with source.kind = 'subagent-settled'
      deferredByLabel.get('[Codex] sync-slow').resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'LATE_DONE' }] });
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(parentFollowups.length, 1);
      assert.equal(parentFollowups[0].source?.kind, 'subagent-settled');
      assert.equal(parentFollowups[0].source?.senderSessionId, timedOutRes.childId);
      assert.match(parentFollowups[0].content?.[0]?.text || '', /LATE_DONE/);

      // 4. Busy parent during timeout fallback routes via steer()
      parentAgent.status = 'running';
      const timedOutSteerRes = await bridge.spawnSubagent(parentAgent.id, {
        target: 'codex',
        label: 'sync-slow-steer',
        prompt: 'slow build 2',
        wait: true,
        timeout_seconds: 0.06,
      });
      deferredByLabel.get('[Codex] sync-slow-steer').resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'STEER_DONE' }] });
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(parentSteers.length, 1);
      assert.equal(parentSteers[0].source?.kind, 'subagent-settled');
      assert.match(parentSteers[0].content?.[0]?.text || '', /STEER_DONE/);
      parentAgent.status = 'idle';

      // 5. Concurrent waitSubagents: slow first child must NOT block collecting fast second child within shared window,
      // and collecting fast child suppresses its fallback wakeup
      const slowChild = await bridge.spawnSubagent(parentAgent.id, {
        target: 'codex',
        label: 'conc-slow',
        prompt: 'slow',
        wait: true,
        timeout_seconds: 0.05,
      });
      const fastChild = await bridge.spawnSubagent(parentAgent.id, {
        target: 'codex',
        label: 'conc-fast',
        prompt: 'fast',
        wait: true,
        timeout_seconds: 0.05,
      });
      const followupsBeforeWait = parentFollowups.length;
      const waitPromise = bridge.waitSubagents(parentAgent.id, {
        child_ids: [slowChild.childId, fastChild.childId],
        timeout_seconds: 0.12,
      });
      setTimeout(() => {
        deferredByLabel.get('[Codex] conc-fast').resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'CONC_FAST_RESULT' }] });
      }, 25);
      const waitOut = await waitPromise;
      assert.equal(waitOut.ok, true);
      assert.equal(waitOut.stillRunning, true);
      assert.equal(waitOut.autoNotify, true);
      assert.equal(waitOut.results[0].childId, slowChild.childId);
      assert.equal(waitOut.results[0].status, 'running');
      assert.equal(waitOut.results[1].childId, fastChild.childId);
      assert.equal(waitOut.results[1].status, 'completed');
      assert.equal(waitOut.results[1].output, 'CONC_FAST_RESULT');
      // Only slowChild should fire fallback when it later finishes; fastChild was already collected!
      deferredByLabel.get('[Codex] conc-slow').resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'CONC_SLOW_RESULT' }] });
      await new Promise((r) => setTimeout(r, 25));
      assert.equal(parentFollowups.length, followupsBeforeWait + 1);
      assert.equal(parentFollowups.at(-1)?.source?.senderSessionId, slowChild.childId);

      // 6. /btw stays delivery: 'caller' and suppressed by installParentBtwSettlementGuard
      const btwRes = await bridge.spawnBtwNode(parentAgent.id, {
        question: 'quick side question',
        target: 'codex',
        explicitTarget: true,
      });
      assert.equal(activationsStarted.at(-1)?.delivery, 'caller');
      const countBeforeBtw = parentFollowups.length;
      parentAgent.followup({
        content: [{ type: 'text', text: 'should be blocked' }],
        source: { kind: 'subagent-settled', senderSessionId: btwRes.childId },
      });
      assert.equal(parentFollowups.length, countBeforeBtw);
    } finally {
      await bridge.dispose();
      await authManager.dispose();
    }
  });

  await test('QuotaManager: Codex/Antigravity normalization, sparse push merge, token refresh retry, SSH fallback, cache/stale, and /hosts/quota route', async () => {
    // 1. Codex normalization + sparse notification merge
    const cxNorm = normalizeCodexRateLimits({
      ordinaryUsageAllowed: true,
      rateLimits: {
        limitId: 'codex',
        planType: 'plus',
        primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 1796281162 },
        secondary: { usedPercent: 35, windowDurationMins: 10080, resetsAt: 1796818859 },
        credits: { hasCredits: false, unlimited: false, balance: '0' },
      },
      rateLimitsByLimitId: {
        codex: {
          limitId: 'codex',
          planType: 'plus',
          primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 1796281162 },
          secondary: { usedPercent: 35, windowDurationMins: 10080, resetsAt: 1796818859 },
          credits: { hasCredits: false, unlimited: false, balance: '0' },
        },
      },
      rateLimitResetCredits: { availableCount: 2 },
    });
    assert.equal(cxNorm.status, 'ok');
    assert.equal(cxNorm.plan, 'Plus');
    assert.equal(cxNorm.groups.length, 1);
    assert.equal(cxNorm.groups[0].windows[0].windowKind, '5h');
    assert.equal(cxNorm.groups[0].windows[0].remainingPercent, 100);
    assert.equal(cxNorm.groups[0].windows[0].resetAt, null); // 0% used omits rolling default reset
    assert.equal(cxNorm.groups[0].windows[1].windowKind, 'weekly');
    assert.equal(cxNorm.groups[0].windows[1].remainingPercent, 65);
    assert.ok(cxNorm.groups[0].windows[1].resetAt);
    assert.equal(cxNorm.credits?.resetCreditsAvailable, 2);

    const cxMerged = mergeCodexRateLimitUpdate(cxNorm, {
      rateLimits: {
        limitId: 'codex',
        primary: { usedPercent: 18, windowDurationMins: 300, resetsAt: 1796281162 },
        secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: 1796818859 },
      },
    });
    assert.equal(cxMerged.plan, 'Plus');
    assert.equal(cxMerged.credits?.resetCreditsAvailable, 2);
    assert.equal(cxMerged.groups[0].windows[0].remainingPercent, 82);
    assert.ok(cxMerged.groups[0].windows[0].resetAt);

    // 2. Antigravity normalization (dual groups, 5h sorted before weekly, untouched omits reset, fallback fetchAvailableModels)
    const agNorm = normalizeAntigravityQuota({
      loadCodeAssist: { paidTier: { name: 'Google AI Ultra' } },
      summary: {
        groups: [
          {
            displayName: 'Claude and GPT models',
            buckets: [
              { bucketId: '3p-weekly', window: 'weekly', remainingFraction: 0.14, resetTime: '2026-12-03T02:45:44Z' },
              { bucketId: '3p-5h', window: '5h', remainingFraction: 1, resetTime: '2026-12-03T07:00:00Z' },
            ],
          },
          {
            displayName: 'Gemini Models',
            buckets: [
              { bucketId: 'gemini-weekly', window: 'weekly', remainingFraction: 0.91, resetTime: '2026-12-08T06:30:25Z' },
              { bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.96, resetTime: '2026-12-03T06:57:12Z' },
            ],
          },
        ],
      },
    });
    assert.equal(agNorm.status, 'ok');
    assert.equal(agNorm.plan, 'Google AI Ultra');
    assert.deepEqual(agNorm.groups.map((g) => g.id), ['gemini', 'thirdParty']);
    assert.deepEqual(agNorm.groups[0].windows.map((w) => w.windowKind), ['5h', 'weekly']);
    assert.equal(agNorm.groups[0].windows[0].remainingPercent, 96);
    assert.equal(agNorm.groups[1].windows[0].remainingPercent, 100);
    assert.equal(agNorm.groups[1].windows[0].resetAt, null);
    assert.equal(agNorm.groups[1].windows[1].remainingPercent, 14);

    // Fallback when Gemini group missing from summary
    const agFallback = normalizeAntigravityQuota({
      summary: {
        groups: [
          { displayName: 'Claude and GPT models', buckets: [{ bucketId: '3p-5h', window: '5h', remainingFraction: 0.8 }] },
        ],
      },
      availableModels: {
        models: {
          'gemini-4-neon-high': { quotaInfo: { remainingFraction: 0.72, resetTime: '2026-12-03T06:57:12Z' } },
          'gemini-internal-test': { isInternal: true, quotaInfo: { remainingFraction: 0.01 } },
        },
      },
    });
    assert.deepEqual(agFallback.groups.map((g) => g.id), ['gemini', 'thirdParty']);
    assert.equal(agFallback.groups[0].windows[0].remainingPercent, 72);

    // 3. Token parser, proxy bypass & SSRF allowlist
    const parsedTok = parseAntigravityTokenFile(
      JSON.stringify({ token: { access_token: 'tok-xyz', expiry: '2026-12-03T03:00:00Z' } }),
      Date.parse('2026-12-03T02:00:00Z')
    );
    assert.equal(parsedTok?.accessToken, 'tok-xyz');
    assert.equal(parsedTok?.isExpired, false);
    const expiredTok = parseAntigravityTokenFile(
      JSON.stringify({ token: { access_token: 'tok-old', expiry: '2026-12-03T02:00:30Z' } }),
      Date.parse('2026-12-03T02:00:00Z')
    );
    assert.equal(expiredTok?.isExpired, true);
    assert.equal(shouldBypassProxy('daily-cloudcode-pa.googleapis.com', 'localhost,.googleapis.com'), true);
    assert.equal(shouldBypassProxy('daily-cloudcode-pa.googleapis.com', 'localhost,127.0.0.1'), false);
    assert.equal(resolveHostProxyConfig({ HTTPS_PROXY: 'http://127.0.0.1:7890' }, {}).proxyUrl, 'http://127.0.0.1:7890');
    await assert.rejects(() => httpsPostJson('https://example.com/v1', {}), /disallowed quota endpoint/i);

    // 4. QuotaManager local 401 token refresh retry + cache + stale fallback + SSH retry
    const dataDir = path.join(tmpRoot, 'quota-mgr-test');
    const store = new BridgeStore({ dataDir });
    const localHost = store.getLocalHost();
    const agAuthDir = store.getAuthDirForHost(localHost, 'antigravity');
    const tokFile = path.join(agAuthDir, 'antigravity-acp', 'antigravity-oauth-token');
    fs.mkdirSync(path.dirname(tokFile), { recursive: true });
    fs.writeFileSync(tokFile, JSON.stringify({
      token: { access_token: 'stale-tok', expiry: new Date(Date.now() + 3600_000).toISOString() },
    }));

    let refreshTokenCalls = 0;
    let httpCalls = 0;
    let failHttp = false;
    const qm = new QuotaManager({
      store,
      authManager: { isAuthorizedForRun: () => true },
      antigravity: {
        async refreshHostToken() {
          refreshTokenCalls += 1;
          fs.writeFileSync(tokFile, JSON.stringify({
            token: { access_token: 'fresh-tok', expiry: new Date(Date.now() + 3600_000).toISOString() },
          }));
          return true;
        },
      },
      codex: {
        async readHostRateLimits() {
          return {
            rateLimits: {
              limitId: 'codex',
              planType: 'pro',
              primary: { usedPercent: 10, windowDurationMins: 300, resetsAt: 1796281162 },
              secondary: { usedPercent: 25, windowDurationMins: 10080, resetsAt: 1796818859 },
            },
          };
        },
      },
      hostRunner: {
        _remoteCount: 0,
        async fetchRemoteAntigravityQuota() {
          this._remoteCount += 1;
          if (this._remoteCount === 1) return { ok: false, needsRefresh: true };
          return {
            ok: true,
            loadCodeAssist: { paidTier: { name: 'Google AI Pro' } },
            summary: {
              groups: [{ displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.88 }] }],
            },
          };
        },
      },
      httpPost: async (url, _body, headers) => {
        httpCalls += 1;
        if (failHttp) throw new Error('network down');
        if (headers.authorization === 'Bearer stale-tok') return { status: 401, json: null, text: '' };
        if (url.endsWith(':loadCodeAssist')) {
          return { status: 200, json: { cloudaicompanionProject: 'proj-1', paidTier: { name: 'Google AI Ultra' } }, text: '' };
        }
        return {
          status: 200,
          json: {
            groups: [
              { displayName: 'Gemini Models', buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.92, resetTime: '2026-12-03T06:00:00Z' }] },
            ],
          },
          text: '',
        };
      },
      logger: { info() {}, warn() {}, error() {} },
    });

    // Local 401 triggers refreshHostToken once and succeeds on retry
    const agSnap = await qm.refreshHostEngine(localHost, 'antigravity', { force: true });
    assert.equal(refreshTokenCalls, 1);
    assert.equal(agSnap.status, 'ok');
    assert.equal(agSnap.plan, 'Google AI Ultra');
    assert.equal(agSnap.groups[0].windows[0].remainingPercent, 92);

    // Cache hit avoids redundant HTTP calls
    const callsBeforeCache = httpCalls;
    const cachedAg = await qm.refreshHostEngine(localHost, 'antigravity', { force: false });
    assert.equal(httpCalls, callsBeforeCache);
    assert.equal(cachedAg.groups[0].windows[0].remainingPercent, 92);

    // Forced refresh error keeps prior snapshot with stale: true
    failHttp = true;
    const staleAg = await qm.refreshHostEngine(localHost, 'antigravity', { force: true });
    assert.equal(staleAg.status, 'ok');
    assert.equal(staleAg.stale, true);
    assert.match(staleAg.error, /network down/);
    failHttp = false;

    // SSH host needsRefresh triggers refreshHostToken and succeeds
    const sshHost = store.upsertHost({ type: 'ssh', name: 'C617', sshTarget: 'c617' });
    const sshSnap = await qm.refreshHostEngine(sshHost, 'antigravity', { force: true });
    assert.equal(sshSnap.status, 'ok');
    assert.equal(sshSnap.plan, 'Google AI Pro');
    assert.equal(sshSnap.groups[0].windows[0].remainingPercent, 88);

    // Codex push notification updates cached snapshot
    const cxSnap = await qm.refreshHostEngine(localHost, 'codex', { force: true });
    assert.equal(cxSnap.plan, 'Pro');
    assert.equal(cxSnap.groups[0].windows[0].remainingPercent, 90);
    qm.ingestCodexNotification(localHost.id, {
      rateLimits: { limitId: 'codex', primary: { usedPercent: 45, windowDurationMins: 300, resetsAt: 1796281162 } },
    });
    assert.equal(qm.getCached(localHost.id, 'codex').groups[0].windows[0].remainingPercent, 55);

    qm.clearHost(localHost.id, 'codex');
    assert.equal(qm.getCached(localHost.id, 'codex'), null);
    qm.dispose();

    // 5. Route contract test under strict Cordis Proxy + http://dsh.internal origin checks
    const routeDataDir = path.join(tmpRoot, 'quota-route-test');
    const routes = new Map();
    const disposers = [];
    const strictCtx = new Proxy({
      llm: { registerAdapter: () => () => {} },
      agents: new Map(),
      agentPresets: { register: () => () => {} },
      connection: {
        fetch: {
          register(spec) {
            routes.set(spec.path, spec.fetch);
            return () => routes.delete(spec.path);
          },
        },
      },
      logger: { info() {}, warn() {}, error() {} },
      get(key) { return Object.hasOwn(this, key) ? this[key] : undefined; },
      inject(deps, cb) { if (deps.every((d) => Object.hasOwn(this, d))) cb(strictCtx); },
      effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); return () => {}; },
      on() { return () => {}; },
      emit() {},
    }, {
      get(target, prop) {
        if (typeof prop === 'string' && !(prop in target)) {
          throw new Error(`cannot get property "${prop}" without inject`);
        }
        return target[prop];
      },
    });
    applyPlugin(strictCtx, { dataDir: routeDataDir });
    const quotaFetch = routes.get('/api/agent-bridge/hosts/quota');
    assert.ok(quotaFetch);

    // Cross-origin rejected (403)
    const crossRes = await quotaFetch(new Request('http://dsh.internal/api/agent-bridge/hosts/quota', {
      method: 'POST',
      headers: { host: '127.0.0.1:3080', origin: 'https://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ hostId: 'local' }),
    }));
    assert.equal(crossRes.status, 403);

    // Invalid engine rejected (400)
    const badEngRes = await quotaFetch(new Request('http://dsh.internal/api/agent-bridge/hosts/quota', {
      method: 'POST',
      headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080', 'content-type': 'application/json' },
      body: JSON.stringify({ hostId: 'local', engine: 'unknown' }),
    }));
    assert.equal(badEngRes.status, 400);

    // Same-origin valid request returns 200 with quotas and state.hosts[0].quotas
    const okRes = await quotaFetch(new Request('http://dsh.internal/api/agent-bridge/hosts/quota', {
      method: 'POST',
      headers: { host: '127.0.0.1:3080', origin: 'http://127.0.0.1:3080', 'content-type': 'application/json' },
      body: JSON.stringify({ hostId: 'local' }),
    }));
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.hostId, 'local');
    assert.ok(okJson.state?.hosts?.[0]?.quotas);
    for (const d of disposers) await d();
  });

  await test('HostCard quota UI & i18n: renders Codex/Antigravity progressbars, low-quota levels, error retry, and zh/en key parity', async () => {
    const req = createRequire(import.meta.url);
    const i18nMod = req(path.join(REPO_ROOT, 'src', 'client', 'modules', 'i18n.cjs'));
    const zhQuotaKeys = Object.keys(i18nMod.ZH_DICT).filter((k) => k.startsWith('quota.')).sort();
    const enQuotaKeys = Object.keys(i18nMod.EN_DICT).filter((k) => k.startsWith('quota.')).sort();
    assert.ok(zhQuotaKeys.length >= 18);
    assert.deepEqual(zhQuotaKeys, enQuotaKeys);

    const Module = req('node:module');
    const hostsPath = req.resolve(path.join(REPO_ROOT, 'src', 'client', 'modules', 'hosts-ui.cjs'));
    const savedHosts = req.cache[hostsPath];
    const origLoad = Module._load;
    const renderTree = (node) => {
      if (node === null || node === undefined || typeof node === 'boolean') return null;
      if (Array.isArray(node)) return node.map(renderTree);
      if (typeof node !== 'object') return node;
      if (typeof node.type === 'function') return renderTree(node.type(node.props || {}));
      const { children, ...rest } = node.props || {};
      return { type: node.type, props: rest, children: renderTree(children) };
    };
    const findAll = (tree, pred, acc = []) => {
      if (!tree || typeof tree !== 'object') return acc;
      if (Array.isArray(tree)) {
        for (const item of tree) findAll(item, pred, acc);
        return acc;
      }
      if (pred(tree)) acc.push(tree);
      findAll(tree.children, pred, acc);
      return acc;
    };
    const stubPrim = new Proxy({}, { get: (_t, prop) => (props) => ({ type: String(prop), props }) });
    const stubReact = {
      useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
      useMemo: (fn) => fn(),
      useEffect: () => {},
      useCallback: (fn) => fn,
      useRef: (v) => ({ current: v }),
    };
    const stubJsx = {
      jsx: (type, props) => ({ type, props: props || {} }),
      jsxs: (type, props) => ({ type, props: props || {} }),
    };
    Module._load = function (spec, parent, isMain) {
      if (spec === 'react') return stubReact;
      if (spec === 'react/jsx-runtime') return stubJsx;
      if (spec === '@deepseek-ai/dsh-client-ui-primitives') return stubPrim;
      return origLoad.apply(this, arguments);
    };
    try {
      delete req.cache[hostsPath];
      const { HostCard } = req(hostsPath);
      const tree = renderTree({
        type: HostCard,
        props: {
          host: {
            id: 'local',
            type: 'local',
            name: 'Local',
            platform: 'win32/x64',
            auth: {
              antigravity: { loggedIn: true, account: 'dev@example.com' },
              codex: { loggedIn: true, account: 'dev@example.com' },
            },
            lastProbes: { antigravity: { ok: true }, codex: { ok: true } },
            quotas: {
              antigravity: {
                engine: 'antigravity',
                status: 'ok',
                plan: 'Google AI Ultra',
                groups: [
                  { id: 'gemini', labelKey: 'quota.group.gemini', label: 'Gemini', windows: [{ id: 'gemini-5h', windowKind: '5h', remainingPercent: 96, usedPercent: 4, resetAt: '2099-01-01T00:00:00Z' }] },
                  { id: 'thirdParty', labelKey: 'quota.group.thirdParty', label: 'Claude / GPT', windows: [{ id: '3p-weekly', windowKind: 'weekly', remainingPercent: 8, usedPercent: 92, resetAt: '2099-01-01T00:00:00Z' }] },
                ],
              },
              codex: {
                engine: 'codex',
                status: 'error',
                plan: '',
                groups: [],
                error: 'network down',
              },
            },
          },
          mounts: [],
          enginesEnabled: { antigravity: { enabled: true }, codex: { enabled: true } },
          busyKey: '',
          quotaLoading: new Set(),
          onRefreshQuota: () => {},
        },
      });
      assert.equal(findAll(tree, (n) => typeof n.props?.['data-host-quota'] === 'string').length, 2);
      assert.equal(findAll(tree, (n) => n.props?.role === 'progressbar').length, 2);
      assert.equal(findAll(tree, (n) => n.props?.className === 'dab-quota-fill' && n.props?.['data-level'] === 'low').length, 1);
      assert.equal(findAll(tree, (n) => n.props?.['data-quota-status'] === 'error').length, 1);
      assert.equal(findAll(tree, (n) => typeof n.props?.['data-quota-refresh'] === 'string').length, 2);

      // Logged-in engine with quota=null still exposes an idle refresh trigger
      const idleTree = renderTree({
        type: HostCard,
        props: {
          host: {
            id: 'ssh-1',
            type: 'ssh',
            name: 'Remote',
            sshTarget: 'user@example',
            platform: 'linux/x64',
            auth: { antigravity: { loggedIn: true }, codex: { loggedIn: false } },
            lastProbes: { antigravity: { ok: true } },
            quotas: { antigravity: null, codex: null },
          },
          mounts: [],
          enginesEnabled: { antigravity: { enabled: true }, codex: { enabled: true } },
          busyKey: '',
          quotaLoading: new Map(),
          onRefreshQuota: () => {},
        },
      });
      assert.equal(findAll(idleTree, (n) => n.props?.['data-quota-status'] === 'idle').length, 1);
      assert.equal(findAll(idleTree, (n) => n.props?.['data-quota-refresh'] === 'ssh-1:antigravity').length, 1);
    } finally {
      Module._load = origLoad;
      delete req.cache[hostsPath];
      if (savedHosts) req.cache[hostsPath] = savedHosts;
    }
  });

  await test('QuotaManager: clearHost epoch invalidation, auth-before-TTL, port & proxy URIError guards', async () => {
    const qmMod = await import('../src/quota-manager.js');
    const { QuotaManager, httpsPostJson } = qmMod;

    // 1) Non-443 port blocked; invalid % in proxy password fails cleanly instead of leaking timer
    await assert.rejects(
      () => httpsPostJson('https://daily-cloudcode-pa.googleapis.com:8443/v1internal:loadCodeAssist', {}),
      /Blocked disallowed quota endpoint/
    );
    await assert.rejects(
      () => httpsPostJson('https://daily-cloudcode-pa.googleapis.com/v1internal:loadCodeAssist', {}, {}, {
        proxyUrl: 'http://user:p%ZZ@127.0.0.1:1',
        timeoutMs: 1200,
      }),
      /Proxy connection failed|timed out/i
    );

    // 2) Slow in-flight fetch invalidated by clearHost cannot resurrect cache or block new force fetch
    let releaseFirst;
    const firstGate = new Promise((r) => { releaseFirst = r; });
    let callCount = 0;
    let authorized = true;
    const qm = new QuotaManager({
      store: { getEngineConfig: () => ({ enabled: true }) },
      authManager: { isAuthorizedForRun: () => authorized },
      codex: {
        readHostRateLimits: async () => {
          callCount += 1;
          const idx = callCount;
          if (idx === 1) await firstGate;
          return {
            rateLimits: {
              planType: idx === 1 ? 'old_plan' : 'new_plan',
              primary: { usedPercent: idx === 1 ? 90 : 10, windowDurationMins: 300, resetsAt: 4102444800 },
            },
          };
        },
      },
      ttlMs: 120_000,
    });
    const localHost = { id: 'local', type: 'local' };
    const pOld = qm.refreshHostEngine(localHost, 'codex', { force: true });
    // Simulate account switch / logout clearing host before pOld finishes
    qm.clearHost('local', 'codex');
    const pNew = qm.refreshHostEngine(localHost, 'codex', { force: true });
    const newSnap = await pNew;
    assert.equal(newSnap.plan, 'new_plan');
    assert.equal(callCount, 2, 'must not coalesce onto cleared pre-switch inFlight promise');
    releaseFirst();
    await pOld;
    assert.equal(qm.getCached('local', 'codex')?.plan, 'new_plan', 'stale pOld must not overwrite cache');

    // 3) Auth check runs before TTL cache hit
    authorized = false;
    const revoked = await qm.refreshHostEngine(localHost, 'codex', { force: false });
    assert.equal(revoked.status, 'unauthenticated');
    assert.equal(qm.getCached('local', 'codex'), null);
    qm.dispose();
  });

  await test('SubagentBridge: sendSubagentMessage arms wakeup on running caller child & distinguishes /btw', async () => {
    const bridgeDir = path.join(tmpRoot, 'send-msg-wakeup-test');
    fs.mkdirSync(bridgeDir, { recursive: true });
    const store = new BridgeStore(bridgeDir);
    let resolveChild;
    const followups = [];
    const parentAgent = {
      id: 'parent-msg-1',
      status: 'idle',
      session: { header: { cwd: bridgeDir } },
      followup: (m) => followups.push(m),
      steer: (m) => followups.push(m),
    };
    const agents = new Map([['parent-msg-1', parentAgent]]);
    const fakeCtx = {
      agents,
      get: (name) => {
        if (name === 'subagents') {
          return {
            startActivation: async () => ({
              childId: 'child-caller-1',
              name: 'worker',
              result: new Promise((r) => { resolveChild = r; }),
              dispose: () => {},
            }),
            sendMessage: async () => 'msg-1',
          };
        }
        return null;
      },
    };
    const bridge = new SubagentBridge({
      ctx: fakeCtx,
      store,
      hostRunner: {},
      authManager: { isAuthorizedForRun: () => true },
      antigravity: {},
      codex: {},
      logger: { info() {}, warn() {}, error() {} },
    });
    const rec = {
      childId: 'child-caller-1',
      parentSessionId: 'parent-msg-1',
      name: 'worker',
      label: 'Codex',
      target: 'codex',
      delivery: 'caller',
      status: 'running',
      stopReason: null,
      output: 'done after follow-up',
      settledPromise: new Promise((r) => {
        resolveChild = () => {
          rec.status = 'completed';
          rec.stopReason = 'completed';
          r(rec);
        };
      }),
    };
    bridge.activations.set('child-caller-1', rec);
    const sendRes = await bridge.sendSubagentMessage('parent-msg-1', { child_id: 'child-caller-1', message: 'check one more file' });
    assert.equal(sendRes.ok, true);
    assert.equal(sendRes.autoNotify, true);
    assert.equal(rec.timeoutWakeupArmed, true);
    resolveChild();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(followups.length, 1);
    assert.equal(followups[0].source.kind, 'subagent-settled');
    assert.equal(followups[0].source.stopReason, 'completed');
    assert.ok(typeof followups[0].source.summary === 'string' && followups[0].source.summary.length > 0);
  });

  console.log(`\nAll ${passed} smoke tests passed!`);
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
