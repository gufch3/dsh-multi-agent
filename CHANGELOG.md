# 更新日志 / Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 与 [语义化版本](https://semver.org/lang/zh-CN/) 规范。  
This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2026-12-01

### 中文

#### 变更审查与文件预览
- **回复下方显示文件变更卡片**：当轮修改的文件会以 DSH 原生收起态卡片显示在回复下方，悬停可预览改动，点击在右侧栏打开完整的差异审查标签页（已有 DSH 原生改动卡片时不再重复显示）。
- **SSH 远端文件右侧栏预览**：SSH 会话里的文件链接现在直接在右侧栏只读标签页中打开并高亮显示（仍受工作区路径限制），不再弹出旧版窗口。
- **本机 `file://` 链接直接跳行**：回复中的本机 `file://` 链接会自动转为 DSH 原生文件链接，点击即可在右侧栏打开并定位到对应行号。

#### 模型与上下文
- **模型列表自动刷新与保存**：启动后、每 6 小时、点击设置页刷新、测试主机连接或登录成功后，插件会自动拉取 Antigravity 和 Codex 的最新可用模型并保存到 `catalogs.json`；内置默认列表中已下线的模型也已清理。
- **更准确的上下文窗口与占用显示**：根据引擎返回的真实用量，按主机和模型记录上下文上限；首轮对话中会实时更新占用比例，同时修正了推理 Token 在非缓存输入中的计算。

#### 界面与稳定性
- **全面改用 DSH `0.2.2-rc.5` 原生组件**：工具调用行、目录选择器、设置页、主机与挂载管理和 `/btw` 操作栏全部改用 DSH 公开组件与主题颜色变量，去除了硬编码颜色，并删掉了旧版日志迁移脚本。
- **修复可选服务缺失时的报错**：修复 7 处访问未挂载 Cordis 可选服务时的写法，避免可选服务缺失时触发警告或异常。
- **修复界面细节**：修正引擎设置中「全部显示」按钮的显隐判断；切换界面语言时，已打开的差异审查标签页标题会即时更新。

### English

#### Change Review & File Previews
- **Native changed-files card below replies**: Edited files now appear under the reply in DSH's collapsed changed-files card with hover previews and click-to-open right-sidebar diff tabs (hidden automatically when DSH renders its own deliverables card).
- **Right-sidebar SSH file previews**: Clicking a file link in an SSH session now opens a syntax-highlighted read-only tab in the right sidebar—confined to the mounted workspace—instead of a modal dialog.
- **Line-jump local `file://` links**: Local `file://` links in replies convert to native DSH file links and jump straight to the target line in the right sidebar.

#### Models & Context
- **Automatic model list refresh and persistence**: Available Antigravity and Codex models are saved to `catalogs.json` and refreshed after startup, every 6 hours, on manual refresh, on host probe, and after sign-in. Retired fallback defaults have been removed.
- **Accurate context window and occupancy**: Context limits are learned per host and model from live engine usage, updated mid-turn on Turn 1, and corrected for reasoning tokens in uncached input counts.

#### UI & Stability
- **DSH `0.2.2-rc.5` native UI alignment**: Tool rows, the directory picker, settings, host/mount controls, and the `/btw` dock now use official DSH UI primitives and theme tokens with no hardcoded colors. Removed the legacy tool-log migration script.
- **Safe optional Cordis service lookups**: Fixed 7 fallback lookups so missing optional services never trigger Cordis getter warnings or errors.
- **UI fixes**: Fixed the visibility condition for the "Show all" models button, and updated open diff-review tab titles immediately when switching between Chinese and English.

## [0.1.0] - 2026-11-30

### 中文

- **双外部 Agent 引擎**：在 DSH 原生对话中接入 Antigravity（`agy acp`）和 Codex（`codex app-server`），支持按引擎配置默认模型、思考强度与可见模型。
- **本机与 SSH 远端主机**：按主机和引擎隔离登录态，支持导入 `~/.ssh/config`、连接与 CLI 检测、行内账号显示，以及本机与 SSH 工作区目录浏览和挂载。
- **原生权限、审批与提问**：将 DSH 权限预设与 Plan 模式映射为引擎策略，使用原生审批卡和提问卡处理交互，并按会话依次排队。
- **跨引擎子对话与可选自动化**：通过本地鉴权 MCP（远端经 SSH `-R` 转发）创建和联动原生子对话，并可按需开启定时任务与后台作业桥接。
- **只读 `/btw` 旁问**：在右侧栏打开只读 `[BTW]` 子对话（支持 `@codex`、`@gemini`、`@deepseek` 及主机/挂载名），支持填回、发回或转为独立对话。
- **主对话附件与工具记录**：支持向双引擎发送图片和本机/SSH 文件附件，以可折叠的单行记录展示工具调用、退出码与错误信息。
- **双语界面与运行保护**：随 DSH 语言切换完整中英文界面，活跃轮次期间延迟释放进程，附带 Node.js 20/22 CI 检查。

### English

- **Dual external agent engines**: Run Antigravity (`agy acp`) and Codex (`codex app-server`) inside native DSH conversations with per-engine default models, reasoning effort, and model visibility controls.
- **Local and SSH remote hosts**: Isolate credentials per host and engine, import `~/.ssh/config`, probe connections and CLIs, show signed-in accounts inline, and browse or mount local and SSH workspaces.
- **Native permissions, approvals, and questions**: Map DSH permission presets and Plan Mode to engine policies, and handle approvals and interactive questions through native DSH cards queued per session.
- **Cross-engine subagents and opt-in automation**: Spawn and message native child conversations across engines and hosts via loopback-authenticated MCP (over SSH `-R` for remote hosts), with opt-in schedules and background jobs.
- **Read-only `/btw` side threads**: Open read-only `[BTW]` child conversations in the right sidebar (`@codex`, `@gemini`, `@deepseek`, or host/mount targets) with dock actions to insert back, send back, or promote.
- **Attachments and compact tool rows**: Pass images and local/SSH files to both engines and show collapsible single-line tool rows with exit codes and error highlights.
- **Bilingual UI and lifecycle safety**: Full Simplified Chinese and English UI following `ctx.locale`, deferred process disposal during active turns, and Node.js 20/22 CI checks.
