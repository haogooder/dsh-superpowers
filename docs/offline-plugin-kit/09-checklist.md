# 09 · 验收清单（agent 的完成标准）

交付前逐项打勾。**全部通过 = 离线阶段完成**；带 ⚠️ 的条目只登记不阻塞。

## A. 自测（`npm test` / `node tools/self-test.mjs` 全绿）

- [ ] manifest：`dsh.bundle.patch == './cordis.patch.yml'`、`type == 'module'`、
  `main`/`exports['.']` 一致、`exports` 含 `./icon` 与 `./locale/*.json`、
  `dsh.manifestVersion == 1`、`engines.dsh` 匹配 `>=0.3.0`、`engines.node >= 20`
- [ ] `files[]` 覆盖所有随包文件，且每个声明的文件真实存在
- [ ] 依赖：入口裸 imports 与 `dependencies` 键精确一致；除
  `@deepseek-ai/schemastery` 外无 `@deepseek-ai/` 导入；无其他第三方裸导入
- [ ] 补丁：`- insert:` 行有 kebab-case `id` 与等于包名的 `name`；
  id 带命名空间不与常见名撞车
- [ ] 技能：`skills/<name>/SKILL.md` 深度 1 布局；frontmatter name 为
  kebab-case 且等于目录名；description 非空且为引号包裹的触发式描述；
  正文非空；无重名；技能名避开常见技能
- [ ] locale：en/zh 均有非空 `meta.title` 与 `meta.description`；
  反引号成对；`meta.detail` 指向 `docs/*.md` 且存在、非空、内部相对
  引用逐个存在
- [ ] 图标：`icon.svg` 存在、≤256 KiB、`<svg`/`</svg>` 配对、含
  `xmlns` 与 `viewBox`
- [ ] 加载行为：`apply` 为函数、`name` 与包名一致、`inject` 正确、
  未混用 `default`；fake context 下 provider/list/get/事件行为全部符合
  [04](04-skills-contract.md) 契约

## B. 打包

- [ ] `npm pack`（或 `--dry-run`）成功；解包核对 tarball 内容与
  `files` 声明一致，无遗漏无杂物
- [ ] 若 vendor 了上游内容：附 `UPSTREAM.json`（repo/version/commit/
  license/逐文件 sha256）与上游 LICENSE，且与实际字节一致

## C. 配置与文档

- [ ] 每个配置项有 `.description()` + `.i18n()` 四字典（`""/en/zh/zh-CN`）；
  默认值合理；错误类型在 `Config()` 时抛出
- [ ] `locale/*.json` 的 title/description/detail 与插件实际能力一致
- [ ] README（面向用户）说明：装了什么、怎么触发、如何配置/关闭、
  卸载影响

## D. 纪律产物

- [ ] `OPEN-QUESTIONS.md` 存在：列出全部 ⚠️ 项（patch override 语法、
  未核对的合并语义、其他猜测点），每条含"在线后如何确认"
- [ ] 交付说明列出离线无法验证的事项（见 [07](07-offline-workflow.md) 表格）
- [ ] 无任何"资料未写明但代码假定存在"的契约

## E. ⚠️ 在线/装机后待验证（不阻塞离线交付）

- [ ] `dsh plugin add <tarball>` 安装 + Plugin Manager 显示
  title/description/detail/设置表单
- [ ] 技能出现在会话技能目录且可被 `skill` 工具加载
- [ ] 事件注入在真实会话中恰好一次/agent
- [ ] （若做了）`npm publish`：注意 24h 跳过、0.0.0-stage 占位、
  npmmirror 同步（[08](08-pitfalls.md) P12）
