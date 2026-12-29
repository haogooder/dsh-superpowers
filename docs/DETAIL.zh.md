![打包的 Superpowers 技能接入会话：第一步携带 using-superpowers 提醒，15 个技能在技能目录中等候调用](preview.svg)

把 [obra/superpowers](https://github.com/obra/superpowers) 的 15 个技能打包进 DeepSeek Harness（DSH）。技能装进每个会话的技能目录，模型用 `skill` 工具即可加载；每个会话的第一步还会附带一次 using-superpowers 提醒，让它先找技能再动手。

## 包含的技能

15 个技能全部原样取自上游：

- **using-superpowers** — 会话入口：先查技能再动手；开场提醒指向的就是它
- **brainstorming** — 头脑风暴：任何创造性工作开始前，先探索意图、需求与设计
- **writing-plans** — 写计划：把需求整理成多步实施计划
- **executing-plans** — 执行计划：亲自按书面计划分步实施，带检查点
- **subagent-driven-development** — 子 agent 驱动开发：把计划中的独立任务派给子 agent 执行
- **dispatching-parallel-agents** — 并行派发：2 个以上互不依赖的任务并行处理
- **test-driven-development** — 测试驱动开发：先写失败的测试，再写实现
- **systematic-debugging** — 系统化调试：遇到 bug、测试失败或异常行为时先定位根因
- **verification-before-completion** — 完成前验证：先跑验证命令拿到证据，再宣称完成
- **requesting-code-review** — 请求代码评审：任务完成或合并前发起评审
- **receiving-code-review** — 接收评审意见：技术严谨地核实每条意见，不盲改
- **using-git-worktrees** — git worktree：为特性开发准备隔离工作区
- **finishing-a-development-branch** — 收尾分支：实现完成后选择合并、PR 或清理
- **writing-skills** — 编写技能：创建、修改、发布前验证技能本身
- **diagnosing-superpowers** — 诊断：会话结果不对劲时排查原因、构造 bug 报告

## 配置

只有一个开关：`injectEntryReminder`（默认 `true`）。在 profile 的 `cordis.patch.yml` 里加一条同 `id` 的覆盖行，即可保留技能、关掉开场提醒：

```yaml
- id: haogooder-superpowers
  config:
    injectEntryReminder: false   # 保留技能，去掉第一步的开场提醒
```

配置由插件的 `Config` schema 校验，类型写错会在激活时直接失败；覆盖行按 `id` 匹配，`id` 拼错只在日志里告警，覆盖不会生效也不会报错。

## 行为与卸载

- 提醒是每个 agent 一条用户角色消息；子 agent 是独立的 agent，会收到自己的一份。
- 技能在你当前会话里运行，用会话本来就有的工具和凭据；bundle 自身不联网、不新增工具。
- 如果你自己已有同名技能，DSH 的注册表优先采用更近的用户层，bundle 不会静默覆盖。
- 卸载这个 bundle，15 个技能连同提醒一起移除。

## 兼容性与来源

- 兼容 DSH >= 0.3.0，Node >= 20。
- 技能内容来自 [obra/superpowers](https://github.com/obra/superpowers) 7.1.0（MIT License）；本包 `@haogooder/dsh-superpowers`（MIT）只做 DSH 打包与每会话提醒，上游发新版后用 `npm run sync-upstream` 重新同步。
