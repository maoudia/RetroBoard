import { alice, bob, harness } from '@retroboard/testkit'
import { describe, expect, it } from 'vitest'
import { buildSnapshot } from '../src'
import { touchesFrozen } from '../src/ideation/freeze'

const carol = { cid: 'carol---client-id-0003', name: 'Carol', showName: false }
function board(style: 'updown' | 'dots' = 'updown') {
  const h = harness()
  for (const t of ['a', 'b', 'c', 'd']) h.run({ t: 'note.add', columnId: h.col(0), text: t })
  if (style === 'updown') h.run({ t: 'settings.update', voteStyle: 'updown' })
  const id = (t: string) => Object.values(h.state.notes).find((n) => n.text === t)!.id
  return { h, id }
}
const snap = (h: ReturnType<typeof harness>, cid = alice.cid) => buildSnapshot(h.state, { cid }, [], h.now)

describe('up and down votes, exact behaviour', () => {
  it('names the reason when the idea cannot be voted, but lets a choice be taken back', () => {
    const { h, id } = board()
    h.run({ t: 'vote.up', kind: 'note', id: id('a') })
    h.run({ t: 'column.update', id: h.col(0), votable: false })
    expect(h.run({ t: 'vote.up', kind: 'note', id: id('b') })).toEqual({ ok: false, error: 'not-votable' })
    expect(h.run({ t: 'vote.clear', kind: 'note', id: id('a') }).ok).toBe(true)
    expect(h.state.notes[id('a')]!.voters).toEqual([])
  })

  it('the same choice twice changes nothing; a new choice moves the person between the lists only', () => {
    const { h, id } = board()
    const a = id('a')
    h.run({ t: 'vote.down', kind: 'note', id: a }, bob)
    h.run({ t: 'vote.down', kind: 'note', id: a })
    const before = h.state
    const again = h.run({ t: 'vote.down', kind: 'note', id: a })
    expect(again.ok).toBe(true)
    expect(h.state).toBe(before)
    h.run({ t: 'vote.up', kind: 'note', id: a })
    expect(h.state.notes[a]!.downVoters).toEqual([bob.cid])
    expect(h.state.notes[a]!.voters).toEqual([alice.cid])
    h.run({ t: 'vote.clear', kind: 'note', id: a }, bob)
    expect(h.state.notes[a]!.downVoters).toBeUndefined()
    expect(h.state.notes[a]!.voters).toEqual([alice.cid])
  })

  it('reports exactly the item that changed', () => {
    const { h, id } = board()
    const n = h.run({ t: 'vote.up', kind: 'note', id: id('a') }) as unknown as {
      dirty: { notes: string[]; groups: string[] }
    }
    expect(n.dirty.notes).toEqual([id('a')])
    expect(n.dirty.groups).toEqual([])
    h.run({ t: 'note.group', id: id('a'), ontoId: id('b') })
    const gid = Object.keys(h.state.groups)[0]!
    const g = h.run({ t: 'vote.down', kind: 'cluster', id: gid }) as unknown as {
      dirty: { notes: string[]; groups: string[] }
    }
    expect(g.dirty.groups).toEqual([gid])
    expect(g.dirty.notes).toEqual([])
  })

  it('counts every down of a cluster: its own and its notes, not those of other ideas', () => {
    const { h, id } = board()
    h.run({ t: 'vote.down', kind: 'note', id: id('a') }, bob)
    h.run({ t: 'vote.down', kind: 'note', id: id('c') }, carol)
    h.run({ t: 'vote.down', kind: 'note', id: id('b') }, carol)
    h.run({ t: 'note.group', id: id('a'), ontoId: id('b') })
    const gid = Object.keys(h.state.groups)[0]!
    h.run({ t: 'vote.down', kind: 'cluster', id: gid })
    const g = snap(h).groups.find((x) => x.id === gid)!
    expect(g).toMatchObject({ ups: 0, downs: 3, votes: -3 })
  })

  it('merging clusters in the dots style keeps every vote', () => {
    const { h, id } = board('dots')
    h.run({ t: 'note.group', id: id('a'), ontoId: id('b') })
    h.run({ t: 'note.group', id: id('c'), ontoId: id('d') })
    const [g1, g2] = Object.keys(h.state.groups) as [string, string]
    h.run({ t: 'vote.add', kind: 'cluster', id: g1 })
    h.run({ t: 'vote.add', kind: 'cluster', id: g2 })
    h.run({ t: 'group.merge', id: g2, ontoId: g1 })
    expect(h.state.groups[g1]!.voters).toEqual([alice.cid, alice.cid])
  })

  it('the style can be set again to what it already is, even once votes exist, and its errors are named', () => {
    const { h, id } = board('dots')
    h.run({ t: 'vote.add', kind: 'note', id: id('a') })
    expect(h.run({ t: 'settings.update', voteStyle: 'dots' }).ok).toBe(true)
    expect(h.run({ t: 'settings.update', voteStyle: 'updown' })).toEqual({ ok: false, error: 'not-empty' })
    const fresh = board()
    expect(fresh.h.run({ t: 'settings.update', voteStyle: 'updown' }).ok).toBe(true)
  })

  it('the sealed ballot and the up and down style exclude each other in both orders', () => {
    const key = 'A'.repeat(43)
    const a = board()
    expect(a.h.run({ t: 'settings.update', sealedBallot: true, ballotKey: key })).toEqual({
      ok: false,
      error: 'invalid',
    })
    const b = board('dots')
    expect(b.h.run({ t: 'settings.update', sealedBallot: true, ballotKey: key }).ok).toBe(true)
    expect(b.h.run({ t: 'settings.update', voteStyle: 'updown' })).toEqual({ ok: false, error: 'invalid' })
    expect(a.h.run({ t: 'settings.update', sealedBallot: false }).ok).toBe(true)
  })

  it('a frozen idea refuses up, down and clear', () => {
    const { h, id } = board()
    h.run({ t: 'note.freeze', id: id('a') })
    for (const t of ['vote.up', 'vote.down', 'vote.clear'] as const) {
      expect(touchesFrozen(h.state, { t, kind: 'note', id: id('a') }), t).toBe(true)
      expect(touchesFrozen(h.state, { t, kind: 'note', id: id('b') }), `${t} (free)`).toBe(false)
    }
  })
})
