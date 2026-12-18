import { describe, expect, it } from 'vitest'
import { emptyEstimation } from '@retroboard/domain'
import { addable, moveTarget, queueRows } from '../app/estimation/queue-rows'

const note = (id: string, text: string, extra: object = {}) => ({ id, text, ...extra })
const notes = [
  note('a0000001', 'PAY-1 First'),
  note('b0000002', 'Second, no key'),
  note('c0000003', 'PAY-3 Third'),
  note('d0000004', 'Pending', { pending: true }),
  note('e0000005', 'Grouped', { groupId: 'g' }),
  note('f0000006', '   '),
]

describe('the rows of the queue', () => {
  it('lists the queue in order, then the tickets taken out, and skips a deleted note', () => {
    const s = {
      ...emptyEstimation(),
      queue: ['b0000002', 'gone0001', 'a0000001'],
      current: 'b0000002',
      flags: { c0000003: 'split' as const },
    }
    expect(queueRows(s, notes).map((r) => [r.id, r.key, r.title, r.state, r.current])).toEqual([
      ['b0000002', null, 'Second, no key', 'queued', true],
      ['a0000001', 'PAY-1', 'First', 'queued', false],
      ['c0000003', 'PAY-3', 'Third', 'split', false],
    ])
  })

  it('offers the notes that are in no list, no cluster and not waiting for approval', () => {
    const s = { ...emptyEstimation(), queue: ['a0000001'], flags: { b0000002: 'parked' as const } }
    expect(addable(s, notes).map((n) => n.id)).toEqual(['c0000003'])
    const done = {
      ...s,
      estimates: { c0000003: { card: '5', round: null, by: 'k', at: 1, source: 'import' as const } },
    }
    expect(addable(done, notes)).toEqual([])
  })
})

describe('the key that moves a ticket', () => {
  it('moves one place, or to an end, and never out of the list', () => {
    expect(moveTarget(1, 'ArrowUp', 4)).toBe(0)
    expect(moveTarget(1, 'ArrowDown', 4)).toBe(2)
    expect(moveTarget(1, 'ArrowLeft', 4)).toBe(0)
    expect(moveTarget(1, 'ArrowRight', 4)).toBe(2)
    expect(moveTarget(2, 'Home', 4)).toBe(0)
    expect(moveTarget(1, 'End', 4)).toBe(3)
    expect(moveTarget(0, 'ArrowUp', 4)).toBeNull()
    expect(moveTarget(3, 'ArrowDown', 4)).toBeNull()
    expect(moveTarget(0, 'Home', 4)).toBeNull()
    expect(moveTarget(3, 'End', 4)).toBeNull()
    expect(moveTarget(1, 'a', 4)).toBeNull()
  })
})
