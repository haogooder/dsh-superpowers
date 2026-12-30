/**
 * Minimal DeepSeek Harness plugin: publishes the skills found under ./skills.
 *
 * Imports only Node builtins, so the package loads on a bare checkout with no
 * dependencies installed — the whole contract is validated offline by
 * `node tools/self-test.mjs` (see the offline-plugin-kit docs, files 01-09).
 *
 * A real plugin adds, on this same skeleton: a Config schema (kit doc 05,
 * needs @deepseek-ai/schemastery) and event listeners such as agent/pre-step
 * (kit doc 01). Host packages are never imported: they resolve inside the
 * Host's own installation, so the few constants they would provide (the
 * bundled-skill rank, the skill-name rule) are held here instead.
 *
 * @module dsh-hello
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-hello'

/** The Host services this plugin needs. */
export const inject = ['skills']

/** The provider name this plugin registers; unique per layer, plugin-specific. */
export const PROVIDER = 'hello'

/** The packaged skills, one `<name>/SKILL.md` per skill, shipped in the package. */
export const SKILLS_ROOT = fileURLToPath(new URL('./skills/', import.meta.url))

/** `BUNDLED_SKILL_RANK` from `@deepseek-ai/dsh-skill`, held locally — host packages cannot be imported (kit doc 02). */
const BUNDLED_SKILL_RANK = 600

/** The registry's skill-name rule (`SKILL_NAME` in `@deepseek-ai/dsh-skill`). */
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Read the frontmatter fields the skill registry requires, with the same rules it applies (kit doc 04).
 * @param {string} file - absolute path of a `SKILL.md`.
 * @returns {{name: string, description: string, body: string} | undefined} the parsed fields and body, or
 *   undefined when the file has no usable frontmatter.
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
 * Load every packaged skill. A failure throws at load rather than degrading
 * quietly: a package whose skills did not parse would otherwise install
 * cleanly and do nothing (kit doc 08, P8).
 * @returns {Array<{name: string, description: string, body: string, directory: string, file: string}>} the skills
 *   in catalog order.
 */
function loadSkills() {
  if (!existsSync(SKILLS_ROOT)) throw new Error(`${name}: the packaged skills are missing from ${SKILLS_ROOT}`)
  const skills = []
  for (const entry of readdirSync(SKILLS_ROOT, { withFileTypes: true }).toSorted((left, right) => left.name < right.name ? -1 : 1)) {
    if (!entry.isDirectory()) continue
    const directory = join(SKILLS_ROOT, entry.name)
    const file = join(directory, 'SKILL.md')
    if (statSync(file, { throwIfNoEntry: false })?.isFile() !== true) continue
    const parsed = parseSkillFile(file)
    if (parsed === undefined) throw new Error(`${name}: ${file} needs YAML frontmatter with a skill name and a description`)
    if (parsed.name !== entry.name) throw new Error(`${name}: ${file} declares the skill name "${parsed.name}", not its directory`)
    skills.push({ ...parsed, directory, file })
  }
  if (skills.length === 0) throw new Error(`${name}: the packaged skills hold no skill to publish`)
  return skills
}

/**
 * Publish the packaged skills through one provider.
 * @param {object} ctx - the plugin's context; the registration lives and dies with it.
 * @param {object} [config] - the resolved plugin configuration. This template
 *   exports no Config schema (kit doc 05 shows how to add one); the default
 *   guards against the parameter arriving undefined.
 * @returns {void}
 */
export function apply(ctx, config = {}) {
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
}
