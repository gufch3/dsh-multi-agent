"use strict";

const React = require("react");
const jsx = require("react/jsx-runtime");
const { useState } = React;
const { ExternalToolCategoryIcon, ChevronDownTiny } = require("./icons.cjs");
const { useBridgeI18n, isBuiltinDefaultToolLabel, translateLegacyToolTarget } = require("./i18n.cjs");

// =========================================================================
// External Agent Native Monochrome Tool Call Row (conversation.chat.node)
// =========================================================================

const EXT_TOOL_EVENT_TYPE = 'plugin:agent-bridge/tool';
const LEGACY_EXT_TOOL_EVENT_TYPE = 'agent-bridge/tool';
const EXT_TOOL_NODE_KIND = 'ext-tool-call';


function mergeExternalToolState(prev, event) {
  const d = event?.data && typeof event.data === 'object' ? event.data : {};
  const nextStatus = d.status || prev?.status || 'running';
  const terminalPrev = prev && (prev.status === 'completed' || prev.status === 'failed');
  const status = terminalPrev && nextStatus === 'running' ? prev.status : nextStatus;
  return {
    callId: String(d.callId || prev?.callId || ''),
    seq: prev?.seq ?? event?.seq ?? 0,
    engine: d.engine || prev?.engine || 'external',
    hostLabel: d.hostLabel || prev?.hostLabel || '',
    isRemote: d.isRemote !== undefined ? Boolean(d.isRemote) : Boolean(prev?.isRemote),
    name: d.name || prev?.name || 'tool',
    category: d.category || prev?.category || 'tool',
    label: d.label || prev?.label || '',
    target: d.target || prev?.target || '',
    status,
    exitCode: typeof d.exitCode === 'number' ? d.exitCode : (prev?.exitCode ?? null),
    input: d.input || prev?.input || '',
    output: d.output || prev?.output || '',
    error: d.error || prev?.error || '',
  };
}

const TOOL_CATEGORIES = new Set(['command', 'read', 'edit', 'write', 'search', 'glob', 'web', 'mcp', 'subagent']);
const MCP_ACTIONS = {
  dsh_spawn_subagent: 'spawn',
  dsh_wait_subagent: 'wait',
  dsh_send_subagent_message: 'message',
  dsh_list_targets: 'targets',
  dsh_list_subagents: 'children',
  dsh_schedule: 'schedule',
  dsh_job: 'job',
};
const NATIVE_ACTION_CATEGORIES = new Set(Object.values(MCP_ACTIONS));
const TOOL_NAMES = {
  command: /^(run_command|commandexecution|command|bash|pwsh|shell|terminal)$/,
  read: /^(read|read_file|view_file|view_file_outline|view_code_item)$/,
  edit: /^(edit|edit_file|replace_file_content|multi_replace_file_content|file_?change|apply_patch)$/,
  write: /^(write|write_file|write_to_file)$/,
  search: /^(search|grep|grep_search|ripgrep|codebase_search)$/,
  glob: /^(find_by_name|list_dir|glob|ls)$/,
  web: /^(search_web|web_?search|read_url_content|web_?fetch)$/,
  subagent: /^(collabagenttoolcall|invoke_subagent|subagent)$/,
  mcp: /^(mcp[_/].+|mcptoolcall|[a-z0-9_-]+\/[a-z0-9_.-]+)$/,
};

function resolveToolCategory(data) {
  const name = String(data.name || '').toLowerCase().trim();
  const mcp = name.match(/(?:^|[_/.-])(dsh_[a-z_]+)$/)?.[1];
  if (mcp && Object.hasOwn(MCP_ACTIONS, mcp)) return MCP_ACTIONS[mcp];
  if (/^(ask_question|ask_user_question|request_user_input)$/.test(name)) return 'ask';
  if (/^image_?view$/.test(name)) return 'image';
  if (TOOL_CATEGORIES.has(data.category)) return data.category;
  return Object.entries(TOOL_NAMES).find(([, pattern]) => pattern.test(name))?.[0];
}

function ExternalToolNodeView({ node }) {
  const { t } = useBridgeI18n();
  const data = node?.data || {};
  const [open, setOpen] = useState(false);
  const isRunning = data.status === 'running';
  const isError = data.status === 'failed' || (typeof data.exitCode === 'number' && data.exitCode !== 0);
  const category = resolveToolCategory(data);
  const target = NATIVE_ACTION_CATEGORIES.has(category) && typeof data.target === 'string'
    ? translateLegacyToolTarget(data.target)
    : data.target;
  const summaryText = target
    || (isError && data.error ? data.error.replace(/\s+/g, ' ').trim() : '')
    || data.name
    || '';
  const hasDetails = Boolean(data.input || data.output || data.error || data.hostLabel);
  const customLabel = isBuiltinDefaultToolLabel(data.label) ? '' : data.label;
  const labelText = category ? t('tool.cat.' + category) : customLabel || t('tool.defaultLabel');
  const statusText = isRunning
    ? t('tool.statusRunning')
    : (isError ? t('tool.statusFailed') : t('tool.statusCompleted'));
  const cardId = 'dab-tool-card-' + String(data.callId || data.seq || 'item').replace(/[^a-zA-Z0-9_-]/g, '_');

  return jsx.jsxs('div', {
    className: 'dab-ext-tool-root',
    'data-ext-tool-call': data.callId || '',
    'data-ext-tool-status': data.status || 'running',
    children: [
      jsx.jsxs('button', {
        type: 'button',
        className: 'dab-ext-tool-row',
        'data-open': open ? 'true' : undefined,
        'aria-expanded': hasDetails ? open : undefined,
        'aria-controls': hasDetails ? cardId : undefined,
        'aria-label': [labelText, summaryText, statusText].filter(Boolean).join(' · '),
        disabled: !hasDetails,
        onClick: () => {
          if (hasDetails) setOpen((v) => !v);
        },
        children: [
          jsx.jsx('span', {
            className: 'dab-ext-tool-leading',
            'data-running': isRunning ? 'true' : undefined,
            'aria-hidden': 'true',
            children: jsx.jsx(ExternalToolCategoryIcon, { category: data.category || 'tool', size: 14 }),
          }),
          jsx.jsx('span', {
            className: 'dab-ext-tool-title',
            children: labelText,
          }),
          summaryText && jsx.jsx('span', { className: 'dab-ext-tool-dot', 'aria-hidden': 'true', children: '·' }),
          summaryText && jsx.jsx('span', {
            className: 'dab-ext-tool-summary',
            'data-error': isError ? 'true' : undefined,
            title: summaryText,
            children: summaryText,
          }),
          typeof data.exitCode === 'number' && data.exitCode !== 0 && jsx.jsx('span', {
            className: 'dab-ext-tool-exit',
            children: t('tool.exit', { code: data.exitCode }),
          }),
          hasDetails && jsx.jsx(ChevronDownTiny, { size: 13 }),
        ],
      }),
      open && hasDetails && jsx.jsxs('div', {
        id: cardId,
        role: 'region',
        'aria-label': labelText,
        className: 'dab-ext-tool-card',
        children: [
          (data.input || target) && jsx.jsxs('div', {
            className: 'dab-ext-tool-section',
            children: [
              jsx.jsxs('div', {
                className: 'dab-ext-tool-sec-label',
                children: [
                  jsx.jsx('span', { children: category === 'command' ? t('tool.sectionCommand') : t('tool.sectionInput') }),
                  jsx.jsx('span', {
                    className: 'dab-mono',
                    children: [data.hostLabel, data.name].filter(Boolean).join(' · '),
                  }),
                ],
              }),
              jsx.jsx('pre', {
                className: 'dab-ext-tool-pre',
                children: data.input || target,
              }),
            ],
          }),
          data.output && jsx.jsxs('div', {
            className: 'dab-ext-tool-section',
            children: [
              jsx.jsx('div', { className: 'dab-ext-tool-sec-label', children: t('tool.sectionOutput') }),
              jsx.jsx('pre', {
                className: 'dab-ext-tool-pre',
                children: data.output,
              }),
            ],
          }),
          data.error && jsx.jsxs('div', {
            className: 'dab-ext-tool-section',
            children: [
              jsx.jsx('div', { className: 'dab-ext-tool-sec-label', children: t('tool.sectionError') }),
              jsx.jsx('pre', {
                className: 'dab-ext-tool-pre',
                'data-error': 'true',
                children: data.error,
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

module.exports = {
  EXT_TOOL_EVENT_TYPE,
  LEGACY_EXT_TOOL_EVENT_TYPE,
  EXT_TOOL_NODE_KIND,
  mergeExternalToolState,
  ExternalToolNodeView,
};
