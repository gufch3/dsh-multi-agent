// GENERATED FILE — DO NOT EDIT DIRECTLY.
// Source modules: src/client/modules/*.cjs
// Rebuild with:   node scripts/build-client.mjs

window.__ModuleLoader__.load({
  id: 'dsh-multi-agent',
  factory: (hostRequire) => {
    const __modules = Object.create(null);
    const __cache = Object.create(null);

    function __resolveLocalId(id) {
      if (typeof id !== 'string' || !id.startsWith('./')) return null;
      if (__modules[id]) return id;
      if (!id.endsWith('.cjs') && __modules[id + '.cjs']) return id + '.cjs';
      return null;
    }

    function __localRequire(id) {
      const localId = __resolveLocalId(id);
      if (!localId) return hostRequire(id);
      if (__cache[localId]) return __cache[localId].exports;
      const mod = { exports: {} };
      __cache[localId] = mod;
      __modules[localId](__localRequire, mod, mod.exports);
      return mod.exports;
    }

    // --- module: ./styles.cjs ---
    __modules["./styles.cjs"] = function (require, module, exports) {
      "use strict";

      const STYLE_ID = 'dsh-agent-bridge/settings.css';
      const CSS = `
        .dab-root {
          display: flex;
          flex-direction: column;
          gap: 20px;
          padding: 4px 2px 28px;
          color: var(--dsw-alias-label-primary, #1f2937);
          font-size: 13px;
          line-height: 1.5;
        }
        .dab-main-view {
          box-sizing: border-box;
          width: 100%;
          height: 100%;
          min-height: 0;
          overflow-y: auto;
          padding: 24px 28px 40px;
          background: var(--dsw-alias-bg-layer-1, transparent);
          color: var(--dsw-alias-label-primary, #1f2937);
        }
        .dab-main-view-inner {
          max-width: 960px;
          margin: 0 auto;
        }
        .dab-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
          padding-bottom: 12px;
          border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.2));
        }
        .dab-title {
          margin: 0;
          font-size: 17px;
          font-weight: 600;
          color: var(--dsw-alias-label-primary, inherit);
        }
        .dab-mono {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11.5px;
          word-break: break-all;
        }
        .dab-banner {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: var(--dsw-radius-md, 8px);
          font-size: 12.5px;
          border: 1px solid transparent;
        }
        .dab-banner-ok {
          background: rgba(16, 185, 129, 0.12);
          border-color: rgba(16, 185, 129, 0.35);
          color: var(--dsw-alias-state-success-primary, #047857);
        }
        .dab-banner-err {
          background: rgba(239, 68, 68, 0.12);
          border-color: rgba(239, 68, 68, 0.35);
          color: var(--dsw-alias-state-error-primary, #b91c1c);
        }
        .dab-banner-warn {
          background: rgba(245, 158, 11, 0.12);
          border-color: rgba(245, 158, 11, 0.42);
          color: var(--dsw-alias-state-warning-primary, #b45309);
        }
        .dab-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
          flex-wrap: wrap;
          justify-content: flex-end;
        }
        .dab-restart-confirm {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
          padding: 10px 12px;
          border-radius: var(--dsw-radius-md, 8px);
          border: 1px solid rgba(245, 158, 11, 0.45);
          background: rgba(245, 158, 11, 0.1);
          font-size: 12.5px;
        }
        .dab-restart-confirm[data-active-warn="true"] {
          border-color: rgba(239, 68, 68, 0.45);
          background: rgba(239, 68, 68, 0.09);
        }
        .dab-section {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .dab-section-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }
        .dab-section-title {
          margin: 0;
          font-size: 14px;
          font-weight: 600;
        }
        .dab-card {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 13px 14px;
          border-radius: var(--dsw-radius-md, 10px);
          background: var(--dsw-alias-bg-module-platform, rgba(127, 127, 127, 0.04));
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.18));
        }
        .dab-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }
        .dab-row-left {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          min-width: 0;
        }
        .dab-host-name {
          font-size: 14px;
          font-weight: 600;
        }
        .dab-badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 500;
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.25));
          color: var(--dsw-alias-label-secondary, #4b5563);
          background: transparent;
        }
        .dab-badge-ok {
          color: var(--dsw-alias-state-success-primary, #047857);
          border-color: rgba(16, 185, 129, 0.4);
          background: rgba(16, 185, 129, 0.1);
        }
        .dab-badge-warn {
          color: var(--dsw-alias-state-warning-primary, #d97706);
          border-color: rgba(245, 158, 11, 0.45);
          background: rgba(245, 158, 11, 0.12);
        }
        .dab-badge-err {
          color: var(--dsw-alias-state-error-primary, #b91c1c);
          border-color: rgba(239, 68, 68, 0.4);
          background: rgba(239, 68, 68, 0.1);
        }
        .dab-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 10px;
        }
        .dab-field {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .dab-label {
          font-size: 12px;
          font-weight: 500;
          color: var(--dsw-alias-label-secondary, #4b5563);
        }
        .dab-input, .dab-select, .dab-textarea {
          box-sizing: border-box;
          width: 100%;
          padding: 7px 10px;
          border-radius: var(--dsw-radius-sm, 6px);
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.3));
          background: var(--dsw-alias-bg-layer-2, transparent);
          color: var(--dsw-alias-label-primary, inherit);
          color-scheme: inherit;
          font-size: 12.5px;
          outline: none;
        }
        .dab-input:focus, .dab-select:focus, .dab-textarea:focus {
          border-color: var(--dsw-alias-brand-primary, #2563eb);
        }
        .dab-select option {
          background: var(--dsw-alias-bg-layer-2, #ffffff);
          color: var(--dsw-alias-label-primary, #1f2937);
        }
        .dab-textarea {
          min-height: 62px;
          resize: vertical;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 12px;
        }
        .dab-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .dab-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 6px 12px;
          border-radius: var(--dsw-radius-sm, 6px);
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.3));
          background: transparent;
          color: var(--dsw-alias-label-primary, inherit);
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          transition: background 0.12s ease;
        }
        .dab-btn-sm {
          padding: 4px 9px;
          font-size: 12px;
        }
        .dab-btn:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
        }
        .dab-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .dab-btn-primary {
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #2563eb));
          border-color: transparent;
          color: var(--dsw-alias-label-primary-foreground, #ffffff);
        }
        .dab-btn-primary:hover:not(:disabled) {
          opacity: 0.92;
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #2563eb));
        }
        .dab-btn-danger {
          color: var(--dsw-alias-state-error-primary, #dc2626);
          border-color: rgba(239, 68, 68, 0.35);
        }
        .dab-btn-danger:hover:not(:disabled) {
          background: rgba(239, 68, 68, 0.1);
        }
        .dab-link-btn {
          background: none;
          border: none;
          padding: 0;
          color: var(--dsw-alias-brand-primary, #2563eb);
          font-size: 12px;
          cursor: pointer;
          text-align: left;
        }
        .dab-link-btn:hover {
          text-decoration: underline;
        }
        .dab-oauth-box {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .dab-oauth-link {
          color: var(--dsw-alias-brand-primary, #2563eb);
          text-decoration: underline;
          font-size: 12px;
          word-break: break-all;
        }
        .dab-picker-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
          max-height: 250px;
          overflow-y: auto;
          padding: 2px 0;
        }
        .dab-picker-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 8px 10px;
          border-radius: var(--dsw-radius-sm, 8px);
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.2));
          background: var(--dsw-alias-bg-layer-2, transparent);
        }
        .dab-picker-row:hover {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.08));
        }
        .dab-picker-meta {
          display: flex;
          flex-direction: column;
          min-width: 0;
          flex: 1 1 auto;
        }
        .dab-dir-browser {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 10px 12px;
          border-radius: var(--dsw-radius-md, 8px);
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.24));
          background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.04));
        }
        .dab-dir-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
          max-height: 220px;
          overflow-y: auto;
        }
        .dab-dir-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 5px 8px;
          border-radius: var(--dsw-radius-sm, 6px);
        }
        .dab-dir-item:hover {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.1));
        }
        .dab-dir-name-btn {
          flex: 1 1 auto;
          min-width: 0;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          text-align: left;
          background: none;
          border: none;
          padding: 2px 0;
          color: var(--dsw-alias-label-primary, inherit);
          font-size: 12.5px;
          cursor: pointer;
        }
        .dab-dir-icon {
          flex: none;
          color: var(--dsw-alias-label-secondary, #6b7280);
        }
        .dab-dir-name-text {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .dab-host-icon {
          flex: none;
          opacity: 0.9;
        }
        .dab-switch {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          user-select: none;
          font-size: 13px;
          font-weight: 500;
        }
        .dab-muted {
          font-size: 12px;
          color: var(--dsw-alias-label-tertiary, #9ca3af);
        }
        .dab-advanced {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding-top: 8px;
          border-top: 1px dashed var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.22));
        }
        .dab-modal-backdrop {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.42));
          backdrop-filter: var(--dsw-mask-blur, blur(2px));
        }
        .dab-modal {
          box-sizing: border-box;
          width: min(680px, 100%);
          max-height: min(580px, calc(100dvh - 32px));
          display: flex;
          flex-direction: column;
          border-radius: var(--dsw-radius-panel, 14px);
          background: var(--dsw-alias-bg-layer-2, #ffffff);
          color: var(--dsw-alias-label-primary, #1f2937);
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.22));
          box-shadow: var(--dsw-elevation-prominent, 0 18px 48px rgba(0, 0, 0, 0.22));
          overflow: hidden;
          font-size: 13px;
        }
        .dab-modal-header {
          display: flex;
          flex-direction: column;
          gap: 10px;
          padding: 16px 20px 12px;
          border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.16));
        }
        .dab-modal-title-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .dab-modal-title {
          margin: 0;
          font-size: 16px;
          font-weight: 600;
        }
        .dab-modal-close {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          background: none;
          border: none;
          color: var(--dsw-alias-label-secondary, #6b7280);
          cursor: pointer;
          padding: 0;
          border-radius: var(--dsw-radius-sm, 6px);
          line-height: 1;
        }
        .dab-modal-close:hover {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
          color: var(--dsw-alias-label-primary, inherit);
        }
        .dab-host-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }
        .dab-host-tab {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 12px;
          border-radius: 999px;
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.26));
          background: transparent;
          color: var(--dsw-alias-label-secondary, #4b5563);
          font-size: 12.5px;
          font-weight: 500;
          line-height: 1.3;
          cursor: pointer;
          transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
        }
        .dab-host-tab:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.1));
          color: var(--dsw-alias-label-primary, inherit);
        }
        .dab-host-tab-active {
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #2563eb));
          border-color: transparent;
          color: var(--dsw-alias-label-primary-foreground, #ffffff);
        }
        .dab-host-tab-active:hover:not(:disabled) {
          opacity: 0.92;
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #2563eb));
          color: var(--dsw-alias-label-primary-foreground, #ffffff);
        }
        .dab-crumb-bar {
          display: flex;
          align-items: center;
          gap: 6px;
          min-height: 30px;
        }
        .dab-crumbs {
          display: flex;
          align-items: center;
          gap: 3px;
          flex: 1 1 auto;
          min-width: 0;
          overflow-x: auto;
          scrollbar-width: none;
        }
        .dab-crumb-btn {
          background: none;
          border: none;
          padding: 2px 5px;
          border-radius: 4px;
          color: var(--dsw-alias-label-secondary, #4b5563);
          font-size: 12.5px;
          cursor: pointer;
          white-space: nowrap;
          max-width: 180px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .dab-crumb-btn:hover {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.1));
          color: var(--dsw-alias-label-primary, inherit);
        }
        .dab-crumb-btn-cur {
          color: var(--dsw-alias-label-primary, inherit);
          font-weight: 600;
        }
        .dab-modal-body {
          flex: 1 1 auto;
          min-height: 220px;
          overflow-y: auto;
          padding: 12px 20px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .dab-modal-dir-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 6px 8px;
          border-radius: var(--dsw-radius-sm, 7px);
        }
        .dab-modal-dir-row:hover {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.1));
        }
        .dab-modal-dir-row .dab-row-open-btn {
          opacity: 0;
          transition: opacity 0.1s ease;
        }
        .dab-modal-dir-row:hover .dab-row-open-btn,
        .dab-modal-dir-row:focus-within .dab-row-open-btn {
          opacity: 1;
        }
        .dab-modal-footer {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 12px 20px 14px;
          border-top: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.16));
        }

        .dab-device-code {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 18px;
          font-weight: 700;
          letter-spacing: 2px;
          color: var(--dsw-alias-label-primary, inherit);
          user-select: all;
        }
        .dab-model-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .dab-model-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.32));
          background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.08));
          color: var(--dsw-alias-label-primary, inherit);
          font: inherit;
          font-size: 11.5px;
          line-height: 1.4;
          cursor: pointer;
          transition: opacity 0.12s ease, background 0.12s ease, border-color 0.12s ease;
        }
        .dab-model-chip:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.16));
        }
        .dab-model-chip-off {
          opacity: 0.52;
          background: transparent;
          border-style: dashed;
          color: var(--dsw-alias-label-secondary, #6b7280);
          text-decoration: line-through;
        }
        .dab-model-chip:disabled {
          cursor: not-allowed;
          opacity: 0.45;
        }
        .dab-btw-dock {
          box-sizing: border-box;
          width: calc(100% - var(--dsh-composer-side-clearance, 16px) * 2 - var(--dsh-composer-dock-inset, 8px) * 2);
          max-width: calc(var(--dsh-composer-card-max-width, 768px) - var(--dsh-composer-dock-inset, 8px) * 2);
          margin: 0 auto calc(0px - var(--dsh-composer-stack-gap, 8px) - 2px);
          padding: 0 var(--dsh-composer-dock-inset, 8px);
          flex: none;
        }
        .dab-btw-dock-panel {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          padding: 6px 10px 8px;
          border-radius: 12px 12px 0 0;
          background: var(--dsw-specific-tip, rgba(127, 127, 127, 0.06));
          border: 1px solid var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.2));
          border-bottom: none;
          font-size: 12px;
          color: var(--dsw-alias-label-secondary, #6b7280);
        }
        .dab-btw-dock-left {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .dab-btw-dock-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 1px 7px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 500;
          color: var(--dsw-alias-brand-primary, #2563eb);
          background: rgba(37, 99, 235, 0.1);
          border: 1px solid rgba(37, 99, 235, 0.22);
          white-space: nowrap;
        }
        .dab-btw-dock-msg {
          font-size: 11.5px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 200px;
        }
        .dab-btw-dock-msg-ok {
          color: var(--dsw-alias-state-success-primary, #047857);
        }
        .dab-btw-dock-msg-err {
          color: var(--dsw-alias-state-error-primary, #b91c1c);
        }
        .dab-btw-dock-actions {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-wrap: wrap;
        }
        .dab-btw-dock-btn {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 7px;
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.24));
          background: var(--dsw-alias-bg-layer-1, transparent);
          color: var(--dsw-alias-label-primary, inherit);
          font-size: 11.5px;
          font-weight: 500;
          line-height: 1.4;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.12s ease, border-color 0.12s ease, opacity 0.12s ease;
        }
        .dab-btw-dock-btn:hover:not(:disabled) {
          background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
        }
        .dab-btw-dock-btn:disabled {
          opacity: 0.48;
          cursor: not-allowed;
        }
        .dab-btw-dock-btn-primary {
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #2563eb));
          border-color: transparent;
          color: var(--dsw-alias-label-primary-foreground, #ffffff);
        }
        .dab-btw-dock-btn-primary:hover:not(:disabled) {
          opacity: 0.92;
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #2563eb));
        }

        /* --- External Agent Native Monochrome Tool Call Rows (DSH Process-Row Parity) --- */
        @keyframes dab-tool-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.35; }
        }
        .dab-ext-tool-root {
          min-width: 0;
          width: 100%;
        }
        .dab-ext-tool-row {
          display: flex;
          align-items: center;
          gap: 6px;
          width: 100%;
          min-width: 0;
          padding: 0;
          border: 0;
          background: none;
          color: var(--dsw-alias-label-tertiary, #6b7280);
          font: inherit;
          font-size: var(--dsh-content-font-size, 14px);
          line-height: calc(24px + var(--dsh-content-font-delta, 0px));
          text-align: left;
          cursor: pointer;
          transition: color 100ms ease;
        }
        .dab-ext-tool-row:disabled {
          cursor: default;
        }
        @media (hover: hover) {
          .dab-ext-tool-row:hover:not(:disabled) {
            color: var(--dsw-alias-label-secondary, #4b5563);
          }
        }
        .dab-ext-tool-leading {
          position: relative;
          flex: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: calc(16px + var(--dsh-content-font-delta, 0px));
          height: calc(16px + var(--dsh-content-font-delta, 0px));
          color: inherit;
        }
        .dab-ext-tool-leading[data-running="true"] {
          animation: dab-tool-pulse 1.3s ease-in-out infinite;
        }
        .dab-ext-tool-title {
          flex: none;
          color: inherit;
          white-space: nowrap;
        }
        .dab-ext-tool-dot {
          flex: none;
          opacity: 0.65;
        }
        .dab-ext-tool-summary {
          flex: 1 1 auto;
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          color: inherit;
        }
        .dab-ext-tool-summary[data-error="true"] {
          color: var(--dsw-alias-state-error-primary, #dc2626);
        }
        .dab-ext-tool-exit {
          flex: none;
          font-size: 11px;
          line-height: 1.4;
          padding: 0 5px;
          border-radius: 4px;
          background: rgba(239, 68, 68, 0.1);
          color: var(--dsw-alias-state-error-primary, #dc2626);
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        }
        .dab-ext-tool-chevron {
          flex: none;
          opacity: 0;
          transition: opacity 100ms ease, transform 120ms ease;
        }
        .dab-ext-tool-row:hover .dab-ext-tool-chevron,
        .dab-ext-tool-row[data-open="true"] .dab-ext-tool-chevron {
          opacity: 0.78;
        }
        .dab-ext-tool-row[data-open="true"] .dab-ext-tool-chevron {
          transform: rotate(180deg);
        }
        .dab-ext-tool-card {
          margin: 5px 0 8px 22px;
          border-radius: var(--dsw-radius-md, 8px);
          border: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.2));
          background: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.04));
          overflow: hidden;
          font-size: 12px;
        }
        .dab-ext-tool-section {
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .dab-ext-tool-section + .dab-ext-tool-section {
          border-top: 1px solid var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.14));
        }
        .dab-ext-tool-sec-label {
          font-size: 11px;
          font-weight: 500;
          color: var(--dsw-alias-label-tertiary, #9ca3af);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }
        .dab-ext-tool-pre {
          margin: 0;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 12px;
          line-height: 1.5;
          white-space: pre-wrap;
          word-break: break-word;
          max-height: 260px;
          overflow-y: auto;
          color: var(--dsw-alias-label-primary, inherit);
        }
        .dab-ext-tool-pre[data-error="true"] {
          color: var(--dsw-alias-state-error-primary, #dc2626);
        }
        .dab-mount-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .dab-settings-modal .dab-header {
          justify-content: flex-end;
          padding-bottom: 0;
          border: 0;
        }
        .dab-settings-page .dab-header {
          align-items: center;
        }
        .dab-card.dab-list {
          padding: 0;
          gap: 0;
        }
        .dab-list-item {
          padding: 8px 12px;
        }
        .dab-list-item + .dab-list-item,
        .dab-mount-row + .dab-mount-row {
          border-top: 1px solid var(--dsw-alias-border-l2);
        }
        .dab-list-item > .dab-actions,
        .dab-list-item > .dab-row-left,
        .dab-list-item > .dab-inline-form,
        .dab-list-item > .dab-oauth-box,
        .dab-list-item > .dab-dir-browser,
        .dab-list-item > .dab-model-chips {
          margin-top: 6px;
        }
        .dab-engine-settings-row,
        .dab-inline-form {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }
        .dab-engine-settings-row {
          flex-wrap: wrap;
        }
        .dab-account-label {
          max-width: 240px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .dab-probe-passive,
        .dab-restart-note {
          margin-top: 6px;
        }
        .dab-engine-settings-row .dab-toggle-label {
          flex: 0 0 auto;
          min-width: 116px;
          white-space: nowrap;
        }
        .dab-engine-settings-row .dab-select {
          width: auto;
          min-width: 0;
          max-width: min(34%, 240px);
          padding: 4px 6px;
        }
        .dab-engine-settings-row .dab-link-btn {
          margin-inline-start: auto;
          flex-shrink: 0;
        }
        .dab-inline-form > .dab-input,
        .dab-inline-form > .dab-field {
          flex: 1 1 auto;
          min-width: 0;
        }
        .dab-inline-form .dab-btn {
          flex-shrink: 0;
          align-self: end;
        }
        .dab-toggle-label {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          cursor: pointer;
          user-select: none;
        }
        .dab-toggle {
          appearance: none;
          box-sizing: border-box;
          display: inline-grid;
          align-items: center;
          margin: 0;
          width: 32px;
          height: 18px;
          flex: 0 0 32px;
          border: 1px solid var(--dsw-alias-border-l2);
          border-radius: 999px;
          background: var(--dsw-alias-bg-layer-2);
          cursor: pointer;
        }
        .dab-toggle::before {
          content: '';
          width: 12px;
          height: 12px;
          margin-inline-start: 2px;
          border-radius: 50%;
          background: var(--dsw-alias-label-secondary);
        }
        .dab-toggle:checked {
          background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary));
          border-color: transparent;
        }
        .dab-toggle:checked::before {
          margin-inline-start: 16px;
          background: var(--dsw-alias-label-primary-foreground);
        }
        .dab-toggle[aria-disabled="true"] {
          opacity: 0.6;
          cursor: default;
        }
        .dab-advanced > summary,
        .dab-host-mounts > summary {
          cursor: pointer;
          font-weight: 600;
        }
        .dab-advanced > summary {
          line-height: 32px;
        }
        .dab-host-mounts > .dab-mount-list {
          margin-top: 6px;
          gap: 4px;
        }
        .dab-host-mounts .dab-dir-browser,
        .dab-advanced .dab-dir-browser {
          border: 0;
          padding: 0;
        }
        .dab-mount-row {
          padding: 5px 0;
        }
        .dab-mount-form {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .dab-probe-ok,
        .dab-probe-error {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .dab-probe-ok {
          color: var(--dsw-alias-state-success-primary);
        }
        .dab-probe-error {
          margin-top: 6px;
          color: var(--dsw-alias-state-error-primary);
          overflow-wrap: anywhere;
        }
        .dab-warning {
          color: var(--dsw-alias-state-warning-primary);
        }
        .dab-oauth-box .dab-btn {
          text-decoration: none;
        }
        .dab-toggle:focus-visible,
        .dab-model-chip:focus-visible,
        .dab-host-mounts > summary:focus-visible,
        .dab-advanced > summary:focus-visible,
        .dab-btn:focus-visible,
        .dab-host-tab:focus-visible,
        .dab-crumb-btn:focus-visible,
        .dab-dir-name-btn:focus-visible,
        .dab-modal-close:focus-visible,
        .dab-link-btn:focus-visible,
        .dab-btw-dock-btn:focus-visible,
        .dab-ext-tool-row:focus-visible {
          outline: 2px solid var(--dsw-alias-brand-primary, #2563eb);
          outline-offset: 1px;
        }
      `;

      let styleUsers = 0;
      let styleElement = null;

      function acquireStyle() {
        if (typeof document === 'undefined') return () => {};
        if (!styleElement) {
          styleElement = document.createElement('style');
          styleElement.dataset.plugin = 'dsh-agent-bridge';
          styleElement.dataset.pluginCss = STYLE_ID;
          styleElement.textContent = CSS;
          document.head.appendChild(styleElement);
        }
        styleUsers += 1;
        let released = false;
        return () => {
          if (released) return;
          released = true;
          releaseStyle();
        };
      }

      function releaseStyle() {
        if (styleUsers === 0 || --styleUsers > 0) return;
        styleElement?.remove();
        styleElement = null;
      }

      module.exports = { STYLE_ID, CSS, acquireStyle, releaseStyle };
    };

    // --- module: ./api.cjs ---
    __modules["./api.cjs"] = function (require, module, exports) {
      "use strict";

      const { localizedError } = require("./i18n.cjs");

      async function apiCall(endpoint, body, options) {
        const url = 'api/agent-bridge/' + endpoint.replace(/^\/+/, '');
        const baseHeaders = body === undefined ? {} : { 'content-type': 'application/json' };
        const extraHeaders = options?.headers && typeof options.headers === 'object' ? options.headers : {};
        const init = {
          method: body === undefined ? 'GET' : 'POST',
          credentials: 'same-origin',
          headers: { ...baseHeaders, ...extraHeaders },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          ...(options?.signal ? { signal: options.signal } : {}),
        };
        const res = await fetch(url, init);
        let data = null;
        try {
          data = await res.json();
        } catch {
          throw localizedError('api.invalidResponse', { status: res.status });
        }
        if (!res.ok || !data?.ok) {
          if (data?.errorKey) throw localizedError(data.errorKey, data.errorParams);
          if (data?.error) throw new Error(data.error);
          throw localizedError('api.requestFailed', { status: res.status });
        }
        return data;
      }

      function splitProxyAndExtraEnv(envObj) {
        const env = envObj && typeof envObj === 'object' ? envObj : {};
        const proxyUrl = env.HTTPS_PROXY || env.HTTP_PROXY || '';
        const extraLines = [];
        for (const [k, v] of Object.entries(env)) {
          if (k === 'HTTP_PROXY' || k === 'HTTPS_PROXY' || k === 'NO_PROXY') continue;
          extraLines.push(k + '=' + v);
        }
        return {
          proxyUrl,
          noProxy: env.NO_PROXY || '',
          extraEnvText: extraLines.join('\n'),
        };
      }

      function mergeProxyAndExtraEnv(proxyUrl, noProxy, extraEnvText) {
        const out = {};
        for (const line of String(extraEnvText || '').split(/\r?\n/)) {
          const t = line.trim();
          if (!t || t.startsWith('#')) continue;
          const eq = t.indexOf('=');
          if (eq <= 0) continue;
          const k = t.slice(0, eq).trim();
          const v = t.slice(eq + 1).trim();
          if (k && v) out[k] = v;
        }
        const p = String(proxyUrl || '').trim();
        if (p) {
          out.HTTP_PROXY = p;
          out.HTTPS_PROXY = p;
          out.NO_PROXY = String(noProxy || '').trim() || 'localhost,127.0.0.1,::1';
        }
        return out;
      }

      async function copyToClipboard(text) {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        const focused = document.activeElement;
        document.body.appendChild(ta);
        ta.select();
        try {
          if (!document.execCommand('copy')) throw localizedError('common.copyFailed');
          return true;
        } finally {
          ta.remove();
          focused?.focus?.();
        }
      }

      function buildPosixCrumbs(posixPath) {
        const clean = String(posixPath || '/').trim() || '/';
        if (clean === '/') return [{ name: '/', path: '/' }];
        const parts = clean.split('/').filter(Boolean);
        const crumbs = [{ name: '/', path: '/' }];
        let acc = '';
        for (const seg of parts) {
          acc += '/' + seg;
          crumbs.push({ name: seg, path: acc });
        }
        return crumbs;
      }

      function basenameOfPath(p) {
        if (!p) return '';
        const trimmed = String(p).replace(/[\\/]+$/, '');
        if (!trimmed) return p;
        const parts = trimmed.split(/[\\/]/);
        return parts[parts.length - 1] || trimmed;
      }

      const LOCAL_VIRTUAL_ROOT = '__DRIVES__';

      function isDirectoryPickerUnavailableError(err) {
        const msg = String(err?.message || err || '');
        return /directory-picker\/unavailable|needs the browse capability|serves\s+["']?native["']?/i.test(msg);
      }

      module.exports = {
        apiCall,
        splitProxyAndExtraEnv,
        mergeProxyAndExtraEnv,
        copyToClipboard,
        buildPosixCrumbs,
        basenameOfPath,
        LOCAL_VIRTUAL_ROOT,
        isDirectoryPickerUnavailableError,
      };
    };

    // --- module: ./i18n.cjs ---
    __modules["./i18n.cjs"] = function (require, module, exports) {
      'use strict';

      const React = require('react');
      const { useState, useEffect } = React;

      const I18N_NAMESPACE = 'dsh-multi-agent';

      const ZH_DICT = {
        'nav.title': '外部 Agent',
        'common.cancel': '取消',
        'common.close': '关闭',
        'common.refresh': '刷新',
        'common.save': '保存',
        'common.saving': '保存中…',
        'common.create': '创建',
        'common.select': '选中',
        'common.open': '打开',
        'common.opening': '打开中…',
        'common.home': '主目录',
        'common.parentDir': '上一级',
        'common.goUp': '返回上一级',
        'common.jump': '跳转',
        'common.editPath': '编辑路径',
        'common.browse': '浏览',
        'common.loading': '读取中…',
        'common.local': '本机',
        'common.thisPc': '此电脑',
        'common.systemPicker': '系统选择',
        'common.systemPickerTitle': '使用系统原生文件夹窗口选择',
        'common.showHidden': '显示隐藏目录',
        'common.hiddenDirs': '隐藏目录',
        'common.newFolder': '新建文件夹',
        'common.newFolderPlaceholder': '新文件夹名称',

        // Tool rows
        'tool.defaultLabel': '工具调用',
        'tool.sectionCommand': '命令',
        'tool.sectionInput': '输入',
        'tool.sectionOutput': '输出',
        'tool.sectionError': '错误',
        'tool.statusRunning': '运行中',
        'tool.statusFailed': '失败',
        'tool.statusCompleted': '已完成',

        // BTW native action dock
        'btw.branchBadge': '旁问（只读）',
        'btw.branchHint': '可将结论填入原对话、直接发回或转为独立会话',
        'btw.insertToMain': '填入原对话',
        'btw.insertToMainTitle': '将旁问结论填入原对话输入框，发送前可编辑',
        'btw.sendToMain': '直接发回',
        'btw.sendToMainTitle': '将旁问结论发回原对话并继续讨论',
        'btw.promote': '转为独立会话',
        'btw.promoteTitle': '带着当前上下文新建一条独立可读写主对话',
        'btw.working': '处理中…',

        // Directory modal
        'dirModal.title': '选择工作区目录',
        'dirModal.addSsh': '添加 SSH 主机',
        'dirModal.localPathPlaceholder': '输入本机绝对路径，例如 D:\\workspace',
        'dirModal.remotePathPlaceholder': '输入远端路径，例如 /home/user/project',
        'dirModal.loadingLocal': '正在读取本机目录…',
        'dirModal.loadingRemote': '正在通过 SSH 读取 {host} 目录…',
        'dirModal.emptyLocal': '当前目录下没有子文件夹，可直接点击右下角「打开」添加当前目录。',
        'dirModal.emptyRemote': '当前远端目录下没有子文件夹，可直接点击右下角「挂载并打开」。',
        'dirModal.mountAndOpen': '挂载并打开',
        'dirModal.mounting': '挂载中…',
        'dirModal.workspaceName': '工作区名称',

        // Remote browser defaults
        'remoteBrowser.empty': '当前远端目录下没有子文件夹。',
        'remoteBrowser.loading': '正在通过 SSH 读取远端目录…',

        // Host workspace mounts
        'mounts.count': '工作区（{count}）',
        'mounts.addBtn': '+ 挂载',
        'mounts.displayName': '工作区名称（可选）',
        'mounts.pathPlaceholder': '输入远端绝对路径（如 /home/user/project 或 ~/work）',
        'mounts.submitBtn': '挂载到工作区',
        'mounts.notInSidebar': '未在侧栏',
        'mounts.anchorMissing': '锚点目录缺失',
        'mounts.reattach': '重新挂载',
        'mounts.reattaching': '重挂中…',
        'mounts.remove': '卸载',
        'mounts.confirmRemove': '确认卸载',
        'mounts.localAnchorLabel': '本地锚点：',

        // Settings header & major headings
        'settings.restartDsh': '重启 DSH',
        'settings.confirmRestart': '确认重启',
        'settings.restarting': '正在重启…',
        'settings.sectionEngines': '引擎与模型',
        'settings.sectionHosts': '主机',
        'settings.addSshHost': '+ 添加 SSH 主机',

        'host.sshConfig': '从本机 ~/.ssh/config 选择远端主机',
        'host.rescan': '重新扫描',
        'host.filter': '筛选主机',
        'host.filterPlaceholder': '输入别名或 IP 快速搜索…',
        'host.remoteProxy': '远端 HTTP 代理（可选）',
        'host.proxyPlaceholder': '留空直连，或如 http://127.0.0.1:1080',
        'host.missingSshConfig': '未找到 ~/.ssh/config，可手动添加。',
        'host.noMatches': '没有匹配的 SSH 主机。',
        'host.added': '已添加',
        'host.adding': '添加中…',
        'host.add': '添加',
        'host.manual': '▸ 手动输入 SSH 地址',
        'host.hideManual': '▾ 收起手动输入',
        'host.hideGit': '隐藏 Git 主机',
        'host.target': 'SSH 地址（user@host 或别名）',
        'host.targetPlaceholder': '例如：ubuntu@10.0.0.12',
        'host.optionalName': '显示名（可选）',
        'host.useTargetName': '留空使用 SSH 地址',
        'host.agCli': 'Antigravity CLI 路径（可选）',
        'host.autoDetect': '留空自动检测',
        'host.remoteLoginDir': '远端独立登录目录（可选）',
        'host.useSeparateDir': '留空使用独立登录目录',
        'host.addAndProbe': '添加并探测',
        'host.name': '显示名称',
        'host.namePlaceholder': '主机显示名',
        'host.osIcon': '系统图标',
        'host.detect': '自动检测',
        'host.proxy': 'HTTP 代理（可选）',
        'host.cxCli': 'Codex CLI 路径（可选）',
        'host.noProxy': 'NO_PROXY（可选）',
        'host.agLoginDir': 'Antigravity 独立登录目录（可选）',
        'host.cxLoginDir': 'Codex 独立登录目录（可选）',
        'host.useLocalRoot': '留空跟随本机缓存根目录',
        'host.env': '环境变量（每行 KEY=VALUE）',
        'host.jumpHost': '跳板 {host}',
        'host.showGit': '显示 Git 主机（{count}）',
        'host.edit': '主机设置 · {host}',
        'host.settings': '主机设置',
        'host.remove': '移除',
        'host.confirmRemove': '确认移除',
        'host.removed': '已移除主机及其工作区挂载',
        'host.legacyStorage': '旧版共享路径',
        'host.upgradeStorage': '升级登录存储',
        'host.upgradeHint': '将现有登录数据复制到独立目录，保留旧目录。',
        'host.upgraded': '已升级登录存储',
        'host.localAgCli': 'Antigravity CLI 路径（可选）',
        'host.probe': '探测',
        'host.probing': '探测中…',
        'host.probeOk': '探测通过',
        'host.probeFailed': '探测失败',
        'host.cliNotFound': '未检测到本地 CLI',
        'common.copy': '复制',
        'common.copied': '已复制',
        'common.copyFailed': '复制失败',
        'common.expand': '展开',
        'common.collapse': '收起',
        'auth.loggedIn': '已登录',
        'auth.loggedOut': '未登录',
        'auth.logoutDone': '已退出登录',
        'auth.logoutWarning': '已退出登录 · {detail}',
        'auth.pending': '等待授权',
        'auth.manage': '管理登录',
        'auth.login': '登录',
        'auth.relogin': '重新登录',
        'auth.logout': '退出登录',
        'auth.confirmLogout': '确认退出登录',
        'auth.browserOauth': '浏览器 OAuth',
        'auth.deviceCode': '设备码',
        'auth.copyCode': '复制授权码',
        'auth.copyLink': '复制链接',
        'auth.securitySettings': 'ChatGPT 安全设置',
        'auth.openPage': '打开授权页',
        'auth.openAndSignIn': '1. 打开授权页并登录。',
        'auth.deviceSteps': '在 ChatGPT 安全设置启用设备码登录，再打开授权页输入设备码。',
        'auth.pasteCallback': '2. 粘贴跳转后的完整回调 URL。',
        'auth.pasteCode': '2. 粘贴回调 URL 或授权码。',
        'auth.autoCallback': '2. 登录会自动完成。在其他设备上登录时，请粘贴完整回调 URL。',
        'auth.callbackUrl': '回调 URL',
        'auth.callbackOrCode': '回调 URL 或授权码',
        'auth.submit': '完成登录',
        'auth.codexCompleted': '{host} 的 Codex 已登录',
        'settings.defaultModel': '{engine} 默认模型',
        'settings.effort': '{engine} 思考强度',
        'settings.modelCount': '模型 {visible}/{total}',
        'settings.keepModel': '至少保留一个可见模型',
        'settings.showAllModels': '全部显示',
        'settings.saved': '已保存',
        'settings.savedDeferred': '已保存，将在当前运行中的任务结束后生效',
        'settings.native': '跨引擎子对话',
        'settings.nativeHint': '允许引擎创建和管理跨引擎子对话。',
        'settings.nativeUnavailable': '当前配置未提供原生子对话服务。',
        'settings.automation': '自动化',
        'settings.automationHint': '允许引擎管理定时任务和后台任务。',
        'settings.refreshFailed': '刷新失败：{detail}',
        'settings.noSshHosts': '尚未添加 SSH 主机。',
        'settings.advanced': '高级设置',
        'settings.storage': '本机缓存与独立登录根目录',
        'settings.restoreDefault': '恢复默认',
        'settings.copyStorage': '复制登录数据与缓存到新目录（保留原目录）',
        'settings.cliPaths': '默认 CLI 路径',
        'settings.sidebarEntry': '在左侧导航栏显示快捷入口',
        'settings.maintenance': '诊断与维护',
        'settings.version': '版本 {version}',
        'settings.dataDir': '数据目录',
        'settings.reclaim': '释放空闲进程',
        'settings.reclaimed': '已释放空闲进程',
        'settings.restartWarning': '重启期间连接会暂时中断。',
        'settings.restartActive': '重启会中断 {count} 个正在运行的任务。',
        'settings.restartSending': '正在请求重启…',
        'settings.restartWaiting': '正在等待 DSH 重启…',
        'settings.restartTimeout': '等待 DSH 重启超时，请手动刷新页面。',
        'settings.restartUnavailable.tty': '交互式终端启动暂不支持页面内自动重启，请在终端手动重启 DSH。',
        'settings.restartUnavailable.electron': '桌面版不支持进程内自动重启，请退出并重新打开应用。',
        'settings.restartUnavailable.systemd': '当前由 systemd 托管，请使用 systemctl restart 重启服务。',
        'settings.restartUnavailable.container': '容器环境中请通过容器管理器重启 DSH。',
        'settings.restartUnavailable.supervisor': '当前由进程管理器托管，请通过进程管理器重启 DSH。',
        'settings.restartUnavailable.debugger': '检测到附加的调试器，已禁用页面内自动重启。',
        'settings.restartUnavailable.missing_entrypoint': '无法定位 DSH 启动入口脚本，请手动重启。',
        'effort.minimal': '极低',
        'effort.low': '低',
        'effort.medium': '中',
        'effort.high': '高',
        'effort.xhigh': '极高',
        'effort.max': '最高',
        'effort.ultra': '极致',
        'mounts.remotePath': '远端目录',
        'mounts.added': '已挂载工作区',
        'mounts.reattached': '已重新挂载工作区',
        'mounts.removed': '已卸载工作区',
        'mounts.anchorKept': '已卸载工作区，保留了本地锚点目录。',
        'dirModal.missingAnchor': '挂载成功，但未返回本地锚点路径。',
        'dirModal.root': '根目录',
        'api.storageControl': '缓存目录路径包含非法控制字符。',
        'api.storageDiskRoot': '请选择磁盘根目录下的子目录。',
        'api.storageHomeRoot': '请选择用户主目录下的子目录。',
        'api.activeTurnsMigrate': '当前有外部 Agent 任务正在运行，请待其结束后再迁移本地缓存目录。',
        'api.invalidResponse': '接口返回了无效响应（HTTP {status}）。',
        'api.requestFailed': '请求失败（HTTP {status}）。',
        'btw.promotedTitle': '独立旁问会话',
        'btw.emptyAnswer': '暂无可回传的旁问结论',
        'btw.inserted': '已填入原对话输入框',
        'btw.copiedAnswer': '已复制结论，可粘贴到原对话',
        'btw.sentBack': '已直接发回原对话',
        'btw.forkUnavailable': '当前 DSH 版本不支持创建独立会话',
        'btw.promoted': '已打开独立会话',
        'tool.cat.command': '运行命令',
        'tool.cat.read': '读取文件',
        'tool.cat.image': '读取图片',
        'tool.cat.edit': '编辑文件',
        'tool.cat.write': '写入文件',
        'tool.cat.search': '搜索',
        'tool.cat.glob': '查找文件',
        'tool.cat.web': '网页查询',
        'tool.cat.mcp': 'MCP 工具',
        'tool.cat.subagent': '子对话',
        'tool.cat.spawn': '创建子对话',
        'tool.cat.wait': '等待子对话',
        'tool.cat.message': '向子对话发消息',
        'tool.cat.targets': '查询可用目标',
        'tool.cat.children': '查询子对话',
        'tool.cat.schedule': '定时任务',
        'tool.cat.job': '后台任务',
        'tool.cat.ask': '向用户提问',
        'tool.exit': '退出码 {code}',
        'tool.action.spawn': '启动子代理',
        'tool.action.wait': '等待子代理完成',
        'tool.action.message': '向子代理发消息',
        'tool.action.targets': '查询可用目标',
        'tool.action.children': '查询运行中子代理',
        'tool.action.scheduleManage': '管理定时任务',
        'tool.action.scheduleCreate': '创建定时任务',
        'tool.action.scheduleList': '查询定时任务',
        'tool.action.scheduleUpdate': '更新定时任务',
        'tool.action.schedulePause': '暂停定时任务',
        'tool.action.scheduleResume': '恢复定时任务',
        'tool.action.scheduleDelete': '删除定时任务',
        'tool.action.scheduleRun': '立即触发定时任务',
        'tool.action.jobManage': '管理后台任务',
        'tool.action.jobStart': '启动后台监控',
        'tool.action.jobList': '查询后台任务',
        'tool.action.jobOutput': '读取后台输出',
        'tool.action.jobStop': '停止后台任务',
      };

      const EN_DICT = {
        'nav.title': 'External Agents',
        'common.cancel': 'Cancel',
        'common.close': 'Close',
        'common.refresh': 'Refresh',
        'common.save': 'Save',
        'common.saving': 'Saving…',
        'common.create': 'Create',
        'common.select': 'Select',
        'common.open': 'Open',
        'common.opening': 'Opening…',
        'common.home': 'Home',
        'common.parentDir': 'Up',
        'common.goUp': 'Go to parent directory',
        'common.jump': 'Go',
        'common.editPath': 'Edit path',
        'common.browse': 'Browse',
        'common.loading': 'Loading…',
        'common.local': 'Local',
        'common.thisPc': 'This PC',
        'common.systemPicker': 'System picker',
        'common.systemPickerTitle': 'Choose directory with OS native dialog',
        'common.showHidden': 'Show hidden folders',
        'common.hiddenDirs': 'Hidden',
        'common.newFolder': 'New folder',
        'common.newFolderPlaceholder': 'New folder name',

        // Tool rows
        'tool.defaultLabel': 'Tool call',
        'tool.sectionCommand': 'Command',
        'tool.sectionInput': 'Input',
        'tool.sectionOutput': 'Output',
        'tool.sectionError': 'Error',
        'tool.statusRunning': 'Running',
        'tool.statusFailed': 'Failed',
        'tool.statusCompleted': 'Completed',

        // BTW native action dock
        'btw.branchBadge': 'Side conversation (read-only)',
        'btw.branchHint': 'Insert the answer, send it back, or open a standalone conversation',
        'btw.insertToMain': 'Insert into main',
        'btw.insertToMainTitle': 'Insert the side conversation answer into the original draft',
        'btw.sendToMain': 'Send to main',
        'btw.sendToMainTitle': 'Send the side conversation answer to the original thread',
        'btw.promote': 'Promote to standalone',
        'btw.promoteTitle': 'Create a new standalone read-write session with this context',
        'btw.working': 'Working…',

        // Directory modal
        'dirModal.title': 'Select Workspace Directory',
        'dirModal.addSsh': 'Add SSH Host',
        'dirModal.localPathPlaceholder': 'Enter local absolute path, e.g. D:\\workspace',
        'dirModal.remotePathPlaceholder': 'Enter remote path, e.g. /home/user/project',
        'dirModal.loadingLocal': 'Reading local directory…',
        'dirModal.loadingRemote': 'Reading {host} directory over SSH…',
        'dirModal.emptyLocal': 'No subfolders here. Click "Open" below to add this folder.',
        'dirModal.emptyRemote': 'No subfolders here. Click "Mount & Open" below to mount this path.',
        'dirModal.mountAndOpen': 'Mount & Open',
        'dirModal.mounting': 'Mounting…',
        'dirModal.workspaceName': 'Workspace name',

        // Remote browser defaults
        'remoteBrowser.empty': 'No subfolders in this remote directory.',
        'remoteBrowser.loading': 'Reading remote directory over SSH…',

        // Host workspace mounts
        'mounts.count': 'Workspaces ({count})',
        'mounts.addBtn': '+ Mount',
        'mounts.displayName': 'Workspace name (optional)',
        'mounts.pathPlaceholder': 'Remote absolute path (e.g. /home/user/project or ~/work)',
        'mounts.submitBtn': 'Mount workspace',
        'mounts.notInSidebar': 'Not in sidebar',
        'mounts.anchorMissing': 'Anchor missing',
        'mounts.reattach': 'Reattach',
        'mounts.reattaching': 'Reattaching…',
        'mounts.remove': 'Unmount',
        'mounts.confirmRemove': 'Confirm unmount',
        'mounts.localAnchorLabel': 'Local anchor: ',

        // Settings header & major headings
        'settings.restartDsh': 'Restart DSH',
        'settings.confirmRestart': 'Confirm restart',
        'settings.restarting': 'Restarting…',
        'settings.sectionEngines': 'Engines and models',
        'settings.sectionHosts': 'Hosts',
        'settings.addSshHost': '+ Add SSH Host',

        'host.sshConfig': 'Choose from ~/.ssh/config',
        'host.rescan': 'Rescan',
        'host.filter': 'Filter hosts',
        'host.filterPlaceholder': 'Search by alias or IP',
        'host.remoteProxy': 'Remote HTTP proxy (optional)',
        'host.proxyPlaceholder': 'Optional, e.g. http://127.0.0.1:1080',
        'host.missingSshConfig': 'No ~/.ssh/config found. Enter an SSH address below.',
        'host.noMatches': 'No matching SSH hosts.',
        'host.added': 'Added',
        'host.adding': 'Adding…',
        'host.add': 'Add',
        'host.manual': '▸ Enter SSH address',
        'host.hideManual': '▾ Hide manual entry',
        'host.hideGit': 'Hide Git hosts',
        'host.target': 'SSH address (user@host or alias)',
        'host.targetPlaceholder': 'e.g. ubuntu@10.0.0.12',
        'host.optionalName': 'Display name (optional)',
        'host.useTargetName': 'Defaults to the SSH address',
        'host.agCli': 'Antigravity CLI path (optional)',
        'host.autoDetect': 'Auto-detect if blank',
        'host.remoteLoginDir': 'Remote sign-in folder (optional)',
        'host.useSeparateDir': 'Leave blank to use a separate sign-in folder',
        'host.addAndProbe': 'Add and test',
        'host.name': 'Display name',
        'host.namePlaceholder': 'Host display name',
        'host.osIcon': 'System icon',
        'host.detect': 'Auto-detect',
        'host.proxy': 'HTTP proxy (optional)',
        'host.cxCli': 'Codex CLI path (optional)',
        'host.noProxy': 'NO_PROXY (optional)',
        'host.agLoginDir': 'Antigravity sign-in folder (optional)',
        'host.cxLoginDir': 'Codex sign-in folder (optional)',
        'host.useLocalRoot': 'Defaults to the local cache root',
        'host.env': 'Extra environment variables (one KEY=VALUE per line)',
        'host.jumpHost': 'Jump host {host}',
        'host.showGit': 'Show Git hosts ({count})',
        'host.edit': 'Host settings · {host}',
        'host.settings': 'Host settings',
        'host.remove': 'Remove',
        'host.confirmRemove': 'Confirm removal',
        'host.removed': 'Host and its workspace mounts removed',
        'host.legacyStorage': 'Legacy shared folder',
        'host.upgradeStorage': 'Upgrade sign-in storage',
        'host.upgradeHint': 'Copy existing sign-in data to a separate folder and keep the original.',
        'host.upgraded': 'Sign-in storage upgraded',
        'host.localAgCli': 'Antigravity CLI path (optional)',
        'host.probe': 'Test',
        'host.probing': 'Testing…',
        'host.probeOk': 'Test passed',
        'host.probeFailed': 'Test failed',
        'host.cliNotFound': 'CLI not detected locally',
        'common.copy': 'Copy',
        'common.copied': 'Copied',
        'common.copyFailed': 'Could not copy to clipboard',
        'common.expand': 'Expand',
        'common.collapse': 'Collapse',
        'auth.loggedIn': 'Signed in',
        'auth.loggedOut': 'Signed out',
        'auth.logoutDone': 'Signed out',
        'auth.logoutWarning': 'Signed out · {detail}',
        'auth.pending': 'Awaiting authorization',
        'auth.manage': 'Manage sign-in',
        'auth.login': 'Sign in',
        'auth.relogin': 'Sign in again',
        'auth.logout': 'Sign out',
        'auth.confirmLogout': 'Confirm sign-out',
        'auth.browserOauth': 'Browser OAuth',
        'auth.deviceCode': 'Device code',
        'auth.copyCode': 'Copy code',
        'auth.copyLink': 'Copy link',
        'auth.securitySettings': 'ChatGPT security settings',
        'auth.openPage': 'Open authorization page',
        'auth.openAndSignIn': '1. Open the authorization page and sign in.',
        'auth.deviceSteps': 'Enable device code sign-in in ChatGPT security settings, then enter the code on the authorization page.',
        'auth.pasteCallback': '2. Paste the full callback URL after the redirect.',
        'auth.pasteCode': '2. Paste the callback URL or authorization code.',
        'auth.autoCallback': '2. Sign-in completes automatically. If using another device, paste the full callback URL.',
        'auth.callbackUrl': 'Callback URL',
        'auth.callbackOrCode': 'Callback URL or authorization code',
        'auth.submit': 'Finish sign-in',
        'auth.codexCompleted': 'Codex signed in on {host}',
        'settings.defaultModel': 'Default model for {engine}',
        'settings.effort': 'Reasoning effort for {engine}',
        'settings.modelCount': 'Models {visible}/{total}',
        'settings.keepModel': 'Keep at least one model visible',
        'settings.showAllModels': 'Show all',
        'settings.saved': 'Saved',
        'settings.savedDeferred': 'Saved — applies after active tasks finish',
        'settings.native': 'Cross-engine child conversations',
        'settings.nativeHint': 'Let engines create and manage cross-engine child conversations.',
        'settings.nativeUnavailable': 'Native child conversations are unavailable in this profile.',
        'settings.automation': 'Automation',
        'settings.automationHint': 'Let engines manage schedules and background jobs.',
        'settings.refreshFailed': 'Refresh failed: {detail}',
        'settings.noSshHosts': 'No SSH hosts yet.',
        'settings.advanced': 'Advanced settings',
        'settings.storage': 'Local cache and sign-in root',
        'settings.restoreDefault': 'Restore default',
        'settings.copyStorage': 'Copy sign-in data and cache to the new folder and keep the original',
        'settings.cliPaths': 'Default CLI paths',
        'settings.sidebarEntry': 'Show shortcut in the left sidebar',
        'settings.maintenance': 'Diagnostics and maintenance',
        'settings.version': 'Version {version}',
        'settings.dataDir': 'Data directory',
        'settings.reclaim': 'Release idle processes',
        'settings.reclaimed': 'Idle process cleanup completed',
        'settings.restartWarning': 'The connection will briefly drop during restart.',
        'settings.restartActive': 'Restarting will interrupt {count} active turns.',
        'settings.restartSending': 'Requesting restart…',
        'settings.restartWaiting': 'Waiting for DSH to restart…',
        'settings.restartTimeout': 'Timed out waiting for DSH. Refresh the page manually.',
        'settings.restartUnavailable.tty': 'In-app restart is unavailable in an interactive terminal; restart DSH from the terminal.',
        'settings.restartUnavailable.electron': 'In-app restart is unavailable in the desktop app; quit and reopen the app.',
        'settings.restartUnavailable.systemd': 'Managed by systemd; restart DSH with systemctl restart.',
        'settings.restartUnavailable.container': 'Running in a container; restart DSH via your container manager.',
        'settings.restartUnavailable.supervisor': 'Managed by a process supervisor; restart DSH through your supervisor.',
        'settings.restartUnavailable.debugger': 'In-app restart is disabled while a debugger is attached.',
        'settings.restartUnavailable.missing_entrypoint': 'Could not locate the DSH startup entrypoint; restart manually.',
        'effort.minimal': 'Minimal',
        'effort.low': 'Low',
        'effort.medium': 'Medium',
        'effort.high': 'High',
        'effort.xhigh': 'Extra high',
        'effort.max': 'Maximum',
        'effort.ultra': 'Ultra',
        'mounts.remotePath': 'Remote directory',
        'mounts.added': 'Workspace mounted',
        'mounts.reattached': 'Workspace reattached',
        'mounts.removed': 'Workspace unmounted',
        'mounts.anchorKept': 'Workspace unmounted. The local anchor directory was kept.',
        'dirModal.missingAnchor': 'The workspace mounted without a local anchor path.',
        'dirModal.root': 'Root',
        'api.storageControl': 'The cache path contains invalid control characters.',
        'api.storageDiskRoot': 'Choose a subfolder of the drive root.',
        'api.storageHomeRoot': 'Choose a subfolder of the home directory.',
        'api.activeTurnsMigrate': 'Wait for active external agent tasks to finish before migrating the local cache directory.',
        'api.invalidResponse': 'The API returned an invalid response (HTTP {status}).',
        'api.requestFailed': 'Request failed (HTTP {status}).',
        'btw.promotedTitle': 'Standalone side conversation',
        'btw.emptyAnswer': 'No side conversation answer to send back yet',
        'btw.inserted': 'Inserted into the original conversation draft',
        'btw.copiedAnswer': 'Answer copied. Paste it into the original conversation.',
        'btw.sentBack': 'Sent to the original conversation',
        'btw.forkUnavailable': 'This DSH version does not support creating a standalone session',
        'btw.promoted': 'Standalone session opened',
        'tool.cat.command': 'Run command',
        'tool.cat.read': 'Read file',
        'tool.cat.image': 'Read image',
        'tool.cat.edit': 'Edit file',
        'tool.cat.write': 'Write file',
        'tool.cat.search': 'Search',
        'tool.cat.glob': 'Find files',
        'tool.cat.web': 'Web lookup',
        'tool.cat.mcp': 'MCP tool',
        'tool.cat.subagent': 'Child conversation',
        'tool.cat.spawn': 'Start child conversation',
        'tool.cat.wait': 'Wait for child conversation',
        'tool.cat.message': 'Message child conversation',
        'tool.cat.targets': 'List available targets',
        'tool.cat.children': 'List child conversations',
        'tool.cat.schedule': 'Schedule',
        'tool.cat.job': 'Background job',
        'tool.cat.ask': 'Ask user',
        'tool.exit': 'Exit {code}',
        'tool.action.spawn': 'Start child conversation',
        'tool.action.wait': 'Wait for child conversation',
        'tool.action.message': 'Message child conversation',
        'tool.action.targets': 'List available targets',
        'tool.action.children': 'List running child conversations',
        'tool.action.scheduleManage': 'Manage schedules',
        'tool.action.scheduleCreate': 'Create schedule',
        'tool.action.scheduleList': 'List schedules',
        'tool.action.scheduleUpdate': 'Update schedule',
        'tool.action.schedulePause': 'Pause schedule',
        'tool.action.scheduleResume': 'Resume schedule',
        'tool.action.scheduleDelete': 'Delete schedule',
        'tool.action.scheduleRun': 'Run schedule now',
        'tool.action.jobManage': 'Manage background jobs',
        'tool.action.jobStart': 'Start background job',
        'tool.action.jobList': 'List background jobs',
        'tool.action.jobOutput': 'Read job output',
        'tool.action.jobStop': 'Stop background job',
      };

      let localeRuntime = null;
      let boundTranslator = null;
      let localRevision = 0;
      const localListeners = new Set();

      function notifyListeners() {
        localRevision += 1;
        for (const fn of [...localListeners]) {
          try { fn(); } catch {}
        }
      }

      function interpolate(template, params) {
        let out = String(template || '');
        if (!params || typeof params !== 'object') return out;
        for (const [k, v] of Object.entries(params)) {
          out = out.split(`{${k}}`).join(String(v ?? ''));
        }
        return out;
      }

      function detectBrowserLocale() {
        try {
          const lang = String(
            (typeof navigator !== 'undefined' && (navigator.language || navigator.languages?.[0])) || 'en'
          ).toLowerCase();
          return lang.startsWith('zh') ? 'zh' : 'en';
        } catch {
          return 'en';
        }
      }

      function getActiveLocale() {
        if (!localeRuntime) return detectBrowserLocale();
        try {
          const snap = localeRuntime.getSnapshot?.() ?? localeRuntime.getLocale?.();
          const active = typeof snap === 'string' ? snap : snap?.active;
          return typeof active === 'string' && active.trim().toLowerCase().startsWith('zh') ? 'zh' : 'en';
        } catch {
          return 'en';
        }
      }

      /**
       * Bind to DSH's native `ctx.locale` service (registering bilingual `zh`/`en`
       * dictionaries into namespace `dsh-agent-bridge`). Returns an idempotent disposer.
       */
      function attachLocaleService(service) {
        if (!service || typeof service !== 'object') return () => {};
        const disposers = [];
        if (typeof service.register === 'function') {
          try {
            const dZh = service.register(I18N_NAMESPACE, 'zh', ZH_DICT);
            if (typeof dZh === 'function') disposers.push(dZh);
          } catch {}
          try {
            const dEn = service.register(I18N_NAMESPACE, 'en', EN_DICT);
            if (typeof dEn === 'function') disposers.push(dEn);
          } catch {}
        }
        localeRuntime = service;
        try {
          boundTranslator = service.bind?.(I18N_NAMESPACE) || null;
        } catch {
          boundTranslator = null;
        }
        if (typeof service.subscribe === 'function') {
          try {
            const unsub = service.subscribe(() => notifyListeners());
            if (typeof unsub === 'function') disposers.push(unsub);
          } catch {}
        }
        notifyListeners();

        let disposed = false;
        return () => {
          if (disposed) return;
          disposed = true;
          for (const fn of disposers) {
            try { fn(); } catch {}
          }
          if (localeRuntime === service) {
            localeRuntime = null;
            boundTranslator = null;
            notifyListeners();
          }
        };
      }

      function t(key, params) {
        if (typeof boundTranslator === 'function') {
          try {
            const resolved = boundTranslator(key, params);
            if (typeof resolved === 'string' && resolved && resolved !== key) {
              return resolved;
            }
          } catch {}
        }
        const active = getActiveLocale();
        const dict = active.startsWith('zh') ? ZH_DICT : EN_DICT;
        const tpl = Object.prototype.hasOwnProperty.call(dict, key)
          ? dict[key]
          : (Object.prototype.hasOwnProperty.call(EN_DICT, key) ? EN_DICT[key] : key);
        return interpolate(tpl, params);
      }

      // Earlier JSONL entries stored these built-in labels as display text.
      const builtinDefaultToolLabels = new Set([
        ZH_DICT['tool.defaultLabel'], EN_DICT['tool.defaultLabel'],
        '定时任务', '后台监控', '子代理', '运行命令', '读取图片', '读取', '编辑', '写入',
        '搜索文件内容', '查找文件', '网页搜索', '网页获取', '向用户提问', 'MCP 工具',
      ]);

      function isBuiltinDefaultToolLabel(label) {
        return builtinDefaultToolLabels.has(label);
      }

      // Earlier JSONL entries stored these native action descriptions as display text.
      const legacyToolActions = new Map(Object.entries(ZH_DICT)
        .filter(([key]) => key.startsWith('tool.action.'))
        .map(([key, value]) => [value, key]));

      function translateLegacyToolTarget(target) {
        const separator = target.indexOf(' · ');
        const head = separator < 0 ? target : target.slice(0, separator);
        const key = legacyToolActions.get(head);
        return key ? t(key) + (separator < 0 ? '' : target.slice(separator)) : target;
      }

      function localizedError(key, params) {
        return Object.assign(new Error(t(key, params)), { key, params });
      }

      function translateMessage(message) {
        if (message?.key) return t(message.key, message.params);
        return message?.message || String(message ?? '');
      }

      function useBridgeI18n() {
        const [, setTick] = useState(localRevision);
        useEffect(() => {
          const onChange = () => setTick((n) => n + 1);
          localListeners.add(onChange);
          return () => {
            localListeners.delete(onChange);
          };
        }, []);
        const locale = getActiveLocale();
        return { t, locale, isZh: locale.startsWith('zh') };
      }

      module.exports = {
        I18N_NAMESPACE,
        ZH_DICT,
        EN_DICT,
        attachLocaleService,
        getActiveLocale,
        t,
        localizedError,
        translateMessage,
        isBuiltinDefaultToolLabel,
        translateLegacyToolTarget,
        useBridgeI18n,
      };
    };

    // --- module: ./icons.cjs ---
    __modules["./icons.cjs"] = function (require, module, exports) {
      "use strict";

      const jsx = require("react/jsx-runtime");
      let UiPrimitives = null;
      try {
        UiPrimitives = require("@deepseek-ai/dsh-client-ui-primitives");
      } catch {}

      function ExternalAgentIcon({ size = 16 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          children: [
            jsx.jsx('rect', { x: 2, y: 2.5, width: 12, height: 4.5, rx: 1.5 }),
            jsx.jsx('rect', { x: 2, y: 9, width: 12, height: 4.5, rx: 1.5 }),
            jsx.jsx('circle', { cx: 4.5, cy: 4.75, r: 0.7, fill: 'currentColor', stroke: 'none' }),
            jsx.jsx('circle', { cx: 4.5, cy: 11.25, r: 0.7, fill: 'currentColor', stroke: 'none' }),
          ],
        });
      }

      function classifyOsPlatform(platform, hostType) {
        const raw = String(platform || '').trim().toLowerCase();
        if (/win32|windows|cygwin|msys|mingw/.test(raw)) return 'windows';
        if (/darwin|macos|mac\b|osx|apple/.test(raw)) return 'apple';
        if (/linux|ubuntu|debian|centos|fedora|arch|alpine|rhel|gnu/.test(raw)) return 'linux';
        if (hostType === 'local' && typeof navigator !== 'undefined') {
          const nav = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
          if (nav.includes('win')) return 'windows';
          if (nav.includes('mac') || nav.includes('darwin')) return 'apple';
          if (nav.includes('linux')) return 'linux';
        }
        return 'server';
      }

      function OsIcon({ platform, hostType, size = 13.5, className = 'dab-host-icon' }) {
        const kind = classifyOsPlatform(platform, hostType);
        const baseProps = {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          className,
          'aria-hidden': 'true',
          'data-os-icon': kind,
          style: { flexShrink: 0, display: 'inline-block' },
        };

        if (kind === 'windows') {
          return jsx.jsxs('svg', {
            ...baseProps,
            fill: 'currentColor',
            children: [
              jsx.jsx('rect', { x: 1.75, y: 1.75, width: 5.5, height: 5.5, rx: 0.65 }),
              jsx.jsx('rect', { x: 8.75, y: 1.75, width: 5.5, height: 5.5, rx: 0.65 }),
              jsx.jsx('rect', { x: 1.75, y: 8.75, width: 5.5, height: 5.5, rx: 0.65 }),
              jsx.jsx('rect', { x: 8.75, y: 8.75, width: 5.5, height: 5.5, rx: 0.65 }),
            ],
          });
        }

        if (kind === 'apple') {
          return jsx.jsxs('svg', {
            ...baseProps,
            fill: 'currentColor',
            children: [
              jsx.jsx('path', {
                d: 'M10.15 1.35c-.72.08-1.56.52-2.04 1.12-.44.52-.82 1.32-.68 2.1.8.04 1.62-.42 2.08-1.02.44-.56.78-1.36.64-2.2Z',
              }),
              jsx.jsx('path', {
                d: 'M12.68 8.38c-.02-1.66 1.36-2.46 1.42-2.5-.78-1.14-1.98-1.3-2.4-1.32-1.02-.1-2 .6-2.52.6-.52 0-1.32-.58-2.18-.56-1.12.02-2.16.66-2.74 1.66-1.18 2.04-.3 5.06.84 6.72.56.82 1.22 1.72 2.1 1.68.84-.04 1.16-.54 2.18-.54s1.3.54 2.2.52c.9-.02 1.48-.82 2.02-1.64.64-.94.9-1.84.92-1.88-.02-.02-1.82-.7-1.84-2.74Z',
              }),
            ],
          });
        }

        if (kind === 'linux') {
          return jsx.jsx('svg', {
            ...baseProps,
            fill: 'currentColor',
            children: jsx.jsx('path', {
              fillRule: 'evenodd',
              clipRule: 'evenodd',
              d: 'M8 1.3C9.7 1.3 10.6 2.5 10.5 4.2C10.45 4.8 10.6 5.3 11.1 5.9C12.3 7.2 13.4 9.1 13.0 10.4C12.75 11.1 12.1 11.1 11.6 10.5C11.55 11.7 11.2 12.6 10.5 13.1C11.3 13.3 12.1 13.7 12.1 14.25C12.1 14.65 11.4 14.8 10.3 14.75C9.4 14.7 8.8 14.4 8.5 13.85C8.18 13.92 7.82 13.92 7.5 13.85C7.2 14.4 6.6 14.7 5.7 14.75C4.6 14.8 3.9 14.65 3.9 14.25C3.9 13.7 4.7 13.3 5.5 13.1C4.8 12.6 4.45 11.7 4.4 10.5C3.9 11.1 3.25 11.1 3.0 10.4C2.6 9.1 3.7 7.2 4.9 5.9C5.4 5.3 5.55 4.8 5.5 4.2C5.4 2.5 6.3 1.3 8 1.3ZM8 6.65C6.55 6.65 5.6 8.0 5.6 9.9C5.6 11.6 6.6 12.65 8 12.65C9.4 12.65 10.4 11.6 10.4 9.9C10.4 8.0 9.45 6.65 8 6.65ZM7.0 2.9A0.55 0.55 0 1 0 7.0 4.0A0.55 0.55 0 1 0 7.0 2.9ZM9.0 2.9A0.55 0.55 0 1 0 9.0 4.0A0.55 0.55 0 1 0 9.0 2.9ZM8 4.3L9.15 4.9L8 5.55L6.85 4.9Z',
            }),
          });
        }

        return jsx.jsxs('svg', {
          ...baseProps,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.45,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          children: [
            jsx.jsx('rect', { x: 1.75, y: 2.5, width: 12.5, height: 11, rx: 2 }),
            jsx.jsx('polyline', { points: '4.75,6.25 7.25,8.25 4.75,10.25' }),
            jsx.jsx('line', { x1: 8.75, y1: 10.25, x2: 11.25, y2: 10.25 }),
          ],
        });
      }

      function FolderOutlineIcon({ size = 15, className = 'dab-dir-icon' }) {
        return jsx.jsx('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          className,
          'aria-hidden': 'true',
          children: jsx.jsx('path', {
            d: 'M2 4.25A1.25 1.25 0 0 1 3.25 3h3.05c.36 0 .7.16.93.44l.78.96c.14.17.35.27.57.27h4.17A1.25 1.25 0 0 1 14 5.92v5.83A1.25 1.25 0 0 1 12.75 13h-9.5A1.25 1.25 0 0 1 2 11.75V4.25Z',
          }),
        });
      }

      function DriveOutlineIcon({ size = 15, className = 'dab-dir-icon' }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          className,
          'aria-hidden': 'true',
          children: [
            jsx.jsx('rect', { x: 2, y: 4, width: 12, height: 8, rx: 1.75 }),
            jsx.jsx('line', { x1: 2, y1: 9.25, x2: 14, y2: 9.25 }),
            jsx.jsx('circle', { cx: 11.5, cy: 10.65, r: 0.65, fill: 'currentColor', stroke: 'none' }),
          ],
        });
      }

      function NativePickerIcon({ size = 13.5 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { flexShrink: 0 },
          children: [
            jsx.jsx('path', { d: 'M2 4.25A1.25 1.25 0 0 1 3.25 3h2.9c.34 0 .66.15.88.4l.72.85c.14.16.34.25.55.25h4.45A1.25 1.25 0 0 1 14 5.75V7' }),
            jsx.jsx('path', { d: 'M2 4.25v7.5A1.25 1.25 0 0 0 3.25 13h9.5A1.25 1.25 0 0 0 14 11.75l.65-3.9A.75.75 0 0 0 13.91 7H4.1a1 1 0 0 0-.98.8L2 12.2' }),
          ],
        });
      }

      function CloseIcon({ size = 14 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
          children: [
            jsx.jsx('line', { x1: 4, y1: 4, x2: 12, y2: 12 }),
            jsx.jsx('line', { x1: 12, y1: 4, x2: 4, y2: 12 }),
          ],
        });
      }

      function PlusIcon({ size = 12.5 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
          style: { flexShrink: 0 },
          children: [
            jsx.jsx('line', { x1: 8, y1: 3, x2: 8, y2: 13 }),
            jsx.jsx('line', { x1: 3, y1: 8, x2: 13, y2: 8 }),
          ],
        });
      }

      function CheckCircleIcon({ size = 14 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.45,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { flexShrink: 0 },
          children: [
            jsx.jsx('circle', { cx: 8, cy: 8, r: 6 }),
            jsx.jsx('polyline', { points: '5.5,8.2 7.2,9.9 10.6,6.4' }),
          ],
        });
      }

      function XCircleIcon({ size = 14 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.45,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
          style: { flexShrink: 0 },
          children: [
            jsx.jsx('circle', { cx: 8, cy: 8, r: 6 }),
            jsx.jsx('line', { x1: 5.8, y1: 5.8, x2: 10.2, y2: 10.2 }),
            jsx.jsx('line', { x1: 10.2, y1: 5.8, x2: 5.8, y2: 10.2 }),
          ],
        });
      }

      function CopyOutlineIcon({ size = 14 }) {
        return jsx.jsxs('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          children: [
            jsx.jsx('rect', { x: 5.5, y: 5.5, width: 8, height: 8, rx: 1.5 }),
            jsx.jsx('path', { d: 'M3.5 10.5h-.25A1.25 1.25 0 0 1 2 9.25v-6A1.25 1.25 0 0 1 3.25 2h6A1.25 1.25 0 0 1 10.5 3.25v.25' }),
          ],
        });
      }

      function ExternalToolCategoryIcon({ category, size = 14 }) {
        const common = {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        };

        if (category === 'command') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('polyline', { points: '3,5.25 6.75,8.25 3,11.25' }),
              jsx.jsx('line', { x1: 8, y1: 11.25, x2: 13, y2: 11.25 }),
            ],
          });
        }

        if (category === 'read') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('path', { d: 'M3.5 2.25h6l3 3v8.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-10.5a1 1 0 0 1 1-1Z' }),
              jsx.jsx('polyline', { points: '9.5,2.25 9.5,5.25 12.5,5.25' }),
              jsx.jsx('line', { x1: 5.5, y1: 8.25, x2: 10.5, y2: 8.25 }),
              jsx.jsx('line', { x1: 5.5, y1: 11, x2: 9, y2: 11 }),
            ],
          });
        }

        if (category === 'edit') {
          const NativeEdit = UiPrimitives?.IconEditOutlineRegular;
          if (NativeEdit) return jsx.jsx(NativeEdit, { size });
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('path', { d: 'M11.2 2.5a1.5 1.5 0 0 1 2.12 2.12L6 11.95l-3 .75.75-3L11.2 2.5Z' }),
              jsx.jsx('line', { x1: 9.5, y1: 4.2, x2: 11.6, y2: 6.3 }),
            ],
          });
        }

        if (category === 'write') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('path', { d: 'M3.5 2.25h6l3 3v8.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-10.5a1 1 0 0 1 1-1Z' }),
              jsx.jsx('line', { x1: 8, y1: 7.25, x2: 8, y2: 11.75 }),
              jsx.jsx('line', { x1: 5.75, y1: 9.5, x2: 10.25, y2: 9.5 }),
            ],
          });
        }

        if (category === 'search') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('circle', { cx: 7.25, cy: 7.25, r: 4.5 }),
              jsx.jsx('line', { x1: 10.6, y1: 10.6, x2: 13.75, y2: 13.75 }),
            ],
          });
        }

        if (category === 'glob') {
          return jsx.jsx(FolderOutlineIcon, { size, className: '' });
        }

        if (category === 'web') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('circle', { cx: 8, cy: 8, r: 5.75 }),
              jsx.jsx('ellipse', { cx: 8, cy: 8, rx: 2.6, ry: 5.75 }),
              jsx.jsx('line', { x1: 2.35, y1: 8, x2: 13.65, y2: 8 }),
            ],
          });
        }

        if (category === 'subagent') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('circle', { cx: 4.25, cy: 3.75, r: 1.5 }),
              jsx.jsx('circle', { cx: 4.25, cy: 12.25, r: 1.5 }),
              jsx.jsx('circle', { cx: 11.75, cy: 10, r: 1.5 }),
              jsx.jsx('line', { x1: 4.25, y1: 5.25, x2: 4.25, y2: 10.75 }),
              jsx.jsx('path', { d: 'M4.25 6.5c0 2 2 3.5 6 3.5' }),
            ],
          });
        }

        if (category === 'mcp') {
          return jsx.jsxs('svg', {
            ...common,
            children: [
              jsx.jsx('rect', { x: 2.25, y: 2.25, width: 4.75, height: 4.75, rx: 1 }),
              jsx.jsx('rect', { x: 9, y: 2.25, width: 4.75, height: 4.75, rx: 1 }),
              jsx.jsx('rect', { x: 2.25, y: 9, width: 4.75, height: 4.75, rx: 1 }),
              jsx.jsx('rect', { x: 9, y: 9, width: 4.75, height: 4.75, rx: 1 }),
            ],
          });
        }

        return jsx.jsxs('svg', {
          ...common,
          children: [
            jsx.jsx('path', { d: 'M10.4 3.1a3 3 0 0 0-3.6 3.9L3.1 10.7a1.5 1.5 0 0 0 2.1 2.1l3.7-3.7a3 3 0 0 0 3.9-3.6l-1.7 1.7-2.4-.7-.7-2.4 1.7-1.7Z' }),
          ],
        });
      }

      function ChevronDownTiny({ size = 13 }) {
        return jsx.jsx('svg', {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          className: 'dab-ext-tool-chevron',
          'aria-hidden': 'true',
          children: jsx.jsx('polyline', { points: '4,6 8,10 12,6' }),
        });
      }

      module.exports = {
        ExternalAgentIcon,
        classifyOsPlatform,
        OsIcon,
        FolderOutlineIcon,
        DriveOutlineIcon,
        NativePickerIcon,
        CloseIcon,
        PlusIcon,
        CheckCircleIcon,
        XCircleIcon,
        CopyOutlineIcon,
        ExternalToolCategoryIcon,
        ChevronDownTiny,
      };
    };

    // --- module: ./hosts-ui.cjs ---
    __modules["./hosts-ui.cjs"] = function (require, module, exports) {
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
    };

    // --- module: ./remote-browser.cjs ---
    __modules["./remote-browser.cjs"] = function (require, module, exports) {
      'use strict';

      const React = require('react');
      const jsx = require('react/jsx-runtime');
      const { useState, useCallback, useRef, useEffect } = React;
      const { apiCall } = require('./api.cjs');
      const { FolderOutlineIcon } = require('./icons.cjs');
      const { useBridgeI18n } = require('./i18n.cjs');

      /**
       * Shared abortable, sequence-guarded SSH remote directory listing hook.
       * Reused by both `UnifiedDirectoryFlow` (workspace "+" picker) and
       * `HostMountsInline` (SSH host workspace list) so stale SSH responses
       * can never overwrite newer host/path navigations.
       */
      function useRemoteDirListing({ onPlatformDetected, onListingLoaded } = {}) {
        const [listing, setListing] = useState(null);
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState('');
        const abortRef = useRef(null);
        const seqRef = useRef(0);
        const onPlatformRef = useRef(onPlatformDetected);
        const onLoadedRef = useRef(onListingLoaded);
        onPlatformRef.current = onPlatformDetected;
        onLoadedRef.current = onListingLoaded;

        const abort = useCallback(() => {
          abortRef.current?.abort();
          abortRef.current = null;
          seqRef.current += 1;
        }, []);

        const reset = useCallback(() => {
          abort();
          setListing(null);
          setLoading(false);
          setError('');
        }, [abort]);

        useEffect(() => () => {
          abortRef.current?.abort();
        }, []);

        const loadDir = useCallback(async (hostId, targetPath = '~', showHidden = false, { guardFn } = {}) => {
          if (!hostId) return null;
          abortRef.current?.abort();
          const ctrl = new AbortController();
          abortRef.current = ctrl;
          const seq = ++seqRef.current;
          setLoading(true);
          setError('');
          try {
            const data = await apiCall(
              'hosts/list-dirs',
              {
                hostId,
                remotePath: targetPath || '~',
                showHidden: Boolean(showHidden),
              },
              { signal: ctrl.signal }
            );
            if (ctrl.signal.aborted || seq !== seqRef.current || (guardFn && !guardFn())) {
              return null;
            }
            const next = data?.listing ? { ...data.listing, _hostId: hostId } : null;
            setListing(next);
            if (next?.platform && typeof onPlatformRef.current === 'function') {
              onPlatformRef.current(hostId, next.platform);
            }
            if (next && typeof onLoadedRef.current === 'function') {
              onLoadedRef.current(hostId, next);
            }
            return next;
          } catch (err) {
            if (ctrl.signal.aborted || seq !== seqRef.current || (guardFn && !guardFn())) {
              return null;
            }
            setError(err);
            return null;
          } finally {
            if (!ctrl.signal.aborted && seq === seqRef.current) {
              setLoading(false);
            }
          }
        }, []);

        return {
          listing,
          loading,
          error,
          setError,
          loadDir,
          abort,
          reset,
        };
      }

      /**
       * Shared POSIX breadcrumb trail used by remote directory browsers.
       */
      function PosixBreadcrumbBar({
        crumbs,
        disabled,
        buttonClassName = 'dab-link-btn dab-mono',
        currentClassName = '',
        buttonStyle,
        onSelect,
      }) {
        const items = Array.isArray(crumbs) ? crumbs : [];
        return items.map((c, idx) =>
          jsx.jsxs(
            React.Fragment,
            {
              children: [
                idx > 0 && jsx.jsx('span', { className: 'dab-muted', children: '/' }),
                jsx.jsx('button', {
                  type: 'button',
                  className:
                    buttonClassName +
                    (currentClassName && idx === items.length - 1 ? ' ' + currentClassName : ''),
                  style: buttonStyle,
                  disabled: Boolean(disabled),
                  title: c.path,
                  onClick: () => onSelect?.(c.path),
                  children: c.name,
                }),
              ],
            },
            c.path
          )
        );
      }

      /**
       * Shared monochrome SSH remote directory row list.
       */
      function RemoteDirList({
        dirs,
        emptyText,
        actionLabel,
        actionPrimary = false,
        actionExtraClass = '',
        rowClassName = 'dab-dir-item',
        iconSize = 14,
        disabled = false,
        onNavigate,
        onAction,
      }) {
        const { t } = useBridgeI18n();
        const list = Array.isArray(dirs) ? dirs : [];
        if (list.length === 0) {
          return jsx.jsx('div', {
            className: 'dab-muted',
            children: emptyText || t('remoteBrowser.empty'),
          });
        }
        return list.map((dir) =>
          jsx.jsxs(
            'div',
            {
              className: rowClassName,
              children: [
                jsx.jsxs('button', {
                  type: 'button',
                  className: 'dab-dir-name-btn',
                  title: dir.path,
                  disabled: Boolean(disabled),
                  onClick: () => onNavigate?.(dir),
                  children: [
                    jsx.jsx(FolderOutlineIcon, { size: iconSize }),
                    jsx.jsx('span', { className: 'dab-dir-name-text', children: dir.name }),
                  ],
                }),
                jsx.jsx('button', {
                  type: 'button',
                  className:
                    'dab-btn dab-btn-sm' +
                    (actionPrimary ? ' dab-btn-primary' : '') +
                    (actionExtraClass ? ' ' + actionExtraClass : ''),
                  disabled: Boolean(disabled),
                  onClick: () => onAction?.(dir),
                  children: actionLabel || t('common.select'),
                }),
              ],
            },
            dir.path
          )
        );
      }

      module.exports = {
        useRemoteDirListing,
        PosixBreadcrumbBar,
        RemoteDirList,
      };
    };

    // --- module: ./mounts-section.cjs ---
    __modules["./mounts-section.cjs"] = function (require, module, exports) {
      'use strict';

      const { useState, useEffect, useRef } = require('react');
      const { jsx, jsxs } = require('react/jsx-runtime');
      const { buildPosixCrumbs } = require('./api.cjs');
      const { useBridgeI18n, translateMessage } = require('./i18n.cjs');
      const { useRemoteDirListing, PosixBreadcrumbBar, RemoteDirList } = require('./remote-browser.cjs');

      function button(label, onClick, props = {}) {
        const { tone = '', ...attributes } = props;
        return jsx('button', {
          type: 'button', className: 'dab-btn dab-btn-sm' + (tone ? ' dab-btn-' + tone : ''),
          children: label, onClick, ...attributes,
        });
      }

      function MountForm({ host, busy, onAddMount, onCancel }) {
        const { t } = useBridgeI18n();
        const [path, setPath] = useState('~');
        const [title, setTitle] = useState('');
        const [hidden, setHidden] = useState(false);
        const { listing, loading, error, loadDir } = useRemoteDirListing({
          onListingLoaded: (_, next) => setPath(next.currentPath || '~'),
        });
        const browse = (target, showHidden = hidden) => loadDir(host.id, target, showHidden);
        useEffect(() => {
          void loadDir(host.id);
        }, [host.id, loadDir]);

        return jsxs('form', {
          className: 'dab-mount-form',
          onSubmit: async (event) => {
            event.preventDefault();
            if (!path.trim() || busy || loading) return;
            if (await onAddMount({ hostId: host.id, remotePath: path.trim(), title: title.trim() })) onCancel();
          },
          children: [
            jsxs('div', {
              className: 'dab-inline-form',
              children: [
                jsx('input', {
                  className: 'dab-input dab-mono', 'data-mount-path-input': '1', value: path, disabled: busy,
                  'aria-label': t('mounts.remotePath'), placeholder: t('mounts.pathPlaceholder'),
                  onChange: (event) => setPath(event.target.value),
                }),
                button(t('common.browse'), () => browse(path.trim() || '~'), { disabled: busy || loading }),
              ],
            }),
            jsxs('div', {
              className: 'dab-dir-browser',
              children: [
                jsxs('div', {
                  className: 'dab-row',
                  children: [
                    jsx('div', {
                      className: 'dab-row-left',
                      children: jsx(PosixBreadcrumbBar, {
                        crumbs: buildPosixCrumbs(listing?.currentPath), disabled: busy || loading, onSelect: browse,
                      }),
                    }),
                    jsxs('div', {
                      className: 'dab-actions',
                      children: [
                        jsxs('label', {
                          className: 'dab-switch',
                          children: [jsx('input', {
                            type: 'checkbox', checked: hidden, disabled: busy || loading,
                            onChange: (event) => {
                              setHidden(event.target.checked);
                              void browse(listing?.currentPath || '~', event.target.checked);
                            },
                          }), t('common.hiddenDirs')],
                        }),
                        listing?.parentPath && button(t('common.parentDir'), () => browse(listing.parentPath), { disabled: busy || loading }),
                      ],
                    }),
                  ],
                }),
                error && jsx('div', { role: 'alert', children: translateMessage(error) }),
                loading ? jsx('span', { children: t('remoteBrowser.loading') }) : jsx('div', {
                  className: 'dab-dir-list',
                  children: jsx(RemoteDirList, {
                    dirs: listing?.dirs, disabled: busy,
                    onNavigate: (dir) => browse(dir.path), onAction: (dir) => setPath(dir.path),
                  }),
                }),
              ],
            }),
            jsxs('div', {
              className: 'dab-inline-form',
              children: [
                jsx('input', {
                  className: 'dab-input', value: title, disabled: busy,
                  'aria-label': t('mounts.displayName'), placeholder: t('mounts.displayName'),
                  onChange: (event) => setTitle(event.target.value),
                }),
                jsx('button', {
                  className: 'dab-btn dab-btn-sm dab-btn-primary', type: 'submit', 'data-mount-submit-btn': '1',
                  disabled: busy || loading || !path.trim(), children: t('mounts.submitBtn'),
                }),
                button(t('common.cancel'), onCancel, { disabled: busy }),
              ],
            }),
          ],
        });
      }

      function HostMountsInline({ host, mounts, busyKey, onAddMount, onReattachMount, onRemoveMount }) {
        const { t } = useBridgeI18n();
        const broken = new Set(mounts.filter((mount) => !mount.inSidebar || !mount.anchorExists).map((mount) => mount.id));
        const previousBroken = useRef(broken);
        const [open, setOpen] = useState(broken.size > 0);
        const [adding, setAdding] = useState(false);
        const [confirm, setConfirm] = useState('');
        useEffect(() => {
          if ([...broken].some((id) => !previousBroken.current.has(id))) setOpen(true);
          previousBroken.current = broken;
        });
        const busy = Boolean(busyKey);
        return jsxs('details', {
          className: 'dab-list-item dab-host-mounts', 'data-host-mounts': host.id,
          open, onToggle: (event) => setOpen(event.currentTarget.open),
          children: [
            jsx('summary', { children: t('mounts.count', { count: mounts.length }) }),
            jsxs('div', {
              className: 'dab-mount-list',
              children: [
                ...mounts.map((mount) => {
                  const needsReattach = !mount.inSidebar || !mount.anchorExists;
                  return jsxs('div', {
                    className: 'dab-mount-row dab-row', 'data-mount-card': mount.id,
                    children: [
                      jsxs('div', {
                        title: mount.localAnchor ? t('mounts.localAnchorLabel') + mount.localAnchor : undefined,
                        children: [
                          jsx('strong', { children: mount.title || mount.id }),
                          jsx('div', { className: 'dab-muted dab-mono', children: mount.remotePath }),
                          needsReattach && jsx('div', {
                            className: 'dab-warning',
                            children: !mount.anchorExists
                              ? t('mounts.anchorMissing') + (mount.localAnchor ? ' · ' + mount.localAnchor : '')
                              : t('mounts.notInSidebar'),
                          }),
                        ],
                      }),
                      jsxs('div', {
                        className: 'dab-actions',
                        children: [
                          needsReattach && button(t(busyKey === 'mount-reattach:' + mount.id ? 'mounts.reattaching' : 'mounts.reattach'),
                            () => onReattachMount(mount.id), { disabled: busy, tone: 'primary', 'data-mount-reattach': mount.id }),
                          confirm === mount.id
                            ? button(t('mounts.confirmRemove'), async () => {
                                if (await onRemoveMount(mount.id)) setConfirm('');
                              }, { disabled: busy, tone: 'danger', 'data-mount-remove-confirm': mount.id })
                            : button(t('mounts.remove'), () => setConfirm(mount.id), { disabled: busy, 'data-mount-remove': mount.id }),
                          confirm === mount.id && button(t('common.cancel'), () => setConfirm('')),
                        ],
                      }),
                    ],
                  }, mount.id);
                }),
                adding
                  ? jsx(MountForm, { host, busy, onAddMount, onCancel: () => setAdding(false) })
                  : jsx('div', {
                      children: button(t('mounts.addBtn'), () => setAdding(true), {
                        disabled: busy, 'data-mount-add-toggle': '1',
                      }),
                    }),
              ],
            }),
          ],
        });
      }

      module.exports = { HostMountsInline };
    };

    // --- module: ./settings-section.cjs ---
    __modules["./settings-section.cjs"] = function (require, module, exports) {
      'use strict';

      const React = require('react');
      const { jsx, jsxs } = require('react/jsx-runtime');
      const { useState, useEffect, useCallback, useRef } = React;
      const { apiCall, copyToClipboard } = require('./api.cjs');
      const { FolderOutlineIcon, DriveOutlineIcon, CheckCircleIcon, XCircleIcon } = require('./icons.cjs');
      const { SshHostPicker, HostCard } = require('./hosts-ui.cjs');
      const { useBridgeI18n, translateMessage } = require('./i18n.cjs');

      const ENGINES = { antigravity: 'Antigravity', codex: 'Codex' };
      const EFFORTS = new Set(['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra']);
      let triedLocalProbes = false;
      let settingsBusyKey = '';
      const settingsViews = new Set();
      let pendingPatch = null;
      let inFlightPatch = null;
      let autosaveTask = null;
      let autosaveSidebar = null;

      function publishMutation(key, next, succeeded = false) {
        settingsBusyKey = key;
        for (const view of settingsViews) view.syncMutation(key, next, succeeded);
      }

      function mergeSettingsPatch(base, patch) {
        if (!patch) return base;
        const merged = { ...base };
        for (const [key, value] of Object.entries(patch)) {
          merged[key] = value && typeof value === 'object' && !Array.isArray(value)
            ? mergeSettingsPatch(base?.[key], value)
            : value;
        }
        return merged;
      }

      function optimisticState(base) {
        return base && mergeSettingsPatch(mergeSettingsPatch(base, inFlightPatch), pendingPatch);
      }

      function publishAutosave(update) {
        for (const view of settingsViews) view.syncAutosave(update);
      }

      function enqueueAutosave(patch, sidebar) {
        pendingPatch = mergeSettingsPatch(pendingPatch, patch);
        if (sidebar) autosaveSidebar = sidebar;
        const starting = !autosaveTask;
        if (starting) {
          autosaveTask = Promise.resolve().then(async () => {
            let saved = true;
            let deferredRestart = false;
            while (pendingPatch) {
              inFlightPatch = pendingPatch;
              pendingPatch = null;
              let next;
              let error;
              try {
                const response = await apiCall('settings', inFlightPatch);
                if (response?.deferredRestart) deferredRestart = true;
                next = response.state ?? (await apiCall('state')).state;
              } catch (err) {
                saved = false;
                error = err;
                // The write may have reached the server even if the response was lost.
                try { next = (await apiCall('state')).state; } catch {}
              }
              inFlightPatch = null;
              publishAutosave({ next, error });
              // Turning off the shortcut can unmount the view that started the save.
              if (autosaveSidebar) {
                const preference = next?.ui?.showSidebarEntry;
                if (typeof preference === 'boolean') autosaveSidebar.confirmed = preference;
                const visible = pendingPatch?.ui?.showSidebarEntry ?? autosaveSidebar.confirmed;
                if (typeof visible === 'boolean') autosaveSidebar.apply(visible);
              }
            }
            autosaveSidebar = null;
            autosaveTask = null;
            publishAutosave({ saved, deferredRestart });
          });
        }
        publishAutosave({ starting });
        sidebar?.apply(patch.ui.showSidebarEntry);
      }

      function button(children, onClick, { tone = '', ...props } = {}) {
        return jsx('button', {
          type: 'button', className: 'dab-btn dab-btn-sm' + (tone ? ' dab-btn-' + tone : ''),
          onClick, children, ...props,
        });
      }

      function Toggle({ label, checked, onChange, disabled, title }) {
        return jsxs('label', {
          className: 'dab-toggle-label', title,
          children: [
            jsx('input', {
              className: 'dab-toggle', type: 'checkbox', role: 'switch',
              checked, 'aria-disabled': disabled || undefined,
              onChange: (e) => { if (!disabled) onChange(e.target.checked); },
            }),
            label,
          ],
        });
      }

      function EngineSettings({ id, engine, save, busy }) {
        const { t } = useBridgeI18n();
        const [expanded, setExpanded] = useState(false);
        const models = engine.models || [];
        const hidden = new Set(engine.hiddenModels || []);
        const visible = models.filter((model) => !hidden.has(model.id));
        const selected = visible.find((model) => model.id === engine.defaultModel) || visible[0];
        const disabled = busy || !engine.enabled;
        const efforts = selected?.efforts || [];
        const defaultEffort = selected?.defaultEffort || efforts[0]?.id || '';
        const selectModel = (id) => {
          const model = visible.find((item) => item.id === id);
          save({ defaultModel: id, defaultEffort: model?.defaultEffort || model?.efforts?.[0]?.id || '' });
        };

        return jsxs('div', {
          className: 'dab-list-item',
          children: [
            jsxs('div', {
              className: 'dab-engine-settings-row',
              children: [
                jsx(Toggle, { label: ENGINES[id], checked: Boolean(engine.enabled), disabled: busy, onChange: (enabled) => save({ enabled }) }),
                visible.length > 0 && jsx('select', {
                  className: 'dab-select',
                  'aria-label': t('settings.defaultModel', { engine: ENGINES[id] }),
                  value: selected?.id, disabled,
                  onChange: (e) => selectModel(e.target.value),
                  children: visible.map((model) => jsx('option', { value: model.id, children: model.name }, model.id)),
                }),
                efforts.length > 0 && jsx('select', {
                  className: 'dab-select',
                  'aria-label': t('settings.effort', { engine: ENGINES[id] }),
                  value: efforts.some((effort) => effort.id === engine.defaultEffort) ? engine.defaultEffort : defaultEffort,
                  disabled,
                  onChange: (e) => save({ defaultEffort: e.target.value }),
                  children: efforts.map((effort) => jsx('option', {
                    value: effort.id, children: EFFORTS.has(effort.id) ? t('effort.' + effort.id) : effort.name,
                  }, effort.id)),
                }),
                models.length > 0 && jsx('button', {
                  type: 'button', className: 'dab-link-btn', 'aria-expanded': expanded,
                  onClick: () => setExpanded(!expanded),
                  children: t('settings.modelCount', { visible: visible.length, total: models.length }) + (expanded ? ' ▴' : ' ▾'),
                }),
              ],
            }),
            expanded && jsxs('div', {
              className: 'dab-model-chips', 'data-model-visibility': id,
              children: [
                ...models.map((model) => {
                  const checked = !hidden.has(model.id);
                  const lastVisible = checked && visible.length <= 1;
                  return jsxs('button', {
                    type: 'button', className: 'dab-model-chip' + (checked ? '' : ' dab-model-chip-off'),
                    disabled: disabled || lastVisible, 'aria-pressed': checked,
                    title: lastVisible ? t('settings.keepModel') : undefined,
                    onClick: () => save((current) => {
                      const next = new Set(current.hiddenModels || []);
                      if (!next.has(model.id)) next.add(model.id);
                      else next.delete(model.id);
                      const firstVisible = current.models.find((item) => !next.has(item.id));
                      if (!firstVisible) return;
                      const patch = { hiddenModels: [...next] };
                      if (next.has(current.defaultModel)) {
                        patch.defaultModel = firstVisible.id;
                        patch.defaultEffort = firstVisible.defaultEffort || '';
                      }
                      return patch;
                    }),
                    children: [checked && jsx(CheckCircleIcon, { size: 12 }), model.name],
                  }, model.id);
                }),
                hidden.size > 0 && button(t('settings.showAllModels'), () => save({ hiddenModels: [] }), { disabled }),
              ],
            }),
          ],
        });
      }

      function CliPathField({ label, value, disabled, save }) {
        const { t } = useBridgeI18n();
        const [draft, setDraft] = useState(null);
        return jsxs('form', {
          className: 'dab-inline-form',
          onSubmit: async (event) => {
            event.preventDefault();
            if (draft !== null && !disabled && draft.trim() !== value && await save(draft.trim())) setDraft(null);
          },
          children: [
            jsxs('label', {
              className: 'dab-field',
              children: [
                jsx('span', { className: 'dab-label', children: label }),
                jsx('input', {
                  className: 'dab-input dab-mono', value: draft ?? value, disabled,
                  onChange: (e) => setDraft(e.target.value), placeholder: t('host.autoDetect'),
                }),
              ],
            }),
            jsx('button', {
              type: 'submit', className: 'dab-btn dab-btn-sm', disabled: disabled || draft === null || draft.trim() === value,
              children: t('common.save'),
            }),
          ],
        });
      }

      function LocalStorageSettings({ storage, busy, save }) {
        const { t } = useBridgeI18n();
        const [draft, setDraft] = useState(null);
        const [migrateStorage, setMigrateStorage] = useState(true);
        const [browsing, setBrowsing] = useState(false);
        const [listing, setListing] = useState(null);
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState('');
        const [preview, setPreview] = useState(null);
        const previewAbortRef = useRef(null);
        const cacheRoot = draft ?? storage.localCacheRoot;
        const candidate = cacheRoot.trim();
        const changed = candidate !== storage.localCacheRoot;
        const effectiveBase = storage.effectiveLocalCacheRoot;
        const currentPreview = preview?.path === candidate && preview.base === effectiveBase ? preview : null;

        const runPreview = useCallback(async (targetCandidate, base) => {
          previewAbortRef.current?.abort();
          const controller = new AbortController();
          previewAbortRef.current = controller;
          const { signal } = controller;
          try {
            const result = await apiCall('settings', {
              previewStorage: true, storage: { localCacheRoot: targetCandidate },
            }, { signal });
            if (!signal.aborted) setPreview({ path: targetCandidate, base, pathChanged: result.pathChanged });
          } catch (err) {
            if (!signal.aborted) setPreview({ path: targetCandidate, base, error: err });
          }
        }, []);

        useEffect(() => {
          if (!changed) {
            previewAbortRef.current?.abort();
            return;
          }
          const timer = setTimeout(() => {
            void runPreview(candidate, effectiveBase);
          }, 120);
          return () => {
            clearTimeout(timer);
            previewAbortRef.current?.abort();
          };
        }, [candidate, changed, effectiveBase, runPreview]);
        const loadDirectory = async (localPath) => {
          setLoading(true);
          setError('');
          try {
            const response = await apiCall('hosts/list-dirs', { hostId: 'local', localPath, showHidden: false });
            setListing(response.listing);
          } catch (err) {
            setError(err);
          } finally {
            setLoading(false);
          }
        };
        const select = (path) => {
          if (path.trim() !== candidate) setPreview(null);
          setDraft(path);
          setBrowsing(false);
        };

        return jsxs('div', {
          className: 'dab-list-item', 'data-storage-card': '1',
          children: [
            jsxs('label', {
              className: 'dab-field',
              children: [
                jsx('span', { className: 'dab-label', children: t('settings.storage') }),
                jsx('input', {
                  className: 'dab-input dab-mono', value: cacheRoot, disabled: busy,
                  placeholder: storage.defaultLocalAuthRoot, title: storage.effectiveLocalCacheRoot,
                  onChange: (e) => {
                    setDraft(e.target.value);
                    if (e.target.value.trim() !== candidate) setPreview(null);
                  },
                  onBlur: () => {
                    if (changed && !currentPreview) void runPreview(candidate, effectiveBase);
                  },
                }),
              ],
            }),
            jsxs('div', {
              className: 'dab-actions',
              children: [
                button(browsing ? t('common.close') : t('common.browse'), () => {
                  setBrowsing(!browsing);
                  if (!browsing) void loadDirectory(cacheRoot.trim() || storage.effectiveLocalCacheRoot);
                }, { disabled: busy, 'aria-expanded': browsing }),
                cacheRoot.trim() && button(t('settings.restoreDefault'), () => select(''), { disabled: busy }),
                button(t('common.save'), async () => {
                  if (await save({ storage: { localCacheRoot: candidate }, migrateStorage })) {
                    setDraft(null);
                    setBrowsing(false);
                  }
                }, { disabled: busy || !changed || !currentPreview || Boolean(currentPreview.error) }),
              ],
            }),
            changed && currentPreview?.error && jsxs('div', {
              role: 'alert',
              className: 'dab-probe-error',
              'data-storage-error': '1',
              children: [jsx(XCircleIcon, { size: 14 }), translateMessage(currentPreview.error)],
            }),
            changed && currentPreview?.pathChanged && jsxs('label', {
              className: 'dab-switch',
              children: [
                jsx('input', {
                  type: 'checkbox', checked: migrateStorage, disabled: busy, onChange: (e) => setMigrateStorage(e.target.checked),
                }),
                t('settings.copyStorage'),
              ],
            }),
            browsing && jsxs('div', {
              className: 'dab-dir-browser',
              children: [
                jsxs('div', {
                  className: 'dab-row',
                  children: [
                    jsx('span', { className: 'dab-mono', children: listing?.isVirtualRoot ? t('common.thisPc') : listing?.currentPath }),
                    jsxs('div', {
                      className: 'dab-actions',
                      children: [
                        listing?.parentPath && button(t('common.parentDir'), () => loadDirectory(listing.parentPath), { disabled: loading || busy }),
                        listing?.currentPath && !listing.isVirtualRoot && button(t('common.select'), () => select(listing.currentPath), { disabled: loading || busy }),
                      ],
                    }),
                  ],
                }),
                error && jsx('div', { role: 'alert', children: translateMessage(error) }),
                loading ? jsx('span', { children: t('common.loading') }) : jsx('div', {
                  className: 'dab-dir-list',
                  children: (listing?.entries || []).map((ent) => jsxs('div', {
                    className: 'dab-dir-item',
                    children: [
                      jsxs('button', {
                        type: 'button', className: 'dab-dir-name-btn', title: ent.path, disabled: busy,
                        onClick: () => loadDirectory(ent.path),
                        children: [
                          jsx(ent.isDrive ? DriveOutlineIcon : FolderOutlineIcon, { size: 14 }),
                          jsx('span', { className: 'dab-dir-name-text', children: ent.name }),
                        ],
                      }),
                      !ent.isDrive && button(t('common.select'), () => select(ent.path), { disabled: busy }),
                    ],
                  }, ent.path)),
                }),
              ],
            }),
          ],
        });
      }

      function Maintenance({ state, busy, runAction, notify, loadState }) {
        const { t } = useBridgeI18n();
        const [confirm, setConfirm] = useState(false);
        const [restartStatus, setRestartStatus] = useState('');
        const restartController = useRef(null);
        useEffect(() => () => restartController.current?.abort(), []);

        const restartInfo = state.runtime?.restart || {};
        const restartSupported = restartInfo.supported === true;
        const restartReason = typeof restartInfo.reason === 'string' ? restartInfo.reason : '';
        const restartUnavailableKey = !restartSupported && restartReason && restartReason !== 'disabled'
          ? 'settings.restartUnavailable.' + restartReason
          : '';
        const activeTurns = Math.max(
          Number(state.runtime?.activeAgentTurns || 0),
          (state.runtime?.activeClients || []).reduce((sum, client) => sum + Number(client?.activeTurns || 0), 0),
        );
        const restart = () => runAction('restart-host', async () => {
          setConfirm(false);
          setRestartStatus('settings.restartSending');
          const controller = new AbortController();
          const { signal } = controller;
          restartController.current = controller;
          try {
            const result = await apiCall('runtime/restart', { confirm: true }, {
              headers: { 'x-dsh-bridge-restart': '1' }, signal,
            });
            const expectedOldBootId = result.bootId || state.runtime?.bootId;
            setRestartStatus('settings.restartWaiting');
            for (let attempt = 0; attempt < 40 && !signal.aborted; attempt += 1) {
              await new Promise((resolve) => {
                const finish = () => {
                  clearTimeout(timer);
                  signal.removeEventListener('abort', finish);
                  resolve();
                };
                const timer = setTimeout(finish, 1500);
                signal.addEventListener('abort', finish, { once: true });
              });
              if (signal.aborted) return;
              try {
                const probe = await apiCall('state', undefined, { signal });
                const nextBootId = probe.state?.runtime?.bootId;
                if (nextBootId && nextBootId !== expectedOldBootId && !signal.aborted) {
                  window.location.reload();
                  return;
                }
              } catch {
                // The server may be offline while it restarts.
              }
            }
            if (!signal.aborted) notify('err', 'settings.restartTimeout');
          } catch (err) {
            if (!signal.aborted) throw err;
          } finally {
            setRestartStatus('');
          }
        });

        return jsxs('div', {
          className: 'dab-list-item', 'data-maintenance': '1',
          children: [
            jsx('strong', { children: t('settings.maintenance') }),
            jsxs('div', {
              className: 'dab-row-left',
              children: [
                jsx('span', { children: t('settings.version', { version: state.version }) }),
                jsx('span', { className: 'dab-muted', children: t('settings.dataDir') }),
                jsx('code', { className: 'dab-mono', children: state.dataDir }),
                button(t('common.copy'), async () => {
                  try {
                    await copyToClipboard(state.dataDir);
                    notify('ok', 'common.copied');
                  } catch {
                    notify('err', 'common.copyFailed');
                  }
                }, { disabled: !state.dataDir }),
              ],
            }),
            jsxs('div', {
              className: 'dab-actions',
              children: [
                button(t('settings.reclaim'), () => runAction('reclaim', () => apiCall('runtime/reclaim', {}), 'settings.reclaimed'), { disabled: busy }),
                restartSupported && button(t('settings.restartDsh'), async () => {
                  if (!confirm) await loadState(true);
                  setConfirm(!confirm);
                }, {
                  disabled: busy || state.runtime.restart.restarting, 'data-host-restart-btn': '1', 'aria-expanded': confirm,
                }),
              ],
            }),
            restartSupported && confirm && jsxs('div', {
              className: 'dab-restart-confirm', 'data-host-restart-confirm': '1', 'data-active-warn': String(activeTurns > 0),
              children: [
                activeTurns > 0 ? t('settings.restartActive', { count: activeTurns }) : t('settings.restartWarning'),
                jsxs('div', {
                  className: 'dab-actions',
                  children: [
                    button(t('settings.confirmRestart'), restart, { tone: 'danger', disabled: busy }),
                    button(t('common.cancel'), () => setConfirm(false)),
                  ],
                }),
              ],
            }),
            restartUnavailableKey && jsx('div', {
              className: 'dab-muted dab-restart-note',
              'data-host-restart-reason': restartReason,
              children: t(restartUnavailableKey) !== restartUnavailableKey
                ? t(restartUnavailableKey)
                : (restartInfo.message || ''),
            }),
            restartStatus && jsx('span', { role: 'status', children: t(restartStatus) }),
          ],
        });
      }

      function ExternalAgentsSection({ variant = 'modal', onSidebarPreference }) {
        const { t } = useBridgeI18n();
        const [state, setState] = useState(null);
        const [loading, setLoading] = useState(true);
        const [busyKey, setBusyKey] = useState(settingsBusyKey);
        const [saving, setSaving] = useState(Boolean(autosaveTask));
        const [saved, setSaved] = useState(false);
        const [savedDeferred, setSavedDeferred] = useState(false);
        const [banner, setBanner] = useState(null);
        const [addingHost, setAddingHost] = useState(false);
        const active = useRef(false);
        const reading = useRef(false);
        const requestId = useRef(0);
        const confirmed = useRef(null);
        const pendingCodexHosts = useRef(new Set());

        const notify = useCallback((kind, key, params) => setBanner({ kind, message: { key, params } }), []);
        const notifyError = useCallback((err) => {
          setBanner({ kind: 'err', message: err });
        }, []);
        const applyState = useCallback((next) => {
          confirmed.current = next;
          const pending = new Set();
          for (const host of next.hosts || []) {
            const auth = host.auth?.codex;
            if (auth?.activeFlow && !auth.loggedIn) pending.add(host.id);
            else if (auth?.loggedIn && pendingCodexHosts.current.has(host.id)) {
              notify('ok', 'auth.codexCompleted', { host: host.name });
            }
          }
          pendingCodexHosts.current = pending;
          const visible = optimisticState(next);
          setState(visible);
          if (typeof visible?.ui?.showSidebarEntry === 'boolean') onSidebarPreference?.(visible.ui.showSidebarEntry);
        }, [notify, onSidebarPreference]);

        const loadState = useCallback(async (silent = false) => {
          if (settingsBusyKey || (silent && reading.current)) return;
          const id = ++requestId.current;
          reading.current = true;
          const isCurrent = () => active.current && requestId.current === id;
          if (!silent) setLoading(true);
          try {
            const data = await apiCall('state');
            if (!isCurrent()) return;
            applyState(data.state);
            const local = data.state.hosts?.find((host) => host.id === 'local');
            if (triedLocalProbes || !local || local.lastProbe || Object.values(local.lastProbes || {}).some(Boolean)) return;
            const enabled = Object.keys(ENGINES).filter((engine) => data.state.engines?.[engine]?.enabled);
            if (!enabled.length) return;
            triedLocalProbes = true;
            setLoading(false);
            await Promise.allSettled(enabled.map((engine) => apiCall('hosts/test', { hostId: local.id, engine, passive: true })));
            if (isCurrent()) {
              const refreshed = await apiCall('state');
              if (isCurrent()) applyState(refreshed.state);
            }
          } catch (err) {
            if (isCurrent() && !silent) notify('err', 'settings.refreshFailed', { detail: translateMessage(err) });
          } finally {
            if (requestId.current === id) reading.current = false;
            if (isCurrent()) setLoading(false);
          }
        }, [applyState, notify]);

        useEffect(() => {
          active.current = true;
          const finishRead = () => {
            requestId.current++;
            reading.current = false;
            setLoading(false);
          };
          const syncMutation = (key, next, succeeded) => {
            setBusyKey(key);
            if (key) {
              if (confirmed.current) finishRead();
              setSaved(false);
            }
            if (next) {
              finishRead();
              applyState(next);
            } else if (succeeded) {
              finishRead();
              void loadState(true);
            }
          };
          const syncAutosave = ({ next, error, saved = false, deferredRestart = false, starting }) => {
            if (next || error) finishRead();
            if (next) applyState(next);
            else setState(optimisticState(confirmed.current));
            if (starting) {
              setBanner(null);
              setSavedDeferred(false);
            }
            if (error) notifyError(error);
            setSaving(Boolean(autosaveTask));
            setSaved(saved && !settingsBusyKey);
            if (saved && !settingsBusyKey && deferredRestart) setSavedDeferred(true);
          };
          const view = { syncMutation, syncAutosave };
          settingsViews.add(view);
          void loadState();
          return () => {
            settingsViews.delete(view);
            active.current = false;
            requestId.current += 1;
            reading.current = false;
          };
        }, [applyState, loadState, notifyError]);

        const hasPendingCodexFlow = state?.hosts?.some((host) => host.auth?.codex?.activeFlow);
        useEffect(() => {
          if (!hasPendingCodexFlow) return;
          const timer = setInterval(() => loadState(true), 2500);
          return () => clearInterval(timer);
        }, [hasPendingCodexFlow, loadState]);

        const runAction = async (key, fn, success) => {
          if (settingsBusyKey) return false;
          publishMutation(key);
          setBanner(null);
          let next;
          let succeeded = false;
          try {
            // Let queued lightweight writes settle before starting a heavy mutation.
            await autosaveTask;
            const res = await fn();
            next = res?.state;
            succeeded = true;
            if (active.current && success) {
              const message = typeof success === 'function' ? success(res) : { key: success };
              if (message) setBanner({ kind: message.kind || 'ok', message });
            }
            return res || true;
          } catch (err) {
            if (active.current) notifyError(err);
            return false;
          } finally {
            publishMutation('', next, succeeded);
          }
        };
        const busy = Boolean(busyKey);
        const post = (key, endpoint, payload, success) => runAction(key, () => apiCall(endpoint, payload), success);
        const saveSettings = (patch) => {
          if (settingsBusyKey) return;
          const sidebar = typeof patch.ui?.showSidebarEntry === 'boolean' && onSidebarPreference
            ? { apply: onSidebarPreference, confirmed: confirmed.current?.ui?.showSidebarEntry }
            : null;
          enqueueAutosave(patch, sidebar);
        };
        const enginePatch = (id, update) => {
          const patch = typeof update === 'function' ? update(optimisticState(confirmed.current).engines[id]) : update;
          if (patch) saveSettings({ engines: { [id]: patch } });
        };
        const hosts = state?.hosts || [];
        const local = hosts.find((host) => host.type === 'local');
        const addHost = (payload) => runAction('add-host:' + payload.sshTarget, async () => {
          const result = await apiCall('hosts/save', payload);
          if (active.current && result.state) applyState(result.state);
          if (active.current) setAddingHost(false);
          const engine = Object.keys(ENGINES).find((key) => state.engines?.[key]?.enabled);
          if (!engine || !result.host?.id) return result;
          try {
            return await apiCall('hosts/test', { hostId: result.host.id, engine });
          } catch (err) {
            if (active.current) notifyError(err);
            return result;
          }
        });

        return jsxs('div', {
          className: 'dab-root dab-settings-' + variant, 'data-settings-section': 'external-agents',
          children: [
            jsxs('div', {
              className: 'dab-header',
              children: [
                variant === 'page' && jsx('h2', { className: 'dab-title', children: t('nav.title') }),
                jsxs('div', {
                  className: 'dab-header-actions',
                  children: [
                    jsx('span', {
                      role: 'status', className: 'dab-muted',
                      children: saving
                        ? t('common.saving')
                        : loading
                          ? t('common.loading')
                          : saved
                            ? t(savedDeferred ? 'settings.savedDeferred' : 'settings.saved')
                            : '',
                    }),
                    button(t('common.refresh'), () => loadState(false), { disabled: busy || loading }),
                  ],
                }),
              ],
            }),
            banner && jsxs('div', {
              className: 'dab-banner dab-banner-' + banner.kind, role: banner.kind === 'err' ? 'alert' : 'status',
              children: [
                translateMessage(banner.message),
                button(t('common.close'), () => setBanner(null)),
              ],
            }),
            state && jsxs('section', {
              className: 'dab-section',
              children: [
                jsx('h3', { className: 'dab-section-title', children: t('settings.sectionEngines') }),
                jsxs('div', {
                  className: 'dab-card dab-list',
                  children: [
                    ...Object.keys(ENGINES).filter((id) => state.engines?.[id]).map((id) => jsx(EngineSettings, {
                      id, engine: state.engines[id], busy, save: (patch) => enginePatch(id, patch),
                    }, id)),
                    jsx('div', {
                      className: 'dab-list-item', 'data-subagent-bridge-card': '1',
                      children: jsx(Toggle, {
                        label: t('settings.native'),
                        title: t(state.subagents?.dshSupported === false ? 'settings.nativeUnavailable' : 'settings.nativeHint'),
                        disabled: busy,
                        checked: state.subagents?.enabled !== false,
                        onChange: (enabled) => saveSettings({ subagents: { enabled } }),
                      }),
                    }),
                    jsx('div', {
                      className: 'dab-list-item', 'data-automation-bridge-card': '1',
                      children: jsx(Toggle, {
                        label: t('settings.automation'),
                        title: t('settings.automationHint'),
                        disabled: busy,
                        checked: state.automation?.enabled === true,
                        onChange: (enabled) => saveSettings({ automation: { enabled } }),
                      }),
                    }),
                  ],
                }),
              ],
            }),
            state && jsxs('section', {
              className: 'dab-section',
              children: [
                jsxs('div', {
                  className: 'dab-section-head',
                  children: [
                    jsx('h3', { className: 'dab-section-title', children: t('settings.sectionHosts') }),
                    !addingHost && button(t('settings.addSshHost'), () => setAddingHost(true), { disabled: busy }),
                  ],
                }),
                addingHost && jsx(SshHostPicker, {
                  sshConfig: state.sshConfig, defaultProxy: [local?.env?.HTTPS_PROXY, local?.env?.HTTP_PROXY].find((value) => value && value !== '[redacted]'),
                  busyKey, onQuickAdd: addHost, onManualAdd: addHost,
                  onRefreshSsh: () => loadState(true), onCancel: () => setAddingHost(false),
                }),
                !hosts.some((host) => host.type === 'ssh') && !addingHost && jsx('div', {
                  className: 'dab-muted', children: t('settings.noSshHosts'),
                }),
                ...hosts.map((host) => jsx(HostCard, {
                  host, busyKey, enginesEnabled: state.engines,
                  mounts: (state.mounts || []).filter((mount) => mount.hostId === host.id),
                  onNotify: notify,
                  onTest: (hostId, engine) => post('test:' + hostId + ':' + engine, 'hosts/test', { hostId, engine }),
                  onStartLogin: (hostId, engine, opts = {}) => post(
                    'auth-start:' + hostId + ':' + engine, 'auth/start', { hostId, engine, ...opts },
                    (res) => res.flow?.completed ? { key: 'auth.loggedIn' } : null,
                  ),
                  onSubmitLogin: (hostId, engine, flowId, codeOrUrl) => post(
                    'auth-submit:' + hostId + ':' + engine, 'auth/submit', { flowId, codeOrUrl }, 'auth.loggedIn',
                  ),
                  onCancelLogin: (hostId, engine, flowId) => post('auth-cancel:' + hostId + ':' + engine, 'auth/cancel', { hostId, engine, flowId }),
                  onLogout: (hostId, engine) => post(
                    'auth-logout:' + hostId + ':' + engine, 'auth/logout', { hostId, engine },
                    (res) => res.result?.warning
                      ? { kind: 'warn', key: 'auth.logoutWarning', params: { detail: res.result.warning } }
                      : { key: 'auth.logoutDone' },
                  ),
                  onSaveEdit: (payload) => post(
                    'save-host:' + host.id, 'hosts/save', payload,
                    (res) => ({ key: res?.deferredRestart ? 'settings.savedDeferred' : 'settings.saved' }),
                  ),
                  onDelete: (hostId) => post('delete-host:' + hostId, 'hosts/delete', { hostId, force: true }, 'host.removed'),
                  onMigrateRemoteAuth: (hostId) => post(
                    'migrate-remote-auth:' + hostId, 'hosts/migrate-remote-auth', { hostId, copyExisting: true }, 'host.upgraded',
                  ),
                  onAddMount: (payload) => post('mount-add', 'mounts/add', payload, 'mounts.added'),
                  onReattachMount: (mountId) => post('mount-reattach:' + mountId, 'mounts/reattach', { mountId }, 'mounts.reattached'),
                  onRemoveMount: (mountId) => post(
                    'mount-remove:' + mountId, 'mounts/remove', { mountId },
                    (res) => res.result?.warning
                      ? { kind: 'warn', key: 'mounts.anchorKept' }
                      : { key: 'mounts.removed' },
                  ),
                }, host.id)),
              ],
            }),
            state && jsxs('details', {
              className: 'dab-advanced', 'data-advanced-settings': '1',
              children: [
                jsx('summary', { children: t('settings.advanced') }),
                jsxs('div', {
                  className: 'dab-card dab-list',
                  children: [
                    state.storage && jsx(LocalStorageSettings, {
                      storage: state.storage, busy,
                      save: (patch) => post('save-storage', 'settings', patch, 'settings.saved'),
                    }),
                    jsxs('div', {
                      className: 'dab-list-item',
                      children: [
                        jsx('strong', { children: t('settings.cliPaths') }),
                        ...Object.keys(ENGINES).filter((id) => state.engines?.[id]).map((id) => jsx(CliPathField, {
                          label: ENGINES[id], value: state.engines[id].defaultCliPath || '', disabled: busy,
                          save: (defaultCliPath) => post(
                            'save-cli:' + id, 'settings', { engines: { [id]: { defaultCliPath } } }, 'settings.saved',
                          ),
                        }, id)),
                      ],
                    }),
                    jsx('div', {
                      className: 'dab-list-item',
                      children: jsx(Toggle, {
                        label: t('settings.sidebarEntry'), checked: state.ui?.showSidebarEntry === true, disabled: busy,
                        onChange: (showSidebarEntry) => saveSettings({ ui: { showSidebarEntry } }),
                      }),
                    }),
                    jsx(Maintenance, { state, busy, runAction, notify, loadState }),
                  ],
                }),
              ],
            }),
          ],
        });
      }

      module.exports = { ExternalAgentsSection };
    };

    // --- module: ./directory-modal.cjs ---
    __modules["./directory-modal.cjs"] = function (require, module, exports) {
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
    };

    // --- module: ./btw-dock.cjs ---
    __modules["./btw-dock.cjs"] = function (require, module, exports) {
      'use strict';

      const React = require('react');
      const jsx = require('react/jsx-runtime');
      const { useState, useEffect, useCallback, useMemo, useRef } = React;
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

      /**
       * Lightweight client for v1.3+ native DSH `[BTW]` subagent nodes:
       * - Listens to `/api/agent-bridge/events` SSE for `open_subagent` notifications
       *   so `/btw` automatically focuses the native `subagentchat` tab in the right sidebar;
       * - Exposes `btw-node/*` helper actions for `BtwNodeActionDock`.
       */
      function createBtwNodeClient({ onOpenSubagentRequest } = {}) {
        const listeners = new Set();
        const knownBtwNodeIds = new Set();
        let eventSource = null;
        let reconnectTimer = null;
        let disposed = false;

        const notify = () => {
          for (const fn of listeners) {
            try { fn(); } catch {}
          }
        };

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
              if ((payload?.type === 'open-subagent' || payload?.type === 'open_subagent') && payload.childId) {
                knownBtwNodeIds.add(String(payload.childId));
                notify();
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
          subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
          },
          isKnownBtwNode(childId) {
            return Boolean(childId && knownBtwNodeIds.has(String(childId)));
          },
          markKnownBtwNode(childId) {
            if (!childId) return;
            const cid = String(childId);
            if (!knownBtwNodeIds.has(cid)) {
              knownBtwNodeIds.add(cid);
              notify();
            }
          },
          async getBtwNodeInfo(childId) {
            if (!childId) return { ok: true, isBtw: false };
            return apiCall('btw-node/info?childId=' + encodeURIComponent(String(childId)));
          },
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
            listeners.clear();
          },
        };
      }

      /**
       * Lightweight native dock rendered right above the composer ONLY inside `[BTW]`
       * native DSH child conversations (`subagentchat` tabs or focused BTW subagents).
       */
      function BtwNodeActionDock({ sessionId, ctx, sessions, btwClient }) {
        const { t } = useBridgeI18n();
        const [listSnap, setListSnap] = useState(() => sessions?.list?.getSnapshot?.() || { byId: {} });
        const [remoteInfo, setRemoteInfo] = useState(null);
        const [busyAction, setBusyAction] = useState('');
        const [feedback, setFeedback] = useState(null);
        const toastTimer = useRef(null);
        const toastMounted = useRef(false);
        useEffect(() => {
          toastMounted.current = true;
          return () => {
            toastMounted.current = false;
            clearTimeout(toastTimer.current);
          };
        }, []);
        const checkedRef = useRef('');

        useEffect(() => {
          if (!sessions?.list?.subscribe) return;
          const sync = () => {
            try {
              setListSnap(sessions.list.getSnapshot() || { byId: {} });
            } catch {}
          };
          sync();
          return sessions.list.subscribe(sync);
        }, [sessions]);

        useEffect(() => {
          if (!btwClient?.subscribe) return;
          return btwClient.subscribe(() => {
            setRemoteInfo((prev) => (prev ? { ...prev } : prev));
          });
        }, [btwClient]);

        const summary = sessionId ? listSnap?.byId?.[sessionId] : null;
        const subagentAddr = useMemo(() => {
          if (!sessionId || !sessions?.subagentAddress) return undefined;
          try {
            return sessions.subagentAddress(sessionId);
          } catch {
            return undefined;
          }
        }, [sessions, sessionId, listSnap]);

        const isSubagentSession = Boolean(subagentAddr || summary?.origin === 'subagent');
        const titleLooksBtw = /^\[BTW\b/i.test(String(summary?.displayTitle || ''));
        const knownLocalBtw = Boolean(sessionId && btwClient?.isKnownBtwNode?.(sessionId));

        useEffect(() => {
          if (!sessionId || !isSubagentSession) {
            setRemoteInfo(null);
            return;
          }
          if (checkedRef.current === sessionId) return;
          checkedRef.current = sessionId;
          let cancelled = false;
          btwClient?.getBtwNodeInfo?.(sessionId)
            .then((info) => {
              if (cancelled) return;
              setRemoteInfo(info || null);
              if (info?.isBtw) btwClient?.markKnownBtwNode?.(sessionId);
            })
            .catch(() => {});
          return () => { cancelled = true; };
        }, [sessionId, isSubagentSession, btwClient]);

        const isBtwNode = Boolean(
          isSubagentSession && (knownLocalBtw || titleLooksBtw || remoteInfo?.isBtw)
        );

        const showToast = useCallback((kind, message) => {
          if (!toastMounted.current) return;
          clearTimeout(toastTimer.current);
          setFeedback({ kind, message });
          toastTimer.current = setTimeout(() => setFeedback(null), 3200);
        }, []);
        const feedbackText = feedback ? translateMessage(feedback.message) : '';

        const parentSessionId = String(
          subagentAddr?.parentSessionId || summary?.parentId || remoteInfo?.parentSessionId || ''
        );
        const isRunning = Boolean(summary?.running);

        const handleFillParent = useCallback(async () => {
          if (!sessionId || busyAction) return;
          setBusyAction('fill');
          setFeedback(null);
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
        }, [sessionId, busyAction, btwClient, parentSessionId, ctx, sessions, showToast]);

        const handleSendBack = useCallback(async () => {
          if (!sessionId || busyAction) return;
          setBusyAction('send');
          setFeedback(null);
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
        }, [sessionId, busyAction, btwClient, parentSessionId, showToast]);

        const handlePromote = useCallback(async () => {
          if (!sessionId || busyAction || isRunning) return;
          if (typeof sessions?.fork !== 'function') {
            showToast('err', { key: 'btw.forkUnavailable' });
            return;
          }
          setBusyAction('promote');
          setFeedback(null);
          try {
            const newId = await sessions.fork({ sessionId, increaseTitle: true });
            const cleanTitle = stripBtwPrefixTitle(summary?.displayTitle || remoteInfo?.label);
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
            } else {
              sessions.open?.(newId);
            }
            showToast('ok', { key: 'btw.promoted' });
          } catch (err) {
            showToast('err', err);
          } finally {
            setBusyAction('');
          }
        }, [sessionId, busyAction, isRunning, sessions, summary, remoteInfo, ctx, showToast]);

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
                  jsx.jsx('span', { className: 'dab-btw-dock-pill', children: t('btw.branchBadge') }),
                  feedback && jsx.jsx('span', {
                    role: feedback.kind === 'err' ? 'alert' : 'status',
                    'aria-live': 'polite',
                    className: 'dab-btw-dock-msg ' + (feedback.kind === 'ok' ? 'dab-btw-dock-msg-ok' : 'dab-btw-dock-msg-err'),
                    title: feedbackText,
                    children: feedbackText,
                  }),
                ],
              }),
              jsx.jsxs('div', {
                className: 'dab-btw-dock-actions',
                children: [
                  jsx.jsx('button', {
                    type: 'button',
                    className: 'dab-btw-dock-btn dab-btw-dock-btn-primary',
                    'data-dab-btw-fill': '1',
                    disabled: Boolean(busyAction) || isRunning,
                    title: t('btw.insertToMainTitle'),
                    onClick: () => void handleFillParent(),
                    children: busyAction === 'fill' ? t('btw.working') : t('btw.insertToMain'),
                  }),
                  jsx.jsx('button', {
                    type: 'button',
                    className: 'dab-btw-dock-btn',
                    'data-dab-btw-sendback': '1',
                    disabled: Boolean(busyAction) || isRunning,
                    title: t('btw.sendToMainTitle'),
                    onClick: () => void handleSendBack(),
                    children: busyAction === 'send' ? t('btw.working') : t('btw.sendToMain'),
                  }),
                  jsx.jsx('button', {
                    type: 'button',
                    className: 'dab-btw-dock-btn',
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
        BtwNodeActionDock,
      };
    };

    // --- module: ./tool-rows.cjs ---
    __modules["./tool-rows.cjs"] = function (require, module, exports) {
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
    };

    // --- module: ./entry.cjs ---
    __modules["./entry.cjs"] = function (require, module, exports) {
      'use strict';

      const jsx = require('react/jsx-runtime');
      const { acquireStyle } = require('./styles.cjs');
      const { apiCall } = require('./api.cjs');
      const { attachLocaleService, t } = require('./i18n.cjs');
      const { ExternalAgentIcon } = require('./icons.cjs');
      const { ExternalAgentsSection } = require('./settings-section.cjs');
      const { UnifiedDirectoryFlow } = require('./directory-modal.cjs');
      const {
        SUBAGENT_CHAT_KIND,
        buildSubagentChatAddress,
        createBtwNodeClient,
        BtwNodeActionDock,
      } = require('./btw-dock.cjs');
      const {
        EXT_TOOL_EVENT_TYPE,
        LEGACY_EXT_TOOL_EVENT_TYPE,
        EXT_TOOL_NODE_KIND,
        mergeExternalToolState,
        ExternalToolNodeView,
      } = require('./tool-rows.cjs');

      const PANEL_ID = 'external-agents';

      const BRIDGE_APPROVAL_IDS = new Set([
        'acp-permission',
        'codex-cmd-approval',
        'codex-file-approval',
        'bridge-automation-permission',
      ]);

      function selectBridgeApproval(pending) {
        if (pending?.kind !== 'question' || !Array.isArray(pending.questions) || pending.questions.length !== 1) {
          return null;
        }
        const item = pending.questions[0];
        if (!item || !BRIDGE_APPROVAL_IDS.has(item.id) || item.intent?.kind !== 'approval') {
          return null;
        }
        return { pending, item, intent: item.intent };
      }

      function BridgeApprovalCard({ matched, resolveText, renderFactorySlot }) {
        const { pending, item, intent } = matched;
        const always = intent.always;
        const answer = (label) => pending.answer({ answers: [{ id: item.id, selected: [label] }] });
        const title = intent.display?.question
          ? resolveText(intent.display.question)
          : item.question;
        const description = item.detail !== undefined
          ? (intent.display?.detail ? resolveText(intent.display.detail) : item.detail)
          : undefined;
        const allowLabel = intent.display?.approve
          ? resolveText(intent.display.approve)
          : undefined;

        return renderFactorySlot('conversation.approval.card', {
          requestKey: pending.key,
          title,
          ...(description !== undefined ? { description } : {}),
          ...(intent.subject !== undefined ? { subject: intent.subject } : {}),
          ...(allowLabel !== undefined ? { allowLabel } : {}),
          canAnswer: () => {
            try {
              const snap = pending.snapshot?.();
              if (!snap) return true;
              return snap.channel !== 'none' && !snap.closed;
            } catch {
              return true;
            }
          },
          onAllow: () => answer(intent.approve),
          onReject: () => answer(intent.reject),
          ...(always !== undefined ? { onAlways: () => answer(always) } : {}),
        });
      }

      function ExternalAgentsMainView({ onSidebarPreference }) {
        return jsx.jsx('div', {
          className: 'dab-main-view',
          'data-main-view': PANEL_ID,
          children: jsx.jsx('div', {
            className: 'dab-main-view-inner',
            children: jsx.jsx(ExternalAgentsSection, { variant: 'page', onSidebarPreference }),
          }),
        });
      }

      const inject = ['slots'];

      function apply(ctx) {
        ctx.effect(() => acquireStyle(), 'dsh-agent-bridge: styles');

        // Bind to DSH native `ctx.locale` when mounted so language toggles in
        // General Settings immediately switch our plugin's UI between zh & en.
        ctx.inject(['locale'], (locCtx) => {
          locCtx.effect(
            () => attachLocaleService(locCtx.locale),
            'dsh-agent-bridge: native locale dictionaries'
          );
        });

        let sidebarDisposers = [];
        let disposed = false;
        let preferenceUpdated = false;
        const disposeSlot = (registration) => {
          try {
            if (typeof registration === 'function') registration();
            else registration?.dispose?.();
          } catch {}
        };
        const registerDynamicSlot = (slotName, meta, component) => {
          let active = true;
          let unregister = null;
          const scope = ctx.slots.inject(slotName, (slotCtx) => {
            if (!active) return;
            unregister = (slotCtx?.slots || ctx.slots).register(meta, component);
          });
          return () => {
            if (!active) return;
            active = false;
            disposeSlot(unregister);
            if (scope !== unregister) disposeSlot(scope);
          };
        };
        const removeSidebar = () => {
          for (const dispose of sidebarDisposers.splice(0).reverse()) dispose();
        };
        const applySidebar = (enabled) => {
          if (disposed || enabled === (sidebarDisposers.length > 0)) return;
          if (!enabled) {
            removeSidebar();
            return;
          }
          sidebarDisposers = [
            registerDynamicSlot('main',
              { name: 'main', key: PANEL_ID },
              () => jsx.jsx(ExternalAgentsMainView, { onSidebarPreference }),
            ),
            registerDynamicSlot('sidebar.panellist',
              { name: 'sidebar.panellist', id: PANEL_ID, order: 35, label: () => t('nav.title') },
              ExternalAgentIcon,
            ),
          ];
        };
        const onSidebarPreference = (enabled) => {
          preferenceUpdated = true;
          applySidebar(enabled);
        };

        ctx.effect(() => {
          const controller = new AbortController();
          void apiCall('state', undefined, { signal: controller.signal }).then(({ state }) => {
            if (!preferenceUpdated) applySidebar(state?.ui?.showSidebarEntry === true);
          }).catch(() => {});
          return () => {
            disposed = true;
            controller.abort();
            removeSidebar();
          };
        }, 'dsh-agent-bridge: sidebar preference');

        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: PANEL_ID,
              order: 35,
              label: () => t('nav.title'),
            },
            () => jsx.jsx(ExternalAgentsSection, { variant: 'modal', onSidebarPreference })
          )
        );

        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register(
            {
              name: 'settings.section.icon',
              id: PANEL_ID,
            },
            ExternalAgentIcon
          )
        );

        // Register native monochrome chat rows for external Agent tool calls
        // (`plugin:agent-bridge/tool` + legacy `agent-bridge/tool`)
        ctx.inject(['uiConversation'], (convCtx) => {
          const matchExtTool = (event) => {
            const cid = event?.data?.callId;
            if (!cid) return null;
            return {
              id: String(cid),
              role: event?.data?.phase === 'start' ? 'start' : 'update',
            };
          };
          convCtx.effect(
            () =>
              convCtx.uiConversation.events.register({
                kind: EXT_TOOL_NODE_KIND,
                target: 'chat',
                match: {
                  [EXT_TOOL_EVENT_TYPE]: matchExtTool,
                  [LEGACY_EXT_TOOL_EVENT_TYPE]: matchExtTool,
                },
                start: (_context, match) => mergeExternalToolState(null, match.event),
                update: (context, match) => mergeExternalToolState(context.state, match.event),
                publication: () => 'immediate',
                buildViewNode: (context) => {
                  const current = context.current?.get?.('chat');
                  let state = context.state;
                  if (!state && Array.isArray(context.matches) && context.matches.length > 0) {
                    for (const m of context.matches) {
                      state = mergeExternalToolState(state, m.event);
                    }
                  }
                  if (!state || !state.callId) return current ?? null;
                  const anchorSeq = context.start?.event?.seq ?? state.seq ?? context.matches?.[0]?.event?.seq ?? 0;
                  const location = context.start?.location ?? context.matches?.[0]?.location ?? { kind: 'unresolved' };
                  if (
                    current &&
                    current.data === state &&
                    current.anchorSeq === anchorSeq &&
                    current.location === location
                  ) {
                    return current;
                  }
                  return {
                    key: context.key,
                    kind: EXT_TOOL_NODE_KIND,
                    id: context.id,
                    target: 'chat',
                    anchorSeq,
                    location,
                    visibility: 'visible',
                    data: state,
                  };
                },
              }),
            'dsh-agent-bridge: ext-tool conversation node'
          );
        });

        ctx.slots.inject('conversation.chat.node', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.node',
              key: EXT_TOOL_NODE_KIND,
            },
            ExternalToolNodeView
          )
        );

        // Render external agent permission approvals via DSH's native `conversation.approval.card`
        // (same official pattern used by `@deepseek-ai/dsh-cua`) instead of generic `QuestionFlow`.
        ctx.slots.inject('conversation.composer', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer',
              priority: -1,
              select: ({ pendingInteraction }) => selectBridgeApproval(pendingInteraction),
              inject: () => ({
                resolveText: (text) => {
                  if (!text) return '';
                  if (typeof text === 'string') return text;
                  try {
                    const locSvc = typeof ctx.get === 'function' ? ctx.get('locale') : ctx.locale;
                    if (typeof locSvc?.resolveText === 'function') {
                      return locSvc.resolveText(text);
                    }
                  } catch {}
                  return text.en || text.zh || Object.values(text)[0] || '';
                },
              }),
            },
            BridgeApprovalCard
          )
        );

        // Enhance native workspace "+" directory picker with unified Local + Remote SSH tabs
        ctx.inject(['uiWorkspace'], (wsCtx) => {
          const injected = () => {
            const desktopPicker = typeof globalThis !== 'undefined' ? globalThis.__DSH_DIRECTORY_PICKER__ : undefined;
            const hasNativeDesktopPicker = Boolean(desktopPicker && typeof desktopPicker.pick === 'function');
            return {
              listDirectory: (p, signal) => wsCtx.uiWorkspace.listDirectory(p, signal),
              createDirectory: (p, name) => wsCtx.uiWorkspace.createDirectory(p, name),
              hasNativeDesktopPicker,
              pickNativeDirectory: hasNativeDesktopPicker ? () => desktopPicker.pick() : null,
            };
          };
          const registerFlow = (slotName) =>
            wsCtx.slots.inject(slotName, () =>
              wsCtx.slots.register(
                { name: slotName, priority: -10, inject: injected },
                UnifiedDirectoryFlow
              )
            );
          registerFlow('sidebar.workspaces.directoryFlow');
          registerFlow('conversation.hero.workspace.directoryFlow');
          registerFlow('workspace.picker.directoryFlow');
        });

        // Native `[BTW]` subagent tab auto-opener (legacy self-built `/btw` sidebar retired in v1.5)
        let officialSidebarCtrl = null;
        let sessionsSvc = null;

        const pendingSidebarOpens = new Set();
        let sidebarOpenerDisposed = false;
        ctx.effect(() => () => {
          sidebarOpenerDisposed = true;
          for (const cancel of pendingSidebarOpens) cancel();
        }, 'dsh-agent-bridge: cancel pending subagent opens');

        const openSubagentInRightSidebar = ({ parentSessionId, childId, mode = 'continuable' } = {}) => {
          if (sidebarOpenerDisposed || !parentSessionId || !childId) return;
          const addr = buildSubagentChatAddress(parentSessionId, childId, mode);
          const open = () => {
            if (sidebarOpenerDisposed) return;
            if (typeof officialSidebarCtrl?.openResource === 'function') {
              try {
                officialSidebarCtrl.openResource(addr, { kind: SUBAGENT_CHAT_KIND });
                if (officialSidebarCtrl.isExpanded?.() === false) officialSidebarCtrl.toggleExpanded?.();
                return;
              } catch {}
            }
            try {
              const target = { parentSessionId, childSessionId: childId, mode };
              const workspace = ctx.get?.('uiWorkspace');
              if (typeof workspace?.openSession === 'function') workspace.openSession(target);
              else sessionsSvc?.openSubagent?.(target);
            } catch {}
          };
          const isReady = () => {
            try {
              const row = sessionsSvc?.list?.getSnapshot?.()?.byId?.[childId];
              if (!row) return false;
              const subLabel = row.projectionValues !== undefined
                ? row.projectionValues?.subagent?.label?.trim?.()
                : row.displayTitle?.trim?.();
              return Boolean(subLabel && subLabel !== childId);
            } catch {
              return false;
            }
          };
          const refresh = () => {
            try { sessionsSvc?.refreshSubagents?.(parentSessionId)?.catch?.(() => {}); } catch {}
            try { sessionsSvc?.refreshProjections?.(childId)?.catch?.(() => {}); } catch {}
            try { sessionsSvc?.refreshProjections?.(parentSessionId)?.catch?.(() => {}); } catch {}
          };

          refresh();
          if (!sessionsSvc || isReady()) {
            open();
            return;
          }
          let unsubscribe;
          let pollTimer;
          let timeout;
          const cancel = () => {
            if (!pendingSidebarOpens.delete(cancel)) return false;
            clearTimeout(timeout);
            clearInterval(pollTimer);
            try { unsubscribe?.(); } catch {}
            return true;
          };
          const finish = () => {
            if (cancel()) open();
          };
          const check = () => {
            if (isReady()) finish();
          };
          pendingSidebarOpens.add(cancel);
          pollTimer = setInterval(() => {
            refresh();
            check();
          }, 180);
          timeout = setTimeout(finish, 2500);
          try {
            unsubscribe = sessionsSvc.list?.subscribe?.(check);
            if (!pendingSidebarOpens.has(cancel)) unsubscribe?.();
          } catch {}
        };

        const btwClient = createBtwNodeClient({
          onOpenSubagentRequest: (info) => openSubagentInRightSidebar(info),
        });
        ctx.effect(() => () => btwClient.dispose(), 'dsh-agent-bridge: btw node event stream');

        ctx.inject(['sessions'], (sessCtx) => {
          sessionsSvc = sessCtx.sessions;
          sessCtx.slots.inject('conversation.input.dock', () =>
            sessCtx.slots.register(
              {
                name: 'conversation.input.dock',
                id: 'dsh-agent-bridge-btw-actions',
                order: 5,
                inject: (sessionId) => ({
                  sessionId,
                  ctx: sessCtx,
                  sessions: sessCtx.sessions,
                  btwClient,
                }),
              },
              BtwNodeActionDock
            )
          );
          sessCtx.effect(() => () => {
            if (sessionsSvc === sessCtx.sessions) sessionsSvc = null;
          }, 'dsh-agent-bridge: sessions binding');
        });

        // Observe right sidebar controller solely to open native `subagentchat` tabs for `/btw`
        ctx.inject(['sidebarRight'], (srCtx) => {
          officialSidebarCtrl = srCtx.sidebarRight;
          srCtx.effect(() => () => {
            if (officialSidebarCtrl === srCtx.sidebarRight) officialSidebarCtrl = null;
          }, 'dsh-agent-bridge: sidebarRight controller');
        });
      }

      module.exports = { inject, apply };
    };

    const entry = __localRequire('./entry.cjs');
    const exports = {};
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    exports.inject = entry.inject;
    exports.apply = entry.apply;
    return exports;
  },
});
