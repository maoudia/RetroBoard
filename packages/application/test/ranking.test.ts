import { describe, expect, it } from 'vitest'
import type { SnapshotGroup, SnapshotNote } from '@retroboard/domain'
import { buildRanking, podium } from '../src'

const note = (id: string, votes: number | null, groupId: string | null = null): SnapshotNote => ({
  id,
  columnId: 'c1',
  text: `idea ${id}`,
  color: 0,
  author: null,
  groupId,
  votes,
  voted: false,
  myVotes: 0,
  votable: !groupId,
  mine: false,
  createdAt: 0,
})
const cluster = (id: string, votes: number | null, title: string | null = null): SnapshotGroup => ({
  id,
  columnId: 'c1',
  title,
  votes,
  myVotes: 0,
  votable: true,
})

describe('ranking', () => {
  it('uses competition ranking: ties share a rank, the next rank skips (1, 2, 2, 4)', () => {
    const r = buildRanking({ notes: [note('a', 5), note('b', 3), note('c', 3), note('d', 1)], groups: [] })!
    expect(r.map((x) => [x.id, x.rank])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 2],
      ['d', 4],
    ])
  })

  it('ranks clusters as one idea (title or first note) next to loose notes, by board order on ties', () => {
    const r = buildRanking({
      notes: [note('a', 9, 'g'), note('b', 0, 'g'), note('c', 4), note('d', 4)],
      groups: [cluster('g', 4), cluster('empty', 7)],
    })!
    expect(r.map((x) => [x.kind, x.id, x.rank, x.size])).toEqual([
      ['cluster', 'g', 1, 2],
      ['note', 'c', 1, 1],
      ['note', 'd', 1, 1],
    ])
    expect(r[0]!.title).toBe('idea a')
    expect(buildRanking({ notes: [note('a', 1, 'g')], groups: [cluster('g', 1, 'Named')] })![0]!.title).toBe('Named')
  })

  it('returns nothing while counts are hidden', () => {
    expect(buildRanking({ notes: [note('a', null)], groups: [] })).toBeNull()
    expect(buildRanking({ notes: [note('a', 1, 'g')], groups: [cluster('g', null)] })).toBeNull()
    expect(buildRanking({ notes: [], groups: [] })).toEqual([])
  })

  it('podium keeps ranks 1 to 3 with ties and skips items without votes', () => {
    const r = buildRanking({
      notes: [note('a', 5), note('b', 3), note('c', 3), note('d', 2), note('e', 0)],
      groups: [],
    })!
    expect(podium(r).map((x) => x.id)).toEqual(['a', 'b', 'c'])
    expect(podium(buildRanking({ notes: [note('x', 0)], groups: [] })!)).toEqual([])
  })
})

describe('ranking and votable columns (change column-voting-scope)', () => {
  it('leaves out the ideas of a column where voting is off', () => {
    const happy = { ...note('h', 0), columnId: 'c2' }
    const happyCluster = { ...cluster('hg', 0), columnId: 'c2' }
    const r = buildRanking({
      notes: [note('a', 2), happy, { ...note('m', 0, 'hg'), columnId: 'c2' }],
      groups: [happyCluster],
      columns: [{ id: 'c1' }, { id: 'c2', votable: false }],
    })!
    expect(r.map((x) => x.id)).toEqual(['a'])
  })

  it('up and down style: orders by score then ups, and only equal score and ups share a rank', () => {
    const ud = (id: string, votes: number, ups: number, downs: number): SnapshotNote => ({
      ...note(id, votes),
      ups,
      downs,
    })
    const r = buildRanking({
      notes: [ud('a', 1, 1, 0), ud('b', 1, 3, 2), ud('c', 1, 3, 2), ud('d', -2, 0, 2)],
      groups: [],
    })!
    expect(r.map((x) => [x.id, x.rank, x.ups, x.downs])).toEqual([
      ['b', 1, 3, 2],
      ['c', 1, 3, 2],
      ['a', 3, 1, 0],
      ['d', 4, 0, 2],
    ])
    expect(podium(r).map((x) => x.id)).toEqual(['b', 'c', 'a'])
  })

  it('dots style and hidden counts carry no ups or downs', () => {
    const r = buildRanking({ notes: [note('a', 2), { ...note('b', 1), ups: null, downs: null }], groups: [] })!
    for (const x of r) {
      expect(x).not.toHaveProperty('ups')
      expect(x).not.toHaveProperty('downs')
    }
  })

  it('up and down style: a snapshot that carries ups without downs counts zero downs', () => {
    const r = buildRanking({ notes: [{ ...note('a', 2), ups: 2 }], groups: [] })!
    expect(r.map((x) => [x.ups, x.downs])).toEqual([[2, 0]])
  })
})
