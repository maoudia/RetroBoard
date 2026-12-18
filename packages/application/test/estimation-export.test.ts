import { describe, expect, it } from 'vitest'
import { jiraRows, ticketRows } from '../src/estimation/export'

const n = (id: string, columnId: string, text: string, createdAt: number, pinned?: number) => ({
  id,
  columnId,
  text,
  createdAt,
  ...(pinned ? { pinned } : {}),
})
const source = {
  columns: [{ id: 'colA' }, { id: 'colB' }],
  notes: [
    n('n3', 'colB', 'PAY-3 Third', 3),
    n('n2', 'colA', 'PAY-2 Second', 2),
    n('n1', 'colA', 'PAY-1 First', 1, 50),
    n('n4', 'colA', 'No key here', 4),
    n('n5', 'colA', 'Not a ticket', 5),
  ],
  estimates: { n1: { card: '5' }, n4: { card: '?' } },
  flags: { n3: 'parked' as const },
  queue: ['n2'],
}

describe('the tickets of a board as rows', () => {
  it('follows the board, names the state and leaves out notes that are not tickets', () => {
    const rows = ticketRows(source)
    expect(rows.map((r) => [r.id, r.key, r.title, r.estimate, r.state])).toEqual([
      ['n1', 'PAY-1', 'First', '5', 'estimated'],
      ['n2', 'PAY-2', 'Second', null, 'open'],
      ['n4', null, 'No key here', '?', 'estimated'],
      ['n3', 'PAY-3', 'Third', null, 'parked'],
    ])
  })

  it('sends the keyed estimates to Jira, counts those with no key and names the cards a number field refuses', () => {
    expect(jiraRows(ticketRows(source))).toEqual({
      stories: [{ key: 'PAY-1', title: 'First', estimate: '5' }],
      withoutKey: 1,
      nonNumeric: ['?'],
    })
  })
})

describe('the order of the rows', () => {
  it('ranks a note of an unknown column with the first column, then by pin, then by age', () => {
    const rows = ticketRows({
      columns: [{ id: 'colA' }],
      notes: [
        n('a2', 'colA', 'K-2 B', 2),
        n('a1', 'colA', 'K-1 A', 1),
        n('x', 'gone', 'K-3 C', 3),
        n('y', 'gone', 'K-5 E', 5),
        n('p', 'colA', 'K-4 D', 4, 9),
      ],
      estimates: {},
      flags: {},
      queue: ['a1', 'a2', 'x', 'y', 'p'],
    })
    expect(rows.map((r) => r.id)).toEqual(['p', 'a1', 'a2', 'x', 'y'])
  })
})
