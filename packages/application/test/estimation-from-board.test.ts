import { describe, expect, it } from 'vitest'
import type { ActionItem, Column, SnapshotNote } from '@retroboard/domain'
import { storiesFromBoard } from '../src'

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
