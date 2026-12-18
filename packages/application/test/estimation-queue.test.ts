import { MAX_QUEUE } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { buildQueue, columnQueue, queueCounts } from '../src/estimation/queue'

const note = (id: string, columnId: string, createdAt: number, extra: object = {}) => ({
  id,
  columnId,
  createdAt,
  groupId: null,
  ...extra,
})
const input = {
  columns: [{ id: 'colA' }, { id: 'colB' }, { id: 'colC', hidden: true }],
  notes: [
    note('n3', 'colA', 30),
    note('n1', 'colA', 10),
    note('n2', 'colA', 20, { pinned: 99 }),
    note('c1', 'colA', 5, { groupId: 'g1' }),
    note('p1', 'colA', 6, { pending: true }),
    note('b1', 'colB', 1),
    note('h1', 'colC', 1),
  ],
}

describe('the queue of an estimation phase', () => {
  it('lists pinned notes first, then by creation, and leaves out clustered, pending and hidden-column notes', () => {
    expect(columnQueue(input, 'colA')).toEqual(['n2', 'n1', 'n3'])
    expect(columnQueue(input, 'colC')).toEqual([])
  })

  it('follows the order of the columns, not the order they were ticked', () => {
    expect(buildQueue(input, { sources: ['colB', 'colA'] })).toMatchObject({
      items: ['n2', 'n1', 'n3', 'b1'],
      sources: ['colA', 'colB'],
    })
  })

  it('leaves out the notes that hold an estimate unless asked', () => {
    const estimated = new Set(['n1'])
    expect(buildQueue(input, { sources: ['colA'], estimated }).items).toEqual(['n2', 'n3'])
    expect(buildQueue(input, { sources: ['colA'], estimated, withEstimated: true }).items).toEqual(['n2', 'n1', 'n3'])
  })

  it('counts per column and cuts at the cap', () => {
    expect(queueCounts(input, new Set(['n1']))).toMatchObject({ colA: { notes: 3, estimated: 1 }, colC: { notes: 0 } })
    const many = {
      columns: [{ id: 'colA' }],
      notes: Array.from({ length: MAX_QUEUE + 5 }, (_, i) => note(`n${i}`, 'colA', i)),
    }
    const q = buildQueue(many, { sources: ['colA'] })
    expect(q.items).toHaveLength(MAX_QUEUE)
    expect(q.cut).toBe(5)
  })
})
