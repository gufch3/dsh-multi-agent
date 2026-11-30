"use strict";

const React = require("react");
const jsx = require("react/jsx-runtime");
const { useState, useMemo } = React;
const { copyToClipboard, splitProxyAndExtraEnv, mergeProxyAndExtraEnv } = require("./api.cjs");
const { classifyOsPlatform, OsIcon, CheckCircleIcon, XCircleIcon } = require("./icons.cjs");

const { HostMountsInline } = require('./mounts-section.cjs');
const { useBridgeI18n } = require('./i18n.cjs');

function SshHostPicker({ sshConfig, defaultProxy, busyKey, onQuickAdd, onManualAdd, onRefreshSsh, onCancel }) {
  const { t } = useBridgeI18n();
  const [query, setQuery] = useState('');
  const [showGit, setShowGit] = useState(false);
  const [proxyUrl, setProxyUrl] = useState(defaultProxy === '[redacted]' ? '' : (defaultProxy || ''));
  const [manualMode, setManualMode] = useState(false);
  const [manualTarget, setManualTarget] = useState('');
  const [manualName, setManualName] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [cliPath, setCliPath] = useState('');
  const [remoteAuthDir, setRemoteAuthDir] = useState('');

  const allHosts = sshConfig?.hosts || [];
  const gitCount = useMemo(() => allHosts.filter((h) => h.isGitHost).length, [allHosts]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allHosts.filter((h) => {
      if (!showGit && h.isGitHost) return false;
      if (!q) return true;
      return (
        h.alias.toLowerCase().includes(q) ||
        (h.hostName || '').toLowerCase().includes(q) ||
        (h.user || '').toLowerCase().includes(q) ||
        (h.endpoint || '').toLowerCase().includes(q)
      );
    });
  }, [allHosts, showGit, query]);

  const buildEnvFromProxy = () => {
    const proxy = proxyUrl.trim();
    return mergeProxyAndExtraEnv(proxy === '[redacted]' ? '' : proxy, '', '');
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const target = manualTarget.trim();
    if (!target) return;
    onManualAdd({
      type: 'ssh',
      name: manualName.trim() || target,
      sshTarget: target,
      cliPaths: { antigravity: cliPath.trim() },
      remoteAuthDir: remoteAuthDir.trim(),
      env: buildEnvFromProxy(),
    });
  };

  return jsx.jsxs('div', {
    className: 'dab-card',
    'data-ssh-picker': 'true',
    style: { borderStyle: 'dashed' },
    children: [
      jsx.jsxs('div', {
        className: 'dab-row',
        children: [
          jsx.jsxs('div', {
            children: [
              jsx.jsx('div', { className: 'dab-host-name', children: t('host.sshConfig') }),
            ],
          }),
          jsx.jsxs('div', {
            className: 'dab-actions',
            children: [
              jsx.jsx('button', {
                type: 'button',
                className: 'dab-btn dab-btn-sm',
                disabled: Boolean(busyKey),
                onClick: onRefreshSsh,
                children: t('host.rescan'),
              }),
              jsx.jsx('button', {
                type: 'button',
                className: 'dab-btn dab-btn-sm',
                disabled: Boolean(busyKey),
                onClick: onCancel,
                children: t('common.close'),
              }),
            ],
          }),
        ],
      }),

      jsx.jsxs('div', {
        className: 'dab-grid',
        children: [
          jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.filter') }),
              jsx.jsx('input', {
                className: 'dab-input',
                value: query,
                onChange: (e) => setQuery(e.target.value),
                placeholder: t('host.filterPlaceholder'),
              }),
            ],
          }),
          jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.remoteProxy') }),
              jsx.jsx('input', {
                className: 'dab-input dab-mono',
                value: proxyUrl,
                onChange: (e) => setProxyUrl(e.target.value),
                placeholder: t('host.proxyPlaceholder'),
              }),
            ],
          }),
        ],
      }),

      !sshConfig?.exists
        ? jsx.jsx('div', {
            className: 'dab-muted',
            children: t('host.missingSshConfig'),
          })
        : filtered.length === 0
          ? jsx.jsx('div', {
              className: 'dab-muted',
              children: t('host.noMatches'),
            })
          : jsx.jsx('div', {
              className: 'dab-picker-list',
              children: filtered.map((h) =>
                jsx.jsxs('div', {
                  className: 'dab-picker-row',
                  'data-ssh-candidate': h.alias,
                  children: [
                    jsx.jsxs('div', {
                      className: 'dab-picker-meta',
                      children: [
                        jsx.jsxs('div', {
                          className: 'dab-row-left',
                          children: [
                            jsx.jsx('span', { style: { fontWeight: 600 }, children: h.alias }),
                            h.proxyJump && jsx.jsx('span', { className: 'dab-badge', children: t('host.jumpHost', { host: h.proxyJump }) }),
                            h.isGitHost && jsx.jsx('span', { className: 'dab-badge', children: 'Git' }),
                          ],
                        }),
                        jsx.jsx('span', {
                          className: 'dab-muted dab-mono',
                          children: h.endpoint || h.alias,
                        }),
                      ],
                    }),
                    h.alreadyAdded
                      ? jsx.jsx('span', { className: 'dab-badge dab-badge-ok', children: t('host.added') })
                      : jsx.jsx('button', {
                          type: 'button',
                          className: 'dab-btn dab-btn-sm dab-btn-primary',
                          disabled: Boolean(busyKey),
                          onClick: () => onQuickAdd({
                            type: 'ssh',
                            name: h.alias,
                            sshTarget: h.alias,
                            cliPaths: { antigravity: '' },
                            remoteAuthDir: '',
                            env: buildEnvFromProxy(),
                          }),
                          children: busyKey === 'add-host:' + h.alias ? t('host.adding') : t('host.add'),
                        }),
                  ],
                }, h.alias)
              ),
            }),

      jsx.jsxs('div', {
        className: 'dab-row',
        children: [
          jsx.jsx('button', {
            type: 'button',
            className: 'dab-link-btn',
            onClick: () => setManualMode((v) => !v),
            children: manualMode ? t('host.hideManual') : t('host.manual'),
          }),
          gitCount > 0 && jsx.jsx('button', {
            type: 'button',
            className: 'dab-link-btn',
            onClick: () => setShowGit((v) => !v),
            children: showGit ? t('host.hideGit') : t('host.showGit', { count: gitCount }),
          }),
        ],
      }),

      manualMode && jsx.jsxs('form', {
        className: 'dab-advanced',
        onSubmit: handleManualSubmit,
        children: [
          jsx.jsxs('div', {
            className: 'dab-grid',
            children: [
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.target') }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    required: true,
                    value: manualTarget,
                    onChange: (e) => setManualTarget(e.target.value),
                    placeholder: t('host.targetPlaceholder'),
                  }),
                ],
              }),
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.optionalName') }),
                  jsx.jsx('input', {
                    className: 'dab-input',
                    value: manualName,
                    onChange: (e) => setManualName(e.target.value),
                    placeholder: t('host.useTargetName'),
                  }),
                ],
              }),
            ],
          }),
          jsx.jsx('button', {
            type: 'button',
            className: 'dab-link-btn',
            onClick: () => setShowAdvanced((v) => !v),
            children: showAdvanced ? '▾ ' + t('settings.advanced') : '▸ ' + t('settings.advanced'),
          }),
          showAdvanced && jsx.jsxs('div', {
            className: 'dab-grid',
            children: [
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.agCli') }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: cliPath,
                    onChange: (e) => setCliPath(e.target.value),
                    placeholder: t('host.autoDetect'),
                  }),
                ],
              }),
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.remoteLoginDir') }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: remoteAuthDir,
                    onChange: (e) => setRemoteAuthDir(e.target.value),
                    placeholder: t('host.useSeparateDir'),
                  }),
                ],
              }),
            ],
          }),
          jsx.jsx('div', {
            className: 'dab-actions',
            children: jsx.jsx('button', {
              type: 'submit',
              className: 'dab-btn dab-btn-primary',
              disabled: Boolean(busyKey) || !manualTarget.trim(),
              children: t('host.addAndProbe'),
            }),
          }),
        ],
      }),
    ],
  });
}

function HostEditorForm({ initialHost, busy, onSave, onCancel }) {
  const { t } = useBridgeI18n();
  const isLocal = initialHost?.type === 'local';
  const initialEnv = useMemo(() => splitProxyAndExtraEnv(initialHost?.env), [initialHost]);
  const [name, setName] = useState(initialHost?.name || '');
  const [sshTarget, setSshTarget] = useState(initialHost?.sshTarget || '');
  const [platform, setPlatform] = useState(() => {
    const k = classifyOsPlatform(initialHost?.platform, 'ssh');
    return k === 'apple' ? 'darwin' : k === 'linux' ? 'linux' : '';
  });
  const [proxyUrl, setProxyUrl] = useState(initialEnv.proxyUrl);
  const [noProxy, setNoProxy] = useState(initialEnv.noProxy);
  const [extraEnvText, setExtraEnvText] = useState(initialEnv.extraEnvText);
  const [cliPath, setCliPath] = useState(initialHost?.cliPaths?.antigravity || '');
  const [codexCliPath, setCodexCliPath] = useState(initialHost?.cliPaths?.codex || '');
  const initAgAuthDir = initialHost?.authDirs?.antigravity || (isLocal ? (initialHost?.authDir || '') : (initialHost?.remoteAuthDir || ''));
  const initCxAuthDir = initialHost?.authDirs?.codex || '';
  const [agAuthDir, setAgAuthDir] = useState(initAgAuthDir);
  const [cxAuthDir, setCxAuthDir] = useState(initCxAuthDir);
  const [migrateDirs, setMigrateDirs] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(cliPath || codexCliPath || agAuthDir || cxAuthDir || initialEnv.extraEnvText)
  );
  const authDirsChanged = agAuthDir.trim() !== initAgAuthDir.trim() || cxAuthDir.trim() !== initCxAuthDir.trim();

  const handleSubmit = (e) => {
    e.preventDefault();
    const env = mergeProxyAndExtraEnv(proxyUrl, noProxy, extraEnvText);
    if (proxyUrl === initialEnv.proxyUrl) {
      for (const key of ['HTTP_PROXY', 'HTTPS_PROXY']) {
        if (Object.hasOwn(initialHost.env || {}, key)) env[key] = initialHost.env[key];
        else delete env[key];
      }
      if (noProxy === initialEnv.noProxy && !initialEnv.noProxy) delete env.NO_PROXY;
    }
    const payload = {
      id: initialHost.id,
      type: isLocal ? 'local' : 'ssh',
      name: name.trim() || (isLocal ? 'Local' : sshTarget.trim()),
      cliPaths: {
        antigravity: cliPath.trim(),
        codex: codexCliPath.trim(),
      },
      authDirs: {
        antigravity: agAuthDir.trim(),
        codex: cxAuthDir.trim(),
      },
      env,
    };
    if (isLocal) {
      payload.authDir = '';
      if (authDirsChanged) {
        payload.migrateStorage = migrateDirs;
      }
    } else {
      payload.sshTarget = sshTarget.trim();
      payload.remoteAuthDir = '';
      payload.platform = platform;
    }
    onSave(payload);
  };

  return jsx.jsxs('form', {
    className: 'dab-card',
    onSubmit: handleSubmit,
    style: { borderStyle: 'dashed' },
    children: [
      jsx.jsx('div', {
        className: 'dab-host-name',
        children: t('host.edit', { host: initialHost.name }),
      }),
      jsx.jsxs('div', {
        className: 'dab-grid',
        children: [
          jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.name') }),
              jsx.jsx('input', {
                className: 'dab-input',
                value: name,
                onChange: (e) => setName(e.target.value),
                placeholder: isLocal ? t('common.local') : t('host.namePlaceholder'),
              }),
            ],
          }),
          !isLocal && jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.target') }),
              jsx.jsx('input', {
                className: 'dab-input dab-mono',
                required: true,
                value: sshTarget,
                onChange: (e) => setSshTarget(e.target.value),
              }),
            ],
          }),
          !isLocal && jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.osIcon') }),
              jsx.jsxs('select', {
                className: 'dab-select',
                value: platform,
                onChange: (e) => setPlatform(e.target.value),
                children: [
                  jsx.jsx('option', { value: '', children: t('host.detect') }),
                  jsx.jsx('option', { value: 'linux', children: 'Linux' }),
                  jsx.jsx('option', { value: 'darwin', children: 'macOS' }),
                ],
              }),
            ],
          }),
          jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.proxy') }),
              jsx.jsx('input', {
                className: 'dab-input dab-mono',
                value: proxyUrl,
                onChange: (e) => setProxyUrl(e.target.value),
                placeholder: t('host.proxyPlaceholder'),
              }),
            ],
          }),
        ],
      }),

      jsx.jsx('button', {
        type: 'button',
        className: 'dab-link-btn',
        onClick: () => setShowAdvanced((v) => !v),
        children: showAdvanced
          ? '▾ ' + t('settings.advanced')
          : '▸ ' + t('settings.advanced'),
      }),

      showAdvanced && jsx.jsxs('div', {
        className: 'dab-advanced',
        children: [
          jsx.jsxs('div', {
            className: 'dab-grid',
            children: [
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.localAgCli') }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: cliPath,
                    onChange: (e) => setCliPath(e.target.value),
                    placeholder: t('host.autoDetect'),
                  }),
                ],
              }),
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.cxCli') }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: codexCliPath,
                    onChange: (e) => setCodexCliPath(e.target.value),
                    placeholder: t('host.autoDetect'),
                  }),
                ],
              }),
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', { className: 'dab-label', children: t('host.noProxy') }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: noProxy,
                    onChange: (e) => setNoProxy(e.target.value),
                    placeholder: 'localhost,127.0.0.1,::1',
                  }),
                ],
              }),
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', {
                    className: 'dab-label',
                    children: t('host.agLoginDir'),
                  }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: agAuthDir,
                    onChange: (e) => setAgAuthDir(e.target.value),
                    placeholder: isLocal
                      ? (initialHost.auth?.antigravity?.authDir || t('host.useLocalRoot'))
                      : (initialHost.remoteAuth?.antigravity?.currentDir || initialHost.auth?.antigravity?.authDir || ''),
                  }),
                ],
              }),
              jsx.jsxs('label', {
                className: 'dab-field',
                children: [
                  jsx.jsx('span', {
                    className: 'dab-label',
                    children: t('host.cxLoginDir'),
                  }),
                  jsx.jsx('input', {
                    className: 'dab-input dab-mono',
                    value: cxAuthDir,
                    onChange: (e) => setCxAuthDir(e.target.value),
                    placeholder: isLocal
                      ? (initialHost.auth?.codex?.authDir || t('host.useLocalRoot'))
                      : (initialHost.remoteAuth?.codex?.currentDir || initialHost.auth?.codex?.authDir || ''),
                  }),
                ],
              }),
            ],
          }),
          isLocal && authDirsChanged && jsx.jsxs('label', {
            className: 'dab-switch',
            style: { fontSize: '12px' },
            children: [
              jsx.jsx('input', {
                type: 'checkbox',
                checked: migrateDirs,
                onChange: (e) => setMigrateDirs(e.target.checked),
              }),
              jsx.jsx('span', { children: t('settings.copyStorage') }),
            ],
          }),
          jsx.jsxs('label', {
            className: 'dab-field',
            children: [
              jsx.jsx('span', { className: 'dab-label', children: t('host.env') }),
              jsx.jsx('textarea', {
                className: 'dab-textarea',
                value: extraEnvText,
                onChange: (e) => setExtraEnvText(e.target.value),
                placeholder: 'CUSTOM_VAR=value',
              }),
            ],
          }),
        ],
      }),

      jsx.jsxs('div', {
        className: 'dab-actions',
        children: [
          jsx.jsx('button', {
            type: 'submit',
            className: 'dab-btn dab-btn-primary',
            disabled: busy,
            children: t('common.save'),
          }),
          jsx.jsx('button', {
            type: 'button',
            className: 'dab-btn',
            disabled: busy,
            onClick: onCancel,
            children: t('common.cancel'),
          }),
        ],
      }),
    ],
  });
}

const { jsx: h, jsxs: hs } = jsx;
const ENGINES = { antigravity: 'Antigravity', codex: 'Codex' };

function hostButton(label, onClick, { tone = '', ...props } = {}) {
  return h('button', {
    type: 'button', className: 'dab-btn dab-btn-sm' + (tone ? ' dab-btn-' + tone : ''),
    children: label, onClick, ...props,
  });
}

function AuthFlow({ flow, id, host, busy, onSubmitLogin, onCancelLogin, onNotify }) {
  const { t } = useBridgeI18n();
  const [code, setCode] = useState('');
  const device = flow.kind === 'device_code';
  const autoCallback = id === 'codex' && (host.type === 'local' || flow.localRelayActive);
  const url = flow.verificationUrl || flow.authUrl;
  const callbackLabel = t(id === 'codex' ? 'auth.callbackUrl' : 'auth.callbackOrCode');
  const copy = async () => {
    try {
      await copyToClipboard(device ? flow.userCode : url);
      onNotify('ok', 'common.copied');
    } catch {
      onNotify('err', 'common.copyFailed');
    }
  };
  return hs('div', {
    className: 'dab-oauth-box',
    [device ? 'data-codex-device-flow' : id === 'codex' ? 'data-codex-oauth-flow' : 'data-oauth-flow']: flow.flowId,
    children: [
      h('div', { className: 'dab-muted', children: t(device ? 'auth.deviceSteps' : 'auth.openAndSignIn') }),
      hs('div', {
        className: 'dab-actions',
        children: [
          device && h('code', { className: 'dab-device-code', 'data-codex-user-code': '1', children: flow.userCode }),
          h('a', {
            className: 'dab-btn dab-btn-sm', href: url, target: '_blank', rel: 'noopener noreferrer',
            children: t('auth.openPage'),
          }),
          hostButton(t(device ? 'auth.copyCode' : 'auth.copyLink'), copy),
          device && h('a', {
            href: 'https://chatgpt.com/#settings/Security', target: '_blank', rel: 'noopener noreferrer',
            className: 'dab-oauth-link', children: t('auth.securitySettings'),
          }),
          device && hostButton(t('common.cancel'), () => onCancelLogin(host.id, id, flow.flowId), { disabled: busy }),
        ],
      }),
      !device && h('div', {
        className: 'dab-muted',
        children: t(autoCallback ? 'auth.autoCallback' : id === 'codex' ? 'auth.pasteCallback' : 'auth.pasteCode'),
      }),
      !device && hs('form', {
        className: 'dab-inline-form',
        onSubmit: (event) => {
          event.preventDefault();
          if (!busy && code.trim()) return onSubmitLogin(host.id, id, flow.flowId, code.trim());
        },
        children: [
          h('input', {
            className: 'dab-input dab-mono', value: code, disabled: busy,
            placeholder: callbackLabel, 'aria-label': callbackLabel, onChange: (e) => setCode(e.target.value),
          }),
          hostButton(t('auth.submit'), undefined, {
            type: 'submit', tone: 'primary', disabled: busy || !code.trim(),
          }),
          hostButton(t('common.cancel'), () => onCancelLogin(host.id, id, flow.flowId), { disabled: busy }),
        ],
      }),
    ],
  });
}

function HostEngine({ id, host, busyKey, onTest, onStartLogin, onSubmitLogin, onCancelLogin, onLogout, onNotify }) {
  const { t } = useBridgeI18n();
  const [showLogin, setShowLogin] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [keyDraft, setKeyDraft] = useState(null);
  const auth = host.auth?.[id] || {};
  const flow = auth.activeFlow;
  const probe = host.lastProbes?.[id] || (id === 'antigravity' ? host.lastProbe : null);
  const busy = Boolean(busyKey);
  const isCodex = id === 'codex';
  const resetLogin = () => {
    setShowLogin(false);
    setKeyDraft(null);
    setConfirmLogout(false);
  };
  const start = async (opts) => {
    if (await onStartLogin(host.id, id, opts)) resetLogin();
  };
  const logout = () => confirmLogout
    ? hs('span', {
        className: 'dab-actions',
        children: [
          hostButton(t('auth.confirmLogout'), async () => {
            if (await onLogout(host.id, id)) resetLogin();
          }, { disabled: busy, tone: 'danger' }),
          hostButton(t('common.cancel'), () => setConfirmLogout(false)),
        ],
      })
    : hostButton(t('auth.logout'), () => {
        setKeyDraft(null);
        setConfirmLogout(true);
      }, { disabled: busy, tone: 'danger' });

  return hs('div', {
    className: 'dab-list-item', 'data-host-engine': host.id + ':' + id,
    children: [
      hs('div', {
        className: 'dab-row',
        children: [
          hs('div', {
            className: 'dab-row-left',
            children: [
              h('strong', { children: ENGINES[id] }),
              probe?.ok && h('span', {
                className: 'dab-probe-ok', role: 'img', 'aria-label': t('host.probeOk'),
                title: [probe.cliPath, probe.cliVersion].filter(Boolean).join(' · ') || t('host.probeOk'),
                children: h(CheckCircleIcon, { size: 14 }),
              }),
              h('span', {
                className: 'dab-muted dab-account-label',
                title: auth.account || undefined,
                children: flow
                  ? t('auth.pending')
                  : (auth.loggedIn
                      ? (auth.account ? t('auth.loggedIn') + ' · ' + auth.account : t('auth.loggedIn'))
                      : t('auth.loggedOut')),
              }),
            ],
          }),
          hs('div', {
            className: 'dab-actions',
            children: [
              hostButton(t(busyKey === 'test:' + host.id + ':' + id ? 'host.probing' : 'host.probe'), () => onTest(host.id, id), { disabled: busy }),
              !flow && (isCodex
                ? hostButton(t(auth.loggedIn ? 'auth.manage' : 'auth.login') + ' ▾', () => {
                    resetLogin();
                    setShowLogin(!showLogin);
                  }, { disabled: busy, tone: auth.loggedIn ? '' : 'primary', 'aria-expanded': showLogin })
                : hostButton(t(auth.loggedIn ? 'auth.relogin' : 'auth.login'), () => start(), {
                    disabled: busy, tone: auth.loggedIn ? '' : 'primary',
                  })),
              !isCodex && auth.loggedIn && !flow && logout(),
            ],
          }),
        ],
      }),
      probe && !probe.ok && (
        probe.passive && probe.reachable !== false && !probe.cliPath
          ? h('div', {
              className: 'dab-muted dab-probe-passive',
              role: 'status',
              title: probe.error || undefined,
              children: t('host.cliNotFound'),
            })
          : hs('div', {
              className: 'dab-probe-error', role: 'status',
              children: [h(XCircleIcon, { size: 14 }), [t('host.probeFailed'), probe.error, probe.cliPath].filter(Boolean).join(' · ')],
            })
      ),
      isCodex && showLogin && !flow && hs('div', {
        className: 'dab-actions',
        children: [
          hostButton(t('auth.browserOauth'), () => start({ method: 'oauth' }), { disabled: busy }),
          hostButton(t('auth.deviceCode'), () => start({ method: 'device' }), { disabled: busy, title: t('auth.deviceSteps') }),
          hostButton('API Key', () => {
            setKeyDraft(keyDraft === null ? '' : null);
            setConfirmLogout(false);
          }, { disabled: busy, 'aria-expanded': keyDraft !== null }),
          auth.loggedIn && logout(),
        ],
      }),
      keyDraft !== null && !flow && hs('form', {
        className: 'dab-inline-form',
        onSubmit: (event) => {
          event.preventDefault();
          if (!busy && keyDraft.trim()) return start({ method: 'apiKey', apiKey: keyDraft.trim() });
        },
        children: [
          h('input', {
            type: 'password', className: 'dab-input dab-mono', value: keyDraft, disabled: busy,
            'aria-label': 'OpenAI API Key', placeholder: 'sk-…', onChange: (e) => setKeyDraft(e.target.value),
          }),
          hostButton(t('auth.login'), undefined, {
            type: 'submit', disabled: busy || !keyDraft.trim(), tone: 'primary',
          }),
        ],
      }),
      flow && h(AuthFlow, { flow, id, host, busy, onSubmitLogin, onCancelLogin, onNotify }, flow.flowId),
    ],
  });
}

function HostCard({
  host, mounts, enginesEnabled, busyKey, onSaveEdit, onDelete, onMigrateRemoteAuth,
  onAddMount, onReattachMount, onRemoveMount, ...engineActions
}) {
  const { t } = useBridgeI18n();
  const [expanded, setExpanded] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ssh = host.type === 'ssh';
  const engines = Object.keys(ENGINES).filter((id) => enginesEnabled?.[id]?.enabled || host.auth?.[id]?.activeFlow);
  const canMigrate = ssh && Object.values(host.remoteAuth || {}).some((engine) => engine?.canMigrate);
  const brokenMount = mounts.some((mount) => !mount.inSidebar || !mount.anchorExists);
  const healthy = ssh && !canMigrate && !brokenMount && engines.length > 0 && engines.every((id) =>
    host.auth?.[id]?.loggedIn && !host.auth[id].activeFlow &&
    (host.lastProbes?.[id] || (id === 'antigravity' ? host.lastProbe : null))?.ok
  );
  const open = !ssh || (expanded ?? !healthy);
  const busy = Boolean(busyKey);
  const name = !ssh && host.name === 'Local' ? t('common.local') : host.name;

  if (editing) {
    return h(HostEditorForm, {
      initialHost: host, busy,
      onSave: async (payload) => {
        if (await onSaveEdit(payload)) setEditing(false);
      },
      onCancel: () => setEditing(false),
    });
  }

  return hs('div', {
    className: 'dab-card dab-list', 'data-host-card': host.id,
    children: [
      hs('div', {
        className: 'dab-list-item dab-row',
        children: [
          hs('div', {
            className: 'dab-row-left', title: ssh ? host.sshTarget : undefined,
            children: [
              h(OsIcon, { platform: host.platform, hostType: host.type, size: 14 }),
              h('strong', { children: name }),
              !open && healthy && engines.map((id) => hs('span', {
                className: 'dab-row-left dab-muted',
                children: [ENGINES[id], h(CheckCircleIcon, { size: 13 })],
              }, id)),
              !open && h('span', { className: 'dab-muted', children: t('mounts.count', { count: mounts.length }) }),
            ],
          }),
          hs('div', {
            className: 'dab-actions',
            children: [
              open && hostButton(t('host.settings'), () => setEditing(true), { disabled: busy }),
              open && ssh && (confirmDelete
                ? hs('span', {
                    className: 'dab-actions',
                    children: [
                      hostButton(t('host.confirmRemove'), () => onDelete(host.id), { disabled: busy, tone: 'danger' }),
                      hostButton(t('common.cancel'), () => setConfirmDelete(false)),
                    ],
                  })
                : hostButton(t('host.remove'), () => setConfirmDelete(true), { disabled: busy, tone: 'danger' })),
              ssh && hostButton(t(open ? 'common.collapse' : 'common.expand') + (open ? ' ▴' : ' ▾'), () => {
                setConfirmDelete(false);
                setExpanded(!open);
              }, { 'aria-expanded': open, disabled: busy }),
            ],
          }),
        ],
      }),
      open && canMigrate && hs('div', {
        className: 'dab-list-item dab-row', 'data-remote-auth-migrate': host.id,
        children: [
          h('span', { className: 'dab-warning', title: t('host.upgradeHint'), children: t('host.legacyStorage') }),
          hostButton(t('host.upgradeStorage'), () => onMigrateRemoteAuth(host.id), { disabled: busy, 'data-host-migrate-remote-auth': host.id }),
        ],
      }),
      open && engines.map((id) => h(HostEngine, { id, host, busyKey, ...engineActions }, id)),
      open && ssh && h(HostMountsInline, {
        host, mounts, busyKey, onAddMount, onRemoveMount,
        onReattachMount: (id) => {
          setExpanded(true);
          return onReattachMount(id);
        },
      }),
    ],
  });
}

module.exports = { SshHostPicker, HostEditorForm, HostCard };
