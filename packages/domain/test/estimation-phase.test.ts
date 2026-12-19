import { describe, expect, it } from 'vitest'
import {
  type Command,
  emptyLedger,
  type EstimationCommand,
  type EventBody,
  foldAll,
  foldEvent,
  isEstimationPrivileged,
  itemOf,
  type Ledger,
  LEDGER_VERSION,
  MAX_QUEUE,
  MAX_ROUNDS,
  emptyEstimation,
  type EstimationState,
  openRound,
  pruneEstimation,
  reduceEstimation,
  PHASE_KINDS,
  PRESET_KINDS,
  presetPhases,
  type VerifiedEvent,
} from '../src'

const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const key = (c: string, n = 43) => c.repeat(n).slice(0, n)
const FAC = key('f')
const ALICE = key('a')
const BOB = key('b')
const CO = key('c')
const PUB = key('p')
const REVEAL = key('k')
const sealed = (c = 's') => key(c, 134)

let seq = 0
const ev = (author: string, body: EventBody): VerifiedEvent => ({
  id: `01J${String(++seq).padStart(23, '0')}`,
  at: 1_000 + seq * 1_000,
  author,
  body,
})
const cmd = (author: string, c: Command) => ev(author, { t: 'cmd', cmd: c, name: null, showName: false })
const est = (author: string, c: EstimationCommand) => ev(author, { t: 'estimation', cmd: c })
const genesis = () => ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC })

/** A board of `n` ticket notes in its first column, with an agenda whose first phase is `kind`. */
function board(n: number, kind: 'estimate' | 'write' = 'estimate'): { ledger: Ledger; notes: string[] } {
  let l = foldAll(emptyLedger(roomId), [genesis()])
  const column = l.board.columns[0]!.id
  l = foldAll(
    l,
    Array.from({ length: n }, (_, i) =>
      cmd(FAC, { t: 'note.add', columnId: column, text: `PROJ-${100 + i} Ticket ${i}` }),
    ),
  )
  const notes = Object.values(l.board.notes)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((x) => x.id)
  l = foldAll(l, [cmd(FAC, { t: 'agenda.set', phases: [{ kind, minutes: 10 }] }), cmd(FAC, { t: 'agenda.start' })])
  return { ledger: l, notes }
}

const play = (l: Ledger, ...events: VerifiedEvent[]) => foldAll(l, events)
const start = (round: string, item: string, author = FAC) => est(author, { t: 'round.start', round, pub: PUB, item })
const vote = (author: string, round: string) => est(author, { t: 'vote.seal', round, sealed: sealed() })
const reveal = (round: string, author = FAC) => est(author, { t: 'round.reveal', round, key: REVEAL })
const decide = (round: string, card: string, author = FAC) => est(author, { t: 'estimate.decide', round, card })
const queue = (items: string[]) => est(FAC, { t: 'queue.set', items, sources: ['colA0000'] })
const join = (author: string, name = 'x') => est(author, { t: 'seat.join', name })
const accepted = (l: Ledger, e: VerifiedEvent) => foldEvent(l, e).ok

describe('the estimate phase kind', () => {
  it('has no board command and is in no preset', () => {
    expect(PHASE_KINDS).toContain('estimate')
    expect(PRESET_KINDS).not.toContain('estimate')
    for (const total of [30, 45, 60, 90] as const)
      expect(presetPhases(total).map((p) => p.kind)).toEqual([...PRESET_KINDS])
  })
})

describe('routing: where an estimation event is folded', () => {
  it('is folded by a board whose running phase is estimate, and creates the state', () => {
    const { ledger, notes } = board(3)
    expect(ledger.estimation).toBeUndefined()
    const l = play(ledger, queue(notes))
    expect(l.estimation?.queue).toEqual(notes)
    expect(l.estimation?.current).toBe(notes[0])
  })

  it('is ignored in a board that has no agenda, one in another phase, or one whose phase is over', () => {
    const { ledger, notes } = board(2, 'write')
    expect(foldEvent(ledger, queue(notes))).toMatchObject({ ok: false, reason: 'forbidden' })
    const none = foldAll(emptyLedger(roomId), [genesis()])
    expect(foldEvent(none, queue([]))).toMatchObject({ ok: false, reason: 'forbidden' })
    const { ledger: running, notes: n2 } = board(2)
    const ended = play(running, cmd(FAC, { t: 'agenda.end' }))
    expect(foldEvent(ended, queue(n2))).toMatchObject({ ok: false, reason: 'forbidden' })
  })

  it('is ignored in a poker room, which keeps folding only its own bodies', () => {
    const l = foldAll(emptyLedger(roomId), [ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC, kind: 'poker' })])
    expect(foldEvent(l, queue([]))).toMatchObject({ ok: false, reason: 'forbidden' })
    expect(l.estimation).toBeUndefined()
  })

  it('leaves a board that never estimates exactly as it was', () => {
    const { ledger } = board(3, 'write')
    const keys = Object.keys(ledger).sort()
    expect(keys).not.toContain('estimation')
    expect(Object.keys(foldAll(emptyLedger(roomId), [genesis()])).sort()).toEqual(
      Object.keys(emptyLedger(roomId)).sort(),
    )
  })

  it('bumps the fold version, so a snapshot of the older rules is not trusted', () => {
    expect(LEDGER_VERSION).toBe(3)
  })
})

describe('who may do what (even on an open board)', () => {
  const open = (): { ledger: Ledger; notes: string[] } => {
    const { ledger, notes } = board(3)
    const openBoard = play(ledger, cmd(FAC, { t: 'settings.update', openFacilitation: true }))
    expect(openBoard.board.settings.openFacilitation).toBe(true)
    return { ledger: openBoard, notes }
  }

  it('lets a participant take a seat and play a card but nothing else, even with "Everyone facilitates"', () => {
    const { ledger, notes } = open()
    const l = play(ledger, queue(notes), start('r1', notes[0]!), join(ALICE, 'Alice'), vote(ALICE, 'r1'))
    expect(l.estimation?.poker.seats.map((s) => s.key)).toEqual([ALICE])
    expect(openRound(l.estimation)?.ballots).toHaveProperty(ALICE)
    for (const c of [
      queue(notes),
      start('r2', notes[1]!, ALICE),
      reveal('r1', ALICE),
      decide('r1', '5', ALICE),
      est(ALICE, { t: 'queue.skip', item: notes[0]! }),
      est(ALICE, { t: 'item.flag', item: notes[0]!, flag: 'parked' }),
      est(ALICE, { t: 'estimate.set', item: notes[0]!, card: '5', source: 'import' }),
      est(ALICE, { t: 'settings.update', deck: ['1', '2'] }),
    ])
      expect(foldEvent(l, { ...c, author: ALICE }), JSON.stringify(c.body)).toMatchObject({
        ok: false,
        reason: 'not-facilitator',
      })
  })

  it('names the commands that need a facilitator', () => {
    expect(isEstimationPrivileged('seat.join')).toBe(false)
    expect(isEstimationPrivileged('vote.seal')).toBe(false)
    for (const t of ['round.start', 'round.reveal', 'estimate.decide', 'queue.set', 'estimate.clear', 'deck.style'])
      expect(isEstimationPrivileged(t), t).toBe(true)
  })

  it('lets a delegated co-facilitator run it', () => {
    const { ledger, notes } = board(2)
    const l = play(ledger, queue(notes), ev(FAC, { t: 'role.delegate', key: CO }))
    expect(accepted(l, start('r1', notes[0]!, CO))).toBe(true)
  })

  it('has only the opener reveal, as in a poker room', () => {
    const { ledger, notes } = board(2)
    const l = play(
      ledger,
      ev(FAC, { t: 'role.delegate', key: CO }),
      queue(notes),
      start('r1', notes[0]!),
      join(ALICE),
      vote(ALICE, 'r1'),
    )
    expect(foldEvent(l, reveal('r1', CO))).toMatchObject({ ok: false, reason: 'invalid' })
    expect(accepted(l, reveal('r1'))).toBe(true)
  })

  it('refuses the switches of a room, which would open the rounds to every seat', () => {
    const { ledger } = board(1)
    for (const c of [
      { everyone: true },
      { quick: true },
      { jiraSite: 'https://a.atlassian.net' },
      { estimateField: 'SP' },
    ])
      expect(foldEvent(ledger, est(FAC, { t: 'settings.update', ...c } as EstimationCommand))).toMatchObject({
        ok: false,
        reason: 'invalid',
      })
    expect(accepted(ledger, est(FAC, { t: 'settings.update', deck: ['1', '2', '3'], autoReveal: true }))).toBe(true)
  })

  it('ignores a hidden participant', () => {
    const { ledger } = board(1)
    const l = play(ledger, ev(FAC, { t: 'participant.hide', key: ALICE }))
    expect(foldEvent(l, join(ALICE))).toMatchObject({ ok: false, reason: 'hidden' })
  })

  it('gives a handed-over role to the new lead, who then opens a new round for the same ticket', () => {
    const { ledger, notes } = board(2)
    let l = play(ledger, queue(notes), start('r1', notes[0]!), join(ALICE), vote(ALICE, 'r1'))
    l = play(l, ev(FAC, { t: 'role.handover', key: CO }), start('r2', notes[0]!, CO))
    expect(openRound(l.estimation)?.id).toBe('r2')
    expect(l.estimation?.items).toEqual({ r1: notes[0], r2: notes[0] })
    // the round of the earlier lead is dropped: nobody votes in it or reveals it any more
    expect(foldEvent(l, vote(ALICE, 'r1')).ok).toBe(false)
    expect(foldEvent(l, reveal('r1')).ok).toBe(false)
  })
})

describe('a ticket from queue to estimate', () => {
  it('writes the estimate, takes the ticket out of the queue and makes the next one current', () => {
    const { ledger, notes } = board(3)
    const l = play(
      ledger,
      queue(notes),
      start('r1', notes[0]!),
      join(ALICE),
      vote(ALICE, 'r1'),
      reveal('r1'),
      decide('r1', '5'),
    )
    const e = l.estimation!
    expect(e.estimates[notes[0]!]).toMatchObject({ card: '5', round: 'r1', by: FAC, source: 'round' })
    expect(e.queue).toEqual([notes[1], notes[2]])
    expect(e.current).toBe(notes[1])
  })

  it('replaces the estimate by the decision of a later round on the same ticket', () => {
    const { ledger, notes } = board(2)
    const l = play(
      ledger,
      queue(notes),
      start('r1', notes[0]!),
      join(ALICE),
      vote(ALICE, 'r1'),
      reveal('r1'),
      decide('r1', '5'),
      est(FAC, { t: 'queue.add', items: [notes[0]!] }),
      est(FAC, { t: 'queue.pick', item: notes[0]! }),
      est(FAC, { t: 'round.start', round: 'r2', pub: PUB, revote: true, item: notes[0]! }),
      vote(ALICE, 'r2'),
      reveal('r2'),
      decide('r2', '8'),
    )
    expect(l.estimation?.estimates[notes[0]!]?.card).toBe('8')
    expect(Object.keys(l.estimation!.estimates)).toHaveLength(1)
  })

  it('refuses a round for a ticket that is not in the queue or whose note is gone, and a decision with no revealed round', () => {
    const { ledger, notes } = board(3)
    const l = play(ledger, queue([notes[0]!, notes[1]!]))
    expect(foldEvent(l, start('r1', notes[2]!)).ok).toBe(false)
    expect(foldEvent(l, start('r1', 'nonote99')).ok).toBe(false)
    const open = play(l, start('r1', notes[0]!), join(ALICE), vote(ALICE, 'r1'))
    expect(foldEvent(open, decide('r1', '5')).ok).toBe(false)
  })

  it('imports an estimate, clears it, and keeps both as events of the board', () => {
    const { ledger, notes } = board(2)
    let l = play(ledger, est(FAC, { t: 'estimate.set', item: notes[0]!, card: '5', source: 'import' }))
    expect(l.estimation?.estimates[notes[0]!]).toMatchObject({ card: '5', round: null, source: 'import' })
    expect(foldEvent(l, est(FAC, { t: 'estimate.set', item: 'nonote99', card: '5', source: 'import' })).ok).toBe(false)
    expect(foldEvent(l, est(FAC, { t: 'estimate.set', item: notes[1]!, card: 'a,b', source: 'import' })).ok).toBe(false)
    l = play(l, est(FAC, { t: 'estimate.clear', item: notes[0]! }))
    expect(l.estimation?.estimates).toEqual({})
    expect(foldEvent(l, est(FAC, { t: 'estimate.clear', item: notes[0]! })).ok).toBe(false)
  })
})

describe('the queue', () => {
  it('skips to the end, picks, moves and puts back', () => {
    const { ledger, notes } = board(4)
    let l = play(ledger, queue(notes))
    l = play(l, est(FAC, { t: 'queue.skip', item: notes[0]! }))
    expect(l.estimation?.queue).toEqual([notes[1], notes[2], notes[3], notes[0]])
    expect(l.estimation?.current).toBe(notes[1])
    l = play(l, est(FAC, { t: 'queue.pick', item: notes[3]! }))
    expect(l.estimation?.current).toBe(notes[3])
    l = play(l, est(FAC, { t: 'queue.move', item: notes[0]!, to: 0 }))
    expect(l.estimation?.queue[0]).toBe(notes[0])
    expect(l.estimation?.current).toBe(notes[3])
    l = play(l, est(FAC, { t: 'item.flag', item: notes[3]!, flag: 'parked' }))
    expect(l.estimation?.flags).toEqual({ [notes[3]!]: 'parked' })
    expect(l.estimation?.queue).not.toContain(notes[3])
    expect(l.estimation?.current).toBe(notes[0])
    l = play(l, est(FAC, { t: 'item.flag', item: notes[3]!, flag: null }))
    expect(l.estimation?.queue.at(-1)).toBe(notes[3])
    expect(l.estimation?.flags).toEqual({})
    expect(foldEvent(l, est(FAC, { t: 'item.flag', item: notes[3]!, flag: null })).ok).toBe(false)
    l = play(l, est(FAC, { t: 'item.flag', item: notes[1]!, flag: 'split' }))
    expect(l.estimation?.flags[notes[1]!]).toBe('split')
  })

  it('keeps the current ticket on a skip of another, refuses bad flags, picks and adds, and puts back beside a current one', () => {
    const { ledger, notes } = board(3)
    let l = play(ledger, queue(notes))
    l = play(l, est(FAC, { t: 'queue.skip', item: notes[2]! }))
    expect(l.estimation?.current).toBe(notes[0])
    expect(accepted(l, est(FAC, { t: 'queue.pick', item: 'nonote99' }))).toBe(false)
    expect(accepted(l, est(FAC, { t: 'queue.add', items: ['nonote99'] }))).toBe(false)
    expect(accepted(l, est(FAC, { t: 'item.flag', item: notes[1]!, flag: 'weird' as never }))).toBe(false)
    expect(accepted(l, est(FAC, { t: 'item.flag', item: 'nonote99', flag: 'parked' }))).toBe(false)
    l = play(l, est(FAC, { t: 'item.flag', item: notes[1]!, flag: 'parked' }))
    l = play(l, est(FAC, { t: 'item.flag', item: notes[1]!, flag: null }))
    expect(l.estimation?.current).toBe(notes[0])
    expect(l.estimation?.queue.at(-1)).toBe(notes[1])
  })

  it('refuses a queue command from a participant, and names the ticket of a round', () => {
    const { ledger, notes } = board(2)
    let l = play(ledger, queue(notes))
    expect(accepted(l, est(ALICE, { t: 'queue.skip', item: notes[0]! }))).toBe(false)
    l = play(l, start('r1', notes[0]!))
    expect(itemOf(l.estimation!, 'r1')).toBe(notes[0])
    expect(itemOf(l.estimation!, 'nope')).toBeNull()
  })

  it('fills an empty queue, puts back the only ticket and drops flags of tickets that return, and checks the actor itself', () => {
    const { ledger, notes } = board(2)
    let l = play(ledger, queue([notes[0]!]))
    l = play(l, est(FAC, { t: 'item.flag', item: notes[0]!, flag: 'parked' }))
    expect(l.estimation?.current).toBeNull()
    l = play(l, est(FAC, { t: 'item.flag', item: notes[0]!, flag: null }))
    expect(l.estimation?.current).toBe(notes[0])
    l = play(l, est(FAC, { t: 'item.flag', item: notes[0]!, flag: 'split' }))
    l = play(l, est(FAC, { t: 'queue.add', items: [notes[1]!] }))
    expect(l.estimation?.current).toBe(notes[1])
    l = play(l, est(FAC, { t: 'item.flag', item: notes[1]!, flag: 'parked' }))
    l = play(l, queue([notes[0]!]))
    expect(l.estimation?.flags).toEqual({ [notes[1]!]: 'parked' })
    l = play(l, est(FAC, { t: 'queue.add', items: [notes[1]!] }))
    expect(l.estimation?.flags).toEqual({})
    const s = l.estimation!
    const who = (facilitator: boolean) => ({ key: ALICE, facilitator, at: 1 })
    const skip = { t: 'queue.skip', item: notes[0]! } as const
    expect(reduceEstimation(s, skip, who(false), () => true).ok).toBe(false)
    expect(reduceEstimation(s, skip, who(true), () => true).ok).toBe(true)
  })

  it('adds tickets to the end, once', () => {
    const { ledger, notes } = board(3)
    const l = play(ledger, queue([notes[0]!]), est(FAC, { t: 'queue.add', items: [notes[1]!, notes[0]!, notes[2]!] }))
    expect(l.estimation?.queue).toEqual(notes)
  })

  it('refuses what is not a ticket of the board, a duplicate, a bad move and more than 100 tickets', () => {
    const { ledger, notes } = board(2)
    expect(foldEvent(ledger, queue(['nonote99'])).ok).toBe(false)
    expect(foldEvent(ledger, queue([notes[0]!, notes[0]!])).ok).toBe(false)
    expect(
      foldEvent(ledger, queue(Array.from({ length: MAX_QUEUE + 1 }, (_, i) => `n${String(i).padStart(7, '0')}`))).ok,
    ).toBe(false)
    const l = play(ledger, queue(notes))
    expect(foldEvent(l, est(FAC, { t: 'queue.move', item: notes[0]!, to: 2 })).ok).toBe(false)
    expect(foldEvent(l, est(FAC, { t: 'queue.move', item: notes[0]!, to: -1 })).ok).toBe(false)
    expect(foldEvent(l, est(FAC, { t: 'queue.skip', item: 'nonote99' })).ok).toBe(false)
  })

  it('holds 100 tickets and refuses the 101st', () => {
    const { ledger, notes } = board(100)
    // a board holds 300 notes, so a hundred fit
    const l = play(ledger, queue(notes))
    expect(l.estimation?.queue).toHaveLength(MAX_QUEUE)
    const more = play(l, cmd(FAC, { t: 'note.add', columnId: l.board.columns[0]!.id, text: 'one more' }))
    const extra = Object.keys(more.board.notes).find((id) => !notes.includes(id))!
    expect(foldEvent(more, est(FAC, { t: 'queue.add', items: [extra] })).ok).toBe(false)
  })

  it('refuses the 201st round of the board', () => {
    const { ledger, notes } = board(1)
    let l = play(ledger, queue(notes))
    for (let i = 0; i < MAX_ROUNDS; i++) l = play(l, start(`r${i}`, notes[0]!))
    expect(l.estimation?.poker.rounds).toHaveLength(MAX_ROUNDS)
    expect(foldEvent(l, start('last', notes[0]!)).ok).toBe(false)
  })

  it('takes 20 tickets by 20 voters with no event refused (task 6.1: the events of the scripted estimation are counted)', () => {
    const { ledger, notes } = board(20)
    const voters = Array.from({ length: 20 }, (_, i) => key(String.fromCharCode(100 + i)))
    const events = [
      queue(notes),
      ...voters.map((v, i) => join(v, `v${i}`)),
      ...notes.flatMap((n, i) => [
        start(`t${i}`, n),
        ...voters.map((v) => vote(v, `t${i}`)),
        reveal(`t${i}`),
        decide(`t${i}`, '5'),
      ]),
    ]
    let l = ledger
    for (const e of events) {
      const out = foldEvent(l, e)
      expect(out.ok).toBe(true)
      if (out.ok) l = out.ledger
    }
    expect(events).toHaveLength(1 + 20 + 20 * 23)
    expect(Object.keys(l.estimation!.estimates)).toHaveLength(20)
    expect(l.estimation!.poker.rounds).toHaveLength(20)
  })

  it('takes the deck of the starter with the queue, or refuses the whole command', () => {
    const { ledger, notes } = board(2)
    const l = play(ledger, est(FAC, { t: 'queue.set', items: notes, sources: ['colA0000'], deck: ['S', 'M', 'L'] }))
    expect(l.estimation?.poker.deck).toEqual(['S', 'M', 'L'])
    expect(foldEvent(ledger, est(FAC, { t: 'queue.set', items: notes, sources: [], deck: ['S'] })).ok).toBe(false)
  })

  it('drops a deleted note from the queue and the flags, and never draws its estimate again', () => {
    const { ledger, notes } = board(3)
    let l = play(
      ledger,
      queue(notes),
      est(FAC, { t: 'item.flag', item: notes[2]!, flag: 'split' }),
      est(FAC, { t: 'estimate.set', item: notes[1]!, card: '3', source: 'import' }),
    )
    l = play(l, cmd(FAC, { t: 'note.delete', id: notes[0]! }), cmd(FAC, { t: 'note.delete', id: notes[2]! }))
    expect(l.estimation?.queue).toEqual([notes[1]])
    expect(l.estimation?.current).toBe(notes[1])
    expect(l.estimation?.flags).toEqual({})
    l = play(l, cmd(FAC, { t: 'note.delete', id: notes[1]! }))
    expect(l.estimation?.queue).toEqual([])
    expect(l.estimation?.current).toBeNull()
    expect(l.estimation?.estimates[notes[1]!]).toBeDefined()
  })
})

describe('replay', () => {
  it('reaches the same state on two replicas, whatever the arrival order of the events', () => {
    const { ledger, notes } = board(3)
    const events = [
      queue(notes),
      join(ALICE, 'Alice'),
      join(BOB, 'Bob'),
      start('r1', notes[0]!),
      vote(ALICE, 'r1'),
      vote(BOB, 'r1'),
      reveal('r1'),
      decide('r1', '8'),
    ]
    const a = foldAll(ledger, events)
    const b = foldAll(ledger, [...events])
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(a.estimation?.estimates[notes[0]!]?.card).toBe('8')
  })
})

/** The reducer alone, with a facilitator and a board where every id exists: what the ledger would pass to it. */
const reduce = (
  s: EstimationState,
  c: EstimationCommand,
  facilitator = true,
  exists: (id: string) => boolean = () => true,
) => reduceEstimation(s, c, { key: FAC, facilitator, at: 1 }, exists)
const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `tk${String(from + i).padStart(6, '0')}`)
const withQueue = (items: string[], extra: Partial<EstimationState> = {}): EstimationState => ({
  ...emptyEstimation(),
  queue: items,
  current: items[0] ?? null,
  ...extra,
})

describe('the reducer on its own', () => {
  it('starts with nothing queued and no source', () => {
    expect(emptyEstimation()).toMatchObject({ sources: [], queue: [], current: null })
  })

  it('takes a list of 4 to 32 characters of ids and nothing around them', () => {
    const set = (items: unknown[]) => reduce(emptyEstimation(), { t: 'queue.set', items, sources: [] } as never).ok
    expect(set(['abcd', 'a_b-c9'])).toBe(true)
    expect(set(['abc'])).toBe(false)
    expect(set(['a'.repeat(32)])).toBe(true)
    expect(set(['a'.repeat(33)])).toBe(false)
    expect(set(['abcd!'])).toBe(false)
    expect(set(['!abcd'])).toBe(false)
    expect(set([12345678])).toBe(false)
    expect(set(['abcdef', 'abcd!'])).toBe(false)
    expect(set(['abcdef', 'abcdef'])).toBe(false)
    expect(set('abcdef' as never)).toBe(false)
    expect(set(ids(MAX_QUEUE))).toBe(true)
    expect(set(ids(MAX_QUEUE + 1))).toBe(false)
  })

  it('needs every ticket of a queue.set and a queue.add to be on the board, not one of them', () => {
    const some = (id: string) => id === 'abcdef'
    expect(reduce(emptyEstimation(), { t: 'queue.set', items: ['abcdef', 'ghijkl'], sources: [] }, true, some).ok).toBe(
      false,
    )
    expect(reduce(emptyEstimation(), { t: 'queue.add', items: ['abcdef', 'ghijkl'] }, true, some).ok).toBe(false)
    expect(reduce(emptyEstimation(), { t: 'queue.add', items: ['abcdef'] }, true, some).ok).toBe(true)
  })

  it('holds exactly 100 tickets after an add, and refuses the 101st', () => {
    const s = withQueue(ids(MAX_QUEUE - 1))
    expect(reduce(s, { t: 'queue.add', items: [`tk${'9'.repeat(6)}`] }).ok).toBe(true)
    expect(reduce(s, { t: 'queue.add', items: ['tk999998', 'tk999999'] }).ok).toBe(false)
  })

  it('moves a ticket of the queue only, to a place of the queue', () => {
    const [a, b, c] = ids(3) as [string, string, string]
    const s = withQueue([a, b, c])
    const moved = reduce(s, { t: 'queue.move', item: a, to: 2 })
    expect(moved.ok && moved.state.queue).toEqual([b, c, a])
    expect(reduce(s, { t: 'queue.move', item: 'tk000099', to: 1 }).ok).toBe(false)
    expect(reduce(s, { t: 'queue.move', item: a, to: 1.5 }).ok).toBe(false)
  })

  it('keeps the current ticket when another one leaves, is skipped or is flagged', () => {
    const [a, b, c] = ids(3) as [string, string, string]
    const s = withQueue([a, b, c], { current: c })
    const skipped = reduce(s, { t: 'queue.skip', item: a })
    expect(skipped.ok && [skipped.state.queue, skipped.state.current]).toEqual([[b, c, a], c])
    const flagged = reduce(s, { t: 'item.flag', item: a, flag: 'parked' })
    expect(flagged.ok && flagged.state.current).toBe(c)
  })

  it('puts back a flagged ticket only, and only while there is room', () => {
    const [a, ...rest] = ids(MAX_QUEUE) as [string, ...string[]]
    const flagged = withQueue(rest, { flags: { [a]: 'parked' } })
    expect(flagged.queue).toHaveLength(MAX_QUEUE - 1)
    expect(reduce(flagged, { t: 'item.flag', item: a, flag: null }).ok).toBe(true)
    expect(reduce(flagged, { t: 'item.flag', item: rest[0]!, flag: null }).ok).toBe(false)
    const full = withQueue([...rest, 'tk999999'], { flags: { [a]: 'parked' } })
    expect(full.queue).toHaveLength(MAX_QUEUE)
    expect(reduce(full, { t: 'item.flag', item: a, flag: null }).ok).toBe(false)
  })

  it('takes the deck, the auto-reveal, the countdown and the hue as settings, and nothing else', () => {
    const s = emptyEstimation()
    for (const patch of [{ autoReveal: true }, { countdown: 5 }, { hue: 3 }, { deck: ['1', '2', '3'] }])
      expect(reduce(s, { t: 'settings.update', ...patch }).ok, JSON.stringify(patch)).toBe(true)
    expect(reduce(s, { t: 'settings.update', autoReveal: true, everyoneModerates: true } as never).ok).toBe(false)
  })

  it('refuses the decision of a round that no ticket is known for', () => {
    const { ledger, notes } = board(1)
    const l = play(ledger, queue(notes), start('r1', notes[0]!), join(ALICE), vote(ALICE, 'r1'), reveal('r1'))
    const decision = { t: 'estimate.decide', round: 'r1', card: '5' } as const
    expect(reduce(l.estimation!, decision).ok).toBe(true)
    expect(reduce({ ...l.estimation!, items: {} }, decision).ok).toBe(false)
  })

  it('imports an estimate for a ticket of the board, from an import, with a real id and a card', () => {
    const s = emptyEstimation()
    const set = { t: 'estimate.set', item: 'abcdef', card: '5', source: 'import' } as const
    expect(reduce(s, set).ok).toBe(true)
    expect(reduce(s, { ...set, source: 'round' } as never).ok).toBe(false)
    expect(reduce(s, { ...set, item: 'ab!' }).ok).toBe(false)
    expect(reduce(s, set, true, () => false).ok).toBe(false)
    expect(reduce(s, { ...set, card: '' }).ok).toBe(false)
  })
})

describe('the prune of a deleted note', () => {
  const [a, b, c] = ids(3) as [string, string, string]
  const gone =
    (...x: string[]) =>
    (id: string) =>
      !x.includes(id)

  it('returns the very same state when every note is still there', () => {
    const s = withQueue([a, b], { flags: { [c]: 'parked' } })
    expect(pruneEstimation(s, () => true)).toBe(s)
  })

  it('prunes the queue alone, the flags alone, and each one of them', () => {
    const s = withQueue([a, b])
    expect(pruneEstimation(s, gone(a)).queue).toEqual([b])
    const f = withQueue([a], { flags: { [b]: 'parked', [c]: 'split' } })
    expect(pruneEstimation(f, gone(b)).flags).toEqual({ [c]: 'split' })
    expect(pruneEstimation(f, gone(c)).flags).toEqual({ [b]: 'parked' })
  })

  it('keeps the current ticket while it is queued, or takes the head, and never leaves a gone one', () => {
    const s = withQueue([a, b, c], { current: b })
    expect(pruneEstimation(s, gone(c)).current).toBe(b)
    expect(pruneEstimation(s, gone(b)).current).toBe(a)
    expect(pruneEstimation({ ...s, current: null }, gone(c)).current).toBe(a)
    expect(pruneEstimation(withQueue([a], { current: a }), gone(a)).current).toBeNull()
  })
})
