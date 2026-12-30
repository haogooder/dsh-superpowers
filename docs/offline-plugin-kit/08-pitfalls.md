# 08 · 已验证坑清单（P0 必读，全部来自实测）

按严重度排序。每条都注明实测来源——这些坑全部真实发生过。

## P1 · 补丁行双挂载 → 加载器崩溃
bundle 的补丁由 `dsh.bundle.patch` **自动挂载**。把 bundle 的整行手工
复制进 profile 的 cordis.patch.yml 会造成同 id 双挂载，加载器重复条目
直接崩溃（GitHub 讨论 #2889 实录）。
**正确做法**：不复制整行；要覆盖配置就在 profile 里写同 id、只含
`config` 的行（见 [03](03-patch-dialect.md)）。

## P2 · `files[]` 漏列 → 装上但"半身不遂"
npm 只打 `files` 白名单。漏掉 locale → Plugin Manager 没有名字与描述；
漏掉 detail 文档 → 概览 tab 空；漏掉 skills → 一个技能都没有。
安装校验只查 name/version/engines，**从不查内容**，所以不会报错。
**对策**：`npm pack` 后解包核对 + 自测断言 files 覆盖。

## P3 · 服务端入口 import Host 包 → 解析失败
`@deepseek-ai/dsh-skill`、`@deepseek-ai/dsh-llm` 等 Host 内部包在 Host
自己的安装目录解析，**不在 profile 的 node_modules**，依赖声明救不了。
**对策**：入口只 import `node:` 内建与 `@deepseek-ai/schemastery`；需要的
常量（rank 600、名称正则）自己持有一份（参考仓库 index.js 同款做法）。

## P4 · 技能名撞车 → 被静默遮蔽
rank 表数值小者优先（user 层 400/500 < bundled 600）。若你的技能名与
用户 `~/.dsh/skills`、`~/.agents/skills` 或项目里的同名技能相撞，你的
**静默失效**，无任何报错。
**对策**：技能名带辨识度（参考仓库 15 个技能名全部避开 DSH 内置名）。

## P5 · 补丁行 id 撞车 → 后层覆盖或崩溃
不同包的补丁行同 id：后挂载层胜出；某些情形触发 P1 式崩溃。
**对策**：id 加命名空间前缀（如 `haogooder-superpowers`）。

## P6 · provider 名同层不唯一 → 静默失败
provider `name` 必须同层唯一；冲突没有错误，只有不生效。
**对策**：provider 名用插件专属词（参考仓库用 `superpowers`）。

## P7 · `dsh plugin remove` / reconcile 不清理
`remove` 只删依赖，**不回写**手工挂载的补丁行（留下死行）；reconcile
**从不删除**失效的 bundles 条目。卸载重装排查时先看这两处残留。

## P8 · 加载失败被静默吞掉的诱惑
"解析不了就跳过这个技能"会让包装上却什么都不干，用户无从排查。
**对策**：加载时 throw（参考仓库：缺 frontmatter、name 与目录不符、
缺入口技能，一律 throw）。

## P9 · 自测规则自我循环"验证"（方法论级教训）
本仓库曾有一条错误规则——"detail 必须是一张 640×300 无文字 SVG 图"——
被写进自测后，自测通过又被当成"契约确认"，自我循环。解包真实发布的
dsh-better-sidebar（16 行富 markdown + 3 张含文字 SVG）后证伪：detail
是完整 markdown 渲染，唯一硬契约是引用文件存在。
**对策**：每条自测规则注明它镜像的外部证据；锚不了证据的规则删掉。

## P10 · 设置描述没写 locale 字典 → 表单无说明
schemastery 表单渲染 `meta.description`；字段不写 `.description()`/
`.i18n()` 时标签回退为键名，用户看不懂。
**对策**：每个配置项写 `.description(text).i18n({'': …, en: …, zh: …,
'zh-CN': …})`。

## P11 · locale 描述里不成对反引号 → UI 渲染泄漏
上游文案惯用行内代码反引号；单数个反引号会让行内代码渲染跨段泄漏。
**对策**：自测断言反引号数为偶数（参考仓库同款检查）。

## P12 · 发布/安装时机坑（⚠️ 在线阶段才会遇到，先记档）
- 新发布的版本 **24 小时内会被 `dsh plugin add` 静默跳过**（除非精确
  `@version`）；
- 新包名发布后几分钟内 registry 可能给 `0.0.0-stage` 占位或 404 tarball；
  npmmirror 同步更慢，可 `curl -X PUT https://registry.npmmirror.com/<name>/sync`
  催同步；
- 依赖含原生构建（如 node-pty）会让 profile 里**所有** `add` 报
  ERR_PNPM_IGNORED_BUILDS——需在 profile 的 pnpm-workspace.yaml 设
  `allowBuilds: { <pkg>: true }`（pnpm 11 已弃用 onlyBuiltDependencies）；
- 私库同名包会**静默胜出**且内容不校验——名字上线前先查重。

## P13 · 客户端面被当成完整插件
awesome-dsh-plugin 的收录硬门槛是 `dsh.bundle`；只有 `dsh.client` 的包
不算插件（最常见被拒原因）。且 ui-dockkit 被官方标注 internal/mutable。
**对策**：服务端 bundle 是本体，客户端面是附加；dock 布局别依赖。
