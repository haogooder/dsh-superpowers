# 07 · 离线 0→1 工作流与验证策略

**确定性**：策略层 ✅（参考仓库方法论）；`npm pack` / `node` 均可离线
运行为 ✅ 常识性事实；涉及 registry / 真实 UI 的环节标 ⚠️ 留待在线。

## 核心方法论：契约镜像自测（contract-mirror testing）

离线没有 Host 可跑，所以**把 Host 会强制执行的一切规则写成自测断言**，
让坏包在 `node tools/self-test.mjs` 就地失败，而不是"安装成功但什么都不
做"。参考仓库的自测即此模式：文件布局、manifest、补丁行、frontmatter、
locale、图标、加载行为、provider 行为、事件行为，一层不落。

配一个 fake context（✅ 参考仓库现成模式）就能在没有 Host 的情况下测
`apply()` 的全部行为：

```js
function fakeContext() {
  const registry = { providers: [], listeners: [] }
  return {
    registry,
    skills: { registerProvider(create) { registry.providers.push(create({ signal: new AbortController().signal, invalidate() {} })); return () => {} } },
    on(event, listener) { registry.listeners.push(listener); return () => {} },
  }
}
// 用法：plugin.apply(fakeCtx, config) → 断言 providers/listeners 的行为
```

## 里程碑路线图

每个里程碑的出口条件都是**自测全绿**。测试先行的顺序：先加自测断言
（镜像契约），再写实现。

### M0 · 环境盘点（半小时）
- [ ] `node --version` ≥ 20；
- [ ] 确认离线资产：本 kit、参考仓库、（可选）schemastery/cosmokit tgz；
- [ ] 有 DSH Host 吗？没有 → 端到端安装验证标记为"待在线/装机"；
- [ ] 建项目目录，`git init`（可选）。

### M1 · 设计定稿（不写代码）
- [ ] 列出插件要做什么：发布哪些技能（每个一句话触发条件）？监听哪些
  事件、注入什么？需要哪些配置项？
- [ ] 只在 [01-dsh-plugin-model.md](01-dsh-plugin-model.md) "覆盖面"表格
  划定的范围内设计；超范围的想法记 OPEN-QUESTIONS.md；
- [ ] 命名定稿：包名、补丁行 id（加命名空间防撞）、provider 名、技能名
  （避开常见技能名，防 nearest-layer-wins 遮蔽）。

### M2 · 骨架落地（第一个绿）
- [ ] 复制 `examples/minimal-skill-plugin/` → 你的插件目录；
- [ ] 全局改名（包名/id/provider/技能名/文案）；
- [ ] `npm test` 全绿 —— 这是你的 M2 出口。

### M3 · 功能增量（循环）
每轮：加一条自测断言 → 实现 → 绿 → 下一轮。典型增量顺序：
1. 更多技能（每加一个：frontmatter 校验自动跑过）；
2. 事件注入（`agent/pre-step` + WeakSet 去重 + Config 开关）；
3. Config + schemastery（离线包可用时）；
4. locale 完善 + detail 文档。

### M4 · 打包验证
- [ ] `npm pack`（离线可用）→ 解包 tgz 核对：`files` 声明的都在、
  locale/detail/icon/skills 一个不少、没有多余杂物；
- [ ] 自测里加一条"tarball 内容核对"更佳（读 `npm pack --dry-run` 输出）。

### M5 · 安装冒烟（能力允许时）
- [ ] 有 DSH Host：`dsh plugin add <tarball>` → Plugin Manager 里看
  名称/描述/详情/设置表单/技能目录；
- [ ] 没有 Host：把安装步骤写进交付说明，标注 ⚠️ 待验证；
- [ ] `npm publish` 一律 **不在离线阶段做**（⚠️ 需要 registry + 2FA）。

## 离线无法验证、必须在交付说明中声明的清单

| 事项 | 原因 |
|---|---|
| Plugin Manager 真实渲染（title/description/detail/设置表单） | 需要 DSH UI |
| registry 安装链路（版本解析、engines 校验实跑） | 需要网络；离线只能走 tarball |
| npm publish / awesome-dsh-plugin 收录 | 需要网络与账号 |
| 客户端 UI（settings.section 注入效果） | 需要浏览器端 Host |
| patch override 方言语法 | 契约未核对 |

## agent 工作纪律（写给离线 agent）

1. **不猜契约**：资料没写的 = 不存在或未验证。猜测契约写出的代码是负资产。
2. **测试先行**：每条实现先有镜像契约的自测断言。
3. **绿了再走**：里程碑出口 = 自测全绿；红了就修，不绕过。
4. **fail loud**：包内资源损坏在加载时 throw，不做静默降级。
5. **登记而非遗忘**：所有 ⚠️ 项写进 OPEN-QUESTIONS.md（格式：问题、
   影响、在线后如何确认）。
6. **别信自己的旧断言**：自测规则写错会"自我验证"（见 [06](06-locale-and-ui-meta.md)
   反引号案例的教训）；每条自测规则都要能指出它镜像的是哪个已验证契约。
