'use strict';

const React = require('react');
const jsx = require('react/jsx-runtime');
const { useState, useCallback } = React;
const { createSnapshotStore } = require('@deepseek-ai/dsh-client-store');
const { Button, IconWarningOutlineRegular, Tag, Toast } = require('@deepseek-ai/dsh-client-ui-primitives');
const { apiCall, copyToClipboard } = require('./api.cjs');
const { t, useBridgeI18n, localizedError, translateMessage } = require('./i18n.cjs');

const SUBAGENT_CHAT_KIND = 'subagentchat';
const SUBAGENT_CHAT_PREFIX = 'dsh-resource://subagentchat/session/';

function buildSubagentChatAddress(parentSessionId, childSessionId, mode = 'continuable') {
  const query = new URLSearchParams({
    parent: String(parentSessionId || ''),
    mode: String(mode || 'continuable'),
  });
  return SUBAGENT_CHAT_PREFIX + encodeURIComponent(String(childSessionId || '')) + '?' + query.toString();
}

function insertTextIntoSessionDraft(ctx, sessions, targetSessionId, text) {
  if (!targetSessionId || !text) return false;
  try {
    const actx = sessions?.scope?.(targetSessionId);
    const conversation = ctx?.get?.('conversation');
    if (!actx || !conversation?.input?.for) return false;
    const input = conversation.input.for(actx);
    if (!input || typeof input.setDraft !== 'function') return false;
    const snap = input.state?.getSnapshot?.() || {};
    if (snap.phase === 'adjudicating' || snap.phase === 'submitting') return false;
    const curDraft = typeof snap.draft === 'string' ? snap.draft : '';
    const sep = curDraft.trim() ? '\n\n' : '';
    const payload = curDraft ? (curDraft + sep + text) : text;
    input.setDraft(payload);
    return true;
  } catch {
    return false;
  }
}

function stripBtwPrefixTitle(rawTitle) {
  const clean = String(rawTitle || '').replace(/^\[BTW[^\]]*\]\s*/i, '').trim();
  return clean || t('btw.promotedTitle');
}

// The bridge opens the tab. DSH owns the child's identity and lifecycle.
function createBtwNodeClient({ onOpenSubagentRequest } = {}) {
  let eventSource = null;
  let reconnectTimer = null;
  let disposed = false;

  const connectEvents = () => {
    if (disposed || typeof EventSource === 'undefined') return;
    if (eventSource) return;
    try {
      const es = new EventSource('api/agent-bridge/events');
      eventSource = es;
      es.onmessage = (ev) => {
        if (!ev?.data) return;
        let payload;
        try {
          payload = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (payload?.type === 'open-subagent' && payload.childId) {
          try {
            onOpenSubagentRequest?.({
              parentSessionId: String(payload.parentSessionId || payload.sessionId || ''),
              childId: String(payload.childId),
              label: String(payload.label || ''),
              target: String(payload.target || ''),
              mode: String(payload.mode || 'continuable'),
            });
          } catch {}
        }
      };
      es.onerror = () => {
        try { es.close(); } catch {}
        if (eventSource === es) eventSource = null;
        if (!disposed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectEvents();
          }, 3000);
        }
      };
    } catch {}
  };

  connectEvents();

  return {
    async extractBtwNode(childId, { mode = 'latest', note = '' } = {}) {
      return apiCall('btw-node/extract', { childId, mode, note });
    },
    async sendBackBtwNode(childId, { parentSessionId = '', mode = 'latest', note = '' } = {}) {
      return apiCall('btw-node/send-back', { childId, parentSessionId, mode, note });
    },
    dispose() {
      disposed = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (eventSource) {
        try { eventSource.close(); } catch {}
        eventSource = null;
      }
    },
  };
}

function createBtwToastStore() {
  const state = createSnapshotStore(null);
  let nextId = 0;
  return {
    state,
    show(kind, message) {
      state.set({ id: ++nextId, kind, message });
    },
    dismiss(id) {
      if (id === undefined || state.getSnapshot()?.id === id) state.set(null);
    },
    clear() {
      state.set(null);
    },
  };
}

// Mounted in `shell.overlay` so notices outlive closing or switching away from
// a `[BTW]` side tab (for example right after promoting it to a standalone session).
function BtwToastOverlay({ useBtwToast, dismissToast }) {
  useBridgeI18n();
  const toast = useBtwToast((value) => value);
  if (!toast) return null;
  return jsx.jsx(Toast, {
    text: translateMessage(toast.message),
    tone: toast.kind === 'ok' ? 'success' : undefined,
    icon: toast.kind === 'err' ? jsx.jsx(IconWarningOutlineRegular, {}) : undefined,
    holdMs: toast.kind === 'err' ? 5000 : undefined,
    onDone: () => dismissToast?.(toast.id),
  }, toast.id);
}

/**
 * Lightweight native dock rendered right above the composer ONLY inside `[BTW]`
 * native DSH child conversations (`subagentchat` tabs or focused BTW subagents).
 */
function BtwNodeActionDock({ session, useProjection, ctx, sessions, btwClient, showToast: notifyToast, clearToast }) {
  const { t } = useBridgeI18n();
  const { sessionId, running: isRunning } = session;
  const parentSessionId = session.subagent?.address.parentSessionId;
  // The creation label survives a rename. A user-editable title cannot turn
  // an ordinary subagent into a side conversation.
  const label = useProjection('subagent')?.label;
  const title = useProjection('title');
  const isBtwNode = parentSessionId && /^\[BTW\b/i.test(label || '');
  const [busyAction, setBusyAction] = useState('');
  const showToast = useCallback((kind, message) => {
    notifyToast?.(kind, message);
  }, [notifyToast]);

  const handleFillParent = useCallback(async () => {
    if (!sessionId || busyAction) return;
    setBusyAction('fill');
    clearToast?.();
    try {
      const res = await btwClient.extractBtwNode(sessionId, { mode: 'latest' });
      const targetParent = parentSessionId || res?.parentSessionId || '';
      const text = String(res?.text || '').trim();
      if (!text) throw localizedError('btw.emptyAnswer');
      const inserted = targetParent ? insertTextIntoSessionDraft(ctx, sessions, targetParent, text) : false;
      if (inserted) {
        showToast('ok', { key: 'btw.inserted' });
      } else {
        await copyToClipboard(text);
        showToast('ok', { key: 'btw.copiedAnswer' });
      }
    } catch (err) {
      showToast('err', err);
    } finally {
      setBusyAction('');
    }
  }, [sessionId, busyAction, btwClient, parentSessionId, ctx, sessions, showToast, clearToast]);

  const handleSendBack = useCallback(async () => {
    if (!sessionId || busyAction) return;
    setBusyAction('send');
    clearToast?.();
    try {
      await btwClient.sendBackBtwNode(sessionId, {
        parentSessionId,
        mode: 'latest',
      });
      showToast('ok', { key: 'btw.sentBack' });
    } catch (err) {
      showToast('err', err);
    } finally {
      setBusyAction('');
    }
  }, [sessionId, busyAction, btwClient, parentSessionId, showToast, clearToast]);

  const handlePromote = useCallback(async () => {
    if (!sessionId || busyAction || isRunning) return;
    if (typeof sessions?.fork !== 'function') {
      showToast('err', { key: 'btw.forkUnavailable' });
      return;
    }
    setBusyAction('promote');
    clearToast?.();
    try {
      const newId = await sessions.fork({ sessionId, increaseTitle: true });
      const cleanTitle = stripBtwPrefixTitle(title || label);
      try {
        await apiCall('btw-node/promote-link', {
          newSessionId: newId,
          sourceSessionId: sessionId,
          title: cleanTitle,
        });
      } catch {}
      try {
        const binding = sessions.binding?.(newId);
        if (binding?.session?.rename && cleanTitle) {
          await binding.session.rename(cleanTitle);
        }
      } catch {}
      const wsNav = ctx?.get?.('uiWorkspace');
      if (typeof wsNav?.openSession === 'function') {
        wsNav.openSession(newId);
      }
      showToast('ok', { key: 'btw.promoted' });
    } catch (err) {
      showToast('err', err);
    } finally {
      setBusyAction('');
    }
  }, [sessionId, busyAction, isRunning, sessions, title, label, ctx, showToast, clearToast]);

  if (!isBtwNode) return null;

  return jsx.jsx('div', {
    className: 'dab-btw-dock',
    'data-dab-btw-dock': '1',
    'data-btw-child-id': sessionId,
    children: jsx.jsxs('div', {
      className: 'dab-btw-dock-panel',
      children: [
        jsx.jsxs('div', {
          className: 'dab-btw-dock-left',
          children: [
            jsx.jsx(Tag, { tone: 'neutral', children: t('btw.branchBadge') }),
          ],
        }),
        jsx.jsxs('div', {
          className: 'dab-btw-dock-actions',
          children: [
            jsx.jsx(Button, {
              size: 'sm',
              variant: 'primary',
              'data-dab-btw-fill': '1',
              disabled: Boolean(busyAction) || isRunning,
              title: t('btw.insertToMainTitle'),
              onClick: () => void handleFillParent(),
              children: busyAction === 'fill' ? t('btw.working') : t('btw.insertToMain'),
            }),
            jsx.jsx(Button, {
              size: 'sm',
              variant: 'outline',
              'data-dab-btw-sendback': '1',
              disabled: Boolean(busyAction) || isRunning,
              title: t('btw.sendToMainTitle'),
              onClick: () => void handleSendBack(),
              children: busyAction === 'send' ? t('btw.working') : t('btw.sendToMain'),
            }),
            jsx.jsx(Button, {
              size: 'sm',
              variant: 'outline',
              'data-dab-btw-promote': '1',
              disabled: Boolean(busyAction) || isRunning,
              title: t('btw.promoteTitle'),
              onClick: () => void handlePromote(),
              children: busyAction === 'promote' ? t('btw.working') : t('btw.promote'),
            }),
          ],
        }),
      ],
    }),
  });
}

module.exports = {
  SUBAGENT_CHAT_KIND,
  SUBAGENT_CHAT_PREFIX,
  buildSubagentChatAddress,
  insertTextIntoSessionDraft,
  stripBtwPrefixTitle,
  createBtwNodeClient,
  createBtwToastStore,
  BtwToastOverlay,
  BtwNodeActionDock,
};
