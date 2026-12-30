# 03 · cordis.patch.yml 方言

**确定性**：`insert` 部分全部 ✅ 已验证；`override` 见文末 ⚠️。

## 文件与挂载

- 位置：包内任意路径，由 `package.json → dsh.bundle.patch` 声明
  （参考仓库固定用 `./cordis.patch.yml`）。
- 挂载：bundle 安装进 profile 后**自动挂载**，无需手工复制进 profile 的
  cordis.patch.yml。手工复制 = 同 id 双挂载 = 加载器重复条目崩溃
  （实录见 [08-pitfalls.md](08-pitfalls.md) P1）。

## insert 行语法（✅）

```yaml
# 可带注释。顶层是一个列表，第一项是 insert 块。
- insert:
    - id: haogooder-superpowers        # 稳定的 kebab-case id
      name: '@haogooder/dsh-superpowers'   # npm 包名 → 从 profile node_modules 解析
      # config 可省略（用插件 Config 的默认值）；要传时：
      # config:
      #   injectEntryReminder: false
```

### `id` 语义（✅，重要）

- 全局 kebab-case 稳定 id（`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`），出现在
  Plugin Manager 的行列表里，也是用户 override config 时的锚点。
- **不同包出现相同 id**：后挂载的层胜出；某些情形直接触发加载器崩溃。
  选 id 时带上自己的命名空间（如 `haogooder-superpowers`）避免撞车。
- 同层内 provider `name` 必须唯一（不同维度的唯一性，都别撞）。

### 用户如何覆盖配置（✅）

用户在 **profile 自己的** cordis.patch.yml 里写一个**同 id** 的行并带
config，即可覆盖 bundle 行的默认值（参考仓库文件头注释给了现成示例）：

```yaml
- insert:
    - id: haogooder-superpowers
      config:
        injectEntryReminder: false
```

注意：这是"同 id 覆盖 config"的正常用法（不是双挂载——自动挂载的 bundle
行与 profile 里的同 id 行共同构成一次配置合并）。✅ 该用法与崩溃案例的
区别在于后者是把 bundle 的**整行**（含 name）手工复制造成两条加载条目；
只写 `id + config` 的行是安全的 override。⚠️ 「同 id 行合并」这一语义来自
参考仓库注释与实测行为，合并的精确规则（深浅合并、顺序）未核对，
建议插件只声明少量扁平布尔/字符串配置项以规避歧义。

## override 方言（⚠️ 未验证）

官方文档（plugin-anatomy 页）提到 patch 方言包含 insert 与 override 两种，
但本 kit 未核对 override 的具体语法。**离线开发不要使用 override**；
若确有需求，登记 OPEN-QUESTIONS.md 待在线确认。

## CLI 行为速查（✅，与补丁相关）

| 操作 | 行为 | 注意 |
|---|---|---|
| `dsh plugin add <tarball>` | 解包进 profile node_modules，reconcile 自动选中声明 `dsh.bundle` 的依赖 | reconcile **从不删除**失效条目 |
| `dsh plugin remove <pkg>` | 只删依赖 | **不回写**手工挂载的补丁行——手工挂过的行会变成死行 |
| profile 手改 | 直接编辑 `dsh.profile.bundles` 与 cordis.patch.yml | 别复制 bundle 的整行进来 |

## 自测建议

断言补丁文件：以 `- insert:` 开头；行内有 `id`（kebab-case）与
`name`（等于 package.json `name`）；给出 config 时逐键校验类型。
参考 `examples/minimal-skill-plugin/tools/self-test.mjs` 的
`cordis.patch.yml inserts one row` 检查。
