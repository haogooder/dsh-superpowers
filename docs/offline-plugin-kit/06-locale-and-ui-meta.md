# 06 · locale 与 Plugin Manager 展示契约

**确定性**：本文全部 ✅ 已验证——meta.title 的展示位置于 2026-12-29 在
真实 DSH UI 中核对；meta.detail 的渲染行为经解包已发布 npm 插件
（dsh-better-sidebar@0.36.0、dsh-cost-meter@1.9.140）实证。

## 文件与加载

- 包内 `locale/en.json`、`locale/zh.json`（至少这两个），经
  `exports["./locale/*.json"]` 暴露，Plugin Manager 读取。

```json
{
  "meta": {
    "title": "@you/dsh-your-plugin",
    "description": "一句话说明插件做什么、怎么用、怎么关。",
    "detail": "docs/DETAIL.md"
  }
}
```

## meta.title（✅，最容易想错的字段）

- Plugin Manager **侧栏列表项、页面页头、组件卡片标题**显示的都是
  locale 的 `meta.title`——这是用户看到的"插件名"。
- package.json 的 `name` 与补丁行的 `id` 只作为小标签出现在次要位置。
- 所以：`meta.title` 写人类可读的名字（参考仓库 7.1.2 把它从内部名改成了
  `@haogooder/dsh-superpowers` 作为展示名；你可用更友好的中英文名）。

## meta.description（✅）

- 列表/概览处的一句话说明；en、zh 都要有，内容对应翻译。
- 实用规则（参考仓库自测强制）：**不要出现不成对的反引号**——上游文案
  惯用行内代码，单数个反引号会让 UI 的行内代码渲染跨段泄漏。

## meta.detail（✅，可选但强烈推荐）

- 值是**包内 markdown 文件路径**（如 `docs/DETAIL.md`；中文版指
  `docs/DETAIL.zh.md`）。存在时，Plugin Manager 的概览 tab 把它**按完整
  markdown 渲染**：多段散文、粗体、编号列表、多张图片都可以。
- 实证基线：dsh-better-sidebar 发布的是 16 行富 markdown（含 3 张
  640×300 SVG 图片）；dsh-cost-meter 完全没有 detail。两种都合法。
- 硬契约只有两条：
  1. `files[]` 必须把 detail 文档（及其引用的图片）打进 tarball
     ——文件经 `meta.detail` 的包内路径读取，没发就渲染不出来；
  2. 文档里的相对链接/图片引用必须真实存在（自测逐链接校验）。
- 排版建议（来自参考仓库 detail 的实际做法）：插件解决什么问题 →
  提供哪些技能/能力（列表）→ 如何配置/关闭 → 卸载影响。
- ⚠️ 历史教训（写进 [08-pitfalls.md](08-pitfalls.md) P9）：曾有一条
  "detail 只能是一张 640×300 无文字 SVG" 的错误规则在本仓库自测里自我
  循环"验证"过——后来解包真实插件证伪。教训：离线自测规则必须锚定
  外部实证，不能锚定自己的旧断言。

## 图标（✅）

- `exports["./icon"] → ./icon.svg`；Plugin Manager 读它当插件图标。
- 参考仓库自测规则（**自设护栏，非官方强制**，但值得抄）：≤ 256 KiB、
  `<svg` 开头 `</svg>` 结尾、含 `xmlns="http://www.w3.org/2000/svg"` 与
  `viewBox=`。
- 将来上 awesome-dsh-plugin 列表时的另一套图标规则（⚠️ 现在记下即可）：
  列表 icon 要求 GitHub 托管的**栅格** png/jpg/webp，SVG 会被拒，缺省
  回退 owner 头像——与包内 `./icon` 是两回事，别混淆。

## 自测建议

对每个 locale 文件断言：`meta.title` 与 `meta.description` 非空字符串；
`meta.detail` 存在时匹配 `^docs\/[^/]+\.md$`、文件存在、非空、文档内
相对链接逐个存在；反引号数量为偶数。
（全部现成于参考仓库 `tools/self-test.mjs` 的 `locale files carry the
metadata` 检查，可整体复制。）
