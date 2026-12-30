# dsh-hello — 最小 DSH 插件模板

配套文档：本仓库 `docs/offline-plugin-kit/`（契约 01–06、工作流 07、坑 08、
验收清单 09）。本模板就是 [07-offline-workflow.md](../../07-offline-workflow.md)
里程碑 M2 的"骨架"。

## 结构

```
package.json        manifest（dsh.bundle.patch、exports、files、engines）
cordis.patch.yml    补丁行：id: dsh-hello, name: dsh-hello（自动挂载）
index.js            插件入口：publish skills 下所有技能（零依赖）
skills/hello-dsh/   一个冒烟技能（frontmatter 规则见 kit 04）
icon.svg            Plugin Manager 图标（exports ./icon）
locale/en|zh.json   meta.title / meta.description（exports ./locale/*.json）
tools/self-test.mjs 离线自测：镜像 Host 全部强制规则
```

## 用法

```bash
npm test                 # 即 node tools/self-test.mjs —— 必须 9/9 全绿
npm pack                 # 离线打包，解包核对 files 内容
# 有 DSH 环境时：
# dsh plugin add <打包出的 .tgz>
```

## 改成你自己的插件（M2 改名清单）

1. `package.json`：`name` / `version` / `description`（`dsh.*` 不动）；
2. `cordis.patch.yml`：`id`（**加你的命名空间**防撞）与 `name`（= 包名）；
3. `index.js`：`export const name`（= 包名）、`PROVIDER`（插件专属词）；
4. `skills/hello-dsh/` → `skills/<你的技能名>/`，frontmatter `name` 必须
   与目录名一致；
5. `locale/*.json` 与 `icon.svg`：展示名与描述改成你的；
6. 重跑 `npm test` 全绿后再加功能（kit 07 的 M3 循环：先加自测断言再实现）。

需要 Config / 设置表单 → kit [05](../../05-config-and-settings.md)；
需要事件注入 → kit [01](../../01-dsh-plugin-model.md) 与
参考仓库 `index.js` 的 `agent/pre-step` 实现。
