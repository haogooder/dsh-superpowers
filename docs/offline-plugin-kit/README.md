# DSH 插件离线开发资料包（offline-plugin-kit）

本目录是一套**完全自包含**的资料，用于在无网络环境中指导一个 coding agent
从 0 到 1 创建一个 DeepSeek Harness（DSH）插件。所有契约、示例与验证脚本
都在本目录内，不需要查询任何外部网站。

- 参考实现：本仓库 `@haogooder/dsh-superpowers`（已发布 npm、自测全绿的
  真实 DSH 插件），本文档中的多数契约直接来自它的可运行代码。
- 适用对象：离线环境中的 coding agent（offline LLM + 本目录 + Node.js）。

## 文件清单与阅读顺序

| 顺序 | 文件 | 内容 |
|---|---|---|
| 1 | 本 README | 使用方式、启动指令、离线资产清单 |
| 2 | [01-dsh-plugin-model.md](01-dsh-plugin-model.md) | DSH 分层模型、插件模块形态、事件系统 |
| 3 | [07-offline-workflow.md](07-offline-workflow.md) | 0→1 里程碑路线图与离线验证策略（先读它定打法） |
| 4 | [02-manifest-contract.md](02-manifest-contract.md) | package.json 逐字段契约 |
| 5 | [03-patch-dialect.md](03-patch-dialect.md) | cordis.patch.yml 方言与挂载规则 |
| 6 | [04-skills-contract.md](04-skills-contract.md) | SKILL.md 格式、rank 表、provider 契约 |
| 7 | [05-config-and-settings.md](05-config-and-settings.md) | Config schema、设置页、客户端 UI（可选进阶） |
| 8 | [06-locale-and-ui-meta.md](06-locale-and-ui-meta.md) | locale / meta.title / detail / icon 展示契约 |
| 9 | [08-pitfalls.md](08-pitfalls.md) | 已验证坑清单（全部来自实测，必读） |
| 10 | [09-checklist.md](09-checklist.md) | 验收清单 = agent 的完成标准 |
| — | [examples/minimal-skill-plugin/](examples/minimal-skill-plugin/) | 最小可安装模板，自带零依赖自测 |

## 给 agent 的启动指令（可直接粘贴）

```text
你要在离线环境中从零创建一个 DeepSeek Harness (DSH) 插件。你没有任何网络，
docs/offline-plugin-kit/ 是你唯一的权威资料来源。

规则：
1. 先按顺序读 README.md、01-dsh-plugin-model.md、07-offline-workflow.md，
   再按需读 02-06 与 08；09-checklist.md 是你的完成标准。
2. 资料中标注「✅ 已验证」的契约可以直接依赖；标注「⚠️ 未验证」的内容
   不要当作事实使用，更不要自行猜测未写进资料的契约——把拿不准的问题
   写进项目根目录的 OPEN-QUESTIONS.md，留给有网络的人确认。
3. 从 examples/minimal-skill-plugin/ 复制出你的插件骨架，改名后
   `npm test`（即 node tools/self-test.mjs）必须全绿，之后每个功能增量
   都保持自测全绿再继续。
4. 参考实现在本仓库根目录（package.json、cordis.patch.yml、index.js、
   skills/、locale/、tools/），遇到示例没覆盖的细节优先看它。
5. 离线无法验证的事项（真实 UI 渲染、npm 发布、registry 解析）一律不装
   「已验证」，在交付说明里单独列出。
```

## 确定性图例（全 kit 通用）

- **✅ 已验证**：来自参考仓库的可运行代码、对已发布 npm 插件的实机解包，
  或对 DSH 官方文档/真实 UI 的核对（核对日期 2026-12-28/29）。可以直接依赖。
- **⚠️ 未验证 / 仅推断**：合理但未经实机确认。agent 可以参考，但必须在
  OPEN-QUESTIONS.md 里登记，交付时明确标注「待在线确认」。

## 除文档外，离线环境需要准备的物理资产

| 资产 | 用途 | 必需性 |
|---|---|---|
| Node.js ≥ 20 安装包 | 运行插件与自测（`engines.node >= 20`） | 必需 |
| 本目录（整个 offline-plugin-kit）+ 参考仓库 | agent 的全部知识来源 | 必需 |
| `@deepseek-ai/schemastery` 的 .tgz（连 `@deepseek-ai/cosmokit`） | 仅当插件要 Config/设置表单时；先在有网机器 `npm pack` 两个包 | 可选 |
| pnpm standalone 二进制 | 仅当要在离线机器上执行 `dsh plugin add <tarball>` 本地安装冒烟 | 可选 |
| DSH Host（dsh-desktop-host 等）安装包 | 仅当离线机器要真正运行 DSH 做端到端验证 | 可选 |

说明：`npm pack`、`npm test`、`node tools/self-test.mjs` 都不需要网络；
只有 `npm install`（拉取 registry）和 `npm publish` 需要。

## 与参考仓库的关系

本 kit 位于参考仓库的 `docs/` 下。参考仓库的 `package.json` 将 `docs`
整体列入 `files`，因此这些资料也会随 npm 包发布（约几十 KB 的 markdown，
无功能影响）。若不希望随包发布，把 `files` 中的 `"docs"` 改为逐个列出
`docs/DETAIL.md`、`docs/DETAIL.zh.md`、`docs/preview.svg`，并同步修改
`tools/self-test.mjs` 中对 `files` 的断言。
