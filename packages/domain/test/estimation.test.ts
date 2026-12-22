import { describe, expect, it } from 'vitest'
import {
  type Command,
  COUNTDOWN_MAX,
  DEFAULT_DECK,
  DEFAULT_VELOCITY,
  emptyLedger,
  ESTIMATE_FIELD_MAX,
  isJiraSite,
  STORY_TYPE_MAX,
  emptyPoker,
  type EventBody,
  foldAll,
  foldEvent,
  isPrivileged,
  isValidDeck,
  type Ledger,
  MAX_ROUNDS,
  MAX_SEATS,
  MAX_STORIES,
  type PokerCommand,
  type PokerState,
  reducePoker,
  STORY_BATCH_BYTES,
  STORY_BATCH_MAX,
  STORY_TITLE_MAX,
  VOTER_CAP,
  type VerifiedEvent,
} from '../src'

const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const key = (c: string, n = 43) => c.repeat(n).slice(0, n)
const FAC = key('f')
const ALICE = key('a')
const BOB = key('b')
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
const poker = (author: string, cmd: PokerCommand) => ev(author, { t: 'poker', cmd })
const genesis = (kind?: 'poker') => ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC, ...(kind ? { kind } : {}) })
const room = (): Ledger => foldAll(emptyLedger(roomId), [genesis('poker')])
const play = (events: VerifiedEvent[], from: Ledger = room()) => foldAll(from, events)
const state = (l: Ledger): PokerState => l.poker!

const join = (author: string, name = 'x') => poker(author, { t: 'seat.join', name })
const start = (round = 'r1', author = FAC) => poker(author, { t: 'round.start', round, pub: PUB })
const vote = (author: string, round = 'r1', s = sealed()) => poker(author, { t: 'vote.seal', round, sealed: s })
const reveal = (round = 'r1', author = FAC) => poker(author, { t: 'round.reveal', round, key: REVEAL })

describe('a poker room (ledger)', () => {
  it('is made by a genesis that names its kind, and nothing else changes for a board', () => {
    const l = room()
    expect(l.kind).toBe('poker')
    expect(state(l)).toEqual(emptyPoker())
    const board = foldAll(emptyLedger(roomId), [genesis()])
    expect(board.kind).toBeUndefined()
    expect(board.poker).toBeUndefined()
    expect(Object.keys(board).sort()).toEqual(Object.keys(emptyLedger(roomId)).sort())
  })

  it('ignores a second genesis, whatever its kind, and a poker command before any genesis', () => {
    expect(foldEvent(room(), genesis())).toMatchObject({ ok: false, reason: 'duplicate-genesis' })
    expect(foldEvent(emptyLedger(roomId), join(ALICE))).toMatchObject({ ok: false, reason: 'no-genesis' })
    const boardThenPoker = foldAll(emptyLedger(roomId), [genesis()])
    expect(foldEvent(boardThenPoker, genesis('poker'))).toMatchObject({ ok: false, reason: 'duplicate-genesis' })
  })

  it('ignores an event of the other kind: a board command in a poker room, a poker command on a board', () => {
    const column = emptyLedger(roomId).board.columns[0]!.id
    const note = ev(ALICE, {
      t: 'cmd',
      cmd: { t: 'note.add', columnId: column, text: 'hi' },
      name: null,
      showName: false,
    })
    expect(foldEvent(room(), note)).toMatchObject({ ok: false, reason: 'forbidden' })
    const board = foldAll(emptyLedger(roomId), [genesis()])
    const out = foldEvent(board, join(ALICE))
    expect(out).toMatchObject({ ok: false, reason: 'forbidden' })
    expect(out.ledger).toBe(board)
  })

  it('lets role events work as on a board', () => {
    const l = play([ev(FAC, { t: 'role.delegate', key: ALICE }), join(ALICE, 'Ann'), start('r1', ALICE)])
    expect(l.facilitators).toEqual([FAC, ALICE])
    expect(state(l).rounds).toHaveLength(1)
  })

  it('treats the moderator commands as privileged and seating and voting as open', () => {
    expect(isPrivileged({ t: 'poker', cmd: { t: 'round.start', round: 'r1', pub: PUB } })).toBe(true)
    expect(isPrivileged({ t: 'poker', cmd: { t: 'round.reveal', round: 'r1', key: REVEAL } })).toBe(true)
    expect(isPrivileged({ t: 'poker', cmd: { t: 'settings.update', autoReveal: true } })).toBe(true)
    expect(isPrivileged({ t: 'poker', cmd: { t: 'seat.join', name: 'x' } })).toBe(false)
    expect(isPrivileged({ t: 'poker', cmd: { t: 'vote.seal', round: 'r1', sealed: sealed() } })).toBe(false)
  })

  it('ignores a round, a reveal and a setting from a participant', () => {
    const l = play([join(ALICE, 'Ann')])
    expect(foldEvent(l, start('r1', ALICE))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    // The reducer says no by itself, whoever calls it.
    for (const cmd of [
      { t: 'round.start', round: 'r1', pub: PUB },
      { t: 'settings.update', autoReveal: true },
      { t: 'round.reveal', round: 'r1', key: REVEAL },
    ] as const)
      expect(reducePoker(emptyPoker(), cmd, { key: ALICE, moderator: false, at: 0 })).toEqual({ ok: false })
    expect(reducePoker(emptyPoker(), { t: 'seat.join', name: 'Ann' }, { key: ALICE, moderator: false, at: 0 }).ok).toBe(
      true,
    )
    expect(foldEvent(l, poker(ALICE, { t: 'settings.update', autoReveal: true }))).toMatchObject({
      ok: false,
      reason: 'not-facilitator',
    })
    const open = play([start(), vote(ALICE)], l)
    expect(foldEvent(open, reveal('r1', ALICE))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })
})

describe('seats', () => {
  it('seat in log order; a name is trimmed and cut, a second join renames', () => {
    const l = play([join(ALICE, '  Ann  '), join(BOB, 'B'.repeat(60)), join(ALICE, 'Anna')])
    expect(state(l).seats).toEqual([
      { key: ALICE, name: 'Anna', voter: true },
      { key: BOB, name: 'B'.repeat(24), voter: true },
    ])
  })

  it('says why a command is ignored', () => {
    expect(foldEvent(room(), vote(ALICE))).toMatchObject({ ok: false, reason: 'invalid' })
    expect(emptyPoker()).toMatchObject({ autoReveal: false, seats: [], rounds: [], deck: DEFAULT_DECK })
  })

  it('ignores an empty name', () => {
    expect(foldEvent(room(), join(ALICE, '   '))).toMatchObject({ ok: false })
    expect(
      reducePoker(
        emptyPoker(),
        { t: 'seat.join', name: 3 as unknown as string },
        { key: ALICE, moderator: false, at: 0 },
      ),
    ).toEqual({ ok: false })
  })

  it('the first 20 seats vote, later ones watch, and the seats stop at the connection cap', () => {
    const keys = Array.from({ length: MAX_SEATS + 1 }, (_, i) => key(String.fromCharCode(65 + i), 43))
    let l = room()
    for (const [i, k] of keys.entries())
      l = foldEvent(l, ev(k, { t: 'poker', cmd: { t: 'seat.join', name: `P${i}` } })).ledger
    const seats = state(l).seats
    expect(seats).toHaveLength(MAX_SEATS)
    expect(seats.filter((s) => s.voter)).toHaveLength(VOTER_CAP)
    expect(seats[VOTER_CAP - 1]!.voter).toBe(true)
    expect(seats[VOTER_CAP]!.voter).toBe(false)
    // The 21st voter's card does not count, its seat stays.
    const withRound = foldAll(foldEvent(l, start()).ledger, [vote(keys[VOTER_CAP]!), vote(keys[0]!)])
    expect(Object.keys(state(withRound).rounds[0]!.ballots)).toEqual([keys[0]])
  })

  it('a renamed seat keeps its place and its role after the cap is reached', () => {
    const keys = Array.from({ length: VOTER_CAP + 1 }, (_, i) => key(String.fromCharCode(65 + i), 43))
    let l = room()
    for (const k of keys) l = foldEvent(l, ev(k, { t: 'poker', cmd: { t: 'seat.join', name: 'p' } })).ledger
    l = foldEvent(l, ev(keys[VOTER_CAP]!, { t: 'poker', cmd: { t: 'seat.join', name: 'later' } })).ledger
    expect(state(l).seats[VOTER_CAP]).toEqual({ key: keys[VOTER_CAP], name: 'later', voter: false })
  })
})

describe('settings and decks', () => {
  it('validates a deck: 2 to 24 different cards of 1 to 6 characters', () => {
    expect(isValidDeck(DEFAULT_DECK)).toBe(true)
    expect(isValidDeck(['S', 'M'])).toBe(true)
    expect(isValidDeck(['☕', 'XXL', '123456'])).toBe(true)
    for (const bad of [
      [],
      ['1'],
      ['1', '1'],
      ['1', ''],
      ['1', ' 2'],
      ['1', '1234567'],
      ['1', 'a,b'],
      ['1', 'a\nb'],
      ['1', 2],
      'x',
      null,
      Array.from({ length: 25 }, (_, i) => `c${i}`),
    ]) {
      expect(isValidDeck(bad)).toBe(false)
    }
    expect(isValidDeck(Array.from({ length: 24 }, (_, i) => `c${i}`))).toBe(true)
  })

  it('the moderator sets the deck and the next round freezes it; a bad deck or flag is ignored', () => {
    const l = play([
      poker(FAC, { t: 'settings.update', deck: ['S', 'M', 'L'] }),
      start('r1'),
      poker(FAC, { t: 'settings.update', deck: ['1', '2'], autoReveal: true }),
      start('r2'),
    ])
    // Nobody voted in r1, so it follows the deck chosen after it opened; a round with a card in it keeps its own.
    expect(state(l).rounds.map((r) => r.deck)).toEqual([
      ['1', '2'],
      ['1', '2'],
    ])
    const voted = play([
      join(FAC),
      poker(FAC, { t: 'settings.update', deck: ['S', 'M', 'L'] }),
      start('r1'),
      vote(FAC),
      poker(FAC, { t: 'settings.update', deck: ['1', '2'] }),
      start('r2'),
    ])
    expect(state(voted).rounds.map((r) => r.deck)).toEqual([
      ['S', 'M', 'L'],
      ['1', '2'],
    ])
    expect(state(voted).deck).toEqual(['1', '2'])
    // A settings update without a deck leaves the round's deck alone; so does one with no round yet.
    expect(state(play([start('r1'), poker(FAC, { t: 'settings.update', autoReveal: true })])).rounds[0]!.deck).toEqual(
      DEFAULT_DECK,
    )
    expect(state(play([poker(FAC, { t: 'settings.update', deck: ['1', '2'] })])).rounds).toEqual([])
    expect(state(l).autoReveal).toBe(true)
    expect(foldEvent(room(), poker(FAC, { t: 'settings.update', deck: ['1', '1'] })).ok).toBe(false)
    expect(foldEvent(room(), poker(FAC, { t: 'settings.update', autoReveal: 'yes' as unknown as boolean })).ok).toBe(
      false,
    )
    expect(state(foldEvent(room(), poker(FAC, { t: 'settings.update' })).ledger).deck).toEqual(DEFAULT_DECK)
  })
})

describe('countdown and quick-estimate settings (task 3.3)', () => {
  const settings = (cmd: Partial<Extract<PokerCommand, { t: 'settings.update' }>>) =>
    poker(FAC, { t: 'settings.update', ...cmd })

  it("start off, are the moderator's alone and take whole seconds from 0 to the ceiling", () => {
    expect(emptyPoker()).toMatchObject({ countdown: 0, quick: false })
    expect(isPrivileged(settings({ countdown: 30 }).body)).toBe(true)
    expect(state(play([settings({ countdown: 30, quick: true })]))).toMatchObject({ countdown: 30, quick: true })
    expect(state(play([settings({ countdown: 30 }), settings({ countdown: 0 })])).countdown).toBe(0)
    expect(state(play([settings({ countdown: COUNTDOWN_MAX })])).countdown).toBe(COUNTDOWN_MAX)
    expect(foldEvent(room(), poker(ALICE, { t: 'settings.update', countdown: 30 })).ok).toBe(false)
    for (const bad of [-1, COUNTDOWN_MAX + 1, 1.5, Number.NaN, '30' as unknown as number])
      expect(foldEvent(room(), settings({ countdown: bad })).ok).toBe(false)
    expect(foldEvent(room(), settings({ quick: 'yes' as unknown as boolean })).ok).toBe(false)
  })

  it('a setting left out keeps the other', () => {
    const l = play([settings({ countdown: 30, quick: true }), settings({ autoReveal: true })])
    expect(state(l)).toMatchObject({ countdown: 30, quick: true, autoReveal: true })
    expect(state(play([settings({ countdown: 30, quick: true }), settings({ quick: false })]))).toMatchObject({
      countdown: 30,
      quick: false,
    })
  })

  it('a round freezes its countdown and the time of the event that opened it', () => {
    const open = start('r1')
    const l = play([settings({ countdown: 45 }), open, settings({ countdown: 10 }), start('r2')])
    expect(state(l).rounds.map((r) => r.countdown)).toEqual([45, 10])
    expect(state(l).rounds[0]!.at).toBe(open.at)
  })

  it('with auto-reveal and a countdown the reveal is allowed before everyone voted: the end of the countdown is the other way to reveal', () => {
    const l = play([
      settings({ autoReveal: true, countdown: 30 }),
      join(ALICE, 'Ann'),
      join(BOB, 'Bob'),
      start(),
      vote(ALICE),
    ])
    expect(foldEvent(l, reveal()).ok).toBe(true)
    const none = play([settings({ autoReveal: true }), join(ALICE, 'Ann'), join(BOB, 'Bob'), start(), vote(ALICE)])
    expect(foldEvent(none, reveal()).ok).toBe(false)
  })
})

describe('rounds', () => {
  it('opens a round with its key and deck, once per id, up to the cap', () => {
    const l = play([start('r1'), start('r1'), start('r2')])
    expect(state(l).rounds.map((r) => [r.id, r.opener, r.pub, r.revealKey, r.revote])).toEqual([
      ['r1', FAC, PUB, null, false],
      ['r2', FAC, PUB, null, false],
    ])
    // A re-vote says so, except for the first round, which has nothing to vote again on.
    const again = play([
      poker(FAC, { t: 'round.start', round: 'r1', pub: PUB, revote: true }),
      poker(FAC, { t: 'round.start', round: 'r2', pub: PUB, revote: true }),
      poker(FAC, { t: 'round.start', round: 'r3', pub: PUB, revote: false }),
    ])
    expect(state(again).rounds.map((r) => r.revote)).toEqual([false, true, false])
    expect(
      foldEvent(room(), poker(FAC, { t: 'round.start', round: 'r1', pub: PUB, revote: 'yes' as unknown as boolean }))
        .ok,
    ).toBe(false)
    expect(foldEvent(room(), start('bad id')).ok).toBe(false)
    expect(foldEvent(room(), poker(FAC, { t: 'round.start', round: 'r1', pub: 'short' })).ok).toBe(false)
    let many = room()
    for (let i = 0; i < MAX_ROUNDS + 5; i++) many = foldEvent(many, start(`r${i}`)).ledger
    expect(state(many).rounds).toHaveLength(MAX_ROUNDS)
  })

  it('one card per voter: the last card replaces the earlier one, only in the current round, only from a voter', () => {
    const l = play([
      join(ALICE, 'Ann'),
      join(BOB, 'Bob'),
      start('r1'),
      vote(ALICE, 'r1', sealed('a')),
      vote(ALICE, 'r1', sealed('b')),
      vote(BOB, 'r1', sealed('c')),
    ])
    expect(state(l).rounds[0]!.ballots).toEqual({ [ALICE]: sealed('b'), [BOB]: sealed('c') })
    expect(foldEvent(l, vote(ALICE, 'r0')).ok).toBe(false)
    expect(foldEvent(l, vote(key('z'), 'r1')).ok).toBe(false)
    expect(foldEvent(l, poker(ALICE, { t: 'vote.seal', round: 'r1', sealed: 'tiny' })).ok).toBe(false)
    expect(foldEvent(play([join(ALICE, 'Ann')]), vote(ALICE)).ok).toBe(false)
    const next = foldAll(l, [start('r2')])
    expect(foldEvent(next, vote(ALICE, 'r1')).ok).toBe(false)
    expect(foldEvent(next, vote(ALICE, 'r2')).ok).toBe(true)
  })

  it('reveals with the key of the opener, once; a late change is refused after it', () => {
    const l = play([join(ALICE, 'Ann'), start(), vote(ALICE), reveal()])
    expect(state(l).rounds[0]!.revealKey).toBe(REVEAL)
    expect(foldEvent(l, vote(ALICE, 'r1', sealed('z')))).toMatchObject({ ok: false })
    expect(foldEvent(l, reveal())).toMatchObject({ ok: false })
    expect(state(l).rounds[0]!.ballots[ALICE]).toBe(sealed())
  })

  it('refuses a reveal of nothing, of another round, with a bad key, or by another moderator than the opener', () => {
    const open = play([join(ALICE, 'Ann'), start(), ev(FAC, { t: 'role.delegate', key: BOB })])
    expect(foldEvent(open, reveal()).ok).toBe(false)
    const voted = foldAll(open, [vote(ALICE)])
    expect(foldEvent(voted, reveal('r2')).ok).toBe(false)
    expect(foldEvent(voted, poker(FAC, { t: 'round.reveal', round: 'r1', key: 'bad' })).ok).toBe(false)
    expect(foldEvent(voted, reveal('r1', BOB)).ok).toBe(false)
    expect(foldEvent(room(), reveal()).ok).toBe(false)
  })

  it('with auto-reveal on, refuses the reveal until every voter has a card; observers are not waited for', () => {
    const keys = Array.from({ length: VOTER_CAP + 1 }, (_, i) => key(String.fromCharCode(65 + i), 43))
    let l = foldAll(room(), [
      poker(FAC, { t: 'settings.update', autoReveal: true }),
      ...keys.map((k) => join(k)),
      start(),
    ])
    for (const k of keys.slice(0, VOTER_CAP - 1)) l = foldEvent(l, vote(k)).ledger
    expect(foldEvent(l, reveal()).ok).toBe(false)
    l = foldEvent(l, vote(keys[VOTER_CAP - 1]!)).ledger
    expect(foldEvent(l, reveal()).ok).toBe(true)
  })

  it('replays to the same state on two replicas, whatever the cut', () => {
    const events = [
      join(ALICE, 'Ann'),
      join(BOB, 'Bob'),
      start(),
      vote(ALICE, 'r1', sealed('a')),
      vote(BOB, 'r1', sealed('b')),
      vote(BOB, 'r1', sealed('c')),
      reveal(),
      start('r2'),
      vote(ALICE, 'r2'),
    ]
    const all = [genesis('poker'), ...events]
    const a = foldAll(emptyLedger(roomId), all)
    const b = all.reduce((l, e) => foldEvent(l, e).ledger, emptyLedger(roomId))
    expect(state(b)).toEqual(state(a))
    expect(JSON.parse(JSON.stringify(state(a)))).toEqual(state(a))
    // Ignored events leave no trace: junk in between changes nothing.
    const noisy = foldAll(emptyLedger(roomId), [all[0]!, vote(key('z'), 'r9'), ...all.slice(1), vote(ALICE, 'r1')])
    expect(state(noisy)).toEqual(state(a))
  })
})

describe('the estimate of a round (poker-design-v2)', () => {
  const decide = (card: string, round = 'r1', author = FAC) => poker(author, { t: 'estimate.decide', round, card })
  const revealed = () => play([join(ALICE, 'Ann'), join(BOB, 'Bob'), start(), vote(ALICE), reveal()])
  const decidedOf = (l: Ledger) => state(l).rounds.map((r) => r.decided)

  it("is the moderator's alone: a voter's decision is ignored by every replica", () => {
    const l = revealed()
    expect(isPrivileged({ t: 'poker', cmd: { t: 'estimate.decide', round: 'r1', card: '5' } })).toBe(true)
    expect(foldEvent(l, decide('5', 'r1', ALICE))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(foldEvent(l, decide('5', 'r1', BOB)).ok).toBe(false)
    expect(foldEvent(l, decide('5', 'r1', key('z'))).ok).toBe(false)
    expect(decidedOf(l)).toEqual([null])
    expect(
      reducePoker(state(l), { t: 'estimate.decide', round: 'r1', card: '5' }, { key: ALICE, moderator: false, at: 0 })
        .ok,
    ).toBe(false)
  })

  it('keeps one card of the deck for a revealed round, once', () => {
    const l = foldAll(revealed(), [decide('5')])
    expect(decidedOf(l)).toEqual(['5'])
    // A second decision, even the same card, is ignored: it is once per round.
    expect(foldEvent(l, decide('8')).ok).toBe(false)
    expect(foldEvent(l, decide('5')).ok).toBe(false)
    expect(decidedOf(foldAll(l, [decide('8')]))).toEqual(['5'])
  })

  it('refuses a card that is not in the deck, an empty or a wrong-typed card', () => {
    const l = revealed()
    for (const card of ['4', '', '5 ', 'XL', '55555']) expect(foldEvent(l, decide(card)).ok, card).toBe(false)
    expect(foldEvent(l, decide(5 as unknown as string)).ok).toBe(false)
    expect(foldEvent(l, decide(null as unknown as string)).ok).toBe(false)
    // Every card of the deck is a card to decide, the question mark and the coffee included: the screen offers only the suggestion.
    for (const card of DEFAULT_DECK) expect(foldEvent(l, decide(card)).ok, card).toBe(true)
  })

  it("uses the deck the round froze, not the room's current one", () => {
    const l = play([
      join(ALICE, 'Ann'),
      poker(FAC, { t: 'settings.update', deck: ['S', 'M'] }),
      start('r1'),
      vote(ALICE),
      reveal(),
      poker(FAC, { t: 'settings.update', deck: ['1', '2'] }),
    ])
    expect(foldEvent(l, decide('S')).ok).toBe(true)
    expect(foldEvent(l, decide('1')).ok).toBe(false)
  })

  it('needs a revealed round: nothing to decide before the reveal, before any round, or in an older round', () => {
    const open = play([join(ALICE, 'Ann'), start(), vote(ALICE)])
    expect(foldEvent(open, decide('5')).ok).toBe(false)
    expect(foldEvent(room(), decide('5')).ok).toBe(false)
    const next = foldAll(revealed(), [start('r2')])
    expect(foldEvent(next, decide('5', 'r1')).ok).toBe(false)
    expect(foldEvent(next, decide('5', 'r2')).ok).toBe(false)
    expect(foldEvent(revealed(), decide('5', 'r2')).ok).toBe(false)
  })

  it('is cleared by the next round, and the older round keeps its estimate', () => {
    const l = foldAll(revealed(), [decide('8'), start('r2'), vote(ALICE, 'r2'), reveal('r2'), decide('3', 'r2')])
    expect(decidedOf(l)).toEqual(['8', '3'])
    const again = foldAll(revealed(), [decide('8'), start('r2')])
    expect(decidedOf(again)).toEqual(['8', null])
    expect(foldEvent(again, decide('5', 'r2')).ok).toBe(false)
  })

  it('replays to the same state on two replicas, in any cut, and junk in between leaves no trace', () => {
    const events = [
      join(ALICE, 'Ann'),
      start(),
      vote(ALICE),
      reveal(),
      decide('8'),
      decide('5'),
      decide('3', 'r1', ALICE),
      start('r2'),
    ]
    const all = [genesis('poker'), ...events]
    const a = foldAll(emptyLedger(roomId), all)
    const b = all.reduce((l, e) => foldEvent(l, e).ledger, emptyLedger(roomId))
    expect(state(b)).toEqual(state(a))
    expect(JSON.parse(JSON.stringify(state(a)))).toEqual(state(a))
    expect(decidedOf(a)).toEqual(['8', null])
    const noisy = foldAll(emptyLedger(roomId), [all[0]!, decide('5', 'r1', ALICE), ...all.slice(1)])
    expect(state(noisy)).toEqual(state(a))
  })
})

describe("an older client's card colour (poker-design-v2)", () => {
  it('is ignored: the deck and the flag of the same event count, the room has no colour of its own, and a bad value breaks nothing', () => {
    const events = [
      poker(FAC, { t: 'settings.update', deck: ['S', 'M'], hue: 140 }),
      poker(FAC, { t: 'settings.update', autoReveal: true, hue: 9 as number }),
      join(ALICE, 'Ann'),
      start(),
    ]
    const l = foldAll(room(), events)
    expect(state(l)).toMatchObject({ deck: ['S', 'M'], autoReveal: true })
    expect('hue' in state(l)).toBe(false)
    expect(state(events.reduce((x, e) => foldEvent(x, e).ledger, room()))).toEqual(state(l))
  })
})

describe('everyone moderates, and the moderator role moves (scrum-poker 2.2)', () => {
  const settings = (author: string, everyone: boolean | undefined) =>
    poker(author, { t: 'settings.update', ...(everyone === undefined ? {} : { everyone }) })
  const role = (author: string, t: 'role.handover' | 'role.revoke', k: string) => ev(author, { t, key: k })

  it('is off by default and refused when not a boolean', () => {
    expect(state(room()).everyone).toBe(false)
    expect(foldEvent(room(), settings(FAC, 'yes' as unknown as boolean)).ok).toBe(false)
    expect(state(foldEvent(room(), settings(FAC, undefined)).ledger).everyone).toBe(false)
    expect(state(play([settings(FAC, true), settings(FAC, undefined)])).everyone).toBe(true)
    expect(state(play([settings(FAC, true), settings(FAC, false)])).everyone).toBe(false)
  })

  it('lets any seat open a round, reveal its own and decide, but never change the settings or the roles', () => {
    const l = play([
      settings(FAC, true),
      join(ALICE, 'Ann'),
      join(BOB, 'Bob'),
      start('r1', ALICE),
      vote(BOB),
      poker(ALICE, { t: 'round.reveal', round: 'r1', key: REVEAL }),
    ])
    expect(state(l).rounds[0]).toMatchObject({ opener: ALICE })
    expect(state(l).rounds[0]!.revealKey).toBe(REVEAL)
    expect(
      state(foldEvent(l, poker(BOB, { t: 'estimate.decide', round: 'r1', card: '5' })).ledger).rounds[0]!.decided,
    ).toBe('5')
    expect(foldEvent(l, settings(BOB, false))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(foldEvent(l, poker(BOB, { t: 'settings.update', deck: ['1', '2'] }))).toMatchObject({
      ok: false,
      reason: 'not-facilitator',
    })
    expect(foldEvent(l, role(BOB, 'role.handover', BOB))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })

  it('lets nobody but the opener reveal, even when everyone moderates', () => {
    const l = play([settings(FAC, true), join(ALICE, 'Ann'), start('r1', ALICE), vote(ALICE)])
    expect(foldEvent(l, reveal('r1', BOB)).ok).toBe(false)
  })

  it('is closed again when the moderator switches it off, and a voter cannot reveal or decide again', () => {
    const l = play([settings(FAC, true), settings(FAC, false), join(ALICE, 'Ann')])
    expect(foldEvent(l, start('r1', ALICE))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })

  it('moves to another person by a handover: the moderator is the lead alone, and the creator takes it back with the facilitator link', () => {
    const l = play([join(ALICE, 'Ann'), role(FAC, 'role.handover', ALICE)])
    expect(l.lead).toBe(ALICE)
    // The creator stays a facilitator of the ledger (the link can take the role back), it just does not steer.
    expect(l.facilitators).toEqual([FAC, ALICE])
    expect(foldEvent(l, start('r1', ALICE)).ok).toBe(true)
    expect(foldEvent(l, start('r1', FAC))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(foldEvent(l, poker(FAC, { t: 'settings.update', autoReveal: true })).ok).toBe(false)
    const back = foldEvent(l, ev(FAC, { t: 'role.claim', key: FAC })).ledger
    expect(back.lead).toBe(FAC)
    expect(foldEvent(back, start('r1', ALICE)).ok).toBe(false)
    expect(foldEvent(back, start('r1', FAC)).ok).toBe(true)
    // A moderator that is not the creator is a voter again after the handover.
    const third = play([
      join(ALICE, 'Ann'),
      join(BOB, 'Bob'),
      role(FAC, 'role.handover', ALICE),
      role(ALICE, 'role.handover', BOB),
    ])
    expect(third.lead).toBe(BOB)
    expect(foldEvent(third, start('r1', ALICE))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(foldEvent(third, start('r1', BOB)).ok).toBe(true)
  })

  it('keeps every earlier lead as a facilitator on a board: only a poker room moves the role', () => {
    const b = foldAll(emptyLedger(roomId), [
      genesis(),
      role(FAC, 'role.handover', ALICE),
      role(ALICE, 'role.handover', BOB),
    ])
    expect(b.lead).toBe(BOB)
    expect(b.facilitators).toEqual([FAC, ALICE, BOB])
  })
})

describe('the story list of a poker room', () => {
  const add = (id: string, title = `Story ${id}`, author = FAC, extra: { key?: string } = {}) =>
    poker(author, { t: 'story.add', id, title, ...extra })
  const ids = (l: Ledger) => state(l).stories.map((x) => x.id)

  it('keeps the stories in the order they were added, and selects the first one', () => {
    const l = play([add('a'), add('b'), add('c')])
    expect(ids(l)).toEqual(['a', 'b', 'c'])
    expect(state(l).story).toBe('a')
  })

  it('keeps a title trimmed on one line and cut at 120 characters, and a tracker key apart', () => {
    const l = play([add('a', `  Pay\n   by   card ${'x'.repeat(200)}`, FAC, { key: 'PAY-12' })])
    const [story] = state(l).stories
    expect(story!.title.startsWith('Pay by card x')).toBe(true)
    expect([...story!.title]).toHaveLength(STORY_TITLE_MAX)
    expect(story!.key).toBe('PAY-12')
    expect(state(play([add('b', 'No key')])).stories[0]!.key).toBeNull()
  })

  it.each([
    ['an empty title', add('a', '   ')],
    ['a bad id', add('a b', 'T')],
    ['an id that is too long', add('a'.repeat(17), 'T')],
    ['a bad key', add('a', 'T', FAC, { key: 'pay-12' })],
    ['a key without a number', add('a', 'T', FAC, { key: 'PAY' })],
    ['a key that is too long', add('a', 'T', FAC, { key: 'ABCDEFGHIJKLMNOPQRSTU-1' })],
    ['a title that is not text', poker(FAC, { t: 'story.add', id: 'a', title: 5 as unknown as string })],
    ['a key that is not text', poker(FAC, { t: 'story.add', id: 'a', title: 'T', key: 5 as unknown as string })],
  ])('ignores %s', (_, event) => {
    expect(ids(play([event]))).toEqual([])
  })

  it('ignores an id or a key that is not text, and takes a key at the edges of the pattern', () => {
    expect(ids(play([poker(FAC, { t: 'story.add', id: 5 as unknown as string, title: 'T' })]))).toEqual([])
    expect(ids(play([poker(FAC, { t: 'story.add', id: 'a', title: 'T', key: null as unknown as string })]))).toEqual([])
    expect(
      ids(play([poker(FAC, { t: 'story.add', id: 'a', title: 'T', key: ['PAY-1'] as unknown as string })])),
    ).toEqual([])
    for (const good of ['AB-1', 'P1-1', 'ABCDEFGHIJKLMNOPQRST-1', 'PAY-123456789', 'A0-0', 'MY_APP-12', 'A_-1'])
      expect(ids(play([add('a', 'T', FAC, { key: good })])), good).toEqual(['a'])
    for (const bad of [
      'P-1',
      'PAY-1234567890',
      'PAY-1x',
      'xPAY-1',
      'aPAY-1',
      '1PAY-1',
      'PAY--1',
      '_PAY-1',
      'PAY-',
      '-1',
      'pAY-1',
      'PAY.X-1',
    ])
      expect(ids(play([add('a', 'T', FAC, { key: bad })])), bad).toEqual([])
  })

  it('ignores a second story with the same id', () => {
    expect(state(play([add('a', 'First'), add('a', 'Second')])).stories.map((x) => x.title)).toEqual(['First'])
  })

  it('refuses the 201st story and accepts the 200th', () => {
    const many = Array.from({ length: MAX_STORIES }, (_, i) => add(`s${i}`))
    const l = play(many)
    expect(ids(l)).toHaveLength(MAX_STORIES)
    expect(ids(play([add('late')], l))).toHaveLength(MAX_STORIES)
  })

  it('leaves the list to the moderator: a participant adds, edits, selects, removes and moves nothing', () => {
    const l = play([join(ALICE), add('a'), add('b')])
    const cmds: PokerCommand[] = [
      { t: 'story.add', id: 'x', title: 'X' },
      { t: 'story.import', stories: [{ id: 'y', title: 'Y' }] },
      { t: 'story.select', id: 'b' },
      { t: 'story.edit', id: 'a', title: 'Changed' },
      { t: 'story.remove', id: 'a' },
      { t: 'story.move', id: 'b', to: 0 },
    ]
    for (const cmd of cmds)
      expect(foldEvent(l, poker(ALICE, cmd))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(isPrivileged({ t: 'poker', cmd: { t: 'story.move', id: 'b', to: 0 } })).toBe(true)
  })

  it('stays with the moderator when everyone moderates (the rounds open, not the list)', () => {
    const l = play([join(ALICE), poker(FAC, { t: 'settings.update', everyone: true })])
    expect(foldEvent(l, add('a', 'T', ALICE))).toMatchObject({ ok: false })
  })

  describe('a pasted list', () => {
    const list = (n: number, offset = 0) =>
      Array.from({ length: n }, (_, i) => ({ id: `p${offset + i}`, title: `Story ${offset + i}` }))
    const imp = (stories: unknown, author = FAC) => poker(author, { t: 'story.import', stories: stories as never })

    it('adds the stories in order, in one event', () => {
      const l = play([imp(list(3))])
      expect(ids(l)).toEqual(['p0', 'p1', 'p2'])
    })

    it('accepts 50 stories and ignores 51, all or none', () => {
      expect(ids(play([imp(list(STORY_BATCH_MAX))]))).toHaveLength(STORY_BATCH_MAX)
      expect(ids(play([imp(list(STORY_BATCH_MAX + 1))]))).toEqual([])
    })

    it('ignores an empty list, a list that is not an array and a list with one bad story or a repeated id', () => {
      expect(ids(play([imp([])]))).toEqual([])
      expect(foldEvent(play([]), imp([]))).toMatchObject({ ok: false })
      expect(ids(play([imp('Story')]))).toEqual([])
      expect(ids(play([imp([...list(2), { id: 'bad id', title: 'T' }])]))).toEqual([])
      expect(ids(play([imp([...list(2), { id: 'p0', title: 'again' }])]))).toEqual([])
      expect(ids(play([add('p1'), imp(list(2))]))).toEqual(['p1'])
      expect(ids(play([imp([null])]))).toEqual([])
    })

    it('ignores a batch above 16 KiB of JSON and takes one just under it', () => {
      const big = (n: number) =>
        Array.from({ length: n }, (_, i) => ({ id: `b${i}`, title: 'x'.repeat(STORY_TITLE_MAX), key: `PAY-${i + 1}` }))
      const fits = big(50).filter((_, i) => i < 50)
      const size = JSON.stringify(fits).length
      expect(size).toBeLessThanOrEqual(STORY_BATCH_BYTES)
      expect(ids(play([imp(fits)]))).toHaveLength(50)
      const padded = fits.map((x) => ({ ...x, title: `${x.title}${'y'.repeat(0)}`, extra: 'z'.repeat(200) }))
      expect(JSON.stringify(padded).length).toBeGreaterThan(STORY_BATCH_BYTES)
      expect(ids(play([imp(padded)]))).toEqual([])
    })

    it('ignores a list that is not a list', () => {
      expect(ids(play([imp({})]))).toEqual([])
      expect(ids(play([imp({ length: 1, 0: { id: 'a', title: 'A' } })]))).toEqual([])
      expect(ids(play([imp(5)]))).toEqual([])
    })

    it('takes a batch of exactly 16 KiB of JSON and ignores one byte more', () => {
      const batch = (pad: number) =>
        Array.from({ length: 3 }, (_, i) => ({ id: `e${i}`, title: 'T', pad: i === 0 ? 'z'.repeat(pad) : '' }))
      const pad = STORY_BATCH_BYTES - JSON.stringify(batch(0)).length
      expect(JSON.stringify(batch(pad)).length).toBe(STORY_BATCH_BYTES)
      expect(ids(play([imp(batch(pad))]))).toHaveLength(3)
      expect(ids(play([imp(batch(pad + 1))]))).toEqual([])
    })

    it('ignores a list that would pass 200 stories', () => {
      const l = play(Array.from({ length: 4 }, (_, k) => imp(list(50, k * 50))))
      expect(ids(l)).toHaveLength(MAX_STORIES)
      expect(ids(play([imp(list(1, 900))], l))).toHaveLength(MAX_STORIES)
    })
  })

  describe('the selection', () => {
    it('picks a story of the list and nothing else', () => {
      const l = play([add('a'), add('b'), poker(FAC, { t: 'story.select', id: 'b' })])
      expect(state(l).story).toBe('b')
      expect(state(play([poker(FAC, { t: 'story.select', id: 'zz' })], l)).story).toBe('b')
    })

    it('keeps the first selection when a story is added later', () => {
      expect(state(play([add('a'), add('b')])).story).toBe('a')
    })

    it('binds a round to the story that is selected when it opens, and a round nobody voted in follows the selection', () => {
      const l = play([join(FAC), add('a'), add('b'), start('r1')])
      expect(state(l).rounds[0]!.story).toBe('a')
      const moved = play([poker(FAC, { t: 'story.select', id: 'b' })], l)
      expect(state(moved).rounds[0]!.story).toBe('b')
    })

    it('does not move a round that has a card in it, nor one that was revealed', () => {
      const l = play([join(FAC), add('a'), add('b'), start('r1'), vote(FAC)])
      expect(state(play([poker(FAC, { t: 'story.select', id: 'b' })], l)).rounds[0]!.story).toBe('a')
      const shown = play([reveal('r1'), poker(FAC, { t: 'story.select', id: 'b' })], l)
      expect(state(shown).rounds[0]!.story).toBe('a')
      expect(state(shown).story).toBe('b')
    })

    it('opens a round of a room with no list on no story', () => {
      expect(state(play([start('r1')])).rounds[0]!.story).toBeNull()
    })
  })

  describe('edit, remove, move', () => {
    const three = () => play([add('a'), add('b'), add('c')])

    it('edits the title and the key of a story, and ignores an unknown one or an empty title', () => {
      const l = play([poker(FAC, { t: 'story.edit', id: 'b', title: ' New ', key: 'PAY-9' })], three())
      expect(state(l).stories).toEqual([
        { id: 'a', title: 'Story a', key: null, type: null, prior: null },
        { id: 'b', title: 'New', key: 'PAY-9', type: null, prior: null },
        { id: 'c', title: 'Story c', key: null, type: null, prior: null },
      ])
      const cleared = play([poker(FAC, { t: 'story.edit', id: 'b', title: 'Plain' })], l)
      expect(state(cleared).stories[1]).toEqual({ id: 'b', title: 'Plain', key: null, type: null, prior: null })
      expect(foldEvent(l, poker(FAC, { t: 'story.edit', id: 'zz', title: 'T' }))).toMatchObject({ ok: false })
      expect(foldEvent(l, poker(FAC, { t: 'story.edit', id: 'b', title: ' ' }))).toMatchObject({ ok: false })
    })

    it('removes a story and clears the selection when it was the selected one', () => {
      const l = play([poker(FAC, { t: 'story.remove', id: 'b' })], three())
      expect(ids(l)).toEqual(['a', 'c'])
      expect(state(l).story).toBe('a')
      const gone = play([poker(FAC, { t: 'story.remove', id: 'a' })], l)
      expect(state(gone).story).toBeNull()
      expect(foldEvent(l, poker(FAC, { t: 'story.remove', id: 'zz' }))).toMatchObject({ ok: false })
    })

    it('keeps the story of a round that was played when the story is removed, and unbinds an empty round', () => {
      const played = play([join(FAC), add('a'), start('r1'), vote(FAC), poker(FAC, { t: 'story.remove', id: 'a' })])
      expect(state(played).rounds[0]!.story).toBe('a')
      const empty = play([join(FAC), add('a'), start('r1'), poker(FAC, { t: 'story.remove', id: 'a' })])
      expect(state(empty).rounds[0]!.story).toBeNull()
    })

    it('moves a story to a position of the list and ignores a position outside it', () => {
      expect(ids(play([poker(FAC, { t: 'story.move', id: 'c', to: 0 })], three()))).toEqual(['c', 'a', 'b'])
      expect(ids(play([poker(FAC, { t: 'story.move', id: 'a', to: 2 })], three()))).toEqual(['b', 'c', 'a'])
      expect(ids(play([poker(FAC, { t: 'story.move', id: 'b', to: 1 })], three()))).toEqual(['a', 'b', 'c'])
      for (const to of [-1, 3, 1.5, Number.NaN])
        expect(foldEvent(three(), poker(FAC, { t: 'story.move', id: 'a', to }))).toMatchObject({ ok: false })
      expect(foldEvent(three(), poker(FAC, { t: 'story.move', id: 'zz', to: 0 }))).toMatchObject({ ok: false })
    })

    it('is the same on two replicas', () => {
      const events = [
        add('a'),
        add('b'),
        poker(FAC, { t: 'story.move', id: 'b', to: 0 }),
        poker(FAC, { t: 'story.remove', id: 'a' }),
      ]
      expect(state(play(events))).toEqual(state(play([...events].reverse().reverse())))
    })
  })
})

describe('importing the same issue twice and the Jira settings (change jira-estimation-import)', () => {
  const imp = (stories: unknown[], author = FAC) => poker(author, { t: 'story.import', stories: stories as never })
  const ids = (l: Ledger) => state(l).stories.map((x) => x.id)
  const one = (id: string, key: string, title = `T ${key}`, extra: object = {}) => ({ id, key, title, ...extra })

  it('keeps the type and the estimate the issue already holds, cleaned', () => {
    const l = play([imp([one('a', 'PAY-1', 'Pay', { type: '  Bug\n ', prior: '5' }), one('b', 'PAY-2', 'No extras')])])
    expect(state(l).stories).toEqual([
      { id: 'a', title: 'Pay', key: 'PAY-1', type: 'Bug', prior: '5' },
      { id: 'b', title: 'No extras', key: 'PAY-2', type: null, prior: null },
    ])
  })

  it('cuts a type at 30 characters, drops one with a control character, and refuses a story with a bad estimate', () => {
    expect(state(play([imp([one('a', 'PAY-1', 'T', { type: 'x'.repeat(40) })])])).stories[0]!.type).toBe(
      'x'.repeat(STORY_TYPE_MAX),
    )
    expect(state(play([imp([one('a', 'PAY-1', 'T', { type: 'Bu\u0000g' })])])).stories[0]!.type).toBeNull()
    expect(state(play([imp([one('a', 'PAY-1', 'T', { type: '   ' })])])).stories[0]!.type).toBeNull()
    for (const prior of ['1234567', '', ' 5', 'a,b', 5, null])
      expect(foldEvent(room(), imp([one('a', 'PAY-1', 'T', { prior })])).ok).toBe(false)
    expect(foldEvent(room(), imp([one('a', 'PAY-1', 'T', { type: 5 })])).ok).toBe(false)
  })

  it('updates the story that holds the key instead of adding a second one, keeping its id and place', () => {
    const l = play([
      imp([one('a', 'PAY-1', 'Old'), one('b', 'PAY-2')]),
      imp([one('x', 'PAY-1', 'New title', { type: 'Story', prior: '8' }), one('y', 'PAY-3')]),
    ])
    expect(ids(l)).toEqual(['a', 'b', 'y'])
    expect(state(l).stories[0]).toEqual({ id: 'a', title: 'New title', key: 'PAY-1', type: 'Story', prior: '8' })
  })

  it('merges a key repeated inside one batch, the later row winning', () => {
    const l = play([imp([one('a', 'PAY-1', 'First'), one('b', 'PAY-1', 'Second')])])
    expect(state(l).stories).toEqual([{ id: 'a', title: 'Second', key: 'PAY-1', type: null, prior: null }])
  })

  it('does not match stories that have no key, and counts only new stories against the cap', () => {
    expect(
      ids(
        play([
          imp([
            { id: 'a', title: 'Same' },
            { id: 'b', title: 'Same' },
          ]),
        ]),
      ),
    ).toEqual(['a', 'b'])
    const full = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: 50 }, (_, j) => one(`s${i}-${j}`, `PAY-${i * 50 + j + 1}`)),
    )
    const l = play(full.map((batch) => imp(batch)))
    expect(state(l).stories).toHaveLength(200)
    expect(state(play([imp([one('n1', 'PAY-1', 'Again'), one('n2', 'PAY-200', 'Again')])], l)).stories).toHaveLength(
      200,
    )
    expect(foldEvent(l, imp([one('n3', 'PAY-999')])).ok).toBe(false)
  })

  it('still refuses a story id that is already taken, even for a known key, and selects the first new story only', () => {
    const l = play([imp([one('a', 'PAY-1')])])
    expect(foldEvent(l, imp([one('a', 'PAY-9')])).ok).toBe(false)
    const again = play([imp([one('b', 'PAY-1', 'Renamed')])], l)
    expect(state(again).story).toBe('a')
    const none = play([poker(FAC, { t: 'story.remove', id: 'a' }), imp([one('c', 'PAY-5'), one('d', 'PAY-6')])], l)
    expect(state(none).story).toBe('c')
    const keyless = play([imp([{ id: 'a', title: 'x' }]), imp([{ id: 'b', title: 'y' }])])
    expect(state(keyless).story).toBe('a')
  })

  it('an edit keeps the type and the estimate, and cannot take a key another story holds', () => {
    const l = play([imp([one('a', 'PAY-1', 'A', { type: 'Bug', prior: '3' }), one('b', 'PAY-2')])])
    const edited = play([poker(FAC, { t: 'story.edit', id: 'a', title: 'A2', key: 'PAY-1' })], l)
    expect(state(edited).stories[0]).toEqual({ id: 'a', title: 'A2', key: 'PAY-1', type: 'Bug', prior: '3' })
    expect(foldEvent(l, poker(FAC, { t: 'story.edit', id: 'a', title: 'A', key: 'PAY-2' })).ok).toBe(false)
    const keyless = play([poker(FAC, { t: 'story.edit', id: 'a', title: 'A3' })], l)
    expect(state(keyless).stories[0]!.key).toBeNull()
    const two = play([
      imp([
        { id: 'a', title: 'A' },
        { id: 'b', title: 'B' },
      ]),
    ])
    expect(state(play([poker(FAC, { t: 'story.edit', id: 'a', title: 'A2' })], two)).stories[0]!.title).toBe('A2')
  })

  it.each([
    'https://acme.atlassian.net',
    'https://jira.example.co.uk',
    'https://jira.acme.com:8443',
    'https://a-b.example.com',
  ])('accepts the Jira site %s', (site) => {
    expect(isJiraSite(site)).toBe(true)
    expect(state(play([poker(FAC, { t: 'settings.update', jiraSite: site })])).jiraSite).toBe(site)
  })

  it.each([
    'http://acme.atlassian.net',
    'https://acme.atlassian.net/',
    'https://acme.atlassian.net/browse',
    'https://user:pw@acme.atlassian.net',
    'https://localhost',
    'https://ACME.atlassian.net',
    'https://acme.atlassian.net:99999x',
    'javascript:alert(1)',
    '',
    'acme.atlassian.net',
    'https://-a.example.com',
    `https://${'a'.repeat(64)}.com`,
    5,
    null,
  ])('refuses the Jira site %s', (site) => {
    expect(isJiraSite(site)).toBe(false)
    if (site !== null)
      expect(foldEvent(room(), poker(FAC, { t: 'settings.update', jiraSite: site as string })).ok).toBe(false)
  })

  it('takes the edges of the site pattern: a 63 character label, a 24 letter ending, a 5 digit port and 200 characters in all', () => {
    const edge = (host: string) => isJiraSite(`https://${host}`)
    expect(edge(`${'a'.repeat(63)}.com`)).toBe(true)
    expect(edge(`${'a'.repeat(64)}.com`)).toBe(false)
    expect(edge('a.b.example.com')).toBe(true)
    expect(edge(`acme.${'z'.repeat(24)}`)).toBe(true)
    expect(edge(`acme.${'z'.repeat(25)}`)).toBe(false)
    expect(edge('acme.c')).toBe(false)
    expect(edge('acme.com:65535')).toBe(true)
    expect(edge('acme.com:655350')).toBe(false)
    expect(edge('acme.com:')).toBe(false)
    expect(edge('acme.c0m')).toBe(false)
    expect(edge('a.com')).toBe(true)
    expect(isJiraSite('xhttps://acme.com')).toBe(false)
    expect(isJiraSite(' https://acme.com')).toBe(false)
    expect(edge('1.example.com')).toBe(true)
    expect(edge('acme-.example.com')).toBe(false)
    const at = (n: number) => `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(n)}.com`
    expect(`https://${at(60)}`).toHaveLength(200)
    expect(edge(at(60))).toBe(true)
    expect(edge(at(61))).toBe(false)
  })

  it('keeps the selected story when an import adds more or only updates, and leaves an empty selection empty on an update', () => {
    const l = play([imp([one('a', 'PAY-1')])])
    expect(state(play([imp([one('b', 'PAY-2')])], l)).story).toBe('a')
    const cleared = play(
      [
        poker(FAC, { t: 'story.remove', id: 'a' }),
        imp([one('c', 'PAY-3')]),
        poker(FAC, { t: 'story.remove', id: 'c' }),
      ],
      l,
    )
    expect(state(cleared).story).toBeNull()
    expect(state(play([imp([one('d', 'PAY-9')])], cleared)).story).toBe('d')
    const none = play([
      imp([one('a', 'PAY-1')]),
      poker(FAC, { t: 'story.remove', id: 'a' }),
      imp([one('x', 'PAY-1')]),
      poker(FAC, { t: 'story.remove', id: 'x' }),
    ])
    expect(state(none).story).toBeNull()
  })

  it('refuses a Jira site longer than 200 characters', () => {
    expect(isJiraSite(`https://${'a'.repeat(60)}.${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(30)}.com`)).toBe(
      false,
    )
  })

  it('keeps and clears the site and the estimate field, and leaves them alone when the update does not mention them', () => {
    const set = play([
      poker(FAC, {
        t: 'settings.update',
        jiraSite: 'https://acme.atlassian.net',
        estimateField: '  Story point\n estimate ',
      }),
    ])
    expect(state(set).jiraSite).toBe('https://acme.atlassian.net')
    expect(state(set).estimateField).toBe('Story point estimate')
    const other = play([poker(FAC, { t: 'settings.update', autoReveal: true })], set)
    expect(state(other).jiraSite).toBe('https://acme.atlassian.net')
    expect(state(other).estimateField).toBe('Story point estimate')
    const cleared = play([poker(FAC, { t: 'settings.update', jiraSite: null, estimateField: null })], set)
    expect(state(cleared).jiraSite).toBeNull()
    expect(state(cleared).estimateField).toBeNull()
    expect(state(room()).jiraSite).toBeNull()
    expect(state(room()).estimateField).toBeNull()
  })

  it('refuses an empty or hostile estimate field and cuts a long one at 60 characters', () => {
    for (const estimateField of ['', '   ', 'Story\u0000points', 5 as unknown as string])
      expect(foldEvent(room(), poker(FAC, { t: 'settings.update', estimateField })).ok).toBe(false)
    expect(state(play([poker(FAC, { t: 'settings.update', estimateField: 'x'.repeat(80) })])).estimateField).toBe(
      'x'.repeat(ESTIMATE_FIELD_MAX),
    )
  })

  it('only the moderator changes the Jira settings', () => {
    expect(
      foldEvent(play([join(BOB)]), poker(BOB, { t: 'settings.update', jiraSite: 'https://acme.atlassian.net' })).ok,
    ).toBe(false)
  })
})

describe('the look of a deck (change poker-deck-studio, S10)', () => {
  const style = (author: string, cmd: { look: string; name?: unknown }) =>
    poker(author, { t: 'deck.style', ...cmd } as PokerCommand)

  it('is plain with no name until the moderator says otherwise', () => {
    expect(emptyPoker()).toMatchObject({ look: 'plain', deckName: null })
    expect(state(play([start('r1')])).rounds[0]!.look).toBe('plain')
  })

  it('applies from the next round and is frozen in each round, the same on every replica', () => {
    const events = [
      style(FAC, { look: 'spiral', name: '  Backend\n sizes ' }),
      start('r1'),
      style(FAC, { look: 'tee' }),
      start('r2'),
    ]
    const l = play(events)
    expect(state(l)).toMatchObject({ look: 'tee', deckName: null })
    expect(state(l).rounds.map((r) => r.look)).toEqual(['spiral', 'tee'])
    expect(state(play(events.slice(0, 1))).deckName).toBe('Backend sizes')
    expect(play(events)).toEqual(l)
  })

  it("is the moderator's alone, even when everyone moderates", () => {
    const l = play([join(ALICE), poker(FAC, { t: 'settings.update', everyone: true })])
    expect(foldEvent(l, style(ALICE, { look: 'tee' }))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })

  it('refuses an unknown look and a name that is not a short line', () => {
    for (const cmd of [
      { look: 'stars' },
      { look: 'tee', name: '' },
      { look: 'tee', name: 'x'.repeat(25) },
      { look: 'tee', name: 'a\u0000b' },
      { look: 'tee', name: 5 },
    ])
      expect(foldEvent(room(), style(FAC, cmd)).ok, JSON.stringify(cmd)).toBe(false)
    expect(state(play([style(FAC, { look: 'tee', name: 'x'.repeat(24) })])).deckName).toHaveLength(24)
  })
})

describe('the velocity of a room (change poker-team-velocity)', () => {
  const velocity = (author: string, pointsPerDay: unknown, enabled: unknown = true) =>
    poker(author, { t: 'room.velocity.set', pointsPerDay, enabled } as PokerCommand)

  it('is on at 1 point per workday until the moderator sets it; the last write wins', () => {
    expect(emptyPoker().velocity).toEqual(DEFAULT_VELOCITY)
    expect(state(play([velocity(FAC, 1.7), velocity(FAC, 2, false)])).velocity).toEqual({
      pointsPerDay: 2,
      enabled: false,
    })
  })

  it('is the moderator alone, even when everyone moderates', () => {
    const l = play([join(ALICE), poker(FAC, { t: 'settings.update', everyone: true })])
    expect(foldEvent(l, velocity(ALICE, 2))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })

  it('refuses a number out of 0.1 to 50 or with more than one decimal, and a switch that is no boolean', () => {
    for (const n of [0, 0.05, 50.1, 1.25, -1, NaN, Infinity, '2', null])
      expect(foldEvent(room(), velocity(FAC, n)).ok, String(n)).toBe(false)
    expect(foldEvent(room(), velocity(FAC, 2, 'yes')).ok).toBe(false)
    for (const n of [0.1, 50, 1.7]) expect(foldEvent(room(), velocity(FAC, n)).ok, String(n)).toBe(true)
  })
})

describe('the theme of a room (change poker-in-retroboard, S2)', () => {
  const theme = (author: string, themeId: unknown) => poker(author, { t: 'room.theme', themeId } as PokerCommand)

  it('is the default (null) until a moderator chooses one, and replays the same on two replicas', () => {
    expect(emptyPoker().themeId).toBeNull()
    const events = [theme(FAC, 'sakura'), theme(FAC, 'noel')]
    expect(state(play(events)).themeId).toBe('noel')
    expect(play(events)).toEqual(play(events))
  })

  it("is the moderator's alone, even when everyone moderates", () => {
    const l = play([join(ALICE), poker(FAC, { t: 'settings.update', everyone: true })])
    expect(foldEvent(l, theme(ALICE, 'noel'))).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(state(play([ev(FAC, { t: 'role.delegate', key: ALICE }), join(ALICE), theme(ALICE, 'noel')])).themeId).toBe(
      'noel',
    )
  })

  it('refuses what is no theme slug; an unknown slug is kept (the page falls back to the default theme)', () => {
    for (const id of ['', 5, 'Noel', 'a b', 'x'.repeat(33)])
      expect(foldEvent(room(), theme(FAC, id)).ok, String(id)).toBe(false)
    expect(state(play([theme(FAC, 'not-a-theme')])).themeId).toBe('not-a-theme')
  })

  it('does not change what a vote opens to', () => {
    const l = play([join(ALICE), theme(FAC, 'noel'), start('r1')])
    expect(state(l).rounds[0]).toMatchObject({ deck: DEFAULT_DECK })
  })
})

describe('the room tools a poker room folds (change poker-in-retroboard, S4)', () => {
  const cmd = (author: string, c: Command) => ev(author, { t: 'cmd', cmd: c, name: null, showName: false })
  const tools: Command[] = [
    { t: 'chat.post', text: 'hi' },
    { t: 'timer.start' },
    { t: 'talk.assign', speaker: ALICE, label: null },
    { t: 'presenter.set', on: true },
    { t: 'board.destroy' },
  ]

  it('folds a chat line into the board of the room, anyone can post', () => {
    const l = play([join(ALICE), cmd(ALICE, { t: 'chat.post', text: 'hi' })])
    expect(l.board.chat?.map((m) => m.text)).toEqual(['hi'])
  })

  it('refuses a privileged tool to a participant and accepts it from the moderator', () => {
    const l = play([join(ALICE), cmd(FAC, { t: 'settings.update', talkMode: 'ring' })])
    for (const c of tools.filter((t) => ['timer.start', 'talk.assign', 'board.destroy'].includes(t.t)))
      expect(foldEvent(l, cmd(ALICE, c)), c.t).toMatchObject({ ok: false, reason: 'not-facilitator' })
    expect(foldEvent(l, cmd(FAC, { t: 'timer.start' })).ok).toBe(true)
    expect(foldEvent(l, cmd(FAC, { t: 'talk.assign', speaker: ALICE, label: null })).ok).toBe(true)
  })

  it('opens the timer to everyone when everyone moderates, never the closing of the room', () => {
    const l = play([join(ALICE), poker(FAC, { t: 'settings.update', everyone: true })])
    expect(foldEvent(l, cmd(ALICE, { t: 'timer.start' })).ok).toBe(true)
    expect(foldEvent(l, cmd(ALICE, { t: 'board.destroy' }))).toMatchObject({ ok: false })
  })

  it('folds every tool of the list in a room, and no other board command', () => {
    const on = [join(ALICE), cmd(FAC, { t: 'settings.update', talkMode: 'ring', talkSelfStart: true })]
    const l = play(on)
    for (const c of [
      { t: 'timer.pause' },
      { t: 'timer.reset', minutes: 5 },
      { t: 'talk.assign', speaker: ALICE, label: null },
      { t: 'talk.end' },
      { t: 'talk.done' },
      { t: 'chat.clear' },
    ] as Command[])
      expect(foldEvent(l, cmd(FAC, c)).ok, c.t).toBe(true)
    expect(foldEvent(l, cmd(ALICE, { t: 'talk.self' })).ok).toBe(true)
  })

  it('lets an author edit and delete their own chat line in a room', () => {
    const posted = play([join(ALICE), cmd(ALICE, { t: 'chat.post', text: 'one' })])
    const id = posted.board.chat![0]!.id
    const edited = foldEvent(posted, cmd(ALICE, { t: 'chat.edit', id, text: 'two' }))
    expect(edited.ok).toBe(true)
    expect(edited.ledger.board.chat![0]).toMatchObject({ text: 'two', edited: true })
    const gone = foldEvent(edited.ledger, cmd(ALICE, { t: 'chat.delete', id }))
    expect(gone.ledger.board.chat![0]).toMatchObject({ removed: 'author' })
  })

  it('lets anybody show the presenter switch, and keeps role changes with the lead even when everyone moderates', () => {
    const l = play([join(ALICE), poker(FAC, { t: 'settings.update', everyone: true })])
    expect(foldEvent(l, cmd(ALICE, { t: 'presenter.set', on: true })).ok).toBe(true)
    expect(foldEvent(l, ev(ALICE, { t: 'role.delegate', key: BOB }))).toMatchObject({
      ok: false,
      reason: 'not-facilitator',
    })
  })

  it('closes the room for good, and ignores every other board command and a poker body in a board', () => {
    const closed = play([cmd(FAC, { t: 'board.destroy' })])
    expect(closed.board.settings.destroyed).toBe(true)
    expect(foldEvent(room(), cmd(FAC, { t: 'note.add', columnId: 'c', text: 'x' } as Command))).toMatchObject({
      ok: false,
      reason: 'forbidden',
    })
    const board = foldAll(emptyLedger(roomId), [genesis()])
    expect(foldEvent(board, poker(FAC, { t: 'seat.join', name: 'x' }))).toMatchObject({
      ok: false,
      reason: 'forbidden',
    })
  })
})
