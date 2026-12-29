#!/usr/bin/env node
/**
 * Re-vendor the upstream Superpowers skills this package ships.
 *
 * Upstream (obra/superpowers) moves independently of DSH. This script is the
 * only place that knows how to translate a new upstream release into the
 * package layout, so a version bump is one command plus a review:
 *
 *   node tools/sync-upstream.mjs            # sync from a local checkout
 *   node tools/sync-upstream.mjs --tag v7.2.0
 *   node tools/sync-upstream.mjs --zip ../superpowers-7.2.0.zip
 *
 * The package itself never downloads anything at runtime: whatever this script
 * writes into `skills/` and `UPSTREAM.json` is what users install.
 *
 * @module tools/sync-upstream
 */

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILLS_DIR = join(ROOT, 'skills')
const LICENSE_FILE = join(ROOT, 'LICENSE.superpowers')
const LEDGER_FILE = join(ROOT, 'UPSTREAM.json')
const REPOSITORY = 'obra/superpowers'
const DEFAULT_URL = `https://github.com/${REPOSITORY}.git`

/** Kebab-case names the DSH skill registry accepts; anything else would be invisible there. */
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function fail(message) {
  process.stderr.write(`sync-upstream: ${message}\n`)
  process.exit(1)
}

function parseArgs(argv) {
  const options = { source: undefined, tag: undefined, zip: undefined, check: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--tag') {
      options.tag = requireValue(argv, ++index, '--tag')
    } else if (arg === '--zip') {
      options.zip = resolve(requireValue(argv, ++index, '--zip'))
    } else if (arg === '--check') {
      options.check = true
    } else if (arg.startsWith('-')) {
      fail(`unknown option ${arg}`)
    } else {
      options.source = resolve(arg)
    }
  }
  return options
}

function requireValue(argv, index, flag) {
  const value = argv[index]
  if (value === undefined || value.startsWith('-')) fail(`${flag} needs a value`)
  return value
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/** Check out the requested upstream revision into a throwaway directory. */
function materialize(options) {
  if (options.zip !== undefined) {
    if (!existsSync(options.zip)) fail(`no such archive: ${options.zip}`)
    const dir = mkdtempSync(join(tmpdir(), 'superpowers-zip-'))
    try {
      execFileSync('powershell', ['-NoProfile', '-Command',
        `Expand-Archive -LiteralPath '${options.zip.replaceAll("'", "''")}' -DestinationPath '${dir.replaceAll("'", "''")}' -Force`], { stdio: 'inherit' })
    } catch {
      try {
        execFileSync('unzip', ['-q', options.zip, '-d', dir], { stdio: 'inherit' })
      } catch {
        fail('cannot expand the archive: install PowerShell or unzip, or pass a checkout path instead')
      }
    }
    return findCheckoutRoot(dir)
  }
  // A local directory is used as it is: maintainers review their own checkout, and
  // cloning it would only work when it is itself a git repository.
  if (options.source !== undefined && existsSync(options.source) && statSync(options.source).isDirectory()) {
    return findCheckoutRoot(options.source)
  }
  const dir = mkdtempSync(join(tmpdir(), 'superpowers-git-'))
  const revision = options.tag ?? options.source ?? 'main'
  // A bare shallow fetch keeps a tag bump cheap for maintainers and avoids
  // cloning upstream history into the release machine.
  git(['clone', '--depth', '1', options.source ?? DEFAULT_URL, dir], process.cwd())
  if (options.tag !== undefined) {
    try {
      git(['fetch', '--depth', '1', 'origin', `refs/tags/${options.tag}`], dir)
      git(['checkout', '--detach', 'FETCH_HEAD'], dir)
    } catch {
      fail(`cannot check out tag ${options.tag} from ${options.source ?? DEFAULT_URL}`)
    }
  }
  return dir
}

function findCheckoutRoot(dir) {
  if (existsSync(join(dir, 'skills'))) return dir
  const entries = readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory())
  if (entries.length === 1) {
    const nested = join(dir, entries[0].name)
    if (existsSync(join(nested, 'skills'))) return nested
  }
  return fail(`no upstream checkout (skills/ directory) found under ${dir}`)
}

/** Every file under dir as POSIX paths, sorted, for a stable digest. */
function listFiles(root) {
  const found = []
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile()) found.push(relative(root, full).split(sep).join('/'))
    }
  }
  walk(root)
  return found.sort()
}

/** Read the two frontmatter fields DSH's skill registry requires. */
function readFrontmatter(file) {
  const text = readFileSync(file, 'utf8')
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (match === null) return undefined
  const read = (key) => {
    const line = new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(match[1])
    if (line === null) return undefined
    let value = line[1].trim()
    const quoted = /^"(.*)"$/.exec(value) ?? /^'(.*)'$/.exec(value)
    if (quoted !== null) value = quoted[1].replace(/\\"/g, '"')
    return value.length === 0 ? undefined : value
  }
  return { name: read('name'), description: read('description') }
}

/**
 * Validate the upstream tree against what DSH can expose.
 *
 * A skill whose name the registry rejects, or whose frontmatter DSH would
 * refuse, would be silently missing for users, so syncing fails instead of
 * publishing a package with an invisible skill.
 */
function inspectSource(sourceDir) {
  const skillsRoot = join(sourceDir, 'skills')
  const skills = []
  for (const entry of readdirSync(skillsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = join(skillsRoot, entry.name)
    const skillFile = join(dir, 'SKILL.md')
    if (!existsSync(skillFile)) fail(`upstream skill directory ${entry.name} has no SKILL.md`)
    const frontmatter = readFrontmatter(skillFile)
    if (frontmatter?.name === undefined || frontmatter.description === undefined) {
      fail(`upstream skill ${entry.name} has no name/description frontmatter`)
    }
    if (!SKILL_NAME.test(frontmatter.name)) fail(`upstream skill name "${frontmatter.name}" is not a DSH skill name`)
    if (frontmatter.name !== entry.name) {
      process.stderr.write(`sync-upstream: warning: ${entry.name}/SKILL.md declares name "${frontmatter.name}"\n`)
    }
    const files = listFiles(dir)
    skills.push({ name: frontmatter.name, directory: entry.name, description: frontmatter.description, files, bytes: files.reduce((sum, file) => sum + statSync(join(dir, file)).size, 0) })
  }
  if (skills.length === 0) fail('upstream ships no skills')
  const license = join(sourceDir, 'LICENSE')
  if (!existsSync(license)) fail('upstream has no LICENSE file; refusing to vendor without it')
  return { skills: skills.sort((a, b) => a.name.localeCompare(b.name)), license }
}

function digestOf(directory, files) {
  const hash = createHash('sha256')
  for (const file of files) {
    const content = readFileSync(join(directory, file))
    hash.update(`${file}\0${content.length}\0`)
    hash.update(content)
  }
  return hash.digest('hex')
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  const checkout = materialize(options)
  const { skills, license } = inspectSource(checkout)
  const upstreamPackage = JSON.parse(readFileSync(join(checkout, 'package.json'), 'utf8'))
  const version = String(upstreamPackage.version ?? '0.0.0')
  // A commit is only recorded when the source can prove one: an archive is
  // pinned by its version tag, and writing "unknown" or a guess would make the
  // ledger look like it names a revision it never saw.
  let commit = null
  let branch = options.tag ?? null
  try {
    commit = git(['rev-parse', 'HEAD'], checkout)
  } catch {
    process.stderr.write('sync-upstream: note: the source is not a git checkout; the ledger records the version only\n')
  }

  const ledger = {
    repository: REPOSITORY,
    version,
    tag: options.tag ?? null,
    ...commit === null ? {} : { commit },
    branch,
    syncedAt: new Date().toISOString(),
    license: 'MIT',
    skills: skills.map(skill => ({
      name: skill.name,
      directory: skill.directory,
      description: skill.description,
      files: skill.files,
      bytes: skill.bytes,
      sha256: digestOf(join(checkout, 'skills', skill.directory), skill.files),
    })),
  }

  if (options.check) {
    // Drift has two directions and both matter: the shipped copy can fall behind
    // upstream, and a shipped skill can be edited by hand after a sync. Comparing
    // the ledger with upstream only proves the first, so the shipped files are
    // digested again here rather than trusted.
    const problems = []
    if (!existsSync(LEDGER_FILE)) problems.push('UPSTREAM.json is missing')
    else {
      const current = JSON.parse(readFileSync(LEDGER_FILE, 'utf8'))
      for (const skill of ledger.skills) {
        const shipped = current.skills?.find(candidate => candidate.name === skill.name)
        const directory = join(SKILLS_DIR, skill.directory)
        if (shipped === undefined) problems.push(`skill ${skill.name} is not shipped`)
        else if (!existsSync(directory)) problems.push(`skill ${skill.name} is missing from skills/`)
        else {
          const files = listFiles(directory)
          if (files.join('\0') !== skill.files.join('\0')) problems.push(`skill ${skill.name} ships a different file list from upstream`)
          else if (digestOf(directory, files) !== skill.sha256) problems.push(`skill ${skill.name} differs from upstream`)
        }
      }
      for (const shipped of current.skills ?? []) {
        if (!ledger.skills.some(skill => skill.name === shipped.name)) problems.push(`skill ${shipped.name} no longer exists upstream`)
      }
    }
    if (problems.length > 0) {
      for (const problem of problems) process.stderr.write(`sync-upstream: ${problem}\n`)
      process.exit(1)
    }
    process.stdout.write(`up to date with ${REPOSITORY}@${version}\n`)
    return
  }

  rmSync(SKILLS_DIR, { recursive: true, force: true })
  mkdirSync(SKILLS_DIR, { recursive: true })
  for (const skill of skills) {
    cpSync(join(checkout, 'skills', skill.directory), join(SKILLS_DIR, skill.directory), { recursive: true })
  }
  cpSync(license, LICENSE_FILE)
  writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 2)}\n`)

  const manifestPath = join(ROOT, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  // The plugin's own version is the maintainer's decision: it says what changed
  // for users ("a new upstream release"), and a sync that overwrote it would
  // ship an untagged change under an already published version.
  const previous = manifest.dsh?.upstream?.version
  if (previous !== undefined && previous !== version) {
    process.stderr.write(`sync-upstream: upstream moved ${previous} -> ${version}; bump "version" in package.json before publishing\n`)
  }
  manifest.dsh = {
    ...manifest.dsh,
    upstream: {
      repository: REPOSITORY,
      version,
      ...commit === null ? {} : { commit },
      license: 'MIT',
      syncedAt: ledger.syncedAt,
    },
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

  const total = ledger.skills.reduce((sum, skill) => sum + skill.bytes, 0)
  const revision = commit === null ? version : `${version} (${commit.slice(0, 12)})`
  process.stdout.write(`vendored ${ledger.skills.length} skills (${total} bytes) from ${REPOSITORY}@${revision}\n`)
}

main()
