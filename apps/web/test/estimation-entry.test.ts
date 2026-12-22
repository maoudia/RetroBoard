import type { AgendaState } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { entryPlan, withEstimate } from '../app/estimation/entry'

const agenda = (kinds: string[], current: number): AgendaState =>
  ({
    phases: kinds.map((kind, i) => ({ id: `p${i}`, kind, plannedMs: 60_000 })),
    current,
    startedAt: 0,
    pausedAt: null,
    rules: false,
    autoPublish: false,
  }) as AgendaState

describe('entering the estimation phase', () => {
  it('makes an agenda of one phase and starts it when the board has none', () => {
    expect(entryPlan(null)).toEqual({ set: true, start: true, steps: 0 })
    expect(entryPlan(agenda(['write', 'close'], -1))).toEqual({ set: true, start: true, steps: 0 })
  })
  it('steps a running agenda to its estimate phase', () => {
    expect(entryPlan(agenda(['write', 'estimate', 'close'], 0))).toEqual({ set: false, start: false, steps: 1 })
    expect(entryPlan(agenda(['write', 'estimate', 'close'], -1))).toEqual({ set: false, start: true, steps: 1 })
  })
  it('puts an estimate phase after the running one when the agenda holds none', () => {
    expect(entryPlan(agenda(['write', 'close'], 0))).toEqual({ set: false, start: false, steps: 1, insert: true })
    expect(withEstimate(agenda(['write', 'close'], 0)).map((p) => [p.kind, p.minutes])).toEqual([
      ['write', 1],
      ['estimate', 40],
      ['close', 1],
    ])
  })
  it('cannot go back: an agenda past its estimate phase, or at its end, is left alone', () => {
    expect(entryPlan(agenda(['estimate', 'close'], 1))).toBeNull()
    expect(entryPlan(agenda(['write', 'close'], 2))).toBeNull()
  })
})

describe('the phases of a running agenda with an estimate phase', () => {
  it('carries the policy of a phase that has one', () => {
    const a = agenda(['write', 'close'], 0)
    ;(a.phases[0] as { policy?: unknown }).policy = { chat: 'off' }
    expect(withEstimate(a)[0]).toMatchObject({ kind: 'write', policy: { chat: 'off' } })
  })
})
