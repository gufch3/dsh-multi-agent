# dsh-multi-agent

简体中文 | [English](./README.en.md)

在 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）原生会话中运行 Antigravity 或 Codex，支持本机与 SSH 远端主机独立登录、跨引擎原生子对话与只读 `/btw` 旁路问答。

## 界面预览

| 设置页与 SSH 主机管理 | 统一本机 / SSH 工作区目录选择器 |
| :---: | :---: |
| ![设置页与 SSH 主机管理](./assets/screenshot-settings.png) | ![统一本机 / SSH 工作区目录选择器](./assets/screenshot-directory.png) |

| 原生审批卡、单行工具轨迹与 `/btw` 旁路节点 |
| :---: |
| ![原生审批卡、单行工具轨迹与 /btw 旁路节点](./assets/screenshot-approval-btw.png) |

## 核心特性

- **双引擎。** 通过 `agy acp` 接入 Antigravity，或通过 `codex app-server` 接入 Codex。可按引擎选择默认模型、思考强度与可见模型。
- **精简设置。** 常用设置即改即存且不中断运行中的对话，高级选项按需展开，SSH 挂载集中在各主机卡片。客户端界面通过 DSH 的 `ctx.locale` 提供完整的英文与简体中文。
- **SSH 工作区。** 增强后的工作区目录选择器可浏览本机与 SSH 目录。支持从 `~/.ssh/config` 导入主机，也可手动输入 SSH 地址。打开已挂载的工作区时，会话自动路由到对应主机。
- **原生权限、审批卡与提问卡。** 将 DSH 权限预设与 Plan 模式映射到 ACP 和 Codex 策略，通过 DSH 原生审批卡与交互式提问卡响应权限请求和用户提问，并对同会话并发请求做 FIFO 串行排队。
- **原生子对话与自动化。** 通过 DSH 原生服务跨引擎、跨主机委派任务（`dsh_list_targets`、`dsh_spawn_subagent`、`dsh_send_subagent_message`）。独立的自动化开关默认关闭，可在提供相应服务的 profile 中启用持久化定时任务和后台监控（`dsh_schedule`、`dsh_job`）。
- **旁问。** `/btw <问题>` 在右侧栏打开原生只读 `[BTW]` 子对话，可继续追问而不唤醒原对话。通过输入栏上方的操作区将结果填入或发回原对话，也可将分支转为独立会话。可用 `/btw @codex <问题>` 等写法指定支持的引擎或主机。
- **主对话附件、原生变更卡片与可点击文件链接。** 两个引擎均支持图片与文件附件透传；回复中的本机 `file://` 链接自动转为 DSH 原生路径链接并在右侧栏精准跳行，SSH 远端文件通过工作区围栏只读接口直接在右侧栏原生 `ReadBlock` 标签页预览；当轮修改文件在回复正下方以 DSH 原生收起态变更卡片展示，悬停预览并在右侧栏原生 `DiffBlock` 标签页审查完整差异。

## 前置依赖

- Node.js `>=20`，以及 DSH `>=0.2.2-rc.1 <0.3.0`。
- 在实际运行引擎的本机或 SSH 主机上安装至少一个 CLI（`agy` 或 `codex`）。
- 使用 SSH 工作区时，DSH 主机需要 OpenSSH 客户端，远端需要 POSIX `sh` 和 `base64`。启用远端 MCP 时还需要 `python3`。

## 安装

使用 DSH Web 或 Desktop 实际运行的 profile，并选择以下一种方式。

1. **DSH Plugin Market。** 在 `dsh-market` 项目提供的市场（发行包名为 `dshmarket`）中，待插件上架后搜索 `dsh-multi-agent`，安装到当前 profile。[DSH Plugin Market](https://github.com/dsh-market/dsh-market)
2. **CLI 安装（npm 或 GitHub Release 预构建包）。** 将 `<profile>` 替换为实际使用的 profile（如 `web`）。[DSH CLI 参考](https://github.com/deepseek-ai/deepseek-harness/tree/master/apps/cli/reference)

   ```sh
   dsh plugin --profile <profile> add @gufch3/dsh-multi-agent
   ```

   也可直接安装 GitHub Release 预构建 `.tgz`（无需本地构建步骤）：

   ```sh
   dsh plugin --profile <profile> add https://github.com/gufch3/dsh-multi-agent/releases/download/v0.1.1/gufch3-dsh-multi-agent-0.1.1.tgz
   ```
3. **本地开发。** 在源码目录运行 `npm run build:client` 和 `npm pack`，然后用 `dsh plugin --profile <profile> add /path/to/gufch3-dsh-multi-agent-0.1.1.tgz` 安装生成的本地包。该方式使用包内的 [`cordis.patch.yml`](./cordis.patch.yml) 和客户端清单。仅调试后端时，也可将补丁中的两项复制到 profile 补丁中，并将插件项的 `name` 改为源码入口 URL，例如 `file:///path/to/dsh-multi-agent/src/index.js`。需要同时验证浏览器端时，使用打包后的插件。[DSH 插件包文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md)

插件包注册 **External Agent** 预设，并为工作区目录选择器增加 SSH 浏览能力。profile 的默认预设与默认模型保持不变。左侧导航栏快捷入口默认关闭，可在 **高级设置** 开启。DSH 自重启（`enableHostRestart`）默认关闭。

## 快速上手

1. 打开 **设置 → 外部 Agent**，在 **引擎与模型** 启用已安装的引擎并选择模型。
2. 在 **主机** 中打开本机卡片或添加 SSH 主机。测试连接后，在对应主机独立登录该引擎。Codex 支持浏览器 OAuth、设备码和 API Key 登录。
3. 在 **添加工作区** 中选择本机目录，或已配置 SSH 主机上的目录。也可在 SSH 主机卡片管理挂载。在该工作区开启 **External Agent** 会话并选择外部模型。

## 安全与权限

外部 CLI 以本机 DSH 用户或远端 SSH 用户的身份运行。DSH 权限选项映射为 CLI 和协议层的控制。请选用可信的可执行文件与主机来处理工作区和附件。自动化需要主动开启。标准模式下，两种引擎的所有自动化写操作（任务启停与定时任务变更）均需经过服务端审批，Plan 模式直接拒绝。有关 SSH 隧道隔离、凭证路径、OAuth、重启护栏和漏洞上报的细节，见[安全政策](./SECURITY.md)。

## 排错与卸载

| 现象 | 检查方法 |
| --- | --- |
| SSH 密钥要求输入密码短语 | 用 `ssh-agent` 加载密钥，并确保 DSH 主机进程可以使用该 agent。以运行 DSH 的用户测试同一个 SSH 目标。 |
| 找不到 CLI | 检查运行引擎的主机上是否可以调用 `agy` 或 `codex`。如果 DSH 或非交互式 SSH 的 PATH 不同，在对应主机卡片填写 CLI 路径。 |
| Codex 浏览器登录无法绑定 1455 端口 | 释放 DSH 主机上的 1455 端口，或按界面提示提交回调 URL，也可尝试设备码。浏览器在另一台机器上时，使用回调 URL 或设备码。 |
| SSH 服务端设置了 `AllowTcpForwarding no` | 插件会自动重试无远端 MCP 的主对话。依赖远端隧道的子对话与自动化工具在该连接中不可用。 |

完整卸载步骤如下。

1. 备份需要保留的数据。在插件还可使用时，取消或删除通过插件创建的 DSH 定时和后台任务，在相关主机卡片退出登录并移除 SSH 挂载。
2. 对安装时选用的 profile 执行 `dsh plugin remove @gufch3/dsh-multi-agent`（若安装自早期 `v0.1.0` 包则包名为 `dsh-multi-agent`），或通过市场卸载。若通过补丁安装，则从 `cordis.patch.yml` 移除当时加入的两项。
3. 如需清除插件数据，删除配置中的 `dataDir`。默认位置为 `$DSH_HOME/plugins-data/dsh-multi-agent/`，未设置 `DSH_HOME` 时为 `~/.dsh/plugins-data/dsh-multi-agent/`。检查自定义的本机缓存与登录目录，以及迁移保留的副本。在各 SSH 主机上清理本次安装在 `~/.dsh-agent-bridge/auth/clients/<anonymousClientId>/<hostId>/` 下的引擎目录，并检查自定义或已迁移的旧目录。保留其他客户端的数据、CLI 原有配置和工作区文件。

## 本地开发

在源码的 Git 工作区运行以下命令，确保 Git 在 PATH 中。

```sh
npm run build:client
npm run check:client
npm test
```

代码结构与 PR 验收见源码中的[贡献指南](./CONTRIBUTING.md)。各版本变化见[更新日志](./CHANGELOG.md)。
