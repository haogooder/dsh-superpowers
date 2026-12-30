# 02 · package.json 契约（manifest）

**确定性**：本文全部 ✅ 已验证（参考仓库已发布包的 manifest + 其自测断言）。

## 注释版完整示例

```jsonc
{
  // npm 包名：同一 registry 内唯一；重名发布会直接被拒
  "name": "@you/dsh-your-plugin",
  "version": "0.1.0",
  "description": "一句话说明（会展示在 npm 与awesome 列表）",
  "type": "module",              // 必须：入口是 ESM
  "main": "index.js",
  "exports": {
    ".": "./index.js",           // 插件入口
    "./icon": "./icon.svg",      // Plugin Manager 读 ./icon 取图标
    "./package.json": "./package.json",
    "./locale/*.json": "./locale/*.json"   // Plugin Manager 读 locale 取 meta.*
  },
  // files 白名单：没列进来的文件不会进 tarball。
  // 漏列 locale/docs/skills 的典型症状：安装成功但 UI 没名字、没详情、没技能。
  "files": [
    "index.js", "cordis.patch.yml", "icon.svg",
    "locale/*.json", "skills", "docs"
  ],
  "keywords": ["dsh", "dsh-plugin", "dsh-bundle"],
  "license": "MIT",
  "engines": {
    "node": ">=20",              // 运行时下限
    "dsh": ">=0.3.0"             // Host 版本下限；npm 安装时校验 name/version/engines
  },
  "publishConfig": { "access": "public" },   // scoped 包发布必需
  // dependencies 只放入口真正 import 的 @deepseek-ai 包；
  // 参考仓库强制「imports 与 dependencies 精确一致」
  "dependencies": {
    "@deepseek-ai/schemastery": "~3.20.0"
  },
  "scripts": { "test": "node tools/self-test.mjs" },
  "dsh": {
    "manifestVersion": 1,                      // manifest 版本
    "bundle": { "patch": "./cordis.patch.yml" } // 声明本包的补丁文件 → 自动挂载
  }
}
```

## 逐字段要点

### `name`
- ✅ 同一 registry 内唯一，第二次同名发布被拒。
- ✅ 跨 registry 解析顺序：DSH 先解析配置的 registry，再按
  `fallbackRegistries`（默认含 npmmirror）兜底；**私库上的同名包会静默
  胜出**，且安装校验只查 name/version/engines、**从不校验内容**。离线
  场景下用本地 tarball 安装可完全绕开 registry。

### `exports`
- ✅ 三个消费方：`.`（Host 加载插件）、`./icon`（Plugin Manager 图标）、
  `./locale/*.json`（Plugin Manager 元信息）。少一个，对应 UI 面就缺。
- ⚠️ 客户端插件另需 `"./client"` 浏览器入口，见 [05](05-config-and-settings.md)。

### `files`
- ✅ npm 白名单语义。`dsh.bundle.patch` 指向的文件、locale、icon、skills、
  detail 文档都必须在内。核对方令：`npm pack --dry-run` 后逐项对照。
- ✅ 如果插件 vendor 了上游内容（如参考仓库的 skills），随包附上
  `UPSTREAM.json`（记录 repository/version/commit/license/逐文件 sha256）
  与对应 LICENSE 文件，是参考仓库采用的署名+完整性账本模式（可选但推荐）。

### `engines`
- ✅ `node >= 20`、`dsh >= 0.3.0`。`dsh plugin add` 的安装检查会校验
  engines；不满足则装不上。

### `dependencies`
- ✅ **服务端入口禁止 import Host 内部包**（`@deepseek-ai/dsh-skill`、
  `@deepseek-ai/dsh-llm` 等）：它们在 Host 自己的安装目录里解析，不在
  profile 的 node_modules 里，声明了也拉不下来。需要的"常量"（如
  `BUNDLED_SKILL_RANK = 600`、skill name 正则）直接在插件内自持（参考
  仓库 index.js 的做法）。
- ✅ 允许依赖的 @deepseek-ai 包目前只有 `@deepseek-ai/schemastery`（配置
  schema 用）；它还需要 `@deepseek-ai/cosmokit` 在旁边才能独立加载。
- ✅ 自检规则（推荐抄进你的自测）：`index.js` 的裸 import 集合必须与
  `dependencies` 键集合精确相等，且全部属于 `@deepseek-ai/`。

### `dsh`
- ✅ `manifestVersion: 1`；`bundle.patch` 指向补丁文件（见 [03](03-patch-dialect.md)）。
- ✅ awesome-dsh-plugin 列表收录的硬门槛就是 package.json 里存在
  `dsh.bundle`（只有 `dsh.client` 没有 `dsh.bundle` 会被拒——最常见的
  被拒原因）。离线开发不重要，将来上线时是关键。

## 自测建议

把下列断言写进 `tools/self-test.mjs`（参考 `examples/minimal-skill-plugin/tools/self-test.mjs`）：

1. `dsh.bundle.patch == './cordis.patch.yml'`、`type == 'module'`、
   `exports` 三键齐全、`dsh.manifestVersion == 1`、
   `engines.dsh` 匹配 `^>=0\.3\.0$`。
2. `files` 覆盖 patch/locale/icon/skills 等所有随包文件，且文件真实存在。
3. 裸 imports 与 dependencies 精确一致。
