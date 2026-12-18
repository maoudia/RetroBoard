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

describe('the rows, precisely', () => {
  const rowsOf = (notes: ReturnType<typeof n>[], estimates: Record<string, { card: string }> = {}) =>
    ticketRows({
      columns: [{ id: 'colA' }, { id: 'colB' }],
      notes,
      estimates,
      flags: {},
      queue: notes.map((x) => x.id),
    })

  it('puts the first column before the second whatever the age of the notes', () => {
    expect(rowsOf([n('b1', 'colB', 'PAY-1 B', 1), n('a1', 'colA', 'PAY-2 A', 2)]).map((r) => r.id)).toEqual([
      'a1',
      'b1',
    ])
  })

  it('keeps every note of the first column before every note of the second, in a longer list', () => {
    const notes = [1, 2, 3, 4, 5, 6].map((i) => n(`n${i}`, i % 2 ? 'colB' : 'colA', `PAY-${i} T`, i))
    expect(rowsOf(notes).map((r) => r.id)).toEqual(['n2', 'n4', 'n6', 'n1', 'n3', 'n5'])
  })

  it('trims the text of a note before reading its key and its title', () => {
    expect(rowsOf([n('a1', 'colA', '  PAY-9   Padded title  ', 1)])[0]).toMatchObject({
      key: 'PAY-9',
      title: 'Padded title',
    })
    expect(rowsOf([n('a1', 'colA', '  No key, padded  ', 1)])[0]).toMatchObject({ key: null, title: 'No key, padded' })
  })

  it('counts the estimated tickets without a key, not the ones with', () => {
    const rows = rowsOf([n('a1', 'colA', 'PAY-1 A', 1), n('a2', 'colA', 'PAY-2 B', 2), n('a3', 'colA', 'No key', 3)], {
      a1: { card: '3' },
      a2: { card: '5' },
      a3: { card: '8' },
    })
    expect(jiraRows(rows)).toMatchObject({ withoutKey: 1 })
    expect(jiraRows(rows).stories).toHaveLength(2)
  })

  it('accepts a whole or decimal number and refuses anything else around or inside it', () => {
    const cards = ['13', '0.5', '1,5', '1.55', '5x', 'x5', '1x5', '1.x', '1.', '.5', '1;5']
    const rows = rowsOf(
      cards.map((c, i) => n(`a${i}`, 'colA', `PAY-${i + 1} T`, i + 1)),
      Object.fromEntries(cards.map((c, i) => [`a${i}`, { card: c }])),
    )
    expect(jiraRows(rows).nonNumeric).toEqual(['5x', 'x5', '1x5', '1.x', '1.', '.5', '1;5'])
  })
})
