import type { EstimationState, Peer, Snapshot } from '@retroboard/domain'
import { emptyEstimation } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { boardEstimation, estimateMarks } from '../app/estimation/report'

const note = (id: string, text: string) => ({ id, columnId: 'c1', text, createdAt: 1, pinned: null })
const snap = { columns: [{ id: 'c1' }], notes: [note('n1', 'PROJ-1 One'), note('n2', 'Two')] } as unknown as Snapshot
const round = (id: string, revealKey: string | null) => ({ id, revealKey })

describe('boardEstimation', () => {
  it('is null without an estimation, a board or a ticket', () => {
    expect(boardEstimation(null, snap)).toBeNull()
    expect(boardEstimation(emptyEstimation(), null)).toBeNull()
    expect(boardEstimation(emptyEstimation(), snap)).toBeNull()
  })

  it('counts the revealed rounds of each ticket and leaves the open one out', () => {
    const e = {
      ...emptyEstimation(),
      queue: ['n2'],
      estimates: { n1: { card: '5', round: 'r1', by: 'k', at: 1, source: 'round' } },
      items: { r1: 'n1', r2: 'n1', r3: 'n2' },
      poker: { ...emptyEstimation().poker, rounds: [round('r1', 'k'), round('r2', 'k'), round('r3', null)] },
    } as unknown as EstimationState
    const out = boardEstimation(e, snap)!
    expect(out.tickets.map((t) => [t.id, t.estimate, t.state, t.rounds])).toEqual([
      ['n1', '5', 'estimated', 2],
      ['n2', null, 'open', 0],
    ])
    expect(out.trend).toEqual([2])
    expect(out.summary.rounds).toBe(2)
  })
})

describe('estimateMarks', () => {
  const e = {
    ...emptyEstimation(),
    estimates: {
      n1: { card: '5', round: 'r1', by: 'fk', at: 1, source: 'round' },
      n2: { card: '3', round: 'r2', by: 'sk', at: 1, source: 'round' },
      n9: { card: '1', round: null, by: 'zz', at: 1, source: 'import' },
    },
  } as unknown as EstimationState
  const longText = 'x'.repeat(60)
  const s = { ...snap, notes: [note('n1', 'PROJ-1 One'), note('n2', longText)] } as unknown as Snapshot
  const peers = [
    { name: 'Lead', me: true, role: 'facilitator', key: 'other' },
    { name: 'Sam', me: false, role: 'participant', key: 'sk' },
  ] as unknown as Peer[]

  it('names the author by seat key, the lead for the facilitator key, and the ticket by key or by its start', () => {
    expect(estimateMarks(e, s, peers, 'fk')).toEqual({
      n1: { card: '5', who: 'Lead', ticket: 'PROJ-1' },
      n2: { card: '3', who: 'Sam', ticket: 'x'.repeat(40) },
      n9: { card: '1', who: null, ticket: '' },
    })
  })

  it('has no name for the facilitator key when it is not the board facilitator key', () => {
    expect(estimateMarks(e, s, peers, null).n1!.who).toBeNull()
  })
})
