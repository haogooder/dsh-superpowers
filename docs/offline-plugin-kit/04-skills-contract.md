# 04 · Skills 契约：SKILL.md 与 provider

**确定性**：本文全部 ✅ 已验证（参考仓库 index.js 在用形状 + 官方 skills
文档核对）。

## 目录布局（深度 1）

```
skills/
  <skill-name>/
    SKILL.md          ← 必需；registry 只扫描这一层
    references/…      ← 可选；SKILL.md 里用相对路径引用
    scripts/…         ← 可选；同上
  <another-skill>/
    SKILL.md
```

- ✅ registry 只发现深度 1 的 `skills/<name>/SKILL.md`；更深的树会随包
  发布但没人读（白占体积）。
- ✅ `references/`、`scripts/` 与 SKILL.md 同目录，正文的相对链接按技能
  目录解析（candidate 的 `resourceBase` 指向技能目录）。

## SKILL.md frontmatter 规则（✅）

```markdown
---
name: test-driven-development
description: "Use when implementing any feature or bugfix, before writing implementation code."
---

正文（_instruction body_）……
```

硬规则（违反即技能不可用，参考仓库在加载时直接 throw）：

1. 文件以 `---` frontmatter 块开头；
2. `name` 匹配 `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`（kebab-case）；
3. `name` 必须等于所在目录名；
4. `description` 非空；
5. 正文非空；registry 交付给模型的是**去掉 frontmatter 的正文**。

写作约定（参考仓库/上游技能的风格，强烈建议遵守）：

- `description` 用引号包起来（避免 YAML 特殊字符问题）；
- 写成**触发条件**：第三人称、"Use when …"，让模型凭它决定何时调用；
- 正文用祈使句写给模型；需要外部资料时放 `references/`，让正文指示
  模型按需读取（渐进披露，省 context）。

## rank 与同名遮蔽（✅）

registry 的 rank 表（**数值小者优先**；同层同名按注册顺序，静默遮蔽）：

| 来源层 | rank |
|---|---|
| project-dsh | 100 |
| project-agents | 200 |
| custom | 300 |
| user-dsh | 400 |
| user-agents | 500 |
| **bundled（npm 包发布的技能）** | **600** |

结论：用户在 `~/.dsh/skills`、`~/.agents/skills` 或项目里的同名技能会
**覆盖**插件发布的技能（nearest-layer-wins）。发布技能时确保名字不与
常见技能撞名。

## provider 契约（✅）

`apply(ctx)` 中注册（`inject: ['skills']` 之后）：

```js
ctx.skills.registerProvider(() => ({
  name: PROVIDER,                       // provider 名，同层唯一
  list: () => Promise.resolve(candidates),
  get: (candidate) => Promise.resolve(definition | undefined),
}))
```

### candidate（list 返回项）字段

| 字段 | 值 |
|---|---|
| `path` | SKILL.md 绝对路径（必须真实存在） |
| `name` | 技能名 |
| `description` | frontmatter 的 description |
| `invocation` | `{ modelInvocable: true, userInvocable: true }` |
| `source` | `'bundled'` |
| `provider` | provider 名 |
| `rank` | `600`（`BUNDLED_SKILL_RANK`） |
| `locator` | 技能名（get 时用它回查） |
| `resourceBase` | `{ kind: 'directory', path: <技能目录> }` |

### get 返回（definition）

candidate 去掉 `rank`/`locator`，加 `content`（frontmatter 之后的正文）。
locator 查不到时返回 `undefined`，**不要 throw**。

## 加载纪律（✅，参考仓库模式）

- 包内技能解析失败（缺 frontmatter、name 与目录不符、缺入口技能等）
  要在**加载时 throw**：一个装上却静默不干活的包比装不上更糟。
- provider 从内存作答即可：包文件在运行进程内不会变，无需监听文件变化。

## 进阶模式：技能 + 事件提醒（✅，参考仓库的完整打法）

1. 找一个"入口技能"（如 `using-superpowers`）介绍其余技能；
2. 在 `agent/pre-step` 的第一个决策里追加一条 user 消息，内容 = 入口
   技能全文 + 一行 subagent 豁免声明，外层包 `<EXTREMELY_IMPORTANT>` 标签；
3. `WeakSet` 按 agent 去重，保证每 agent 一次；
4. 用 Config 暴露开关（`injectEntryReminder`），让用户能只留技能、关提醒。

完整实现见参考仓库 `index.js`（约 200 行，值得整读）。
