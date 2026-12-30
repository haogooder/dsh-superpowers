# 01 · DSH 插件模型：分层、生命周期、事件

**确定性**：本文除单独标注 ⚠️ 的两处外全部 ✅ 已验证（来源：参考仓库可运行
代码 + DSH 官方文档核对）。

## DSH 与插件的关系

DSH（DeepSeek Harness）是一个 agent 运行时宿主（Host）。插件是**普通的
npm 包**，通过 profile 的补丁层被挂载进 Host。一个插件可以：

- 向 skill registry 发布技能（供模型用 `skill` 工具加载）；
- 监听事件（如 `agent/pre-step`）向对话注入消息；
- 声明 Config，获得 Plugin Manager 里的设置表单；
- （进阶）作为客户端插件向 Web UI 的 slot 注入面板。

参考仓库就是一个完整例子：发布 15 个技能 + 每会话注入一次开场提醒 +
一个布尔设置项。

## 配置与挂载分层

```
Host 内置（最内层）
  └─ profile（用户配置档）
       ~/.dsh/profiles/<name>/
         ├─ package.json        ← dsh.profile.bundles 列出要启用的 bundle
         └─ cordis.patch.yml    ← profile 自己的补丁行（可覆盖 bundle 行的 config）
              └─ 每个 bundle 自带的 cordis.patch.yml（由 dsh.bundle.patch 声明，自动挂载）
```

✅ 已验证要点：

- profile 目录含 `package.json`（`dsh.profile.bundles` 字段）与
  `cordis.patch.yml`。
- 启动器注入环境变量 `DSH_PROFILE`（profile 名）与 `DSH_PROFILE_DIR`
  （profile 目录绝对路径）。
- 一个包只要 `package.json` 声明了 `dsh.bundle.patch`，安装进 profile 后
  它的补丁行就会**自动挂载**（官方表述 "each with its own patch"）。
  **不要**再手工把 bundle 的补丁行复制进 profile 的 cordis.patch.yml
  —— 会双挂载同一个 id，触发加载器重复条目崩溃（GitHub 讨论 #2889 实录）。
- 补丁行的 `name` 是 npm 包名；加载器从 **profile 的 node_modules** 解析它。
- `dsh plugin` CLI 是官方安装器：在 profile 目录里转发给 pnpm 执行，
  子命令 `add / remove / update / list`，接受 npm spec、`github:owner/repo#ref`、
  本地 tarball 路径（离线安装走 tarball）。`add` 之后会 reconcile
  `dsh.profile.bundles`，自动选中声明了 `dsh.bundle` 的依赖；但 reconcile
  **从不删除**失效条目，`remove` 也**不回写**手工挂载的补丁行。

## 插件模块形态（入口文件的导出）

入口由 `package.json` 的 `main`/`exports` 指定，是 ESM 模块
（`"type": "module"`）。可导出：

| 导出名 | 类型 | 作用 |
|---|---|---|
| `name` | string | 必须与 package.json `name` 一致 |
| `inject` | string[] | 声明依赖的 Host 服务，如 `['skills']`；缺失服务则插件不激活 |
| `Config` | schemastery schema | 可选；声明补丁行 `config` 的校验规则，同时生成设置表单 |
| `apply` | `(ctx, config) => void` | 必需；注册 provider、监听事件都在这里 |

✅ 约束（参考仓库自测强制）：

- `apply` 与 `default`（默认服务类）**不得混用**。
- `ctx` 是插件上下文：`ctx.skills`、`ctx.on(event, listener)` 等。注册的
  provider 与监听器随 ctx 生命周期一起消亡。
- `config` 是补丁行 `config` 经 `Config` 校验后的对象。

⚠️ 未验证：不导出 `Config` 时 `config` 参数是否为 `undefined`。给参数写
默认值 `apply(ctx, config = {})` 兜底即可，不要依赖它有值。

## 事件系统：以 `agent/pre-step` 为例

✅ 已验证（参考仓库在用）的形状：

```js
ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
  const decision = await next()          // 必须先调用 next 放行
  if (decision.kind === 'reject') return decision   // 拒绝决策原样透传
  if (signal?.throwIfAborted?.()) {}     // signal 可选；中止时抛出
  // 改写 decision：展开保留其余字段，只动 messages
  return { ...decision, messages: [...decision.messages, extraMessage] }
})
```

- `decision.kind === 'enter'` 携带 `messages`；追加消息时**必须展开原
  decision**，丢掉 `startsRequestSeries` 等字段会破坏下游。
- `decision.kind === 'reject'` 时不得追加消息。
- 每个 agent 只提醒一次的模式：用 `WeakSet` 以 `agent` 对象为键去重
  （subagent 是独立 agent，各有各的"第一步"）。

### 注入消息的形状

✅ 与 `@deepseek-ai/dsh-llm` 的 `createUserMessage` 构造一致：冻结对象，
防止下游改写已提交步骤：

```js
Object.freeze({
  id: randomUUID(),                    // node:crypto
  role: 'user',
  content: Object.freeze([Object.freeze({ type: 'text', text })]),
  source: Object.freeze({ kind: 'superpowers', form: 'instructions', skill: 'superpowers:using-superpowers' }),
})
```

`source.kind` 用自己的 provider 名即可；`form: 'instructions'` 表示这是
给模型的指令性文本。

## 本 kit 覆盖的插件面（离线可安全构建的范围）

| 插件面 | 状态 |
|---|---|
| skills provider（发布技能） | ✅ 04 |
| 事件监听注入消息（`agent/pre-step`） | ✅ 本文 |
| Config + 设置表单（schemastery） | ✅ 05 |
| locale / meta / detail / icon（Plugin Manager 展示） | ✅ 06 |
| 客户端 UI（settings.section 等 slot） | ✅ 已验证存在，细节见 05；ui-dockkit 被官方标为 internal |
| patch 的 `override` 方言 | ⚠️ 官方文档提到存在，具体语法未核对——离线不要用 |
| MCP server、commands/agents/hooks 目录等其他插件面 | ⚠️ 本 kit 未覆盖，不要凭空发明；有需要记入 OPEN-QUESTIONS.md |

## 离线纪律

1. 只依赖资料里写明的契约；参考资料没写的能力默认**不存在或未验证**。
2. 任何"我觉得应该这样"都要降级为 ⚠️ 并登记 OPEN-QUESTIONS.md。
3. 下一步读 [07-offline-workflow.md](07-offline-workflow.md) 定开发打法。
