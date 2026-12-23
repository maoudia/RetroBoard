#!/usr/bin/env node
// Enables auto-merge (squash) on the open Dependabot pull requests that bring only patch and minor updates.
// Reads REPO from the environment; GH_TOKEN is used by `gh`. Nothing of a pull request is checked out or run: the
// decision reads the pull request and its commits through the API.
import { spawnSync } from 'node:child_process'

const BOT = 'dependabot[bot]'
const SAFE = new Set(['version-update:semver-patch', 'version-update:semver-minor'])

/**
 * Whether Dependabot's own commits of a pull request bring patch and minor updates only. Pure.
 * commits: [{ login, message }] (the author login and the message of each commit)
 * Every commit is by Dependabot (a human push to its branch is a human's pull request) and every `update-type:` line of
 * the `updated-dependencies` block it writes is a patch or a minor; at least one such line must exist.
 */
export function safeToMerge(commits) {
  if (commits.length === 0 || commits.some((c) => c.login !== BOT)) return false
  const types = commits.flatMap((c) => [...c.message.matchAll(/^\s*update-type:\s*(\S+)\s*$/gm)].map((m) => m[1]))
  return types.length > 0 && types.every((t) => SAFE.has(t))
}

function gh(args) {
  const r = spawnSync('gh', args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`gh ${args.join(' ')}: ${r.stderr}`)
  return r.stdout
}

function main(repo) {
  const open = JSON.parse(
    gh([
      'pr',
      'list',
      '--repo',
      repo,
      '--author',
      'app/dependabot',
      '--state',
      'open',
      '--limit',
      '100',
      '--json',
      'number,isDraft,autoMergeRequest,headRepositoryOwner,baseRefName',
    ]),
  )
  const owner = repo.split('/')[0]
  for (const pr of open) {
    if (pr.isDraft || pr.autoMergeRequest || pr.headRepositoryOwner?.login !== owner || pr.baseRefName !== 'main')
      continue
    const commits = gh([
      'api',
      `repos/${repo}/pulls/${pr.number}/commits`,
      '--paginate',
      '--jq',
      '.[] | {login: .author.login, message: .commit.message}',
    ])
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
    if (!safeToMerge(commits)) {
      console.log(`#${pr.number}: not a patch or minor update by Dependabot alone, left to a human`)
      continue
    }
    gh(['pr', 'merge', String(pr.number), '--repo', repo, '--auto', '--squash'])
    console.log(`#${pr.number}: auto-merge enabled`)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.env.REPO)
