import { describe, expect, it } from 'vitest'
import { secureRandomInt } from '../app/utils/random'
import { GOAL_DEFS, MOOD_VALUES, errorLabel, goalHint, goalLabel, moodLabel, reasonLabel } from '../app/utils/labels'

describe('secureRandomInt', () => {
  it('is 0 when there is nothing to choose from, and stays inside [0, max)', () => {
    expect([secureRandomInt(0), secureRandomInt(1)]).toEqual([0, 0])
    const seen = new Set(Array.from({ length: 200 }, () => secureRandomInt(3)))
    expect([...seen].every((n) => n >= 0 && n < 3)).toBe(true)
    expect(seen.size).toBeGreaterThan(1)
  })
})

describe('the label helpers', () => {
  it('name every goal and every mood through the dictionary, never with the raw key', () => {
    for (const g of GOAL_DEFS) {
      expect(goalLabel(g.id)).not.toBe(`goal.${g.id}`)
      expect(goalHint(g.id)).not.toBe(`goal.${g.id}.hint`)
    }
    for (const v of MOOD_VALUES) expect(moodLabel(v)).not.toBe(`mood.${v}`)
    expect(typeof errorLabel('forbidden' as never)).toBe('string')
    expect(typeof reasonLabel('wrong' as never)).toBe('string')
  })
})
