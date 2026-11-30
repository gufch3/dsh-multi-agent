"use strict";

const React = require("react");
const ReactDOM = require("react-dom");
const jsx = require("react/jsx-runtime");
const { useState, useEffect, useCallback, useMemo, useRef } = React;
const {
  apiCall,
  buildPosixCrumbs,
  basenameOfPath,
  LOCAL_VIRTUAL_ROOT,
  isDirectoryPickerUnavailableError,
} = require("./api.cjs");
const {
  OsIcon,
  FolderOutlineIcon,
  DriveOutlineIcon,
  NativePickerIcon,
  CloseIcon,
  PlusIcon,
} = require("./icons.cjs");
const { SshHostPicker } = require("./hosts-ui.cjs");
const { useRemoteDirListing, RemoteDirList } = require("./remote-browser.cjs");
const { useBridgeI18n, localizedError, translateMessage } = require("./i18n.cjs");

const FOCUSABLE_SELECTOR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Unified Local + Remote SSH directory picker registered into DSH's native
 * `sidebar.workspaces.directoryFlow` / `conversation.hero.workspace.directoryFlow` /
 * `workspace.picker.directoryFlow` slots.
 */
function UnifiedDirectoryFlow(props) {
  const {
    open,
    busy,
    onPicked,
    onCancel,
    listDirectory,
    createDirectory,
    hasNativeDesktopPicker,
    pickNativeDirectory,
  } = props;
  const { t } = useBridgeI18n();
  const [bridgeState, setBridgeState] = useState(null);
  const [activeTab, setActiveTab] = useState('local'); // 'local' | hostId | '__add_ssh__'
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showHidden, setShowHidden] = useState(false);

  // Local directory state
  const [localListing, setLocalListing] = useState(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Remote directory state (shared race-safe SSH browser hook)
  const [remoteTitleDraft, setRemoteTitleDraft] = useState('');

  // Path editing bar
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState('');

  // SSH picker busy key
  const [pickerBusyKey, setPickerBusyKey] = useState('');
  const abortRef = useRef(null);
  const activeTabRef = useRef('local');
  const useBridgeLocalRef = useRef(Boolean(hasNativeDesktopPicker));
  const dialogRef = useRef(null);
  const focusOptions = useRef(null);
  focusOptions.current = { busy, submitting, onCancel };

  const remoteBrowser = useRemoteDirListing({
    onPlatformDetected: (hostId, platform) => {
      setBridgeState((prev) => {
        if (!prev || !Array.isArray(prev.hosts)) return prev;
        let changed = false;
        const hosts = prev.hosts.map((h) => {
          if (h.id === hostId && h.platform !== platform) {
            changed = true;
            return { ...h, platform };
          }
          return h;
        });
        return changed ? { ...prev, hosts } : prev;
      });
    },
    onListingLoaded: () => {
      setEditingPath(false);
    },
  });
  const remoteListing = remoteBrowser.listing;

  const localHost = useMemo(
    () => (bridgeState?.hosts || []).find((h) => h.id === 'local') || null,
    [bridgeState]
  );
  const sshHosts = useMemo(
    () => (bridgeState?.hosts || []).filter((h) => h.type === 'ssh'),
    [bridgeState]
  );
  const activeRemoteHost = useMemo(
    () => sshHosts.find((h) => h.id === activeTab) || null,
    [sshHosts, activeTab]
  );
  const localDefaultProxy = useMemo(() => {
    return [localHost?.env?.HTTPS_PROXY, localHost?.env?.HTTP_PROXY].find((value) => value && value !== '[redacted]') || '';
  }, [localHost]);

  const loadBridgeState = useCallback(async () => {
    try {
      const data = await apiCall('state');
      setBridgeState(data.state);
      return data.state;
    } catch {
      return null;
    }
  }, []);

  const loadLocalDirViaBridge = useCallback(async (targetPath, signal) => {
    const data = await apiCall('hosts/list-dirs', {
      hostId: 'local',
      localPath: targetPath || '',
      showHidden: true,
    }, { signal });
    if (signal?.aborted) return null;
    return data.listing;
  }, []);

  const loadLocalDir = useCallback(async (targetPath) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError('');
    try {
      let res;
      const forceBridge =
        useBridgeLocalRef.current ||
        typeof listDirectory !== 'function' ||
        targetPath === LOCAL_VIRTUAL_ROOT;
      if (forceBridge) {
        res = await loadLocalDirViaBridge(targetPath, ctrl.signal);
      } else {
        try {
          res = await listDirectory(targetPath || undefined, ctrl.signal);
        } catch (err) {
          if (ctrl.signal.aborted || activeTabRef.current !== 'local') return;
          if (isDirectoryPickerUnavailableError(err)) {
            useBridgeLocalRef.current = true;
            res = await loadLocalDirViaBridge(targetPath, ctrl.signal);
          } else {
            throw err;
          }
        }
      }
      if (ctrl.signal.aborted || activeTabRef.current !== 'local' || !res) return;
      setLocalListing(res);
      setEditingPath(false);
    } catch (err) {
      if (ctrl.signal.aborted || activeTabRef.current !== 'local') return;
      setError(err);
    } finally {
      if (!ctrl.signal.aborted && activeTabRef.current === 'local') setLoading(false);
    }
  }, [listDirectory, loadLocalDirViaBridge]);

  const loadRemoteDir = useCallback((hostId, targetPath, hidden) => {
    setError('');
    return remoteBrowser.loadDir(hostId, targetPath, hidden, {
      guardFn: () => activeTabRef.current === hostId,
    });
  }, [remoteBrowser.loadDir]);

  // Reset & load when modal opens
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      remoteBrowser.abort();
      return;
    }
    let cancelled = false;
    let platformRefreshTimer = null;
    useBridgeLocalRef.current = Boolean(hasNativeDesktopPicker);
    setError('');
    remoteBrowser.setError('');
    setEditingPath(false);
    setCreatingFolder(false);
    setNewFolderName('');
    setRemoteTitleDraft('');
    activeTabRef.current = 'local';
    setActiveTab('local');
    void loadBridgeState().then((st) => {
      if (cancelled || !st) return;
      const missingPlatform = (st.hosts || []).some((h) => h.type === 'ssh' && !h.platform);
      if (missingPlatform) {
        platformRefreshTimer = setTimeout(() => {
          if (!cancelled) void loadBridgeState();
        }, 1800);
      }
    });
    loadLocalDir(undefined);
    return () => {
      cancelled = true;
      if (platformRefreshTimer) clearTimeout(platformRefreshTimer);
    };
  }, [open, hasNativeDesktopPicker, loadBridgeState, loadLocalDir, remoteBrowser.abort, remoteBrowser.setError]);

  // Focus trap (Tab / Shift+Tab), focus restoration, and Escape close
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const opener = document.activeElement;
    const visibleControls = (dialog) => Array.from(dialog.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
      if (el.disabled) return false;
      const style = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(el)
        : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
      if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
      return el.offsetParent !== null || style?.position === 'fixed';
    });
    const focusTimer = setTimeout(() => {
      const dialog = dialogRef.current;
      if (dialog) (visibleControls(dialog)[0] || dialog).focus();
    }, 0);

    const onKeyDown = (e) => {
      const current = focusOptions.current;
      if (e.key === 'Escape' && !current.busy && !current.submitting) {
        e.preventDefault?.();
        e.stopPropagation?.();
        current.onCancel?.();
        return;
      }
      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = visibleControls(dialog);
        e.preventDefault?.();
        e.stopPropagation?.();
        if (focusables.length === 0) {
          dialog.focus();
          return;
        }
        const curIdx = focusables.indexOf(document.activeElement);
        let nextIdx;
        if (curIdx < 0) {
          nextIdx = e.shiftKey ? focusables.length - 1 : 0;
        } else {
          nextIdx = (curIdx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
        }
        focusables[nextIdx].focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        try { opener.focus(); } catch {}
      }
    };
  }, [open]);

  const switchTab = (nextTab) => {
    abortRef.current?.abort();
    remoteBrowser.abort();
    activeTabRef.current = nextTab;
    setActiveTab(nextTab);
    setError('');
    remoteBrowser.setError('');
    setEditingPath(false);
    setCreatingFolder(false);
    setRemoteTitleDraft('');
    if (nextTab === 'local') {
      setLoading(false);
      if (!localListing) loadLocalDir(undefined);
    } else if (nextTab !== '__add_ssh__') {
      remoteBrowser.reset();
      loadRemoteDir(nextTab, '~', showHidden);
    } else {
      setLoading(false);
    }
  };

  const handlePathSubmit = (e) => {
    e.preventDefault();
    const target = pathDraft.trim();
    if (!target) return;
    if (activeTab === 'local') {
      loadLocalDir(target);
    } else if (activeRemoteHost) {
      loadRemoteDir(activeRemoteHost.id, target, showHidden);
    }
  };

  const handleCreateLocalFolder = async (e) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name || !localListing?.path || localListing?.isVirtualRoot || localListing.path === LOCAL_VIRTUAL_ROOT) return;
    setSubmitting(true);
    setError('');
    try {
      let createdPath = '';
      if (useBridgeLocalRef.current || typeof createDirectory !== 'function') {
        const data = await apiCall('hosts/mkdir', {
          hostId: 'local',
          parentPath: localListing.path,
          name,
        });
        createdPath = data.createdPath || '';
      } else {
        try {
          createdPath = await createDirectory(localListing.path, name);
        } catch (err) {
          if (isDirectoryPickerUnavailableError(err)) {
            useBridgeLocalRef.current = true;
            const data = await apiCall('hosts/mkdir', {
              hostId: 'local',
              parentPath: localListing.path,
              name,
            });
            createdPath = data.createdPath || '';
          } else {
            throw err;
          }
        }
      }
      setCreatingFolder(false);
      setNewFolderName('');
      await loadLocalDir(createdPath || localListing.path);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePickNativeLocal = async () => {
    if (typeof pickNativeDirectory !== 'function' || busy || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const picked = await pickNativeDirectory();
      if (typeof picked === 'string' && picked.trim()) {
        onPicked?.(picked.trim());
      }
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenLocal = (targetPath) => {
    const p = targetPath || localListing?.path;
    if (!p || p === LOCAL_VIRTUAL_ROOT || busy || submitting) return;
    onPicked?.(p);
  };

  const handleMountAndOpenRemote = async (targetRemotePath, customTitle) => {
    if (!activeRemoteHost || !targetRemotePath || busy || submitting) return;
    if (remoteListing?._hostId && remoteListing._hostId !== activeRemoteHost.id) return;
    setSubmitting(true);
    setError('');
    try {
      const title = String(customTitle !== undefined ? customTitle : remoteTitleDraft).trim()
        || (activeRemoteHost.name + ' · ' + (basenameOfPath(targetRemotePath) || 'root'));
      const data = await apiCall('mounts/add', {
        hostId: activeRemoteHost.id,
        remotePath: targetRemotePath,
        title,
      });
      if (data?.state) setBridgeState(data.state);
      const anchor = data?.mount?.localAnchor;
      if (!anchor) throw localizedError('dirModal.missingAnchor');
      onPicked?.(anchor);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddSshInDialog = async (payload) => {
    const key = 'add-host:' + (payload.sshTarget || 'new');
    setPickerBusyKey(key);
    setError('');
    try {
      const saved = await apiCall('hosts/save', payload);
      if (saved?.state) setBridgeState(saved.state);
      const newHostId = saved?.host?.id;
      if (newHostId) {
        // Switch straight to browsing the newly added host
        remoteBrowser.reset();
        activeTabRef.current = newHostId;
        setActiveTab(newHostId);
        await loadRemoteDir(newHostId, '~', showHidden);
      }
    } catch (err) {
      setError(err);
    } finally {
      setPickerBusyKey('');
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const isLocalTab = activeTab === 'local';
  const isAddSshTab = activeTab === '__add_ssh__';
  const isLoading = isLocalTab ? loading : remoteBrowser.loading;
  const displayError = error || (!isLocalTab && !isAddSshTab ? remoteBrowser.error : '');
  const isLocalVirtualRoot = Boolean(isLocalTab && (localListing?.isVirtualRoot || localListing?.path === LOCAL_VIRTUAL_ROOT));
  const currentPath = isLocalTab ? (localListing?.path || '') : (remoteListing?.currentPath || '');
  const crumbs = isLocalTab
    ? (localListing?.crumbs || [])
    : buildPosixCrumbs(remoteListing?.currentPath || '/');
  const localEntries = (localListing?.entries || []).filter((e) => showHidden || !e.hidden);
  const remoteEntries = remoteListing?.dirs || [];
  const currentBaseName = isLocalVirtualRoot ? '' : basenameOfPath(currentPath);
  const isBusy = Boolean(busy || submitting);
  const derivedLocalParent = !isLocalVirtualRoot
    ? (localListing?.parentPath
        || (crumbs.length >= 2 ? crumbs[crumbs.length - 2].path : '')
        || (/^[A-Za-z]:[\\/]?$/.test(currentPath) ? LOCAL_VIRTUAL_ROOT : ''))
    : '';
  const activeParentPath = isLocalTab ? derivedLocalParent : remoteListing?.parentPath;

  const modal = jsx.jsx('div', {
    className: 'dab-modal-backdrop',
    'data-unified-directory-dialog': 'true',
    onMouseDown: (e) => {
      if (e.target === e.currentTarget && !isBusy) onCancel?.();
    },
    children: jsx.jsxs('div', {
      ref: dialogRef,
      tabIndex: -1,
      className: 'dab-modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'dab-dir-modal-title',
      children: [
        // Modal Header + Host Tabs + Breadcrumbs
        jsx.jsxs('div', {
          className: 'dab-modal-header',
          children: [
            jsx.jsxs('div', {
              className: 'dab-modal-title-row',
              children: [
                jsx.jsx('h3', { id: 'dab-dir-modal-title', className: 'dab-modal-title', children: t('dirModal.title') }),
                jsx.jsx('button', {
                  type: 'button',
                  className: 'dab-modal-close',
                  'aria-label': t('common.close'),
                  disabled: isBusy,
                  onClick: () => onCancel?.(),
                  children: jsx.jsx(CloseIcon, { size: 15 }),
                }),
              ],
            }),

            jsx.jsxs('div', {
              className: 'dab-host-tabs',
              role: 'tablist',
              'aria-label': t('dirModal.title'),
              'data-dialog-host-tabs': 'true',
              onKeyDown: (e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                const tabIds = ['local', ...sshHosts.map((h) => h.id), '__add_ssh__'];
                const idx = tabIds.indexOf(activeTab);
                if (idx < 0 || tabIds.length <= 1) return;
                e.preventDefault();
                const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabIds.length) % tabIds.length;
                switchTab(tabIds[nextIdx]);
              },
              children: [
                jsx.jsxs('button', {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': isLocalTab,
                  className: 'dab-host-tab' + (isLocalTab ? ' dab-host-tab-active' : ''),
                  'data-host-tab': 'local',
                  disabled: isBusy,
                  onClick: () => switchTab('local'),
                  children: [
                    jsx.jsx(OsIcon, {
                      platform: localHost?.platform || localListing?.platform,
                      hostType: 'local',
                      size: 13.5,
                    }),
                    jsx.jsx('span', { children: t('common.local') }),
                  ],
                }),
                sshHosts.map((h) =>
                  jsx.jsxs('button', {
                    type: 'button',
                    role: 'tab',
                    'aria-selected': activeTab === h.id,
                    className: 'dab-host-tab' + (activeTab === h.id ? ' dab-host-tab-active' : ''),
                    'data-host-tab': h.id,
                    disabled: isBusy,
                    onClick: () => switchTab(h.id),
                    children: [
                      jsx.jsx(OsIcon, {
                        platform: h.platform || h.lastProbe?.platform || h.lastProbes?.codex?.platform,
                        hostType: 'ssh',
                        size: 13.5,
                      }),
                      jsx.jsx('span', { children: h.name }),
                    ],
                  }, h.id)
                ),
                jsx.jsxs('button', {
                  type: 'button',
                  role: 'tab',
                  'aria-selected': isAddSshTab,
                  className: 'dab-host-tab' + (isAddSshTab ? ' dab-host-tab-active' : ''),
                  'data-host-tab': '__add_ssh__',
                  disabled: isBusy,
                  onClick: () => switchTab('__add_ssh__'),
                  children: [
                    jsx.jsx(PlusIcon, { size: 12.5 }),
                    jsx.jsx('span', { children: t('dirModal.addSsh') }),
                  ],
                }),
              ],
            }),

            !isAddSshTab && (editingPath
              ? jsx.jsxs('form', {
                  className: 'dab-crumb-bar',
                  onSubmit: handlePathSubmit,
                  children: [
                    jsx.jsx('input', {
                      className: 'dab-input dab-mono',
                      style: { flex: '1 1 auto' },
                      autoFocus: true,
                      value: pathDraft,
                      onChange: (e) => setPathDraft(e.target.value),
                      placeholder: isLocalTab ? t('dirModal.localPathPlaceholder') : t('dirModal.remotePathPlaceholder'),
                    }),
                    jsx.jsx('button', {
                      type: 'submit',
                      className: 'dab-btn dab-btn-sm dab-btn-primary',
                      disabled: isBusy || isLoading,
                      children: t('common.jump'),
                    }),
                    jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      disabled: isBusy,
                      onClick: () => setEditingPath(false),
                      children: t('common.cancel'),
                    }),
                  ],
                })
              : jsx.jsxs('div', {
                  className: 'dab-crumb-bar',
                  children: [
                    jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      disabled: isBusy || isLoading || (!isLocalTab && !activeRemoteHost),
                      onClick: () => isLocalTab
                        ? loadLocalDir(localListing?.home)
                        : (activeRemoteHost && loadRemoteDir(activeRemoteHost.id, '~', showHidden)),
                      children: t('common.home'),
                    }),
                    activeParentPath && activeParentPath !== currentPath && jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      title: t('common.goUp'),
                      'aria-label': t('common.goUp'),
                      disabled: isBusy || isLoading || (!isLocalTab && !activeRemoteHost),
                      onClick: () => isLocalTab
                        ? loadLocalDir(activeParentPath)
                        : (activeRemoteHost && loadRemoteDir(activeRemoteHost.id, activeParentPath, showHidden)),
                      children: '↑',
                    }),
                    jsx.jsx('div', {
                      className: 'dab-crumbs',
                      children: crumbs.map((c, idx) =>
                        jsx.jsxs(React.Fragment, {
                          children: [
                            idx > 0 && crumbs[idx - 1]?.path !== '/' && crumbs[idx - 1]?.name !== '/' && jsx.jsx('span', { className: 'dab-muted', children: '/' }),
                            jsx.jsx('button', {
                              type: 'button',
                              className: 'dab-crumb-btn' + (idx === crumbs.length - 1 ? ' dab-crumb-btn-cur' : ''),
                              disabled: isBusy || isLoading || (!isLocalTab && !activeRemoteHost),
                              title: c.path === LOCAL_VIRTUAL_ROOT ? t('common.thisPc') : c.path,
                              onClick: () => isLocalTab
                                ? loadLocalDir(c.path)
                                : (activeRemoteHost && loadRemoteDir(activeRemoteHost.id, c.path, showHidden)),
                              children: c.path === LOCAL_VIRTUAL_ROOT ? t('common.thisPc') : c.name,
                            }),
                          ],
                        }, c.path)
                      ),
                    }),
                    isLocalTab && hasNativeDesktopPicker && typeof pickNativeDirectory === 'function' && jsx.jsxs('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      title: t('common.systemPickerTitle'),
                      disabled: isBusy,
                      onClick: () => void handlePickNativeLocal(),
                      children: [
                        jsx.jsx(NativePickerIcon, { size: 13 }),
                        jsx.jsx('span', { children: t('common.systemPicker') }),
                      ],
                    }),
                    jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      disabled: isBusy || isLoading,
                      onClick: () => {
                        setPathDraft(isLocalVirtualRoot ? '' : currentPath);
                        setEditingPath(true);
                      },
                      children: t('common.editPath'),
                    }),
                  ],
                })),
          ],
        }),

        // Modal Body
        jsx.jsxs('div', {
          className: 'dab-modal-body',
          children: [
            displayError && jsx.jsx('div', {
              role: 'alert',
              className: 'dab-banner dab-banner-err',
              children: translateMessage(displayError),
            }),

            isAddSshTab
              ? jsx.jsx(SshHostPicker, {
                  sshConfig: bridgeState?.sshConfig,
                  defaultProxy: localDefaultProxy,
                  busyKey: pickerBusyKey,
                  onQuickAdd: handleQuickAddSshInDialog,
                  onManualAdd: handleQuickAddSshInDialog,
                  onRefreshSsh: () => loadBridgeState(),
                  onCancel: () => switchTab('local'),
                })
              : isLoading
                ? jsx.jsx('div', {
                    className: 'dab-muted',
                    children: isLocalTab
                      ? t('dirModal.loadingLocal')
                      : t('dirModal.loadingRemote', { host: activeRemoteHost?.name || '' }),
                  })
                : isLocalTab
                  ? jsx.jsxs(React.Fragment, {
                      children: [
                        creatingFolder && !isLocalVirtualRoot && jsx.jsxs('form', {
                          className: 'dab-row',
                          onSubmit: handleCreateLocalFolder,
                          style: { paddingBottom: '6px' },
                          children: [
                            jsx.jsx('input', {
                              className: 'dab-input',
                              style: { flex: '1 1 auto' },
                              autoFocus: true,
                              value: newFolderName,
                              onChange: (e) => setNewFolderName(e.target.value),
                              placeholder: t('common.newFolderPlaceholder'),
                            }),
                            jsx.jsx('button', {
                              type: 'submit',
                              className: 'dab-btn dab-btn-sm dab-btn-primary',
                              disabled: isBusy || !newFolderName.trim(),
                              children: t('common.create'),
                            }),
                            jsx.jsx('button', {
                              type: 'button',
                              className: 'dab-btn dab-btn-sm',
                              onClick: () => {
                                setCreatingFolder(false);
                                setNewFolderName('');
                              },
                              children: t('common.cancel'),
                            }),
                          ],
                        }),
                        localEntries.length === 0
                          ? jsx.jsx('div', { className: 'dab-muted', children: t('dirModal.emptyLocal') })
                          : localEntries.map((ent) =>
                              jsx.jsxs('div', {
                                className: 'dab-modal-dir-row',
                                children: [
                                  jsx.jsxs('button', {
                                    type: 'button',
                                    className: 'dab-dir-name-btn',
                                    title: ent.path,
                                    onClick: () => loadLocalDir(ent.path),
                                    children: [
                                      ent.isDrive
                                        ? jsx.jsx(DriveOutlineIcon, { size: 15 })
                                        : jsx.jsx(FolderOutlineIcon, { size: 15 }),
                                      jsx.jsx('span', { className: 'dab-dir-name-text', children: ent.name }),
                                    ],
                                  }),
                                  jsx.jsx('button', {
                                    type: 'button',
                                    className: 'dab-btn dab-btn-sm dab-row-open-btn',
                                    disabled: isBusy,
                                    onClick: () => handleOpenLocal(ent.path),
                                    children: t('common.open'),
                                  }),
                                ],
                              }, ent.path)
                            ),
                      ],
                    })
                  : jsx.jsx(RemoteDirList, {
                      dirs: remoteEntries,
                      emptyText: t('dirModal.emptyRemote'),
                      actionLabel: t('dirModal.mountAndOpen'),
                      actionPrimary: true,
                      actionExtraClass: 'dab-row-open-btn',
                      rowClassName: 'dab-modal-dir-row',
                      iconSize: 15,
                      disabled: isBusy || !activeRemoteHost,
                      onNavigate: (d) => activeRemoteHost && loadRemoteDir(activeRemoteHost.id, d.path, showHidden),
                      onAction: (d) => activeRemoteHost && handleMountAndOpenRemote(d.path, activeRemoteHost.name + ' · ' + d.name),
                    }),
          ],
        }),

        // Modal Footer
        !isAddSshTab && jsx.jsxs('div', {
          className: 'dab-modal-footer',
          children: [
            !isLocalTab && activeRemoteHost && jsx.jsxs('div', {
              className: 'dab-row',
              children: [
                jsx.jsx('span', { className: 'dab-label', style: { whiteSpace: 'nowrap' }, children: t('dirModal.workspaceName') }),
                jsx.jsx('input', {
                  className: 'dab-input',
                  style: { flex: '1 1 200px' },
                  value: remoteTitleDraft,
                  onChange: (e) => setRemoteTitleDraft(e.target.value),
                  placeholder: activeRemoteHost.name + ' · ' + (currentBaseName || t('dirModal.root')),
                }),
              ],
            }),
            jsx.jsxs('div', {
              className: 'dab-row',
              children: [
                jsx.jsxs('div', {
                  className: 'dab-actions',
                  children: [
                    jsx.jsxs('label', {
                      className: 'dab-muted',
                      style: { display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer' },
                      children: [
                        jsx.jsx('input', {
                          type: 'checkbox',
                          checked: showHidden,
                          onChange: (e) => {
                            const next = e.target.checked;
                            setShowHidden(next);
                            if (!isLocalTab && activeRemoteHost && currentPath) {
                              loadRemoteDir(activeRemoteHost.id, currentPath, next);
                            }
                          },
                        }),
                        t('common.showHidden'),
                      ],
                    }),
                    isLocalTab && !isLocalVirtualRoot && jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      disabled: isBusy || !currentPath,
                      onClick: () => setCreatingFolder((v) => !v),
                      children: t('common.newFolder'),
                    }),
                  ],
                }),
                jsx.jsxs('div', {
                  className: 'dab-actions',
                  children: [
                    jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm',
                      disabled: isBusy,
                      onClick: () => onCancel?.(),
                      children: t('common.cancel'),
                    }),
                    jsx.jsx('button', {
                      type: 'button',
                      className: 'dab-btn dab-btn-sm dab-btn-primary',
                      disabled: isBusy || isLoading || !currentPath || isLocalVirtualRoot,
                      onClick: () => isLocalTab
                        ? handleOpenLocal(currentPath)
                        : handleMountAndOpenRemote(currentPath),
                      children: submitting
                        ? (isLocalTab ? t('common.opening') : t('dirModal.mounting'))
                        : (isLocalTab
                            ? (t('common.open') + (currentBaseName ? ' "' + currentBaseName + '"' : ''))
                            : (t('dirModal.mountAndOpen') + (currentBaseName ? ' "' + currentBaseName + '"' : ''))),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  });

  return ReactDOM.createPortal(modal, document.body);
}

module.exports = { UnifiedDirectoryFlow };
