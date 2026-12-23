import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { load, sync } from '../sync.mjs'

const repo = join(import.meta.dirname, '../../..')

const copy = () => {
  const root = mkdtempSync(join(tmpdir(), 'factory-'))
  for (const p of ['factory', '.agents', '.claude', '.opencode', '.github/workflows', 'AGENTS.md'])
    cpSync(join(repo, p), join(root, p), { recursive: true, verbatimSymlinks: true })
  return root
}

describe('factory sync', () => {
  it('finds factory/ valid against the OFS schemas and the generated files in sync', () => {
    expect(load(repo).errors).toEqual([])
    expect(sync(repo)).toEqual({ errors: [], drift: [] })
  })

  it('reports drift, fixes it, and keeps the hand-written text of AGENTS.md and the plugins', () => {
    const root = copy()
    writeFileSync(join(root, '.claude/agents/triage.md'), 'edited by hand')
    expect(sync(root).drift).toEqual(['.claude/agents/triage.md is out of date'])
    expect(sync(root, { write: true }).drift).toHaveLength(1)
    expect(sync(root).drift).toEqual([])
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toBe(readFileSync(join(repo, 'AGENTS.md'), 'utf8'))
  })

  it('fails when a workflow drifts from the model, effort and max turns of factory/budget.yaml', () => {
    const root = copy()
    const f = join(root, '.github/workflows/agent-triage.yml')
    writeFileSync(
      f,
      readFileSync(f, 'utf8').replace('--model haiku', '--model opus').replace('--max-turns 15', '--max-turns 90'),
    )
    const { errors } = sync(root)
    expect(errors).toEqual([
      expect.stringContaining('agent-triage.yml: job triage has model opus'),
      expect.stringContaining('agent-triage.yml: job triage has maxTurns 90'),
    ])
  })

  it('rejects a factory that breaks the schema or has no foreman', () => {
    const root = copy()
    const f = join(root, 'factory/workers/foreman/worker.md')
    writeFileSync(f, readFileSync(f, 'utf8').replace('workerRole: foreman', 'workerRole: boss'))
    const { errors } = sync(root)
    expect(errors.join('\n')).toContain('factory/workers/foreman')
    expect(errors.join('\n')).toContain('exactly one foreman')
  })
})
