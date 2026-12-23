import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
// @ts-expect-error plain ESM script without types
import { agentEnv, buildArgs, pickIssue, protectedChanges, pushedIssues, verifyEnv } from '../local-runner.mjs'

const budget = parse(readFileSync(join(import.meta.dirname, '../../../factory/budget.yaml'), 'utf8'))
const issue = (number: number, login: string, ...labels: string[]) => ({
  number,
  author: { login },
  labels: labels.map((name) => ({ name })),
})

describe('factory local runner', () => {
  it('picks the oldest labelled issue of the owner and ignores everyone else', () => {
    const issues = [
      issue(3, 'owner', 'agent:claude'),
      issue(1, 'stranger', 'agent:claude'),
      issue(2, 'owner', 'bug'),
      issue(4, 'owner', 'agent:opus'),
    ]
    expect(pickIssue(issues, 'owner')?.number).toBe(3)
    expect(pickIssue(issues, 'owner', [3])?.number).toBe(4)
    expect(pickIssue(issues, 'nobody')).toBeUndefined()
    // branches already pushed are skipped, the next issue is taken
    const pushed = pushedIssues('abc\trefs/heads/agent/issue-3\ndef\trefs/heads/agent/issue-40\n')
    expect(pushed).toEqual([3, 40])
    expect(pickIssue(issues, 'owner', pushed)?.number).toBe(4)
    expect(pickIssue(issues, 'owner', [3, 4])).toBeUndefined()
  })

  it('builds the claude arguments from the budget, opus only with its label, never bypassing permissions', () => {
    const sonnet = buildArgs(budget, issue(1, 'owner', 'agent:claude')) as string[]
    expect(sonnet.slice(0, 7)).toEqual(['-p', '--model', 'sonnet', '--effort', 'medium', '--max-turns', '50'])
    expect(buildArgs(budget, issue(1, 'owner', 'agent:opus'))[2]).toBe('opus')
    expect(sonnet.join(' ')).not.toMatch(/dangerously|bypass|gh |push/)
    const allowed = sonnet[sonnet.indexOf('--allowedTools') + 1]
    const denied = sonnet[sonnet.indexOf('--disallowedTools') + 1]
    expect(allowed).not.toMatch(/pnpm:\*|exec|dlx/)
    expect(denied).toContain('Bash(pnpm exec:*)')
    expect(denied).toContain('Bash(pnpm dlx:*)')
    for (const d of ['.ssh', '.config', '.claude', '.aws', '.npmrc', 'Library/Keychains'])
      expect(denied).toContain(`Read(~/${d}`)
  })

  it('keeps tokens out of the agent environment', () => {
    const env = agentEnv({ PATH: '/bin', HOME: '/h', GH_TOKEN: 'x', ANTHROPIC_API_KEY: 'y' }, 'Claude', '/tmp/wt')
    expect(Object.keys(env)).not.toContain('GH_TOKEN')
    expect(Object.keys(env)).not.toContain('ANTHROPIC_API_KEY')
    expect(env.GIT_AUTHOR_NAME).toBe('Claude')
    expect(env.MISE_TRUSTED_CONFIG_PATHS).toBe('/tmp/wt')
  })

  it('refuses a branch that touches what the runner runs or trusts', () => {
    const bad = [
      '.github/workflows/ci.yml',
      '.githooks/pre-push',
      'package.json',
      'apps/web/package.json',
      'scripts/ci/spec-gate.mjs',
      'pnpm-lock.yaml',
      'eslint.config.mjs',
      'apps/web/vitest.config.ts',
      '.jscpd.json',
      '.dependency-cruiser.cjs',
      'knip.json',
      'openspec/config.yaml',
      '.claude/settings.json',
    ]
    expect(protectedChanges(bad.join('\n'))).toEqual(bad)
    expect(
      protectedChanges('apps/web/app/pages/index.vue\npackages/domain/src/a.ts\nopenspec/changes/x/tasks.md\n'),
    ).toEqual([])
  })

  it('runs the post-agent steps with a scratch HOME and no tokens', () => {
    const env = verifyEnv({ PATH: '/bin', HOME: '/h', GH_TOKEN: 'x' }, 'Claude', '/wt', '/scratch', '/h')
    expect(env.HOME).toBe('/scratch')
    expect(env.MISE_DATA_DIR).toBe('/h/.local/share/mise')
    expect(Object.keys(env)).not.toContain('GH_TOKEN')
  })
})
