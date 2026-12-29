#!/usr/bin/env node
/**
 * Self-test for the packaged bundle: layout, ledger, manifest contract, and the
 * plugin's own load path, all without a running Harness.
 *
 *   node tools/self-test.mjs
 *
 * The checks mirror what the Host and the skill registry enforce, so a broken
 * package fails here instead of installing cleanly and doing nothing:
 *
 *  - `skills/<name>/SKILL.md` exists for every ledger entry, nests no deeper
 *    than the depth-1 layout the registry discovers, and its frontmatter name
 *    and description satisfy DSH's rules;
 *  - every file digest in `UPSTREAM.json` still matches the shipped bytes;
 *  - `package.json` declares the bundle, keeps `files` covering every file the
 *    package ships or names, and pins the runtime dependency it imports;
 *  - the patch file parses to an `insert` row naming this package;
 *  - the locale files carry the metadata the Plugin Manager reads, and any
 *    declared detail document and image exist and satisfy the image rules;
 *  - `index.js` imports cleanly and `apply()` registers 15 candidates, returns
 *    every body, and appends exactly one reminder per agent.
 *
 * @module tools/self-test
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { delimiter, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const failures = []
let checks = 0

/** Run one check, recording its failure instead of stopping the suite. */
function check(label, run) {
  checks += 1
  try {
    run()
    process.stdout.write(`ok   ${label}\n`)
  } catch (error) {
    failures.push({ label, error })
    process.stdout.write(`FAIL ${label}\n     ${String(error.message).split('\n').join('\n     ')}\n`)
  }
}

/** Every file under dir as POSIX paths, sorted, mirroring the sync tool. */
function listFiles(dir) {
  const found = []
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) found.push(relative(dir, full).split(sep).join('/'))
    }
  }
  walk(dir)
  return found.sort()
}

/** The frontmatter fields the skill registry requires, parsed as it parses them. */
function frontmatterOf(file) {
  const text = readFileSync(file, 'utf8')
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (match === null) throw new Error(`${file} has no leading --- frontmatter block`)
  const fields = new Map()
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(line)
    if (pair === null) continue
    let value = pair[2].trim()
    const quoted = /^"(.*)"$/.exec(value) ?? /^'(.*)'$/.exec(value)
    if (quoted !== null) value = quoted[1].replace(/\\"/g, '"')
    fields.set(pair[1], value)
  }
  return { body: text.slice(match[0].length).trim(), name: fields.get('name'), description: fields.get('description') }
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const ledger = JSON.parse(readFileSync(join(ROOT, 'UPSTREAM.json'), 'utf8'))
const skillsRoot = join(ROOT, 'skills')

check('manifest declares the bundle and its patch file', () => {
  assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml', 'dsh.bundle.patch must name ./cordis.patch.yml')
  assert.equal(manifest.type, 'module', 'the package is ESM')
  assert.equal(manifest.main, 'index.js')
  assert.equal(manifest.exports['.'], './index.js')
  assert.equal(manifest.exports['./icon'], './icon.svg', 'the Plugin Manager reads ./icon')
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json', 'the Plugin Manager reads ./locale/*.json')
  assert.equal(manifest.dsh?.manifestVersion, 1)
  assert.match(manifest.engines?.dsh ?? '', /^\^0\.3\.0-rc\.2$/, 'engines.dsh must name the verified runtime')
})

check('files[] covers the patch, locales, icon, docs, skills, ledger, and runtime entry', () => {
  const files = manifest.files ?? []
  for (const needed of ['index.js', 'cordis.patch.yml', 'icon.svg', 'locale/*.json', 'docs', 'skills', 'UPSTREAM.json', 'LICENSE.superpowers']) {
    assert.ok(files.includes(needed), `files[] must include ${needed}`)
  }
  for (const file of ['index.js', 'cordis.patch.yml', 'icon.svg', 'UPSTREAM.json', 'LICENSE.superpowers']) {
    assert.ok(existsSync(join(ROOT, file)), `${file} is listed in files[] but missing`)
  }
})

check('the runtime dependency is the one the entry imports', () => {
  const source = readFileSync(join(ROOT, 'index.js'), 'utf8')
  const imported = [...source.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map(match => match[1])
  const bare = imported.filter(specifier => !specifier.startsWith('node:'))
  for (const specifier of bare) {
    if (specifier.startsWith('@deepseek-ai/')) {
      assert.ok(Object.hasOwn(manifest.dependencies ?? {}, specifier), `${specifier} is imported and must be a dependency`)
    } else {
      assert.fail(`index.js imports ${specifier}, which is not a Node builtin; host packages must not be imported`)
    }
  }
  assert.deepEqual(bare.sort(), Object.keys(manifest.dependencies ?? {}).sort(), 'declared dependencies must match the imports exactly')
})

check('cordis.patch.yml inserts one row under the documented ids', () => {
  const text = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  // The loader dialect: a top-level array whose first entry is an insert list.
  const row = /^- insert:\n((?:[ \t]+.*\n?)+)/m.exec(text)
  assert.ok(row !== null, 'cordis.patch.yml must start with a top-level `- insert:` entry')
  const id = /^\s+-\s+id:\s*(\S+)\s*$/m.exec(row[1])
  const name = /^\s+name:\s*'?([^'\s]+)'?\s*$/m.exec(row[1])
  assert.ok(id !== null, 'the insert row needs an id')
  assert.ok(name !== null, 'the insert row needs a name')
  assert.equal(name[1], manifest.name, 'the insert row must name this package so the loader resolves it')
  assert.match(id[1], /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'the row id must be a stable kebab-case id')
})

check('UPSTREAM.json records the upstream release and license', () => {
  assert.equal(ledger.repository, 'obra/superpowers')
  assert.match(ledger.version, /^\d+\.\d+\.\d+/)
  assert.equal(ledger.license, 'MIT')
  assert.ok(Array.isArray(ledger.skills) && ledger.skills.length > 0, 'the ledger must list the skills')
  assert.ok(existsSync(join(ROOT, 'LICENSE.superpowers')), 'LICENSE.superpowers must ship with the vendored skills')
  assert.equal(manifest.dsh?.upstream?.version, ledger.version, 'package.json dsh.upstream must agree with the ledger')
})

check('every ledger skill exists at the depth-1 layout the registry discovers', () => {
  const directories = readdirSync(skillsRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
  assert.deepEqual(directories, ledger.skills.map(skill => skill.directory).sort(), 'skills/ must hold exactly the ledger directories')
  for (const skill of ledger.skills) {
    const dir = join(skillsRoot, skill.directory)
    assert.ok(existsSync(join(dir, 'SKILL.md')), `skills/${skill.directory}/SKILL.md is missing`)
    // The registry scans one level; a deeper tree would ship files nothing reads.
    const files = listFiles(dir)
    assert.deepEqual(files, [...skill.files].sort(), `skills/${skill.directory} must hold exactly the files the ledger lists`)
  }
})

check('every shipped skill has DSH-valid frontmatter', () => {
  const names = new Set()
  for (const skill of ledger.skills) {
    const fields = frontmatterOf(join(skillsRoot, skill.directory, 'SKILL.md'))
    assert.ok(fields.name !== undefined && SKILL_NAME.test(fields.name), `${skill.directory}: frontmatter name ${JSON.stringify(fields.name)} is not a kebab-case skill name`)
    assert.equal(fields.name, skill.directory, `${skill.directory}: the frontmatter name must match its directory`)
    assert.ok((fields.description ?? '').length > 0, `${skill.directory}: frontmatter needs a non-empty description`)
    assert.equal(fields.description, skill.description, `${skill.directory}: the ledger description must match the skill file`)
    assert.ok(fields.body.length > 0, `${skill.directory}: the skill has no instruction body`)
    assert.ok(!names.has(fields.name), `${skill.directory}: duplicate skill name ${fields.name}`)
    names.add(fields.name)
  }
  assert.ok(names.has('using-superpowers'), 'the entry skill using-superpowers must ship')
})

check('shipped skill bytes match the ledger digests', () => {
  for (const skill of ledger.skills) {
    const dir = join(skillsRoot, skill.directory)
    const hash = createHash('sha256')
    for (const file of skill.files) {
      const content = readFileSync(join(dir, file))
      hash.update(`${file}\0${content.length}\0`)
      hash.update(content)
    }
    assert.equal(hash.digest('hex'), skill.sha256, `skills/${skill.directory} no longer matches UPSTREAM.json`)
  }
})

check('locale files carry the metadata the Plugin Manager reads', () => {
  for (const language of ['en', 'zh']) {
    const file = join(ROOT, 'locale', `${language}.json`)
    assert.ok(existsSync(file), `locale/${language}.json is missing`)
    const text = readFileSync(file, 'utf8')
    const locale = JSON.parse(text)
    assert.ok(typeof locale.meta?.title === 'string' && locale.meta.title.length > 0, `locale/${language}.json needs meta.title`)
    assert.ok(typeof locale.meta?.description === 'string' && locale.meta.description.length > 0, `locale/${language}.json needs meta.description`)
    // Upstream prose uses backticks in descriptions; an unbalanced one would
    // leave the Plugin Manager's inline-code rendering open across the page.
    const ticks = (locale.meta.description.match(/`/g) ?? []).length
    assert.equal(ticks % 2, 0, `locale/${language}.json meta.description has an unbalanced backtick`)
    const detail = locale.meta?.detail
    if (detail !== undefined) {
      assert.match(detail, /^docs\/[^/]+\.md$/, `locale/${language}.json meta.detail must point under docs/`)
      const document = join(ROOT, detail)
      assert.ok(existsSync(document), `${detail} is declared but missing`)
      const lines = readFileSync(document, 'utf8').trim().split(/\r?\n/).filter(line => line.length > 0)
      assert.equal(lines.length, 1, `${detail} must be exactly one image line`)
      const image = /^!\[[^\]]+\]\(([^)\s]+)\)$/.exec(lines[0])
      assert.ok(image !== null, `${detail} must be one markdown image with alternative text`)
      const imageFile = join(dirname(document), image[1])
      assert.ok(existsSync(imageFile), `${detail} references a missing image ${image[1]}`)
      checkDetailImage(imageFile)
    }
  }
})

/** The detail image rules: a 640x300 self-contained SVG without text or script. */
function checkDetailImage(file) {
  assert.ok(file.endsWith('.svg'), `${file} must be an SVG beside its document`)
  const svg = readFileSync(file, 'utf8')
  assert.ok(statSync(file).size <= 5 * 1024 * 1024, `${file} exceeds the 5 MiB image limit`)
  assert.ok(/width="640"\s+height="300"/.test(svg), `${file} must declare width="640" height="300"`)
  assert.ok(/viewBox="0 0 640 300"/.test(svg), `${file} must declare viewBox="0 0 640 300"`)
  for (const forbidden of ['<text', '<script', '<foreignObject', '<animate', '<style', 'http://', 'https://']) {
    assert.ok(!svg.includes(forbidden) || forbidden === 'http://' && svg.split('http://').length === 2, `${file} must not contain ${forbidden}`)
  }
  // xmlns is the only permitted URL; strip it before looking for remote resources.
  const withoutNamespace = svg.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')
  assert.ok(!/(?:href|src)=/.test(withoutNamespace), `${file} must not reference external resources`)
  for (const id of [...withoutNamespace.matchAll(/url\(#([^)]+)\)/g)].map(match => match[1])) {
    assert.ok(withoutNamespace.includes(`id="${id}"`), `${file} references an undefined paint ${id}`)
  }
}

check('icon.svg is a valid standalone icon within the size limit', () => {
  const file = join(ROOT, 'icon.svg')
  assert.ok(existsSync(file), 'icon.svg is missing')
  assert.ok(statSync(file).size <= 256 * 1024, 'icon.svg exceeds 256 KiB')
  const svg = readFileSync(file, 'utf8').trim()
  assert.ok(svg.startsWith('<svg'), 'icon.svg must be an SVG document')
  assert.ok(svg.endsWith('</svg>'), 'icon.svg must be well formed')
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'), 'icon.svg needs the SVG namespace to render standalone')
  assert.ok(svg.includes('viewBox='), 'icon.svg needs a viewBox to scale')
})

/**
 * Import the plugin entry.
 *
 * The package declares `@deepseek-ai/schemastery`, which pnpm installs into the
 * profile that installs the bundle, so a raw checkout has none and `index.js`
 * cannot load there. `tools/run-self-test.mjs` registers a resolution hook that
 * borrows a profile copy; when this file is run directly with nothing borrowed,
 * the load checks are reported as skipped rather than failing a sound package.
 */
async function importPlugin() {
  return import(new URL('../index.js', import.meta.url))
}

let plugin
try {
  plugin = await importPlugin()
} catch (error) {
  if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !String(error.message).includes('@deepseek-ai/schemastery')) throw error
  process.stdout.write('note @deepseek-ai/schemastery is not installed here; the load checks are skipped\n')
  process.stdout.write('     run `node tools/run-self-test.mjs` to borrow a profile copy, or install this bundle\n')
}

if (plugin === undefined) {
  process.stdout.write(`\n${checks - failures.length}/${checks} file checks passed\n`)
  process.stdout.write('plugin load checks skipped: 6 not run (see the note above)\n')
  if (failures.length > 0) {
    process.stdout.write(`${failures.length} check(s) failed\n`)
    process.exit(1)
  }
  process.exit(0)
}

check('index.js exports the documented plugin form', () => {
  assert.equal(typeof plugin.apply, 'function', 'the plugin exports apply()')
  assert.equal(plugin.name, manifest.name)
  assert.deepEqual(plugin.inject, ['skills'], 'the plugin requires the skills service')
  assert.equal(typeof plugin.Config, 'function', 'the plugin publishes a config schema')
  assert.equal(plugin.default, undefined, 'apply() and a default service class must not be mixed')
})

check('Config validates the row configuration', () => {
  assert.equal(plugin.Config({}).injectEntryReminder, true, 'the reminder defaults to on')
  assert.equal(plugin.Config({ injectEntryReminder: false }).injectEntryReminder, false)
  // Schemastery keeps unknown keys (the Host reports them as a diagnostic), so the
  // check that matters is that a wrong type cannot reach `apply`.
  assert.throws(() => plugin.Config({ injectEntryReminder: 'no' }), 'a non-boolean setting must fail at activation')
})

/** A stand-in for the registry: records the provider, then answers from it. */
function fakeContext(events) {
  const registry = { providers: [], listeners: [] }
  return {
    registry,
    skills: { registerProvider(create) { registry.providers.push(create({ signal: new AbortController().signal, invalidate() {} })); return () => {} } },
    on(event, listener) { assert.equal(event, 'agent/pre-step'); registry.listeners.push(listener); return () => {} },
    events,
  }
}

check('apply() publishes all 15 skills through one provider', async () => {
  const ctx = fakeContext()
  plugin.apply(ctx, plugin.Config({}))
  assert.equal(ctx.registry.providers.length, 1, 'exactly one provider is registered')
  const provider = ctx.registry.providers[0]
  assert.equal(provider.name, 'superpowers')
  const candidates = await provider.list({})
  assert.equal(candidates.length, ledger.skills.length, 'every packaged skill is offered')
  for (const candidate of candidates) {
    assert.equal(candidate.source, 'bundled')
    assert.equal(candidate.provider, 'superpowers')
    assert.equal(candidate.rank, 600, 'packaged skills use BUNDLED_SKILL_RANK')
    assert.deepEqual(candidate.invocation, { modelInvocable: true, userInvocable: true })
    assert.equal(candidate.resourceBase.kind, 'directory', 'relative resources resolve against the skill directory')
    assert.ok(existsSync(candidate.path), `${candidate.path} must exist`)
    assert.equal(resolve(candidate.resourceBase.path), dirname(candidate.path), 'the base directory is the skill directory')
    const definition = await provider.get(candidate, {})
    assert.equal(definition.name, candidate.name)
    assert.equal(definition.content, frontmatterOf(candidate.path).body, 'the body is delivered without frontmatter')
    assert.equal(definition.description, candidate.description)
  }
  assert.equal((await provider.get({ locator: 'no-such-skill' }, {})), undefined, 'an unknown locator loads nothing')
})

check('the reminder is delivered once per agent and survives a composed decision', async () => {
  const ctx = fakeContext()
  plugin.apply(ctx, plugin.Config({}))
  const [listener] = ctx.registry.listeners
  const seen = []
  const next = async () => ({ kind: 'enter', messages: [{ role: 'user', content: [{ type: 'text', text: 'prompt' }] }], startsRequestSeries: true })
  const agentA = {}
  const agentB = {}
  const wrap = async (agent) => listener({ agent, signal: new AbortController().signal }, async () => {
    const decision = await next()
    seen.push(decision)
    return decision
  })
  const first = await wrap(agentA)
  assert.equal(first.startsRequestSeries, true, 'fields other than messages survive the rewrite')
  const added = first.messages.filter(message => message.source?.kind === 'superpowers')
  assert.equal(added.length, 1, 'the first step carries the reminder')
  assert.equal(added[0].role, 'user')
  assert.equal(added[0].source.form, 'instructions')
  assert.match(String(added[0].content[0].text), /^<EXTREMELY_IMPORTANT>/)
  assert.match(String(added[0].content[0].text), /using-superpowers/)
  const second = await wrap(agentA)
  assert.equal(second.messages.filter(message => message.source?.kind === 'superpowers').length, 0, 'the reminder is not repeated')
  const other = await wrap(agentB)
  assert.equal(other.messages.filter(message => message.source?.kind === 'superpowers').length, 1, 'each agent gets its own reminder')
})

check('a rejected step stays rejected and carries no reminder', async () => {
  const ctx = fakeContext()
  plugin.apply(ctx, plugin.Config({}))
  const [listener] = ctx.registry.listeners
  const decision = await listener({ agent: {}, signal: new AbortController().signal }, async () => ({ kind: 'reject', reason: 'test' }))
  assert.equal(decision.kind, 'reject')
  assert.equal(decision.messages, undefined)
})

check('injectEntryReminder: false registers the skills and no listener', async () => {
  const ctx = fakeContext()
  plugin.apply(ctx, plugin.Config({ injectEntryReminder: false }))
  assert.equal(ctx.registry.providers.length, 1)
  assert.equal(ctx.registry.listeners.length, 0, 'the reminder can be turned off without losing the skills')
})

process.stdout.write(`\n${checks - failures.length}/${checks} checks passed\n`)
if (failures.length > 0) {
  process.stdout.write(`${failures.length} check(s) failed\n`)
  process.exit(1)
}
