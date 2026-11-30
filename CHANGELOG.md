# Changelog

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-11-30

### Added

- **Dual external agent engines**: Connects Antigravity via `agy acp` and Codex via `codex app-server` inside native DeepSeek Harness conversations, with per-engine default model, reasoning effort, and model visibility controls.
- **Local & SSH remote hosts**: Supports independent per-host and per-engine credential isolation, `~/.ssh/config` host import, connection/CLI probing with persisted healthy summaries, inline account labels, and unified local/SSH workspace directory browsing and mounting.
- **Native DSH permission, approval & question cards**: Maps DSH permission presets (`read-only`, `workspace-write`, `danger-full-access`, custom presets, and Plan Mode) accurately to ACP and Codex policies; renders native DSH approval cards (`conversation.approval.card`) and interactive `ask_question` / `requestUserInput` prompts with per-session FIFO serialization.
- **Cross-engine subagents & opt-in automation**: Exposes loopback-authenticated MCP tools (and SSH `-R` reverse tunnels for remote hosts) to list targets, spawn/message native child conversations across engines and hosts, and optionally bridge native DSH schedules and background jobs with Standard-mode server-side approval.
- **Read-only `/btw` side threads**: Opens native read-only `[BTW]` child conversations in the right sidebar (`@codex`, `@gemini`, `@deepseek`, `@<host-or-mount>`), with dock actions to insert back, send back, or promote to a standalone conversation.
- **Main-chat attachments & compact tool trajectory**: Passes images and local/SSH file attachments to external engines and renders single-line collapsible localized tool rows with exit codes and error highlighting.
- **Bilingual UI & release hygiene**: Full English and Simplified Chinese localization via DSH's `ctx.locale`, compact auto-saving settings with collapsible advanced options, deferred process disposal during active turns, and automated Node.js 20/22 CI.
