# dsh-superpowers

English | [中文](README_zh.md)

One install puts [obra/superpowers](https://github.com/obra/superpowers) into DeepSeek Harness: the 15 skills land in every session's skill catalog, and each session's first step carries the `using-superpowers` reminder once. The npm package is scoped — `@haogooder/dsh-superpowers` — so the registry name cannot be squatted.

The skills ship inside this package. Nothing is downloaded at load, no file is written outside the package, and the shipped bytes are pinned by the per-skill `sha256` digests in `UPSTREAM.json`.

## What you get

- **A skill catalog, not a prompt.** All 15 skills are registered through DSH's skill registry, so the model sees them in its `available_skills` catalog and loads one with the `skill` tool when a task matches. Skill bodies are not in context until they are used.
- **The entry reminder, once per session.** Session one's first `agent/pre-step` gets upstream's own bootstrap text (the full `using-superpowers` body plus a one-line exemption for delegated sessions), delivered as a user-role message sourced `superpowers`. Later steps do not repeat it.
- **Provenance you can check.** `UPSTREAM.json` records the upstream repository, version, and a per-skill `sha256` plus the file list — the tag and commit too when the sync came from git; `LICENSE.superpowers` carries upstream's MIT license.

Skills included (all 15 verbatim from upstream):

- `using-superpowers` — session entry: find and use skills before acting; the entry reminder points here
- `brainstorming` — explore intent, requirements, and design before any creative work
- `writing-plans` — turn requirements into a multi-step implementation plan
- `executing-plans` — execute a written plan yourself, step by step, with review checkpoints
- `subagent-driven-development` — run a plan's independent tasks through subagents
- `dispatching-parallel-agents` — parallelize 2+ tasks with no shared state or sequencing
- `test-driven-development` — write the failing test before the implementation
- `systematic-debugging` — find the root cause before fixing any bug, test failure, or surprise
- `verification-before-completion` — run verification commands and confirm output before claiming success
- `requesting-code-review` — request review when finishing a task or before merging
- `receiving-code-review` — verify review feedback with technical rigor, not blind implementation
- `using-git-worktrees` — isolate feature work with git worktrees
- `finishing-a-development-branch` — merge, PR, or clean up once implementation is done
- `writing-skills` — create, edit, and verify skills before deployment
- `diagnosing-superpowers` — investigate a session that went wrong and build a bug report

## Install

Three paths, same result. The `dsh plugin` CLI is the harness's own installer and covers both registry and tarball installs; the agent's `plugin_manager` tool does the same from inside a session; editing the profile by hand is the fallback when neither can run. All of them end the same way: **restart DSH** (a running host loads profile plugins only at startup, unless HMR recomposes the profile), then open a **new session** to see the skills.

### CLI: `dsh plugin add`

`dsh plugin` is a thin pnpm forwarder: it runs pnpm in the profile directory, then reconciles `dsh.profile.bundles` against installed state, so a dependency that declares `dsh.bundle` — as this package does — is selected into the bundle list automatically:

```
dsh plugin --profile <profile> add @haogooder/dsh-superpowers                      # from the registry
dsh plugin --profile <profile> add <path-to>/haogooder-dsh-superpowers-7.1.0.tgz  # from a tarball (npm pack names it this way for a scoped package)
```

The spec goes to pnpm verbatim, so npm specs, git sources, and tarball paths all work; pnpm must be on `PATH`. A tarball path should be **absolute** — a relative spec is recorded verbatim and breaks when the profile moves. `update <name>` replaces an installed bundle, and `list` triggers the reconcile if you installed with plain pnpm. Restart DSH, then open a new session.

### Agent tool: `plugin_manager`

Ask `plugin_manager` for the package by name:

```
plugin_manager  action: install_bundle  target: @haogooder/dsh-superpowers
```

DSH resolves `@haogooder/dsh-superpowers` from the profile's configured registry, installs it, and selects the bundle in the same step. Add `registry: <url>` if the profile's default registry is not the one that published it.

`plugin_manager` itself has prerequisites: it is enabled in some presets only (Standard, PTC, Creator; other Web presets keep it off), every action requires full-access permission or a per-call approval, and installation shells out to pnpm, which must be on `PATH`. Without HMR a completed change lands as `restart-required` — restart DSH, then open a new session.

When a newer version is on the registry, `plugin_manager` `update_bundle` replaces this one in place; without HMR that replacement also waits for the next restart.

Underneath, both paths do the same three things:

1. pnpm installs the package into the profile directory;
2. `@haogooder/dsh-superpowers` lands in `dsh.profile.bundles` in the profile's `package.json`;
3. the `superpowers` row is inserted by this bundle's own patch file — the profile's `cordis.patch.yml` needs no edit.

### Offline, by hand

Only when neither the `dsh` CLI nor the agent tool can run: build the tarball where the package is available — on a networked machine from the published package (`npm pack @haogooder/dsh-superpowers`), or in a checkout of it (`npm pack`, which prints the file list) — and copy the `.tgz` to the target machine.

Run pnpm **in the profile directory** — the working directory is what decides which `package.json` and `pnpm-lock.yaml` get written:

```
cd ~/.dsh/profiles/<profile>          # Windows: %USERPROFILE%\.dsh\profiles\<profile>
pnpm add "file:<absolute path to the tgz>"
```

`pnpm add --dir <profile>` is the alternative when you would rather stay in another directory; both write the same profile files. What not to do is run the command from the wrong directory without `--dir`: pnpm would then edit that directory's manifest instead, and the profile would stay unchanged while the output still reports a successful add.

A packed tarball installs as a real directory under `node_modules`, so its dependencies resolve normally. Use an **absolute** path for the tgz: a relative `file:` spec is recorded verbatim and breaks when the profile moves. `pnpm add --offline` works only if the package's dependencies are already in the pnpm store; on a cold store it fails with `Failed to fetch tarball for …`, so keep the registry reachable (or pre-populate the store) even for the tarball itself.

Then select the bundle by hand — append the name to the existing array in the profile's `package.json`:

```json
"dsh": { "profile": { "bundles": [ "…existing bundles…", "@haogooder/dsh-superpowers" ] } }
```

Nothing else is mounted by hand. Selecting the bundle is what joins this package's own `cordis.patch.yml` as the bundle layer, and that patch inserts the `superpowers` row (`id` is what a config override targets — see [Configuration](#configuration); `name` is the package name). Do not copy that row into the profile's `cordis.patch.yml` as well — the same id would then be mounted twice, once per layer. Restart DSH (a host that did not load the profile yet picks it up at startup), then open a new session.

### Check the install

`dsh web --dump-config | grep -B1 -A2 superpowers` prints the inserted row and the layer that supplied it. In a new session, the skill catalog should list the fifteen names. Neither showing means the install did not reach the profile the app runs (see [Which profile](#which-profile)).

### Which profile

`~/.dsh/profiles/` holds one directory per profile, and an install only affects the profile it lands in. To find the one the app actually runs, read `DSH_PROFILE_DIR` in the session environment, or the profile path at the end of the `dsh-desktop-host` command line in the task manager. Installing into the other profile looks like a successful install that the app never shows.

### Remove

`plugin_manager` `remove_bundle @haogooder/dsh-superpowers` (or deselect the bundle) uninstalls it and drops the selection. `dsh plugin --profile <profile> remove @haogooder/dsh-superpowers` uninstalls the dependency, but the reconcile only adds selections and never retires them — drop the now-stale entry from `dsh.profile.bundles` by hand. A hand-installed copy needs the reverse of the manual steps: remove the array item, then `pnpm remove @haogooder/dsh-superpowers`. No `cordis.patch.yml` cleanup is needed on any path: this bundle's row comes from its own patch file, so the profile's patch layer has nothing mounted to write back. A host without HMR keeps the removed bundle running until its next restart, and nothing outside the package is left behind: the plugin writes no state.

## Publishing

The bundle is a normal npm package; publishing it is what makes `target: @haogooder/dsh-superpowers` work.

```
npm publish                      # publishes the version in package.json
```

The package name is scoped, and scoped packages publish as private by default; `publishConfig.access: public` in `package.json` is what makes plain `npm publish` go out as public without an extra `--access public`.

Bump `version` for every release, including a re-sync to a new upstream tag (the sync script prints a reminder). The market reads `name`, `version`, `dsh.bundle`, `icon.svg`, and `locale/*.json` from the published tarball, so `npm pack` first and check the file list it prints. `engines.dsh` (`>=0.3.0`) is what tells DSH which releases may load it.

## Configuration

The bundle row is `haogooder-superpowers` — the id carries the scope prefix on purpose: it is the handle config overrides target, and a fork keeping upstream's bare `superpowers` id can no longer collide with it:

```yaml
- id: haogooder-superpowers
  config:
    injectEntryReminder: false   # keep the skills, drop the first-step reminder
```

The setting is validated by the plugin's `Config` schema, so a wrong type fails at activation instead of being ignored. The row is matched by `id`; an id that matches nothing only logs a warning, so a typo here silences the override instead of failing loudly.

## Behavior and limits

- Skills run in your session with the tools and credentials that session already has. The bundle adds no tool, no network access, and no model request of its own; the only context it adds is the once-per-session reminder.
- The reminder is one user-role message per agent. A subagent is its own agent and gets its own copy, which is how upstream's `<SUBAGENT-STOP>` line reaches it.
- Where a user has their own copy of a skill (for example `~/.agents/skills/using-superpowers.md`), DSH's registry prefers the nearer user layer; this bundle only supplies the names nothing else provides.
- Skill contents are upstream's, including its instructions to invoke skills before acting. Where upstream adapts per harness, DSH is absent: `using-superpowers` lists platform references for Claude Code, Codex, Pi, Antigravity, Hermes, and Muse but none for DSH, and the subagent-dispatching skills assume a dispatch-a-subagent tool under names DSH does not use — map them onto the tools your session has. Review the skills as you would any instructions you give an agent.
- Verified on DeepSeek Harness 0.3.0-rc.2 with upstream superpowers 7.1.0: a packed `.tgz` installed into a profile publishes all 15 skills through the registry and delivers the reminder once per session.
- The plugin imports no Harness package, so it mirrors two `@deepseek-ai/dsh-skill` constants by hand: the rank a packaged skill carries (`BUNDLED_SKILL_RANK`, 600) and the registry's skill-name rule. `engines.dsh` accepts 0.3.0 and later (the constants were checked against 0.3.0-rc.2); re-check both when targeting a newer DSH.
- A development install (`link:` in a profile's `package.json`) resolves this package by its real path, outside any `node_modules`, so `@deepseek-ai/schemastery` cannot be found there. Use the packed `.tgz`, or install into the profile with `plugin_manager`, when testing a linked checkout.

## Maintaining the vendored copy

```
node tools/sync-upstream.mjs --tag v7.2.0    # re-vendor from an upstream tag
node tools/sync-upstream.mjs                 # or from a local checkout of obra/superpowers
node tools/sync-upstream.mjs --zip ../superpowers-7.2.0.zip   # offline, from a release archive
node tools/sync-upstream.mjs --check         # fail when the shipped skills drift from upstream
node tools/run-self-test.mjs                 # self-test of layout, manifest, and plugin load (`npm test`)
node tools/self-test.mjs                     # same checks; load checks are skipped without node_modules
```

`--check` digests both the upstream source and the shipped `skills/`, so it fails on a skill that fell behind upstream and on one edited by hand after a sync.

The script validates every upstream `SKILL.md` against DSH's skill rules before copying anything, so a release cannot silently ship a skill DSH would refuse. It never decides this package's own version: a sync that changes the upstream version prints a reminder to bump `version` in `package.json`. Sync from a tag when you can — the ledger then records the tag and commit, and the release's provenance is complete.

## License

Upstream skills and their `LICENSE` are MIT, © Jesse Vincent; see [`LICENSE.superpowers`](LICENSE.superpowers) and [`UPSTREAM.json`](UPSTREAM.json).
