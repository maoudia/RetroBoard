#!/usr/bin/env node
// Decides what the browser jobs of a pull request do (e2e.yml).
//   node scripts/ci/scope.mjs detect   writes `docs-only=true|false` to $GITHUB_OUTPUT (the changed files come from the
//                                      GitHub API for a pull request; the release branch counts when it only moves the
//                                      version and the changelog; any other event, or any failure, means false)
//   node scripts/ci/scope.mjs gate     exits 1 unless the shards passed, or were skipped on a positive docs-only answer
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// A documentation file that the site build or an e2e spec reads is code for this purpose.
const CONSUMED = new Set(['CHANGELOG.md', 'docs/self-hosting.md'])

/** True only for a non-empty list made of docs/**, openspec/** and root *.md files that no build or spec consumes. */
export const docsOnly = (files) =>
  Array.isArray(files) &&
  files.length > 0 &&
  files.every((f) => typeof f === 'string' && !CONSUMED.has(f) && /^((docs|openspec)\/.+|[^/]+\.md)$/.test(f))

const RELEASE_FILES = new Set(['.release-please-manifest.json', 'CHANGELOG.md', 'package.json'])
const VERSION_LINE = /^[+-] {2}"version": "\d+\.\d+\.\d+",?$/

/** True only when the release branch moves the version and the changelog and nothing else (package.json: the version line alone). */
export const releaseOnly = (files) =>
  Array.isArray(files) &&
  files.length > 0 &&
  files.every(({ filename, patch }) => {
    if (!RELEASE_FILES.has(filename)) return false
    if (filename !== 'package.json') return true
    const changed = String(patch ?? '')
      .split('\n')
      .filter((line) => /^[+-]/.test(line))
    return changed.length === 2 && changed.every((line) => VERSION_LINE.test(line))
  })

/** The required Playwright check: green when every shard passed, or when they were skipped because no code changed. */
export const gate = ({ docsOnly: docs, shards }) => shards === 'success' || (shards === 'skipped' && docs === 'true')

const changedFiles = (env) =>
  execFileSync('gh', ['api', `repos/${env.REPO}/pulls/${env.PR_NUMBER}/files`, '--paginate', '--jq', '.[].filename'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)

const releaseFiles = (env) =>
  JSON.parse(
    execFileSync(
      'gh',
      ['api', `repos/${env.REPO}/compare/main...${env.REF_NAME}`, '--jq', '[.files[] | {filename, patch}]'],
      {
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
      },
    ),
  )

export function detect(env, list = changedFiles, release = releaseFiles) {
  try {
    if (env.EVENT_NAME === 'pull_request') return docsOnly(list(env))
    if (env.EVENT_NAME === 'workflow_dispatch' && env.REF_NAME?.startsWith('release-please--'))
      return releaseOnly(release(env))
    return false
  } catch {
    return false
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'gate') {
    const ok = gate({ docsOnly: process.env.DOCS_ONLY, shards: process.env.SHARDS })
    console.log(ok ? `Playwright gate: ${process.env.SHARDS}` : `Playwright gate failed: shards ${process.env.SHARDS}`)
    process.exit(ok ? 0 : 1)
  }
  const out = `docs-only=${detect(process.env)}`
  console.log(out)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${out}\n`)
}
