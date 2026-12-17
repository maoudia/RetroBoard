#!/usr/bin/env node
// The independent review of a pull request (openspec scorecard-hardening, design decision 1): the Actions bot approves a
// pull request only when the machine checks that stand for a review are green, and requests changes otherwise.
// It reads what the pull request reports: the required check runs, the open code-scanning alerts of the merged ref and
// the comments of the code scanner. It is a machine check, not a human one (docs/runbooks/repo-settings.md says so).
// Reads REPO, PR, SHA and AUTHOR from the environment; GH_TOKEN is used by `gh`.
import { spawnSync } from 'node:child_process'

/** Check runs that stand for the review: the gate waits for each and approves only if each succeeded. */
export const REQUIRED_CHECKS = ['Spec gate', 'CodeQL', 'Dependency review', 'OSV scanner']

/** Authors whose comments on a pull request are scanner findings. */
export const SCANNER_LOGINS = ['github-advanced-security[bot]']

/** Conclusions that do not hold a pull request back. */
const PASSING = new Set(['success', 'skipped', 'neutral'])

/**
 * Judges one snapshot of a pull request. Pure.
 * checks: [{ name, status, conclusion, url? }] (the check runs of the head commit)
 * alerts: [{ number, rule?, html_url? }] (open code-scanning alerts of refs/pull/<n>/merge)
 * comments: [{ user, body, url? }] (comments of the pull request, any kind)
 * Returns { verdict: 'APPROVE' | 'REQUEST_CHANGES' | 'WAIT', findings: string[], pending: string[] }.
 */
export function decide({ checks = [], alerts = [], comments = [] } = {}) {
  const findings = []
  const pending = []
  for (const name of REQUIRED_CHECKS) {
    // A check can run twice (re-run): the newest result counts.
    const runs = checks.filter((c) => c.name === name)
    const run = runs[runs.length - 1]
    if (!run || run.status !== 'completed') pending.push(name)
    else if (!PASSING.has(run.conclusion))
      findings.push(`Check "${name}" ${run.conclusion ?? 'has no result'}${run.url ? `: ${run.url}` : ''}`)
  }
  for (const a of alerts)
    findings.push(
      `Open code-scanning alert #${a.number}${a.rule ? ` (${a.rule})` : ''}${a.html_url ? `: ${a.html_url}` : ''}`,
    )
  for (const c of comments) {
    if (SCANNER_LOGINS.includes(c.user)) findings.push(`Scanner comment by ${c.user}${c.url ? `: ${c.url}` : ''}`)
  }
  // A finding is final: do not wait for the other checks to say more.
  if (findings.length > 0) return { verdict: 'REQUEST_CHANGES', findings, pending }
  if (pending.length > 0) return { verdict: 'WAIT', findings, pending }
  return { verdict: 'APPROVE', findings, pending }
}

/** The text of the review. Pure. */
export function reviewBody({ verdict, findings, pending }) {
  const footer =
    'Automated review of the repository (scripts/ci/review-gate.mjs): it checks the spec gate, CodeQL, the dependency and OSV scans, open code-scanning alerts and scanner comments. It does not read the code: the tests, the mutation run and the maintainer cover that.'
  if (verdict === 'APPROVE') return `All machine checks passed.\n\n${footer}`
  const list = [...findings, ...pending.map((n) => `Check "${n}" did not report in time`)]
  return `Changes requested:\n\n${list.map((f) => `- ${f}`).join('\n')}\n\n${footer}`
}

/** Whether the bot may review this pull request at all: it cannot approve its own, nor review a fork. Pure. */
export function reviewable({ author, headRepo, repo }) {
  if (author === 'github-actions[bot]')
    return { ok: false, reason: 'the pull request is the bot own: an approval from its own account does not count' }
  if (headRepo !== repo) return { ok: false, reason: 'the pull request comes from a fork' }
  return { ok: true }
}

function gh(args, input) {
  const r = spawnSync('gh', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`gh ${args.join(' ')}: ${r.stderr}`)
  return r.stdout
}

const jsonPages = (out) =>
  out
    .split('\n')
    .filter(Boolean)
    .flatMap((l) => JSON.parse(l))

/** Reads the snapshot of the pull request from GitHub. */
export function snapshot({ repo, pr, sha }, run = gh) {
  const checks = jsonPages(
    run([
      'api',
      `repos/${repo}/commits/${sha}/check-runs?per_page=100`,
      '--paginate',
      '--jq',
      '[.check_runs[] | {name, status, conclusion, url: .html_url}]',
    ]),
  )
  const alerts = JSON.parse(
    run([
      'api',
      `repos/${repo}/code-scanning/alerts?ref=refs/pull/${pr}/merge&state=open&per_page=100`,
      '--jq',
      '[.[] | {number, rule: .rule.id, html_url}]',
    ]) || '[]',
  )
  const comment = (path) =>
    jsonPages(
      run([
        'api',
        `repos/${repo}/${path}?per_page=100`,
        '--paginate',
        '--jq',
        '[.[] | {user: .user.login, body, url: .html_url}]',
      ]),
    )
  return {
    checks,
    alerts,
    comments: [
      ...comment(`issues/${pr}/comments`),
      ...comment(`pulls/${pr}/comments`),
      ...comment(`pulls/${pr}/reviews`),
    ],
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits for a verdict (25 minutes at most), then returns it with the review text. */
export async function judge({ repo, pr, sha }, { read = snapshot, wait = sleep, attempts = 50, pause = 30_000 } = {}) {
  let result = { verdict: 'WAIT', findings: [], pending: REQUIRED_CHECKS }
  for (let i = 0; i < attempts; i++) {
    result = decide(read({ repo, pr, sha }))
    if (result.verdict !== 'WAIT') break
    await wait(pause)
  }
  // Still waiting after the last look: the missing checks count against the pull request.
  const verdict = result.verdict === 'WAIT' ? 'REQUEST_CHANGES' : result.verdict
  return { ...result, verdict, body: reviewBody({ ...result, verdict }) }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { REPO: repo, PR: pr, SHA: sha, AUTHOR: author, HEAD_REPO: headRepo } = process.env
  const can = reviewable({ author, headRepo, repo })
  if (!can.ok) {
    console.log(`No review: ${can.reason}`)
    process.exit(0)
  }
  const result = await judge({ repo, pr, sha })
  console.log(result.body)
  gh([
    'api',
    '-X',
    'POST',
    `repos/${repo}/pulls/${pr}/reviews`,
    '-f',
    `event=${result.verdict}`,
    '-f',
    `commit_id=${sha}`,
    '-f',
    `body=${result.body}`,
  ])
  console.log(`Review submitted: ${result.verdict}`)
}
