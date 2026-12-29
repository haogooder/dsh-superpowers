/**
 * Superpowers for DeepSeek Harness: the 15 skills of github.com/obra/superpowers, packaged so one plugin install
 * puts them in every session's skill catalog, plus the reminder that makes a session start with them.
 *
 * Nothing is downloaded and nothing is written outside the package: the skills ship inside this npm package and the
 * reminder text is read from them at load, so an install works offline and a release is reproducible byte for byte.
 * A new upstream release is a new version of this package (see tools/sync-upstream.mjs).
 *
 * The plugin imports no Harness package. `@deepseek-ai/dsh-skill`, `@deepseek-ai/dsh-llm`, and their peers resolve
 * inside the Host's own installation, not from a profile's node_modules, so the two pieces of them this plugin needs
 * live here: the published rank of a packaged skill and the registry's skill-name rule. Everything else is the
 * documented `skills` service contract.
 *
 * @module @haogooder/dsh-superpowers
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import z from '@deepseek-ai/schemastery'

export const name = '@haogooder/dsh-superpowers'
export const inject = ['skills']

/**
 * The provider name this plugin registers, used in `skill` tool output and in provenance.
 *
 * The shipped skill names never collide with DSH's own skills, so a user's own copy under `~/.dsh/skills` or
 * `~/.agents/skills` still wins its name: the registry prefers the nearer layer for duplicates.
 */
export const PROVIDER = 'superpowers'

/** The skill whose body introduces the others, as upstream names it. */
export const ENTRY_SKILL = 'using-superpowers'

/** The vendored upstream skills, one `<name>/SKILL.md` per skill, shipped in the package. */
export const SKILLS_ROOT = fileURLToPath(new URL('./skills/', import.meta.url))

/** `BUNDLED_SKILL_RANK` from `@deepseek-ai/dsh-skill`: the rank a packaged skill carries. */
const BUNDLED_SKILL_RANK = 600

/** The registry's skill-name rule (`SKILL_NAME` in `@deepseek-ai/dsh-skill`). */
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Upstream's own message to a subagent, which sees the skills but must not run the entry skill's ritual. */
const SUBAGENT_NOTICE = 'If you were dispatched as a subagent to execute a specific task, follow your assignment; the skill-usage ritual below is for the agent that owns the conversation.'

/**
 * Read the frontmatter fields the skill registry requires, with the same rules it applies: a leading `---` block,
 * a `name` that is a kebab-case skill name, and a non-empty `description`.
 * @param {string} file - absolute path of a `SKILL.md`.
 * @returns {{name: string, description: string, body: string} | undefined} the parsed fields and body, or undefined
 *   when the file has no usable frontmatter.
 */
function parseSkillFile(file) {
  const raw = readFileSync(file, 'utf8')
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw)
  if (frontmatter === null) return undefined
  const fields = new Map()
  for (const line of frontmatter[1].split(/\r?\n/u)) {
    const pair = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/u.exec(line)
    if (pair === null) continue
    const value = pair[2].trim()
    const quoted = /^"(.*)"$/u.exec(value) ?? /^'(.*)'$/u.exec(value)
    fields.set(pair[1], quoted === null ? value : quoted[1].replace(/\\"/gu, '"'))
  }
  const skillName = fields.get('name')
  const description = fields.get('description')
  if (skillName === undefined || !SKILL_NAME.test(skillName) || description === undefined || description === '') return undefined
  return { name: skillName, description, body: raw.slice(frontmatter[0].length).trim() }
}

/**
 * Load every packaged skill.
 *
 * A failure is thrown at load rather than degrading quietly: a package whose skills did not parse would otherwise
 * install cleanly and do nothing.
 * @returns {Array<{name: string, description: string, body: string, directory: string, file: string}>} the skills in
 *   catalog order, each with the upstream directory its `references/` and `scripts/` resolve against.
 */
function loadSkills() {
  if (!existsSync(SKILLS_ROOT)) throw new Error(`${name}: the packaged skills are missing from ${SKILLS_ROOT}`)
  const skills = []
  const entries = readdirSync(SKILLS_ROOT, { withFileTypes: true }).toSorted((left, right) => left.name < right.name ? -1 : 1)
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const directory = join(SKILLS_ROOT, entry.name)
    const file = join(directory, 'SKILL.md')
    if (statSync(file, { throwIfNoEntry: false })?.isFile() !== true) continue
    const parsed = parseSkillFile(file)
    if (parsed === undefined) throw new Error(`${name}: ${file} needs YAML frontmatter with a skill name and a description`)
    if (parsed.name !== entry.name) throw new Error(`${name}: ${file} declares the skill name "${parsed.name}", not its directory`)
    skills.push({ ...parsed, directory, file })
  }
  if (!skills.some(skill => skill.name === ENTRY_SKILL)) {
    throw new Error(`${name}: the packaged skills hold no "${ENTRY_SKILL}" skill to introduce the others`)
  }
  return skills
}

/**
 * The first-step reminder, framed as upstream's session hook frames it: the entry skill's full text, so the session
 * does not need a `skill` call to learn the rules, with one line telling a delegated session it is exempt.
 * @param {{body: string}} entry - the packaged `using-superpowers` skill.
 * @returns {string} the model-facing reminder text.
 */
function renderReminder(entry) {
  return [
    '<EXTREMELY_IMPORTANT>',
    'You have superpowers.',
    '',
    `**Below is the full content of your '${PROVIDER}:${entry.name}' skill - your introduction to using skills. For all other skills, use the 'skill' tool:**`,
    '',
    entry.body,
    '',
    SUBAGENT_NOTICE,
    '</EXTREMELY_IMPORTANT>',
  ].join('\n')
}

/**
 * Build the user-role message the reminder travels in, in the shape `@deepseek-ai/dsh-llm`'s `createUserMessage`
 * builds: a frozen message with a generated id and role, so nothing downstream can mutate a committed step.
 * @param {string} text - the reminder text.
 * @returns {object} a user message carrying a `superpowers` source.
 */
function reminderMessage(text) {
  return Object.freeze({
    id: randomUUID(),
    role: 'user',
    content: Object.freeze([Object.freeze({ type: 'text', text })]),
    source: Object.freeze({ kind: 'superpowers', form: 'instructions', skill: `${PROVIDER}:${ENTRY_SKILL}` }),
  })
}

/** Config accepted for the plugin in `cordis.patch.yml`. */
export const Config = z.object({
  /** Whether a session's first step carries the `using-superpowers` reminder. Defaults to true. */
  injectEntryReminder: z.boolean().default(true)
    // The Plugin Manager's settings form renders `meta.description`; `""` is
    // the locale fallback, `zh`/`zh-CN`/`en` cover the locales DSH ships.
    .description('Remind each session once, on its first step, to reach for a skill before acting.')
    .i18n({
      '': 'Remind each session once, on its first step, to reach for a skill before acting.',
      en: 'Remind each session once, on its first step, to reach for a skill before acting.',
      zh: '每个会话的第一步附带一次提醒，让 agent 先找技能再动手。',
      'zh-CN': '每个会话的第一步附带一次提醒，让 agent 先找技能再动手。',
    }),
})

/**
 * Publish the packaged skills and, unless disabled, remind each session of them once.
 * @param {object} ctx - the plugin's context; the skill registration lives and dies with it.
 * @param {{injectEntryReminder: boolean}} config - the resolved plugin configuration.
 * @returns {void}
 */
export function apply(ctx, config) {
  const skills = loadSkills()
  const byName = new Map(skills.map(skill => [skill.name, skill]))

  const candidates = skills.map(skill => Object.freeze({
    path: skill.file,
    name: skill.name,
    description: skill.description,
    invocation: Object.freeze({ modelInvocable: true, userInvocable: true }),
    source: 'bundled',
    provider: PROVIDER,
    rank: BUNDLED_SKILL_RANK,
    locator: skill.name,
    resourceBase: Object.freeze({ kind: 'directory', path: skill.directory }),
  }))
  const summaryOf = new Map(candidates.map(candidate => [candidate.name, candidate]))

  // A provider is created per registration and answers from memory: the package's own files cannot change under a
  // running process, so there is nothing to watch and no failure mode to report as an incomplete catalog.
  ctx.skills.registerProvider(() => ({
    name: PROVIDER,
    list: () => Promise.resolve(candidates),
    get: (candidate) => {
      const skill = typeof candidate.locator === 'string' ? byName.get(candidate.locator) : undefined
      if (skill === undefined) return Promise.resolve(undefined)
      const summary = summaryOf.get(skill.name)
      const { rank: _rank, locator: _locator, ...definition } = summary
      return Promise.resolve({ ...definition, content: skill.body })
    },
  }))

  if (config.injectEntryReminder === false) return
  const reminder = reminderMessage(renderReminder(byName.get(ENTRY_SKILL)))
  // One reminder per agent: it opens the conversation instead of repeating on every step. Subagents are separate
  // agents, so their own first step gets the subagent line above.
  const reminded = new WeakSet()
  ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    if (reminded.has(agent)) return decision
    reminded.add(agent)
    signal?.throwIfAborted?.()
    return { ...decision, messages: [...decision.messages, Object.freeze({ ...reminder, id: randomUUID() })] }
  })
}
