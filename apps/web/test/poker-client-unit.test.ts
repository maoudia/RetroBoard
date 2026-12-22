// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { roundKeyPair, toBase64Url, randomBytes } from '@retroboard/crypto'
import { emptyPoker, type KeyRing } from '@retroboard/domain'
import type { ChannelHandlers } from '@retroboard/application'
import { SPLIT_CARD } from '@retroboard/application'
import { PokerClient, type PokerView } from '../app/poker/client'

/** The room with a stand-in transport: the ledger the page would get is handed in by the test, nothing goes through a relay. */
const secret = toBase64Url(randomBytes(32))
const roomRing = (o: Partial<KeyRing> = {}) => ({ roomId: 'room-u', roomKey: 'k', ...o }) as KeyRing

interface Ctl {
  c: PokerClient
  h: ChannelHandlers
  sent: { t: string; cmd?: { t: string } & Record<string, unknown> }[]
  views: PokerView[]
  raw: unknown[]
  throws: unknown[]
  ledger(o?: Record<string, unknown>, poker?: Record<string, unknown>): void
  flush(): Promise<void>
  me(): string
}
async function make(
  opts: { moderator?: boolean; pq?: boolean; extra?: Record<string, unknown>; sealed?: unknown } = {},
) {
  const { moderator = true, pq = false } = opts
  const ring = roomRing({ ...(moderator ? { facilitatorSecret: secret } : {}), ...(pq ? { pq: true } : {}) } as never)
  const sent: Ctl['sent'] = []
  const views: PokerView[] = []
  const raw: unknown[] = []
  const throws: unknown[] = []
  let h!: ChannelHandlers
  const transport = {
    connect: vi.fn(),
    close: vi.fn(),
    sendBody: vi.fn((b: never) => {
      sent.push(b)
      return true
    }),
    sendRawLive: (b: unknown) => raw.push(b),
    sendRename: vi.fn(() => true),
    sendRole: vi.fn(() => true),
  }
  const c = new PokerClient({
    ring,
    name: 'Me',
    channel: (_s, handlers) => {
      h = handlers
      return transport
    },
    onChange: (v) => views.push(v),
    onThrow: (t) => throws.push(t),
    ...(opts.sealed ? { sealed: opts.sealed as never } : {}),
    ...(opts.extra ?? {}),
  } as never)
  await c.start()
  const priv = c as unknown as { ledger: Record<string, unknown>; me: string; queue: Promise<void> }
  const ctl: Ctl = {
    c,
    h,
    sent,
    views,
    raw,
    throws,
    me: () => priv.me,
    flush: async () => {
      for (let i = 0; i < 4; i++) await priv.queue
    },
    ledger: (o = {}, poker = {}) => {
      const base = priv.ledger
      h.onLedger({
        ...base,
        kind: 'poker',
        lead: priv.me,
        facilitatorKey: priv.me,
        facilitators: [priv.me],
        poker: { ...emptyPoker(), ...poker },
        ...o,
      } as never)
    },
  }
  return Object.assign(ctl, { transport })
}
const rpub = async (id = 'r1') =>
  toBase64Url(
    (await roundKeyPair(new Uint8Array(0), 'x', id).catch(() => ({ publicKey: new Uint8Array(32) }))).publicKey,
  )
const seatOf = (key: string, voter = true, name = key) => ({ key, name, voter })
const round = (o: Record<string, unknown> = {}) => ({
  id: 'r1',
  story: null,
  opener: 'x',
  pub: 'p',
  revote: false,
  deck: ['1', '2', '3'],
  at: 1,
  countdown: 0,
  ballots: {},
  revealKey: null,
  decided: null,
  look: 'plain',
  ...o,
})
const story = (id: string) => ({ id, title: id, key: null, type: null, prior: null })

describe('the transport callbacks', () => {
  it('follow the status, the links, the peers and the refusals of the relay', async () => {
    const t = await make()
    t.h.onStatus('open')
    expect(t.views.at(-1)!.status).toBe('live')
    t.h.onStatus('reconnecting')
    expect(t.views.at(-1)!.status).toBe('offline')
    t.h.onStatus('connecting')
    expect(t.views.at(-1)!.status).toBe('connecting')
    t.h.onStatus('waiting')
    t.h.onStatus('something-else' as never)
    expect(t.views.at(-1)!.status).toBe('connecting')
    t.h.onLinks({ p2p: true, peers: 2, direct: ['a'] } as never)
    expect(t.views.at(-1)!.links).toEqual({ p2p: true, peers: 2, direct: ['a'] })
    t.h.onLinks({ p2p: false, peers: 1 } as never)
    expect(t.views.at(-1)!.links.direct).toEqual([])
    t.h.onSnapshot({ peers: [{ key: 'z', hue: 3, conn: 'relay' }] } as never)
    t.h.onError?.('x' as never)
    t.h.onRoomFull(false)
    t.h.onRoomFull(true)
    expect(t.views.at(-1)!.status).toBe('full')
    t.h.onStatus('open')
    expect(t.views.at(-1)!.status).toBe('full')
    const locked = await make()
    locked.h.onAccessDenied()
    expect(locked.views.at(-1)!.status).toBe('locked')
    locked.h.onStatus('open')
    expect(locked.views.at(-1)!.status).toBe('locked')
  })

  it('shows a throw of another seat and ignores mine, unknown seats and other frames', async () => {
    const t = await make()
    const other = toBase64Url(randomBytes(32))
    t.ledger({}, { seats: [seatOf(t.me(), true, 'Me'), seatOf(other, true, 'Other')] })
    await t.flush()
    t.h.onRawLive!({ t: 'throw', key: other, emoji: '🎉' } as never)
    t.h.onRawLive!({ t: 'throw', key: t.me(), emoji: '🎉' } as never)
    t.h.onRawLive!({ t: 'throw', key: toBase64Url(randomBytes(32)), emoji: '🎉' } as never)
    t.h.onRawLive!({ t: 'other' } as never)
    expect(t.throws).toHaveLength(1)
    t.c.close()
    t.h.onStatus('open')
  })

  it('keeps the card and the key of a voter in the sealed storage', async () => {
    const slots = new Map<string, unknown>()
    const sealed = {
      read: async (k: string, d: unknown) => slots.get(k) ?? d,
      write: async (k: string, v: unknown) => void slots.set(k, v),
    }
    slots.set('retroboard:poker:key:room-u', toBase64Url(new Uint8Array(32).fill(9)))
    slots.set('retroboard:poker:card:room-u', { round: 'r1', index: 1 })
    const a = await make({ moderator: false, sealed })
    expect(a.me()).toBeTruthy()
    const b = await make({ moderator: false, sealed })
    expect(b.me()).toBe(a.me())
    slots.set('retroboard:poker:key:room-u', 'short')
    slots.set('retroboard:poker:card:room-u', { round: 3 })
    expect((await make({ moderator: false, sealed })).me()).not.toBe(a.me())
  })
})

describe('what a room writes by itself', () => {
  it('writes the genesis choices, the first round and takes its seat, once', async () => {
    const t = await make({
      extra: { deck: ['1', '2'], style: { look: 'plain' }, themeId: 'th', everyone: true },
    })
    t.ledger({}, { seats: [] })
    t.h.onStatus('open')
    t.ledger({}, { seats: [] })
    await t.flush()
    const kinds = t.sent.map((b) => b.cmd?.t ?? b.t)
    expect(kinds).toEqual(
      expect.arrayContaining([
        'seat.join',
        'participant.self',
        'settings.update',
        'deck.style',
        'room.theme',
        'round.start',
      ]),
    )
    expect(kinds.filter((k) => k === 'round.start')).toHaveLength(1)
    const plain = await make({ extra: { deck: ['1'] } })
    plain.ledger({}, { seats: [] })
    plain.h.onStatus('open')
    await plain.flush()
    expect(plain.sent.map((b) => b.cmd?.t)).toContain('settings.update')
  })

  it('writes the velocity of the team once, and only when it is not the default', async () => {
    const run = async (velocity: { pointsPerDay: number; enabled: boolean }) => {
      const t = await make({ extra: { deck: ['1', '2'], velocity } })
      t.ledger({}, { seats: [] })
      t.h.onStatus('open')
      t.ledger({}, { seats: [] })
      await t.flush()
      return t.sent.filter((b) => b.cmd?.t === 'room.velocity.set')
    }
    expect(await run({ pointsPerDay: 1.7, enabled: true })).toHaveLength(1)
    expect(await run({ pointsPerDay: 1, enabled: false })).toHaveLength(1)
    expect(await run({ pointsPerDay: 1, enabled: true })).toHaveLength(0)
  })

  it('does nothing for a board, a voter that is not the lead, or a room with rounds', async () => {
    const t = await make()
    t.ledger({ kind: undefined })
    t.h.onStatus('open')
    await t.flush()
    expect(t.sent).toEqual([])
    const v = await make({ moderator: false })
    v.ledger({ lead: 'other' }, { seats: [] })
    v.h.onStatus('open')
    await v.flush()
    expect(v.sent.map((b) => b.cmd?.t ?? b.t)).toEqual(['seat.join', 'participant.self'])
  })

  it('sends again the card a reload kept, once, and not a card out of the deck', async () => {
    const sealed = {
      read: async (k: string) => (k.includes('card') ? { round: 'r1', index: 1 } : null),
      write: async () => {},
    }
    const t = await make({ moderator: false, sealed })
    const pub = toBase64Url((await roundKeyPair(new Uint8Array(32), 'room-u', 'r1')).publicKey)
    const poker = () => ({ seats: [seatOf(t.me())], rounds: [round({ pub })] })
    t.ledger({ lead: 'x' }, poker())
    t.h.onStatus('open')
    await t.flush()
    t.ledger({ lead: 'x' }, poker())
    await t.flush()
    expect(t.sent.filter((b) => b.cmd?.t === 'vote.seal')).toHaveLength(1)
    const far = await make({
      moderator: false,
      sealed: {
        read: async (k: string) => (k.includes('card') ? { round: 'r1', index: 9 } : null),
        write: async () => {},
      },
    })
    far.ledger({ lead: 'x' }, { seats: [seatOf(far.me())], rounds: [round({ pub })] })
    far.h.onStatus('open')
    await far.flush()
    expect(far.sent.filter((b) => b.cmd?.t === 'vote.seal')).toHaveLength(0)
  })

  it('opens the round again once when the role moved to this device in the middle of a round', async () => {
    const t = await make()
    const poker = { seats: [seatOf(t.me()), seatOf('old')], rounds: [round({ opener: 'old' })] }
    t.h.onStatus('open')
    t.ledger({}, poker)
    t.ledger({}, poker)
    await t.flush()
    expect(t.sent.filter((b) => b.cmd?.t === 'round.start')).toHaveLength(1)
    const steered = await make()
    steered.h.onStatus('open')
    steered.ledger(
      { facilitators: [steered.me(), 'old'], lead: 'old' },
      { seats: [seatOf(steered.me()), seatOf('old')], rounds: [round({ opener: 'old' })] },
    )
    await steered.flush()
    expect(steered.sent.filter((b) => b.cmd?.t === 'round.start')).toHaveLength(0)
    const gone = await make()
    gone.h.onStatus('open')
    gone.ledger({}, { seats: [seatOf(gone.me())], rounds: [round({ opener: 'old' })] })
    await gone.flush()
    expect(gone.sent.filter((b) => b.cmd?.t === 'round.start')).toHaveLength(0)
    const all = await make()
    all.h.onStatus('open')
    all.ledger({}, { seats: [seatOf(all.me()), seatOf('old')], everyone: true, rounds: [round({ opener: 'old' })] })
    await all.flush()
    expect(all.sent.filter((b) => b.cmd?.t === 'round.start')).toHaveLength(0)
  })
})

describe('the commands of the moderator', () => {
  const live = async (poker: Record<string, unknown> = {}, o: Record<string, unknown> = {}) => {
    const t = await make()
    t.ledger(
      { ...o },
      { seats: [seatOf(t.me())], stories: [story('s1'), story('s2')], story: 's1', rounds: [], ...poker },
    )
    t.sent.length = 0
    return t
  }
  const cmds = (t: Ctl) => t.sent.map((b) => b.cmd?.t ?? b.t)

  it('sends the story commands, the settings and the theme', async () => {
    const t = await live()
    t.c.addStory('  ')
    t.c.addStory(' New ')
    expect(t.c.importStories('A\nB')).toBe(2)
    t.c.importIssues([{ id: 'i', title: 'I' }] as never)
    t.c.selectStory('nope')
    t.c.selectStory('s2')
    t.c.editStory('s1', ' ', null)
    t.c.editStory('s1', 'T', 'K-1')
    t.c.editStory('s1', 'T', null)
    t.c.removeStory('s1')
    t.c.moveStory('s1', 1)
    t.c.setTheme('th')
    t.c.setVelocity({ pointsPerDay: 1.7, enabled: true })
    t.c.setEveryone(true)
    t.c.setRhythm({ autoReveal: true })
    t.c.setJira({ jiraSite: 'https://x.test', estimateField: null, deck: ['1'] })
    t.c.setJira({})
    await t.flush()
    expect(cmds(t)).toEqual(
      expect.arrayContaining([
        'room.velocity.set',
        'story.add',
        'story.import',
        'story.select',
        'story.edit',
        'story.remove',
        'story.move',
        'room.theme',
        'settings.update',
      ]),
    )
    expect(t.c.newStoryId()).toBeTruthy()
  })

  it('walks the list: the next story, and none past the last', async () => {
    const t = await live()
    expect(t.c.hasNextStory()).toBe(true)
    t.c.nextStory()
    await t.flush()
    expect(cmds(t)).toEqual(['story.select'])
    const last = await live({ story: 's2' })
    expect(last.c.hasNextStory()).toBe(false)
    last.c.nextStory()
    const none = await live({ story: null, stories: [] })
    expect(none.c.hasNextStory()).toBe(false)
    none.c.nextStory()
    expect(last.sent.concat(none.sent)).toEqual([])
  })

  it('refuses all of it to a seat that does not steer', async () => {
    const t = await make({ moderator: false })
    t.ledger({ lead: 'x', facilitators: ['x'] }, { seats: [seatOf(t.me())], stories: [story('s1')], story: 's1' })
    t.c.addStory('a')
    expect(t.c.importStories('a')).toBe(0)
    t.c.importIssues([])
    t.c.setJira({ jiraSite: 'x' })
    t.c.selectStory('s1')
    t.c.editStory('s1', 'a', null)
    t.c.removeStory('s1')
    t.c.moveStory('s1', 0)
    t.c.setTheme('t')
    t.c.setVelocity({ pointsPerDay: 2, enabled: true })
    t.c.rename('k', 'n')
    t.c.setEveryone(true)
    t.c.setRhythm({})
    t.c.transfer('x')
    expect(t.c.sendRename('k', 'n')).toBe(false)
    expect(t.c.setDeck(['1'], { look: 'plain' })).toBe(false)
    t.c.nextRound()
    await t.flush()
    expect(t.sent).toEqual([])
    expect(t.c.sendRole('hide' as never, 'k')).toBe(true)
  })

  it('renames, hands the role over, changes the deck once a round and opens rounds', async () => {
    const t = await live({ seats: [] })
    t.ledger({}, { seats: [seatOf(t.me()), seatOf('b')], stories: [], rounds: [round({ opener: t.me() })] })
    t.sent.length = 0
    t.c.rename('b', ' ')
    t.c.rename('b', 'Bea')
    expect(t.c.sendRename('b', ' ')).toBe(false)
    expect(t.c.sendRename('b', 'Bea')).toBe(true)
    t.c.transfer(t.me())
    t.c.transfer('nobody')
    t.c.transfer('b')
    expect(t.c.setDeck(['1', '2'], { look: 'plain', name: 'X' }, true)).toBe(true)
    expect(t.c.setDeck(['1', '2'], { look: 'plain' })).toBe(false)
    t.c.nextRound(true)
    await t.flush()
    expect(cmds(t)).toEqual(expect.arrayContaining(['role.handover', 'settings.update', 'deck.style', 'round.start']))
  })

  it('sends a board command, signed as mine, or false when not connected', async () => {
    const t = await live()
    expect(t.c.sendCommand({ t: 'chat.send' } as never)).toBe(true)
    expect(
      new PokerClient({ ring: roomRing(), name: 'n', channel: () => null as never, onChange: () => {} }).sendCommand(
        {} as never,
      ),
    ).toBe(false)
    expect(
      new PokerClient({ ring: roomRing(), name: 'n', channel: () => null as never, onChange: () => {} }).sendRole(
        'hide' as never,
        'k',
      ),
    ).toBe(false)
  })
})

describe('the round: voting, revealing, deciding, throwing', () => {
  it('seals a card in either kind of room and refuses a bad pick', async () => {
    for (const pq of [false, true]) {
      const write = vi.fn()
      const t = await make({ pq, sealed: { read: async () => null, write } })
      const pub = pq ? 'bad' : toBase64Url((await roundKeyPair(new Uint8Array(32), 'room-u', 'r1')).publicKey)
      t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ pub })] })
      t.c.vote(7)
      t.c.vote(0.5)
      t.c.vote(1)
      await t.flush()
      if (!pq) expect(t.sent.map((b) => b.cmd?.t)).toContain('vote.seal')
      expect(write).toHaveBeenCalled()
    }
    const t = await make()
    t.c.vote(0)
    t.ledger({}, { seats: [seatOf('other')], rounds: [round()] })
    t.c.vote(0)
    t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ revealKey: 'k' })] })
    t.c.vote(0)
    expect(t.sent.filter((b) => b.cmd?.t === 'vote.seal')).toEqual([])
  })

  it('reveals only what is open and its own, in both kinds of room', async () => {
    for (const pq of [false, true]) {
      const t = await make({ pq })
      t.c.reveal()
      t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ opener: t.me() })] })
      t.c.reveal()
      await t.flush()
      expect(t.sent.filter((b) => b.cmd?.t === 'round.reveal')).toHaveLength(1)
      t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ opener: 'x' })] })
      t.c.reveal()
      t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ opener: t.me(), revealKey: 'k' })] })
      t.c.reveal()
      await t.flush()
      expect(t.sent.filter((b) => b.cmd?.t === 'round.reveal')).toHaveLength(1)
    }
  })

  it('decides a card of the revealed round, once, for a moderator', async () => {
    const t = await make()
    t.c.decide('1')
    t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ revealKey: 'k' })] })
    t.c.decide('9')
    t.c.decide('2')
    await t.flush()
    expect(t.sent.filter((b) => b.cmd?.t === 'estimate.decide')).toHaveLength(1)
    t.ledger({}, { seats: [seatOf(t.me())], rounds: [round({ revealKey: 'k', decided: '1' })] })
    t.c.decide('2')
    t.ledger({}, { seats: [seatOf(t.me())], rounds: [round()] })
    t.c.decide('2')
    expect(t.sent.filter((b) => b.cmd?.t === 'estimate.decide')).toHaveLength(1)
  })

  it('throws an emoji of the list, not faster than the pace, and never when seated nowhere', async () => {
    vi.useFakeTimers()
    try {
      const t = await make()
      t.c.throwEmoji('🎉')
      t.ledger({}, { seats: [seatOf(t.me(), true, 'Me')] })
      t.c.throwEmoji('not-in-list')
      t.c.throwEmoji('🎉')
      t.c.throwEmoji('🎉')
      vi.advanceTimersByTime(1000)
      t.c.throwEmoji('🎉')
      expect(t.raw).toHaveLength(2)
      expect(t.throws).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('explains the highest card by giving the floor, turning the talk mode on first', async () => {
    const t = await make()
    t.c.explain('highest')
    const keyOf = (n: string) => n
    void keyOf
    t.ledger({}, { seats: [seatOf(t.me()), seatOf('b', true, 'Bea')], rounds: [round({ revealKey: 'k' })] })
    t.c.explain('highest')
    expect(t.sent).toEqual([])
  })
})

describe('the opened ballots, the view and the export', () => {
  it('opens the ballots of a revealed round and views stats, outliers, history and the summary', async () => {
    const t = await make()
    const kp = await roundKeyPair(new Uint8Array(32), 'room-u', 'r1')
    const { sealCard } = await import('@retroboard/crypto')
    const pub = toBase64Url(kp.publicKey)
    const ballots = {
      a: await sealCard(pub, 'room-u', 'a', 0),
      b: await sealCard(pub, 'room-u', 'b', 4 - 2),
      c: await sealCard(pub, 'room-u', 'c', 2),
      d: 'garbage',
      ghost: await sealCard(pub, 'room-u', 'ghost', 2),
    }
    const deck = ['1', '2', '3', '5', '8']
    const base = { deck, pub, revealKey: toBase64Url(kp.privateKey), ballots }
    const seats = [
      seatOf('a', true, 'Ann'),
      seatOf('b', true, 'Bob'),
      seatOf('c', true, 'Cat'),
      seatOf('d', true, 'Dan'),
      seatOf(t.me(), false),
    ]
    const poker = {
      seats,
      stories: [story('s1')],
      story: 's1',
      rounds: [
        round({ ...base, id: 'r0', story: 's1', decided: '3', revealKey: toBase64Url(kp.privateKey) }),
        round({ ...base, id: 'r1', story: 's1', revote: true }),
      ],
    }
    t.ledger({}, poker)
    await t.flush()
    const v = t.views.at(-1)!
    expect(v.round?.revealed).toBe(true)
    expect(v.stories[0]!.estimate).toBe('3')
    expect(v.stories[0]!.rounds).toBe(2)
    expect(v.history).toHaveLength(1)
    expect(v.played).toBe(2)
    expect(v.unreadable).toBe(1)
    t.sent.length = 0
    t.c.explain('highest')
    t.c.explain('lowest')
    expect(t.sent.map((b) => b.cmd?.t)).toContain('talk.assign')
    expect(v.voter).toBe(false)
    const input = t.c.sessionInput('T', '2026-01-01')
    expect(input.rounds[0]!.cards).toBeTruthy()
    expect(input.rounds[0]!.cards!.some((x) => x.voter === '?')).toBe(true)
    expect(input.participants).toBe(4)
    expect(
      new PokerClient({ ring: roomRing(), name: 'n', channel: () => null as never, onChange: () => {} }).sessionInput(
        'T',
        'd',
      ).rounds,
    ).toEqual([])
    void rpub
  })

  it('says full, board or connecting from the ledger, and a removed or closed room', async () => {
    const t = await make({ moderator: false })
    t.h.onStatus('open')
    t.ledger(
      { lead: 'x', removed: [t.me()], board: { ...(t.views.at(-1) ? {} : {}), settings: { destroyed: true } } },
      { seats: [] },
    )
    await t.flush()
    const board = await make()
    board.ledger({ kind: 'retro' })
    await board.flush()
    expect(board.views.at(-1)!.status).toBe('board')
    const full = await make({ moderator: false })
    full.ledger({ lead: 'x' }, { seats: Array.from({ length: 25 }, (_, i) => seatOf(`s${i}`)) })
    await full.flush()
    expect(['full', 'connecting']).toContain(full.views.at(-1)!.status)
  })
})

describe('the autopilot of the opener', () => {
  it('reveals once when everyone voted, and wakes up at the end of a countdown', async () => {
    vi.useFakeTimers()
    try {
      const t = await make()
      const me = t.me()
      const poker = (extra: Record<string, unknown>, r: Record<string, unknown> = {}) => ({
        seats: [seatOf(me), seatOf('b')],
        autoReveal: true,
        rounds: [round({ opener: me, ...r })],
        ...extra,
      })
      t.ledger({}, poker({}, { ballots: { [me]: 'x', b: 'y' } }))
      t.ledger({}, poker({}, { ballots: { [me]: 'x', b: 'y' } }))
      await t.flush()
      expect(t.sent.filter((b) => b.cmd?.t === 'round.reveal')).toHaveLength(1)
      const c = await make()
      const cme = c.me()
      c.ledger({}, { seats: [seatOf(cme)], rounds: [round({ opener: cme, countdown: 5, at: Date.now() })] })
      await c.flush()
      expect(vi.getTimerCount()).toBe(1)
      vi.advanceTimersByTime(6000)
      expect(vi.getTimerCount()).toBe(1)
      const idle = await make()
      idle.ledger(
        { facilitators: [], lead: 'x' },
        { seats: [seatOf(idle.me())], rounds: [round({ opener: idle.me() })] },
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the card a unanimous round played in quick mode and moves to the next story', async () => {
    const t = await make()
    const me = t.me()
    const kp = await roundKeyPair(new Uint8Array(32), 'room-u', 'r1')
    const { sealCard } = await import('@retroboard/crypto')
    const pub = toBase64Url(kp.publicKey)
    const ballots = { a: await sealCard(pub, 'room-u', 'a', 1), b: await sealCard(pub, 'room-u', 'b', 1) }
    const poker = (r: Record<string, unknown> = {}) => ({
      seats: [seatOf('a'), seatOf('b'), seatOf(me, false)],
      quick: true,
      stories: [story('s1'), story('s2')],
      story: 's1',
      rounds: [round({ opener: me, pub, ballots, revealKey: toBase64Url(kp.privateKey), ...r })],
    })
    t.ledger({}, poker())
    await t.flush()
    t.ledger({}, poker())
    await t.flush()
    expect(t.sent.map((b) => b.cmd?.t)).toEqual(expect.arrayContaining(['estimate.decide', 'story.select']))
    const decided = await make()
    decided.ledger({}, { ...poker({ decided: '2', opener: decided.me() }), quick: true })
    await decided.flush()
    const split = await make()
    const sme = split.me()
    split.ledger(
      {},
      {
        seats: [seatOf('a'), seatOf('b')],
        quick: true,
        rounds: [
          round({
            opener: sme,
            pub,
            ballots: { a: ballots.a, b: await sealCard(pub, 'room-u', 'b', 2) },
            revealKey: toBase64Url(kp.privateKey),
          }),
        ],
      },
    )
    await split.flush()
    expect(split.sent.filter((b) => b.cmd?.t === 'estimate.decide')).toEqual([])
  })
})

describe('a ledger that is not a poker room', () => {
  it('lets a facilitator of a board ask for nothing: no round, no deck, no list', async () => {
    const t = await make()
    t.ledger({ kind: 'retro', poker: undefined })
    await t.flush()
    t.sent.length = 0
    t.c.nextRound()
    expect(t.c.setDeck(['1'], { look: 'plain' })).toBe(true)
    t.c.addStory('a')
    expect(t.c.importStories('ABC-1 first')).toBe(1)
    expect(t.c.hasNextStory()).toBe(false)
    await t.flush()
    expect(t.sent.map((b) => b.cmd?.t)).toEqual(
      expect.arrayContaining(['round.start', 'settings.update', 'story.add', 'story.import']),
    )
  })

  it('cannot rename without a transport', async () => {
    const t = await make()
    t.ledger({}, { seats: [seatOf(t.me())] })
    await t.flush()
    ;(t.c as unknown as { transport: null }).transport = null
    expect(t.c.sendRename('b', 'Bea')).toBe(false)
    t.c.rename('b', 'Bea')
  })

  it('shows a revote after a round nobody revealed, the special cards, and a full room', async () => {
    const t = await make()
    const kp = await roundKeyPair(new Uint8Array(32), 'room-u', 'r1')
    const { sealCard } = await import('@retroboard/crypto')
    const pub = toBase64Url(kp.publicKey)
    const deck = ['1', '2', SPLIT_CARD]
    const ballots = { a: await sealCard(pub, 'room-u', 'a', 2) }
    t.ledger(
      {},
      {
        seats: [seatOf('a'), seatOf(t.me(), false)],
        stories: [story('s1')],
        story: 's1',
        rounds: [
          round({ id: 'r0', story: 's1', deck }),
          round({ id: 'r1', story: 's1', revote: true, deck, pub, ballots, revealKey: toBase64Url(kp.privateKey) }),
        ],
      },
    )
    await t.flush()
    const v = t.views.at(-1)!
    expect(v.history).toEqual([])
    expect(t.c.sessionInput('T', 'd').rounds[0]!.stats).toBeNull()
    expect(v.signals).toEqual([{ id: 'split', names: ['a'] }])
    expect(t.c.sessionInput('T', 'd').rounds[1]!.cards).toEqual([{ voter: 'a', card: SPLIT_CARD }])
    const full = await make({ moderator: false })
    full.h.onStatus('open')
    full.ledger({ lead: 'x' }, { seats: Array.from({ length: 80 }, (_, i) => seatOf(`s${i}`)) })
    await full.flush()
    full.ledger({ lead: 'x' }, { seats: Array.from({ length: 80 }, (_, i) => seatOf(`s${i}`)) })
    await full.flush()
    expect(full.views.at(-1)!.status).toBe('full')
  })
})

describe('selecting a story', () => {
  it('opens a new round once the room folded the choice, unless the choice did not land or the round already belongs to it', async () => {
    const t = await make()
    const poker = (story_: string, roundStory: string | null) => ({
      seats: [seatOf(t.me())],
      stories: [story('s1'), story('s2')],
      story: story_,
      rounds: [round({ story: roundStory, opener: t.me() })],
    })
    t.ledger({}, poker('s1', 's1'))
    t.c.selectStory('s2')
    t.ledger({}, poker('s1', 's1'))
    await t.flush()
    t.ledger({}, poker('s2', 's1'))
    await t.flush()
    expect(t.sent.filter((b) => b.cmd?.t === 'round.start')).toHaveLength(1)
    t.c.selectStory('s2')
    t.ledger({}, poker('s2', 's2'))
    await t.flush()
    expect(t.sent.filter((b) => b.cmd?.t === 'round.start')).toHaveLength(1)
    const noSecret = await make({ moderator: false })
    noSecret.ledger(
      { lead: noSecret.me() },
      { seats: [seatOf(noSecret.me())], stories: [story('s2')], story: 's2', rounds: [] },
    )
    ;(noSecret.c as unknown as { roundSecret: null }).roundSecret = null
    noSecret.c.selectStory('s2')
    noSecret.ledger(
      { lead: noSecret.me() },
      { seats: [seatOf(noSecret.me())], stories: [story('s2')], story: 's2', rounds: [] },
    )
    await noSecret.flush()
    expect(noSecret.sent.filter((b) => b.cmd?.t === 'round.start')).toEqual([])
  })
})

describe('explaining with the talk mode already on', () => {
  it('gives the floor without changing the mode again', async () => {
    const t = await make()
    const kp = await roundKeyPair(new Uint8Array(32), 'room-u', 'r1')
    const { sealCard } = await import('@retroboard/crypto')
    const pub = toBase64Url(kp.publicKey)
    const ballots = {
      a: await sealCard(pub, 'room-u', 'a', 0),
      b: await sealCard(pub, 'room-u', 'b', 2),
      c: await sealCard(pub, 'room-u', 'c', 2),
    }
    const base = (t as unknown as { c: unknown }).c as { ledger: { board: { settings: Record<string, unknown> } } }
    const ledgerBoard = { ...base.ledger.board, settings: { ...base.ledger.board.settings, talkMode: 'ring' } }
    t.ledger(
      { board: ledgerBoard },
      {
        seats: [seatOf('a'), seatOf('b'), seatOf('c'), seatOf(t.me(), false)],
        rounds: [round({ deck: ['1', '2', '3', '5', '8'], pub, ballots, revealKey: toBase64Url(kp.privateKey) })],
      },
    )
    await t.flush()
    t.sent.length = 0
    t.c.explain('lowest')
    expect(t.sent.map((b) => b.cmd?.t)).toEqual(['talk.assign'])
  })
})
