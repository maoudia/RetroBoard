import { describe, expect, it } from 'vitest'
import { phaseSummary, type TicketRow } from '../src/estimation'

const row = (id: string, state: TicketRow['state'], estimate: string | null = null): TicketRow => ({
  id,
  key: null,
  title: id,
  estimate,
  state,
})

describe('phaseSummary', () => {
  it('counts each state, totals the numeric estimates and finds the longest ticket', () => {
    const rows = [
      row('a', 'estimated', '5'),
      row('b', 'estimated', '½'),
      row('c', 'estimated', '2.5'),
      row('d', 'parked'),
      row('e', 'parked'),
      row('f', 'split'),
      row('g', 'open'),
    ]
    expect(phaseSummary(rows, ['a', 'a', 'a', 'b', 'd'])).toEqual({
      estimated: 3,
      parked: 2,
      split: 1,
      open: 1,
      total: 8,
      rounds: 5,
      longest: 3,
    })
  })

  it('counts words and special cards for nothing in the total (ordinal deck)', () => {
    const rows = [row('a', 'estimated', 'M'), row('b', 'estimated', '?'), row('c', 'estimated', '3')]
    expect(phaseSummary(rows, []).total).toBe(3)
  })

  it('is all zero for an empty phase', () => {
    expect(phaseSummary([], [])).toEqual({
      estimated: 0,
      parked: 0,
      split: 0,
      open: 0,
      total: 0,
      rounds: 0,
      longest: 0,
    })
  })
})
