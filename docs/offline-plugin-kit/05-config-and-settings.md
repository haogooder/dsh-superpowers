# 05 · Config、设置表单与客户端 UI

**确定性**：§1–§2 ✅ 已验证（对 npm 包 `@deepseek-ai/schemastery` 3.20.1 /
3.21.0 实机解包核对）；§3 ✅ 已验证存在与最小形状；§4 细节 ⚠️ 部分标注。

## 1. Config schema（✅）

```js
import z from '@deepseek-ai/schemastery'

export const Config = z.object({
  injectEntryReminder: z.boolean().default(true)
    .description('Remind each session once, on its first step, ...')
    .i18n({
      '': 'Remind each session once, on its first step, ...',   // "" = 兜底
      en: 'Remind each session once, on its first step, ...',
      zh: '每个会话的第一步附带一次提醒……',
      'zh-CN': '每个会话的第一步附带一次提醒……',
    }),
})
```

要点：

- `Config` 是 **schemastery schema**（不是普通函数/类）；自测可用
  `typeof plugin.Config === 'function'` 粗校验（schemastery schema 本身
  是可调用对象）。
- 校验行为（✅ 实测）：`Config({})` 给默认值；错误类型（如给布尔字段传
  字符串）**抛异常**——在插件激活时失败；未知键**保留**并交由 Host 报
  diagnostic。
- 数据流：补丁行 `config` → `Config()` 校验 → `apply(ctx, config)` 第二参。

## 2. 设置表单渲染契约（✅）

Plugin Manager 的设置表单由 `@deepseek-ai/schemastery` 的 form-renderer
渲染：

- 渲染 **`schema.meta.description`**：普通字符串，或 locale 字典
  `{ "": fallback, en, zh, "zh-CN": … }`。设置途径就是上面的
  `.description(text)` / `.i18n({...})`（i18n 递归合并：对象按 key、数组
  按下标；`$key` 用于字典键的标签）。
- 字段不写 description 时，标签大概率回退为字段键名（✅ 已发布插件
  dsh-better-sidebar 就这样裸声明字段）。
- 存在但本 kit 用不到的方法：`.extra(key, value)`（附渲染元数据）、
  `.role(text, extra?)`。
- ✅ 独立加载 `@deepseek-ai/schemastery` 需要 `@deepseek-ai/cosmokit`
  在其旁边（离线打包时两个 tgz 都要带）。

离线取包：在有网机器 `npm pack @deepseek-ai/schemastery
@deepseek-ai/cosmokit`，连同 tgz 带入离线环境，解包后用
`tools/run-self-test.mjs` 的"借 profile 副本"思路让自测能加载它（参考
仓库两文件：`run-self-test.mjs` + `schemastery-shim.mjs`，可直接复制）。
没有该包时自测应把"加载检查"报告为 **skip** 而非 fail（参考仓库同款策略）。

## 3. 客户端插件与设置页 UI slot（✅ 已验证存在 + 最小形状）

DSH 支持"双面插件"：同一包同时有服务端入口与浏览器入口。

Manifest 侧（✅）：

- `dsh.client` 字段声明客户端面（与 `dsh.bundle` 并列；注意 awesome 列表
  门槛认 `dsh.bundle`，只有 `dsh.client` 不算插件）；
- `exports["./client"]` 指向浏览器模块。

客户端模块（✅ 最小形状，来自官方 Web UI Architecture 文档）：

```js
// 客户端 apply：ctx 是 ClientContext
export function apply(ctx) {
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: 'my-plugin', order: 100,
    label: () => 'My plugin',
  }, PluginPanel))
}
```

- 声明 `inject` 依赖客户端包，例如 `@deepseek-ai/dsh-client-ui-slots`、
  `@deepseek-ai/dsh-client-ui-sidebar-right`、`@deepseek-ai/dsh-client-modules`
  （这些是已发布插件 dsh-better-sidebar 实际声明的集合）。
- 可用 slot：`settings.section`（"插件把自己的设置卡片挂到这里"）及
  `settings.*` 变体；其他面板：会话卡片（client-ui-cordis）、右侧栏 tab
  （ui-sidebar-right）、dock 布局（ui-dockkit）。
- ⚠️ ui-dockkit 的 exports 被官方文档标注 **internal / mutable**——
  可以用，但要有随时变更的心理预期，不要把它当稳定契约写死。

## 4. 设置页的存储语义（✅）

**设置页卡片写入的是与插件"设置" tab 相同的补丁行 config**——只是入口
位置不同，没有独立存储。即：设置 UI 改的就是 cordis.patch.yml 行里的
`config`。这意味着服务端 Config schema 是唯一事实来源，客户端面板只做
编辑器。

## 建议

- 离线首版插件**不要做客户端 UI**（无法验证浏览器侧行为）；服务端
  Config 的设置表单已经免费提供设置能力。客户端面留到有 DSH 环境时做。
