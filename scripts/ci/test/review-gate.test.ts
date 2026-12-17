import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { REQUIRED_CHECKS, decide, judge, reviewBody, reviewable, snapshot } from '../review-gate.mjs'

type Check = { name: string; status: string; conclusion: string | null; url?: string }
const green = (): Check[] =>
  REQUIRED_CHECKS.map((name: string) => ({ name, status: 'completed', conclusion: 'success' }))
const verdict = (input: object) => decide(input) as { verdict: string; findings: string[]; pending: string[] }

describe('the review gate decision', () => {
  it('approves a clean pull request: every required check green, no alert, no scanner comment', () => {
    expect(verdict({ checks: green(), alerts: [], comments: [{ user: 'aoudiamoncef', body: 'thanks' }] })).toEqual({
      verdict: 'APPROVE',
      findings: [],
      pending: [],
    })
  })

  it('accepts a skipped or neutral check, other checks of the run do not matter', () => {
    const checks = green().map((c) =>
      c.name === 'Dependency review'
        ? { ...c, conclusion: 'skipped' }
        : c.name === 'OSV scanner'
          ? { ...c, conclusion: 'neutral' }
          : c,
    )
    expect(
      verdict({ checks: [...checks, { name: 'Playwright', status: 'completed', conclusion: 'failure' }] }).verdict,
    ).toBe('APPROVE')
  })

  it('requests changes with the failed check and its link', () => {
    const checks = green().map((c) =>
      c.name === 'Spec gate' ? { ...c, conclusion: 'failure', url: 'https://x/1' } : c,
    )
    expect(verdict({ checks })).toMatchObject({
      verdict: 'REQUEST_CHANGES',
      findings: ['Check "Spec gate" failure: https://x/1'],
    })
  })

  it('names a check that has no result', () => {
    const checks = green().map((c) => (c.name === 'CodeQL' ? { ...c, conclusion: null } : c))
    expect(verdict({ checks }).findings).toEqual(['Check "CodeQL" has no result'])
  })

  it('requests changes for an open code-scanning alert, with or without detail', () => {
    const r = verdict({
      checks: green(),
      alerts: [{ number: 7, rule: 'js/xss', html_url: 'https://x/a' }, { number: 8 }],
    })
    expect(r.verdict).toBe('REQUEST_CHANGES')
    expect(r.findings).toEqual(['Open code-scanning alert #7 (js/xss): https://x/a', 'Open code-scanning alert #8'])
  })

  it('requests changes for a comment of the code scanner only', () => {
    const comments = [
      { user: 'github-advanced-security[bot]', body: 'x', url: 'https://x/c' },
      { user: 'dependabot[bot]', body: 'y' },
      { user: 'github-advanced-security[bot]', body: 'z' },
    ]
    expect(verdict({ checks: green(), comments }).findings).toEqual([
      'Scanner comment by github-advanced-security[bot]: https://x/c',
      'Scanner comment by github-advanced-security[bot]',
    ])
  })

  it('waits while a required check has not finished or not started', () => {
    const checks = green()
      .filter((c) => c.name !== 'OSV scanner')
      .map((c) => (c.name === 'CodeQL' ? { ...c, status: 'in_progress', conclusion: null } : c))
    expect(verdict({ checks })).toEqual({ verdict: 'WAIT', findings: [], pending: ['CodeQL', 'OSV scanner'] })
    expect(verdict({}).pending).toEqual(REQUIRED_CHECKS)
  })

  it('does not wait once a finding is known, and the newest run of a check counts', () => {
    const early = verdict({ checks: [{ name: 'Spec gate', status: 'completed', conclusion: 'failure' }] })
    expect(early.verdict).toBe('REQUEST_CHANGES')
    expect(early.pending).toHaveLength(3)
    const rerun = [{ name: 'Spec gate', status: 'completed', conclusion: 'failure' }, ...green()]
    expect(verdict({ checks: rerun }).verdict).toBe('APPROVE')
    expect(
      verdict({ checks: [...green(), { name: 'Spec gate', status: 'completed', conclusion: 'failure' }] }).verdict,
    ).toBe('REQUEST_CHANGES')
  })
})

describe('the review text', () => {
  it('says what passed, and states that it is a machine check', () => {
    const body = reviewBody({ verdict: 'APPROVE', findings: [], pending: [] })
    expect(body).toContain('All machine checks passed.')
    expect(body).toContain('does not read the code')
  })

  it('lists the findings and the checks that never reported', () => {
    const body = reviewBody({
      verdict: 'REQUEST_CHANGES',
      findings: ['Check "Spec gate" failure'],
      pending: ['CodeQL'],
    })
    expect(body).toContain('Changes requested:')
    expect(body).toContain('- Check "Spec gate" failure\n- Check "CodeQL" did not report in time')
  })
})

describe('who the bot may review', () => {
  it('refuses its own pull requests and forks, accepts the others', () => {
    expect(reviewable({ author: 'github-actions[bot]', headRepo: 'a/b', repo: 'a/b' }).ok).toBe(false)
    expect(reviewable({ author: 'x', headRepo: 'fork/b', repo: 'a/b' })).toMatchObject({
      ok: false,
      reason: expect.stringContaining('fork'),
    })
    expect(reviewable({ author: 'dependabot[bot]', headRepo: 'a/b', repo: 'a/b' })).toEqual({ ok: true })
    expect(reviewable({ author: 'aoudiamoncef', headRepo: 'a/b', repo: 'a/b' })).toEqual({ ok: true })
  })
})

describe('waiting for a verdict', () => {
  const ids = { repo: 'a/b', pr: '3', sha: 'abc' }

  it('polls until the checks finish, then approves', async () => {
    const snaps = [{ checks: [] }, { checks: green().slice(0, 2) }, { checks: green() }]
    const waits: number[] = []
    const result = await judge(ids, {
      read: () => snaps.shift(),
      wait: async (ms: number) => {
        waits.push(ms)
      },
      attempts: 5,
      pause: 10,
    })
    expect(result.verdict).toBe('APPROVE')
    expect(waits).toEqual([10, 10])
  })

  it('stops looking at the first finding', async () => {
    let reads = 0
    const result = await judge(ids, {
      read: () => {
        reads++
        return { checks: green(), alerts: [{ number: 1 }] }
      },
      wait: async () => {},
      attempts: 5,
      pause: 1,
    })
    expect(result.verdict).toBe('REQUEST_CHANGES')
    expect(reads).toBe(1)
  })

  it('requests changes when a check never reports in time', async () => {
    let reads = 0
    const result = await judge(ids, {
      read: () => {
        reads++
        return { checks: green().slice(1) }
      },
      wait: async () => {},
      attempts: 3,
      pause: 1,
    })
    expect(reads).toBe(3)
    expect(result.verdict).toBe('REQUEST_CHANGES')
    expect(result.body).toContain('Check "Spec gate" did not report in time')
  })

  it('uses the real clock by default', async () => {
    const result = await judge(ids, { read: () => ({ checks: green() }) })
    expect(result.verdict).toBe('APPROVE')
  })
})

describe('reading the pull request', () => {
  it('asks GitHub for the check runs, the alerts of the merged ref and every kind of comment', () => {
    const calls: string[][] = []
    const run = (args: string[]) => {
      calls.push(args)
      const path = args[1]
      if (path.includes('check-runs'))
        return '[{"name":"Spec gate","status":"completed","conclusion":"success","url":"u"}]\n[{"name":"CodeQL","status":"completed","conclusion":"success"}]\n'
      if (path.includes('code-scanning')) return '[{"number":4,"rule":"js/x","html_url":"h"}]'
      if (path.includes('issues/3')) return '[{"user":"a","body":"b","url":"u1"}]\n'
      if (path.includes('pulls/3/comments')) return '[{"user":"github-advanced-security[bot]","body":"b","url":"u2"}]\n'
      return '\n'
    }
    const snap = snapshot({ repo: 'a/b', pr: '3', sha: 'abc' }, run)
    expect(snap.checks.map((c: { name: string }) => c.name)).toEqual(['Spec gate', 'CodeQL'])
    expect(snap.alerts).toEqual([{ number: 4, rule: 'js/x', html_url: 'h' }])
    expect(snap.comments.map((c: { url: string }) => c.url)).toEqual(['u1', 'u2'])
    expect(calls.map((c) => c[1])).toEqual([
      'repos/a/b/commits/abc/check-runs?per_page=100',
      'repos/a/b/code-scanning/alerts?ref=refs/pull/3/merge&state=open&per_page=100',
      'repos/a/b/issues/3/comments?per_page=100',
      'repos/a/b/pulls/3/comments?per_page=100',
      'repos/a/b/pulls/3/reviews?per_page=100',
    ])
  })

  it('treats an empty alert answer as no alert', () => {
    expect(snapshot({ repo: 'a/b', pr: '3', sha: 'abc' }, () => '').alerts).toEqual([])
  })
})
