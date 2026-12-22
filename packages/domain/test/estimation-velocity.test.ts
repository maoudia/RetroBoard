import { describe, expect, it } from 'vitest'
import { isPointsPerDay } from '../src'

describe('velocity (change poker-team-velocity)', () => {
  it('judges a velocity: 0.1 to 50 with one decimal', () => {
    for (const n of [0.1, 1, 1.7, 50]) expect(isPointsPerDay(n), String(n)).toBe(true)
    for (const n of [0, 0.05, 1.25, 50.1, NaN, '1', undefined, null, 1n])
      expect(isPointsPerDay(n), String(n)).toBe(false)
  })
})
