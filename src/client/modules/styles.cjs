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
