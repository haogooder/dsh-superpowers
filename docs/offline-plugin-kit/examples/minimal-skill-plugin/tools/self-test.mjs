#!/usr/bin/env node
/**
 * Offline self-test for the dsh-hello template: it mirrors, as plain checks,
 * what the Host and the skill registry enforce, so a broken package fails
 * here instead of installing cleanly and doing nothing. Needs nothing but
 * Node >= 20 — the plugin itself has no dependencies, so the load checks
 * always run (kit doc 07).
 *
 *   node tools/self-test.mjs
 *
 * @module tools/self-test
 */

import assert from 'node:assert/strict'
import { statSync, existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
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

/** Every file under dir as POSIX paths, sorted. */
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

/** The frontmatter fields the registry requires, parsed as it parses them. */
function frontmatterOf(file) {
  const text = readFileSync(file, 'utf8')
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (match === null) throw new Error(`${file} has no leading --- frontmatter block`)
  const fields = new Map()
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(line)
    if (pair === null) continue
    let value = pair[2].trim()
    const quoted = /^"(.*)"$/u.exec(value) ?? /^'(.*)'$/u.exec(value)
    if (quoted !== null) value = quoted[1].replace(/\\"/g, '"')
    fields.set(pair[1], value)
  }
  return { body: text.slice(match[0].length).trim(), name: fields.get('name'), description: fields.get('description') }
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const skillsRoot = join(ROOT, 'skills')

check('manifest declares the bundle and its patch file', () => {
  assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml', 'dsh.bundle.patch must name ./cordis.patch.yml')
  assert.equal(manifest.dsh?.manifestVersion, 1)
  assert.equal(manifest.type, 'module', 'the package is ESM')
  assert.equal(manifest.main, 'index.js')
  assert.equal(manifest.exports['.'], './index.js')
  assert.equal(manifest.exports['./icon'], './icon.svg', 'the Plugin Manager reads ./icon')
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json', 'the Plugin Manager reads ./locale/*.json')
  assert.match(manifest.engines?.dsh ?? '', /^>=0\.3\.0$/, 'engines.dsh must accept 0.3.0 and later')
  assert.match(manifest.engines?.node ?? '', /^>=20$/, 'engines.node must require Node 20 or later')
})

check('files[] covers the patch, locales, icon, skills, and runtime entry', () => {
  const files = manifest.files ?? []
  for (const needed of ['index.js', 'cordis.patch.yml', 'icon.svg', 'locale/*.json', 'skills']) {
    assert.ok(files.includes(needed), `files[] must include ${needed}`)
  }
  for (const file of ['index.js', 'cordis.patch.yml', 'icon.svg']) {
    assert.ok(existsSync(join(ROOT, file)), `${file} is listed in files[] but missing`)
  }
})

check('no dependencies: the entry imports only Node builtins', () => {
  const source = readFileSync(join(ROOT, 'index.js'), 'utf8')
  const imported = [...source.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map(match => match[1])
  const bare = imported.filter(specifier => !specifier.startsWith('node:'))
  assert.deepEqual(bare, [], `index.js must not import packages; found ${JSON.stringify(bare)}`)
  assert.deepEqual(manifest.dependencies ?? {}, {}, 'a dependency-free template declares no dependencies')
})

check('cordis.patch.yml inserts one row with a namespaced id and this package name', () => {
  const text = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  const row = /^- insert:\n((?:[ \t]+.*\n?)+)/m.exec(text)
  assert.ok(row !== null, 'cordis.patch.yml must start with a top-level `- insert:` entry')
  const id = /^\s+-\s+id:\s*(\S+)\s*$/m.exec(row[1])
  const name = /^\s+name:\s*'?([^'\s]+)'?\s*$/m.exec(row[1])
  assert.ok(id !== null, 'the insert row needs an id')
  assert.ok(name !== null, 'the insert row needs a name')
  assert.equal(name[1], manifest.name, 'the insert row must name this package so the loader resolves it')
  assert.match(id[1], /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'the row id must be a stable kebab-case id')
})

check('every shipped skill sits at the depth-1 layout with valid frontmatter', () => {
  const directories = readdirSync(skillsRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
  assert.ok(directories.length > 0, 'skills/ must hold at least one skill directory')
  const names = new Set()
  for (const directory of directories) {
    const file = join(skillsRoot, directory, 'SKILL.md')
    assert.ok(existsSync(file), `skills/${directory}/SKILL.md is missing`)
    const files = listFiles(join(skillsRoot, directory))
    assert.deepEqual(files.filter(name => name.endsWith('SKILL.md')), ['SKILL.md'], `skills/${directory}: the registry discovers only the top-level SKILL.md`)
    const fields = frontmatterOf(file)
    assert.ok(fields.name !== undefined && SKILL_NAME.test(fields.name), `${directory}: frontmatter name ${JSON.stringify(fields.name)} is not a kebab-case skill name`)
    assert.equal(fields.name, directory, `${directory}: the frontmatter name must match its directory`)
    assert.ok((fields.description ?? '').length > 0, `${directory}: frontmatter needs a non-empty description`)
    assert.ok(fields.body.length > 0, `${directory}: the skill has no instruction body`)
    assert.ok(!names.has(fields.name), `${directory}: duplicate skill name ${fields.name}`)
    names.add(fields.name)
  }
})

check('locale files carry the metadata the Plugin Manager reads', () => {
  for (const language of ['en', 'zh']) {
    const file = join(ROOT, 'locale', `${language}.json`)
    assert.ok(existsSync(file), `locale/${language}.json is missing`)
    const locale = JSON.parse(readFileSync(file, 'utf8'))
    assert.ok(typeof locale.meta?.title === 'string' && locale.meta.title.length > 0, `locale/${language}.json needs meta.title`)
    assert.ok(typeof locale.meta?.description === 'string' && locale.meta.description.length > 0, `locale/${language}.json needs meta.description`)
    const ticks = (locale.meta.description.match(/`/g) ?? []).length
    assert.equal(ticks % 2, 0, `locale/${language}.json meta.description has an unbalanced backtick`)
  }
})

check('icon.svg is a valid standalone icon within the size limit', () => {
  const file = join(ROOT, 'icon.svg')
  assert.ok(statSync(file).size <= 256 * 1024, 'icon.svg exceeds 256 KiB')
  const svg = readFileSync(file, 'utf8').trim()
  assert.ok(svg.startsWith('<svg'), 'icon.svg must be an SVG document')
  assert.ok(svg.endsWith('</svg>'), 'icon.svg must be well formed')
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'), 'icon.svg needs the SVG namespace to render standalone')
  assert.ok(svg.includes('viewBox='), 'icon.svg needs a viewBox to scale')
})

const plugin = await import(new URL('../index.js', import.meta.url))

check('index.js exports the documented plugin form', () => {
  assert.equal(typeof plugin.apply, 'function', 'the plugin exports apply()')
  assert.equal(plugin.name, manifest.name)
  assert.deepEqual(plugin.inject, ['skills'], 'the plugin requires the skills service')
  assert.equal(plugin.Config, undefined, 'this template exports no Config (kit doc 05 shows how to add one)')
  assert.equal(plugin.default, undefined, 'apply() and a default service class must not be mixed')
})

/** A stand-in for the Host context: records the provider, then answers from it. */
function fakeContext() {
  const registry = { providers: [] }
  return {
    registry,
    skills: { registerProvider(create) { registry.providers.push(create({ signal: new AbortController().signal, invalidate() {} })); return () => {} } },
    on() { throw new Error('this template registers no event listeners') },
  }
}

check('apply() publishes every packaged skill through one provider', async () => {
  const ctx = fakeContext()
  plugin.apply(ctx, undefined)
  assert.equal(ctx.registry.providers.length, 1, 'exactly one provider is registered')
  const provider = ctx.registry.providers[0]
  assert.equal(provider.name, plugin.PROVIDER)
  const candidates = await provider.list({})
  const directories = readdirSync(skillsRoot, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
  assert.equal(candidates.length, directories.length, 'every packaged skill is offered')
  for (const candidate of candidates) {
    assert.equal(candidate.source, 'bundled')
    assert.equal(candidate.provider, plugin.PROVIDER)
    assert.equal(candidate.rank, 600, 'packaged skills use BUNDLED_SKILL_RANK')
    assert.deepEqual(candidate.invocation, { modelInvocable: true, userInvocable: true })
    assert.equal(candidate.resourceBase.kind, 'directory', 'relative resources resolve against the skill directory')
    assert.ok(existsSync(candidate.path), `${candidate.path} must exist`)
    const definition = await provider.get(candidate, {})
    assert.equal(definition.name, candidate.name)
    assert.equal(definition.content, frontmatterOf(candidate.path).body, 'the body is delivered without frontmatter')
  }
  assert.equal((await provider.get({ locator: 'no-such-skill' }, {})), undefined, 'an unknown locator loads nothing')
})

process.stdout.write(`\n${checks - failures.length}/${checks} checks passed\n`)
if (failures.length > 0) {
  process.stdout.write(`${failures.length} check(s) failed\n`)
  process.exit(1)
}
