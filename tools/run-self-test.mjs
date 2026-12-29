#!/usr/bin/env node
/**
 * Run `tools/self-test.mjs` with `@deepseek-ai/schemastery` borrowed from a profile.
 *
 * A raw checkout has no installed dependencies, so `index.js` cannot resolve
 * `@deepseek-ai/schemastery`; the bundle's own install provides it. This wrapper
 * looks for a profile copy (`$DSH_PROFILE_DIR`, else
 * `$DSH_HOME/profiles/$DSH_PROFILE`), registers a resolution hook that points
 * the bare specifier at it, and runs the self-test in this process. Without a
 * borrowable copy the self-test still runs and reports its load checks as
 * skipped.
 *
 * @module tools/run-self-test
 */

import { register } from 'node:module'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const candidates = [process.env.DSH_PROFILE_DIR]
if (process.env.DSH_HOME && process.env.DSH_PROFILE) candidates.push(join(process.env.DSH_HOME, 'profiles', process.env.DSH_PROFILE))
const borrowed = candidates
  .filter(directory => typeof directory === 'string' && directory.length > 0)
  .map(directory => join(directory, 'node_modules', '@deepseek-ai', 'schemastery'))
  .filter(directory => existsSync(join(directory, 'package.json')))
if (borrowed.length > 0) {
  // `initialize` is how a loader hook receives state: it runs in a loader thread,
  // which shares neither the environment nor globals with this module.
  register(new URL('./schemastery-shim.mjs', import.meta.url), {
    data: { roots: borrowed.map(directory => directory.replaceAll('\\', '/')) },
  })
}

await import('./self-test.mjs')
