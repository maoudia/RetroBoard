import type { Peer } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { estimateActivityBetween, presenceBetween, roomActivityBetween } from '../src'

const peer = (name: string, key: string, over: Partial<Peer> = {}): Peer => ({
  name,
  me: false,
  key,
  conn: `c-${key}`,
  ...over,
})
const me = peer('Alice', 'a', { me: true })

describe('presenceBetween', () => {
  it('announces nobody on the baseline', () => {
    expect(presenceBetween(null, [me, peer('Bob', 'b')], 1)).toEqual([])
  })

  it('announces joins and departures with the name', () => {
    const bob = peer('Bob', 'b')
    expect(presenceBetween([me], [me, bob], 5)).toEqual([{ kind: 'participant.joined', at: 5, name: 'Bob' }])
    expect(presenceBetween([me, bob], [me], 6)).toEqual([{ kind: 'participant.left', at: 6, name: 'Bob' }])
  })

  it('a reconnect with a new connection id is not a leave and a join', () => {
    expect(
      presenceBetween([me, peer('Bob', 'b', { conn: 'old' })], [me, peer('Bob', 'b', { conn: 'new' })], 7),
    ).toEqual([])
  })

  it('never announces me or hidden participants', () => {
    expect(presenceBetween([], [me, peer('Spy', 's', { hidden: true })], 8)).toEqual([])
  })

  it('announces a joiner once the name arrives, not while anonymous, and never as a leave and a join', () => {
    const anon: Peer = { name: null, me: false, conn: 'x1' }
    const named: Peer = { name: 'Dana', me: false, conn: 'x1', key: 'd' }
    expect(presenceBetween([me], [me, anon], 9)).toEqual([])
    expect(presenceBetween([me, anon], [me, named], 10)).toEqual([{ kind: 'participant.joined', at: 10, name: 'Dana' }])
    expect(presenceBetween([me, anon], [me], 11)).toEqual([])
  })

  it('matches the same participant by key or connection id', () => {
    expect(
      presenceBetween(
        [me, { name: 'Eve', me: false, conn: 'e1' }],
        [me, { name: 'Eve', me: false, conn: 'e1', key: 'e' }],
        12,
      ),
    ).toEqual([])
    expect(
      presenceBetween(
        [me, { name: 'Eve', me: false, conn: 'e1', key: 'e' }],
        [me, { name: 'Eve', me: false, conn: 'e2', key: 'e' }],
        13,
      ),
    ).toEqual([])
  })
})

describe('the activity of a poker room (change poker-in-retroboard, task 6.1)', () => {
  const marks = (played: number, estimates: number) => ({ played, estimates })
  it('has no baseline event, then names a reveal and an estimate', () => {
    expect(roomActivityBetween(null, marks(1, 1), 5)).toEqual([])
    expect(roomActivityBetween(marks(0, 0), marks(1, 0), 5)).toEqual([{ kind: 'round.revealed', at: 5 }])
    expect(roomActivityBetween(marks(1, 0), marks(1, 1), 6)).toEqual([{ kind: 'estimate.set', at: 6 }])
    expect(roomActivityBetween(marks(1, 1), marks(1, 1), 7)).toEqual([])
  })
})

describe('the estimates of a board in the feed (change board-estimation-phase, task 5.3)', () => {
  const mark = (card: string, who: string | null = 'Alex', ticket = 'PROJ-123') => ({ card, who, ticket })
  it('has no baseline event', () => {
    expect(estimateActivityBetween(null, { a: mark('5') }, 1)).toEqual([])
  })
  it('names who set a card on which ticket, a replaced card and a clear', () => {
    expect(estimateActivityBetween({}, { a: mark('5') }, 2)).toEqual([
      { kind: 'estimate.assigned', at: 2, name: 'Alex', ticket: 'PROJ-123', card: '5' },
    ])
    expect(estimateActivityBetween({ a: mark('5') }, { a: mark('8', 'Sam') }, 3)).toEqual([
      { kind: 'estimate.assigned', at: 3, name: 'Sam', ticket: 'PROJ-123', card: '8' },
    ])
    expect(estimateActivityBetween({ a: mark('5') }, {}, 4)).toEqual([
      { kind: 'estimate.cleared', at: 4, ticket: 'PROJ-123' },
    ])
  })
  it('is silent when nothing changed, and names a new author of the same card', () => {
    expect(estimateActivityBetween({ a: mark('5') }, { a: mark('5') }, 5)).toEqual([])
    expect(estimateActivityBetween({ a: mark('5', 'Alex') }, { a: mark('5', 'Sam') }, 6)).toHaveLength(1)
  })
})

describe('the estimate feed, more cases', () => {
  const mark = (card: string, who: string | null) => ({ card, who, ticket: 'PROJ-1' })
  it('names a replaced card by the same person', () => {
    expect(estimateActivityBetween({ a: mark('5', 'Alex') }, { a: mark('8', 'Alex') }, 9)).toEqual([
      { kind: 'estimate.assigned', at: 9, name: 'Alex', ticket: 'PROJ-1', card: '8' },
    ])
  })
})
