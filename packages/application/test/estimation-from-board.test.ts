import { describe, expect, it } from 'vitest'
import type { ActionItem, Column, SnapshotNote } from '@retroboard/domain'
import { matchEstimates, storiesFromBoard } from '../src'

const col = (id: string, title: string) => ({ id, title }) as Column
const note = (id: string, columnId: string, text: string) => ({ id, columnId, text }) as SnapshotNote
const action = (id: string, text: string, status: ActionItem['status']) => ({ id, text, status }) as ActionItem

describe('storiesFromBoard', () => {
  const columns = [col('c1', 'Start'), col('c2', 'Stop'), col('c3', 'Continue')]

  it('lists the open actions first, then the notes of each column in column order', () => {
    const groups = storiesFromBoard({
      columns,
      notes: [note('n2', 'c2', 'Late meetings'), note('n1', 'c1', 'Pair more')],
      actions: [action('a1', 'Fix the build', 'todo'), action('a2', 'Write the doc', 'doing')],
    })
    expect(groups.map((g) => [g.id, g.title, g.items.map((i) => i.title)])).toEqual([
      ['actions', null, ['Fix the build', 'Write the doc']],
      ['c1', 'Start', ['Pair more']],
      ['c2', 'Stop', ['Late meetings']],
    ])
    expect(groups[1]!.items[0]!.id).toBe('n1')
  })

  it('leaves out done and dropped actions, blank notes and empty columns', () => {
    const groups = storiesFromBoard({
      columns,
      notes: [note('n1', 'c1', '   '), note('n2', 'c3', 'Retros')],
      actions: [
        action('a1', 'x', 'done'),
        action('a2', 'y', 'dropped'),
        action('a3', ' ', 'todo'),
        action('a4', 'z', 'blocked'),
      ],
    })
    expect(groups.map((g) => g.id)).toEqual(['actions', 'c3'])
    expect(groups[0]!.items.map((i) => i.title)).toEqual(['z'])
  })

  it('writes a title on one line, cut to the length of a story title', () => {
    const [g] = storiesFromBoard({ columns, notes: [note('n1', 'c1', `a\n\n  b ${'x'.repeat(200)}`)], actions: [] })
    expect(g!.items[0]!.title.startsWith('a b x')).toBe(true)
    expect([...g!.items[0]!.title].length).toBe(120)
  })

  it('says nothing for an empty board', () => {
    expect(storiesFromBoard({ columns, notes: [], actions: [] })).toEqual([])
  })
})

describe('matchEstimates', () => {
  const notes = [
    { id: 'n1', text: 'Pair on reviews\nwith more detail' },
    { id: 'n2', text: 'Late meetings' },
    { id: 'n3', text: 'Late meetings' },
    { id: 'n4', text: '   ' },
  ]
  it('finds the note whose first line makes the story title', () => {
    expect(matchEstimates(notes, [{ title: 'Pair on reviews with more detail', card: '5' }])).toEqual([
      { item: 'n1', card: '5' },
    ])
  })
  it('gives two stories of one title two notes, and leaves a story with no note out', () => {
    expect(
      matchEstimates(notes, [
        { title: 'Late meetings', card: '3' },
        { title: 'Late meetings', card: '8' },
        { title: 'Late meetings', card: '13' },
        { title: 'Unknown', card: '1' },
        { title: '', card: '2' },
      ]),
    ).toEqual([
      { item: 'n2', card: '3' },
      { item: 'n3', card: '8' },
    ])
  })
})
