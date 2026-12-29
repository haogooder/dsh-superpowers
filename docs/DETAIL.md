![The packaged Superpowers skills joined to a session: the first step carries the using-superpowers reminder, and all fifteen skills wait in the skill catalog](preview.svg)

Packages the 15 skills of [obra/superpowers](https://github.com/obra/superpowers) for DeepSeek Harness (DSH). The skills land in every session's skill catalog, and the model loads them with the `skill` tool; each session's first step also carries the using-superpowers reminder once, telling the agent to reach for a skill before acting.

## The skills

All 15 ship verbatim from upstream:

- **using-superpowers** — session entry: find and use skills before acting; the entry reminder points here
- **brainstorming** — explore intent, requirements, and design before any creative work
- **writing-plans** — turn requirements into a multi-step implementation plan
- **executing-plans** — execute a written plan yourself, step by step, with review checkpoints
- **subagent-driven-development** — run a plan's independent tasks through subagents
- **dispatching-parallel-agents** — parallelize 2+ tasks with no shared state or sequencing
- **test-driven-development** — write the failing test before the implementation
- **systematic-debugging** — find the root cause before fixing any bug, test failure, or surprise
- **verification-before-completion** — run verification commands and confirm output before claiming success
- **requesting-code-review** — request review when finishing a task or before merging
- **receiving-code-review** — verify review feedback with technical rigor, not blind implementation
- **using-git-worktrees** — isolate feature work with git worktrees
- **finishing-a-development-branch** — merge, PR, or clean up once implementation is done
- **writing-skills** — create, edit, and verify skills before deployment
- **diagnosing-superpowers** — investigate a session that went wrong and build a bug report

## Configuration

One switch: `injectEntryReminder` (default `true`). To keep the skills but drop the first-step reminder, add an override row with the same `id` to the profile's `cordis.patch.yml`:

```yaml
- id: haogooder-superpowers
  config:
    injectEntryReminder: false   # keep the skills, drop the first-step reminder
```

The plugin's `Config` schema validates it — a wrong type fails at activation. The row matches by `id`; a typo'd id only logs a warning, and the override silently never applies.

## Behavior and uninstall

- The reminder is one user-role message per agent; a subagent is its own agent and gets its own copy.
- Skills run in your session with the tools and credentials it already has; the bundle adds no tool and no network access of its own.
- If you already have a same-named skill of your own, DSH's registry prefers the nearer user layer; the bundle does not silently override it.
- Removing the bundle removes the 15 skills and the reminder with it.

## Compatibility and provenance

- Requires DSH >= 0.3.0 and Node >= 20.
- Skill content comes from [obra/superpowers](https://github.com/obra/superpowers) 7.1.0 (MIT License); this package, `@haogooder/dsh-superpowers` (MIT), only packages it for DSH and adds the once-per-session reminder. Re-sync with `npm run sync-upstream` when upstream releases.
