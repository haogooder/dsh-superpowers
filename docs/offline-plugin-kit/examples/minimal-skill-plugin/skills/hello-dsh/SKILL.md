---
name: hello-dsh
description: "Smoke-test skill of the dsh-hello plugin template: use when the user asks what this plugin provides, wants to verify that skill loading works, or invokes hello-dsh."
---

# Hello, DSH

This skill exists to prove the plugin's chain works end to end: the package
ships it, the patch mounts the plugin, `index.js` publishes it through the
`skills` service, and the `skill` tool just loaded it.

Do exactly this, briefly:

1. Tell the user the `hello` provider published this skill and it loaded
   through the `skill` tool — the catalog works.
2. Tell them this template ships exactly one skill on purpose; a new skill is
   a new `skills/<name>/SKILL.md` directory (kit doc 04 has the frontmatter
   rules).
3. Point at where each piece lives: `cordis.patch.yml` mounts the plugin,
   `index.js` registers the provider, `locale/*.json` feeds the Plugin
   Manager, `tools/self-test.mjs` mirrors the Host's rules offline.

Keep the reply to a few sentences. This skill's job is a green light, not an
essay.
