# dsh-superpowers

[English](README.md) | 中文

一条命令把 [obra/superpowers](https://github.com/obra/superpowers) 装进 DeepSeek Harness：15 个技能进入每个会话的技能目录，每个会话的第一步附带一次 `using-superpowers` 开场提醒。npm 包名带 scope（`@haogooder/dsh-superpowers`），注册表名字不可能被抢注。

技能全部随包分发。加载时不下载任何东西，不在包外写任何文件，随包的每个技能字节都由 `UPSTREAM.json` 里的 `sha256` 摘要锁定。

## 你得到什么

- **是技能目录，不是塞进上下文的提示词。** 15 个技能通过 DSH 的技能注册表注册，模型在 `available_skills` 目录里看到它们，任务匹配时才用 `skill` 工具加载。没有被用到的技能正文不占上下文。
- **开场提醒，每个会话一次。** 会话第一步的 `agent/pre-step` 会收到上游自己的 bootstrap 文本（完整的 `using-superpowers` 正文，加上一行给子 agent 的豁免说明），以 `superpowers` 为来源的用户角色消息下发。后续步骤不会重复。
- **可核对来源。** `UPSTREAM.json` 记录上游仓库、版本，以及每个技能的 `sha256` 和文件清单；从 git 同步时还会带上 tag 与 commit。`LICENSE.superpowers` 是上游的 MIT 许可证。

包含技能（15 个全部原样取自上游）：

- `using-superpowers` — 会话入口：先查技能再动手；开场提醒指向的就是它
- `brainstorming` — 头脑风暴：任何创造性工作开始前，先探索意图、需求与设计
- `writing-plans` — 写计划：把需求整理成多步实施计划
- `executing-plans` — 执行计划：亲自按书面计划分步实施，带检查点
- `subagent-driven-development` — 子 agent 驱动开发：把计划中的独立任务派给子 agent 执行
- `dispatching-parallel-agents` — 并行派发：2 个以上互不依赖的任务并行处理
- `test-driven-development` — 测试驱动开发：先写失败的测试，再写实现
- `systematic-debugging` — 系统化调试：遇到 bug、测试失败或异常行为时先定位根因
- `verification-before-completion` — 完成前验证：先跑验证命令拿到证据，再宣称完成
- `requesting-code-review` — 请求代码评审：任务完成或合并前发起评审
- `receiving-code-review` — 接收评审意见：技术严谨地核实每条意见，不盲改
- `using-git-worktrees` — git worktree：为特性开发准备隔离工作区
- `finishing-a-development-branch` — 收尾分支：实现完成后选择合并、PR 或清理
- `writing-skills` — 编写技能：创建、修改、发布前验证技能本身
- `diagnosing-superpowers` — 诊断：会话结果不对劲时排查原因、构造 bug 报告

## 安装

三条路，结果一样。`dsh plugin` CLI 是 harness 自带的安装器，注册表和 tarball 两种装法都覆盖；agent 的 `plugin_manager` 工具在会话里做同样的事；两个都用不上时才手工改 profile。三条路装完的收尾也一样：**重启 DSH**（运行中的宿主只在启动时加载 profile 的插件，除非启用了 HMR 重新组合配置），然后**开一个新会话**才能看到技能。

### CLI：`dsh plugin add`

`dsh plugin` 是个薄的 pnpm 转发器：在 profile 目录里跑 pnpm，然后把 `dsh.profile.bundles` 与已安装状态对账——凡声明了 `dsh.bundle` 的依赖（本包就是）会被自动选入 bundle 列表：

```
dsh plugin --profile <profile> add @haogooder/dsh-superpowers                      # 从注册表
dsh plugin --profile <profile> add <路径>/haogooder-dsh-superpowers-7.1.0.tgz     # 从 tarball（scoped 包 npm pack 出来的文件名长这样）
```

spec 原样交给 pnpm，npm spec、git 源、tarball 路径都行；pnpm 必须在 `PATH` 上。tarball 路径务必用**绝对路径**——相对 spec 会被原样记录，profile 一挪就失效。`update <名字>` 替换已安装的 bundle；用裸 pnpm 装过的话，跑一次 `list` 就会触发对账。重启 DSH，再开新会话。

### Agent 工具：`plugin_manager`

按包名交给 `plugin_manager`：

```
plugin_manager  action: install_bundle  target: @haogooder/dsh-superpowers
```

DSH 会用 profile 配置的注册表解析 `@haogooder/dsh-superpowers`，在同一步里装包并选中 bundle。如果 profile 的默认注册表不是发布它的那个，加 `registry: <url>`。

`plugin_manager` 本身有前提：只在部分 preset 里启用（Standard、PTC、Creator；其余 Web preset 不启用），每个动作都需要完全访问权限或逐次批准，且安装靠 pnpm 落地，pnpm 必须在 `PATH` 上。未启用 HMR 时，完成的变更会以 `restart-required` 落地——重启 DSH，再开新会话。

注册表上有更新版本时，用 `plugin_manager` 的 `update_bundle` 原地替换；无 HMR 时同样要等下一次重启才生效。

这两条路底下做的是同样三件事：

1. pnpm 把包装进 profile 目录；
2. `@haogooder/dsh-superpowers` 进入 profile `package.json` 的 `dsh.profile.bundles`；
3. `superpowers` 这一行由本 bundle 自带的 patch 文件插入——profile 的 `cordis.patch.yml` 不用动。

### 离线：手工装

`dsh` CLI 和 agent 工具都用不上时才走这条：先在能拿到包的机器上产出 tarball——联网机器上从已发布的包 `npm pack @haogooder/dsh-superpowers`，或在本仓库 checkout 里 `npm pack`（会打印文件清单）——再把 `.tgz` 拷到目标机器。

在 profile 目录里跑 pnpm——**工作目录必须是 profile 目录**，它决定写哪个 `package.json` 和 `pnpm-lock.yaml`：

```
cd ~/.dsh/profiles/<profile>          # Windows: %USERPROFILE%\.dsh\profiles\<profile>
pnpm add "file:<tgz 的绝对路径>"
```

想待在其他目录就用 `pnpm add --dir <profile>`，两者写的是同样的 profile 文件。切忌在错误目录下不加 `--dir` 直接跑：pnpm 会去改那个目录的 manifest，profile 一点没变，而输出照样报告添加成功。

打包的 tarball 会装成 `node_modules` 下的真实目录，依赖能正常解析。tgz 路径务必用**绝对路径**：相对的 `file:` 会被原样记录，profile 一挪就失效。`pnpm add --offline` 只有在包的所有依赖都已在 pnpm store 里时才行；冷 store 会报 `Failed to fetch tarball for …`，所以即使只装 tarball，也要保证注册表可达（或事先把 store 填好）。

接着手工选中 bundle——把名字追加进 profile `package.json` 的既有数组：

```json
"dsh": { "profile": { "bundles": [ "……已有 bundle……", "@haogooder/dsh-superpowers" ] } }
```

除此之外什么都不用手挂。选中 bundle 这一步本身就会把本包自带的 `cordis.patch.yml` 作为 bundle 层并进来，由它插入 `superpowers` 行（行 `id` 是配置覆盖的目标，见[配置](#配置)；`name` 是包名）。不要把这一行再抄进 profile 的 `cordis.patch.yml`——同一个 id 会被挂载两次，每层一次。重启 DSH（尚未加载该 profile 的宿主会在启动时读到它），再开新会话。

### 确认安装

`dsh web --dump-config | grep -B1 -A2 superpowers` 会打印插入的行和提供它的层。新会话里，技能目录应列出那 15 个名字。两者都没有，说明安装没有落到应用实际运行的 profile（见[装到哪个 profile](#装到哪个-profile)）。

### 装到哪个 profile

`~/.dsh/profiles/` 下每个目录是一个 profile，装进哪个只影响哪个。要确认应用实际在用哪一个，读会话环境里的 `DSH_PROFILE_DIR`，或任务管理器里 `dsh-desktop-host` 命令行末尾的 profile 路径。**装到另一个 profile 上，看起来是安装成功，但应用里永远看不到**——这是最常见的“装了没反应”。

### 卸载

`plugin_manager` 的 `remove_bundle @haogooder/dsh-superpowers`（或取消勾选 bundle）会卸载并去掉选中项。`dsh plugin --profile <profile> remove @haogooder/dsh-superpowers` 只卸依赖——对账只会新增选中、不会清理过期项——所以还要手工把 `dsh.profile.bundles` 里过期的条目删掉。手工装的那份把上面两步倒着做：删掉数组项，再 `pnpm remove @haogooder/dsh-superpowers`。哪条路都不用清理 `cordis.patch.yml`：本 bundle 的行来自它自己的 patch 文件，profile 的 patch 层没有手工挂载的东西需要回写。未启用 HMR 的宿主在被移除的 bundle 上会一直运行到下一次重启为止；哪条路包外都不留残留：插件不写状态。

## 发布

这个 bundle 就是一个普通 npm 包，发布它才能让 `target: @haogooder/dsh-superpowers` 生效。

```
npm publish                      # 发布 package.json 里的版本
```

包名带 scope，而 scoped 包默认按私有发布；`package.json` 里的 `publishConfig.access: public` 让 `npm publish` 直接以公开方式发出，不用再附加 `--access public`。

每次发版都要 bump `version`，包括仅为同步新上游 tag 的发版（同步脚本会打印提醒）。插件市场从发布的 tarball 里读 `name`、`version`、`dsh.bundle`、`icon.svg` 和 `locale/*.json`，所以先 `npm pack` 并核对它打印的文件清单。`engines.dsh`（`>=0.3.0`）决定哪些 DSH 版本允许加载它。

## 配置

bundle 的 row id 是 `haogooder-superpowers`——刻意带上 scope 前缀：它是配置覆盖的锚点，这样保留上游裸 `superpowers` id 的 fork 也无法与它撞行：

```yaml
- id: haogooder-superpowers
  config:
    injectEntryReminder: false   # 保留技能，去掉第一步的开场提醒
```

该配置由插件的 `Config` schema 校验，类型写错会在激活时直接失败，而不是被静默忽略。行按 `id` 匹配；`id` 对不上任何行时只在日志里告警，拼错了覆盖不会生效也不会报错。

## 行为与限制

- 技能在你当前会话里运行，用这个会话本来就有的工具和凭据。本 bundle 不新增工具、不发起网络访问、不自己发起模型请求；它唯一加的上下文就是每会话一次的开场提醒。
- 提醒是每个 agent 一条用户角色消息。子 agent 是独立的 agent，会收到它自己的一份——上游的 `<SUBAGENT-STOP>` 一行正是这样传达到子 agent 的。
- 如果用户自己已有同名技能（例如 `~/.agents/skills/using-superpowers.md`），DSH 的注册表优先采用更近的用户层；本 bundle 只补上其它来源都没有提供的技能名，不会静默覆盖你已有的技能。
- 技能内容是上游的，包括“先调用技能再行动”这类指令。上游按平台适配的地方也点名了其他 harness——`using-superpowers` 列了 Claude Code、Codex、Pi、Antigravity、Hermes、Muse 的参考文件，唯独没有 DSH；派发子 agent 的几个技能也假设存在一个按 DSH 没有的名字调用的 subagent 工具，在 DSH 上使用时需要映射到你当前会话自己的工具。请像对待你交给 agent 的任何指令一样审阅它们。
- 已在 DeepSeek Harness 0.3.0-rc.2 + 上游 superpowers 7.1.0 上验证：把打包后的 `.tgz` 装进 profile，15 个技能都能通过注册表发布出来，开场提醒每会话只下发一次。
- 插件不 import 任何 Harness 包，因此按手工镜像了 `@deepseek-ai/dsh-skill` 的两个常量——打包技能的 rank（`BUNDLED_SKILL_RANK`，600）和技能名规则。`engines.dsh` 放行 0.3.0 及之后的版本（这两个常量是在 0.3.0-rc.2 上核对过的）；目标 DSH 更新时需要复核这两个常量。
- 开发态安装（profile 的 `package.json` 里用 `link:`）会按包的**真实路径**解析，不在任何 `node_modules` 下，因此找不到 `@deepseek-ai/schemastery`。测试 linked checkout 时请改用打包的 `.tgz`，或用 `plugin_manager` 装进 profile。

## 维护随包副本

```
node tools/sync-upstream.mjs --tag v7.2.0    # 从上游 tag 重新同步
node tools/sync-upstream.mjs                 # 或从本地的 obra/superpowers checkout 同步
node tools/sync-upstream.mjs --zip ../superpowers-7.2.0.zip   # 离线，从发布归档同步
node tools/sync-upstream.mjs --check         # 随包技能与上游不一致时失败
node tools/run-self-test.mjs                 # 自检：布局、清单、插件加载（等同 `npm test`）
node tools/self-test.mjs                     # 同样的检查；没有 node_modules 时跳过加载检查
```

`--check` 同时校验上游源和随包的 `skills/`，所以既能发现落后于上游的技能，也能发现同步后被手改过的技能。

同步脚本在复制任何文件之前，会先按 DSH 的技能规则校验每个上游 `SKILL.md`，因此不可能静默发出一个 DSH 会拒收的技能。它不决定本包自己的版本号：如果同步导致上游版本变化，它会打印提醒，让你 bump `package.json` 里的 `version`。尽量从 tag 同步：这样 ledger 会记录 tag 与 commit，发布物的来源链才完整。

## 许可证

上游技能及其 `LICENSE` 为 MIT，© Jesse Vincent；见 [`LICENSE.superpowers`](LICENSE.superpowers) 与 [`UPSTREAM.json`](UPSTREAM.json)。
