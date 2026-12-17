import { describe, expect, it } from 'vitest'
import { customPhaseIds, doableIn, hasCustomPlan, neverAllowed } from '../app/utils/phase-plan'

describe('phase plan', () => {
  it('reads the preset of a phase and what a stored policy changes', () => {
    expect(doableIn({ kind: 'vote' })).toEqual(['vote'])
    expect(doableIn({ kind: 'write' })).toEqual(['write', 'publish'])
    expect(doableIn({ kind: 'group', policy: { write: true } })).toEqual(['write', 'publish', 'group'])
    expect(doableIn({ kind: 'checkin' })).toEqual([])
  })
  it('a frozen phase lets participants do nothing', () => {
    expect(doableIn({ kind: 'vote', policy: { freeze: true } })).toEqual([])
  })
  it('lists the capabilities no phase allows', () => {
    const plan = [
      { kind: 'write' as const },
      { kind: 'group' as const },
      { kind: 'vote' as const, policy: { vote: false } },
      { kind: 'actions' as const },
    ]
    expect(neverAllowed(plan)).toEqual(['vote'])
    expect(neverAllowed([{ kind: 'write' }, { kind: 'group' }, { kind: 'vote' }, { kind: 'actions' }])).toEqual([])
    expect(neverAllowed([])).toEqual([])
  })
  it('knows a custom plan from the recommended one', () => {
    expect(hasCustomPlan([{}, {}])).toBe(false)
    expect(hasCustomPlan([{}, { policy: { vote: true } }])).toBe(true)
    expect(hasCustomPlan([])).toBe(false)
  })
  it('lists the phases that carry a policy', () => {
    expect(
      customPhaseIds([{ id: 'a' }, { id: 'b', policy: { vote: true } }, { id: 'c', policy: { freeze: true } }]),
    ).toEqual(['b', 'c'])
  })
})
