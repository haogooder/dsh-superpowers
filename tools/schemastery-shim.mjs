#!/usr/bin/env node
/**
 * Resolve `@deepseek-ai/schemastery` from the directories a self-test run borrowed.
 *
 * This file only matters for running `tools/self-test.mjs` from a raw checkout:
 * the package declares `@deepseek-ai/schemastery` and pnpm installs it into the
 * profile that installs the bundle, so a checkout without node_modules cannot
 * load `index.js` at all. `tools/run-self-test.mjs` registers this module and
 * passes the candidate package directories to `initialize`; nothing is read from
 * the environment, which a loader thread does not share with its registrant.
 *
 * A normal Host load never reaches this file.
 *
 * @module tools/schemastery-shim
 */

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const SPECIFIER = '@deepseek-ai/schemastery'

/** Candidate package directories, handed over by the registrant. */
let roots = []

/**
 * Receive the borrowed package directories.
 * @param {{roots?: string[]}} [data] - the registration data.
 * @returns {void}
 */
export function initialize(data) {
  roots = Array.isArray(data?.roots) ? data.roots : []
}

/** The ESM entry of the first borrowed copy that exists. */
function entryURL() {
  for (const directory of roots) {
    const manifestFile = join(directory, 'package.json')
    if (!existsSync(manifestFile)) continue
    let manifest
    try {
      manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
    } catch {
      continue
    }
    const exported = manifest.exports?.['.']
    const entry = typeof exported === 'string' ? exported
      : typeof exported?.import === 'string' ? exported.import
        : typeof manifest.module === 'string' ? manifest.module
          : typeof manifest.main === 'string' ? manifest.main : undefined
    if (entry === undefined) continue
    const file = join(directory, entry)
    if (existsSync(file)) return pathToFileURL(file).href
  }
  return undefined
}

/** Point the bare specifier at the borrowed copy, and leave every other import alone. */
export function resolve(specifier, context, nextResolve) {
  if (specifier !== SPECIFIER) return nextResolve(specifier, context)
  const url = entryURL()
  if (url === undefined) return nextResolve(specifier, context)
  return { url, shortCircuit: true, format: 'module' }
}
