// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { randomBytes, toBase64Url } from '@retroboard/crypto'
import { nuxtEnv } from './nuxt-env'

await nuxtEnv()
const { EstimationSession } = await import('../app/estimation/session')
const { roundPub, sealTo, revealKey } = await import('../app/estimation/keys')

const secret = toBase64Url(randomBytes(32))
const ring = (facilitator = true, sig?: true) =>
  ({
    roomId: 'room-1',
    roomKey: 'k',
    ...(facilitator ? { facilitatorSecret: secret } : {}),
    ...(sig ? { sig } : {}),
  }) as never
const DECK = ['1', '2', '3']
const running = { current: 0, phases: [{ kind: 'estimate' }] }

interface Opts {
  agenda?: unknown
  facilitators?: string[]
  rounds?: unknown[]
  seats?: unknown[]
  queue?: string[]
  estimates?: Record<string, unknown>
  notes?: unknown[]
  ledger?: boolean
}
function setup(o: Opts = {}, sealed?: never) {
  const board = reactive({
    ledger:
      o.ledger === false
        ? null
        : {
            facilitators: o.facilitators ?? ['me'],
            selfNames: {},
            names: {},
            estimation: {
              poker: { seats: o.seats ?? [{ key: 'me', name: 'Me', voter: true }], rounds: o.rounds ?? [], deck: DECK },
              queue: o.queue ?? ['n1', 'n2'],
              estimates: o.estimates ?? {},
              items: {},
              current: null,
            },
          },
    snapshot: { agenda: 'agenda' in o ? o.agenda : running, notes: o.notes ?? [], peers: [] },
    roomId: 'room-1',
    actorKey: () => 'me',
    sendBody: vi.fn(() => true),
    commands: { nextPhase: vi.fn(), setAgenda: vi.fn(), startAgenda: vi.fn() },
  })
  const s = new EstimationSession(board as never, () => 'Me', sealed)
  const flush = async () => {
    await (s as unknown as { queue: Promise<void> }).queue
  }
  const sent = () => board.sendBody.mock.calls.map((c) => (c[0] as { cmd: { t: string } }).cmd)
  return { s, board, flush, sent }
}
const round = (o: Record<string, unknown> = {}) => ({
  id: 'r1',
  story: null,
  opener: 'x',
  pub: 'p',
  revote: false,
  deck: DECK,
  at: 1,
  countdown: 0,
  ballots: {},
  revealKey: null,
  decided: null,
  look: 'plain',
  ...o,
})

beforeEach(() => sessionStorage.clear())

describe('the derived state of an estimation session', () => {
  it('is empty without a ledger and shows the progress of a queue', () => {
    const none = setup({ ledger: false })
    expect(none.s.state.value).toBeNull()
    expect(none.s.estimates.value).toEqual({})
    expect(none.s.progress.value).toBeNull()
    expect(none.s.view.value).toBeNull()
    expect(none.s.facilitator.value).toBe(false)
    const { s } = setup({ estimates: { a: {} } })
    expect(s.progress.value).toEqual({ n: 2, total: 3 })
    expect(s.estimates.value).toEqual({ a: {} })
    expect(s.running.value).toBe(true)
    expect(s.roundOpen.value).toBe(false)
    expect(s.enterable.value).toBe(true)
    expect(s.keyed.value).toBe(false)
    expect(setup({ queue: [] }).s.progress.value).toBeNull()
    expect(setup({ agenda: null }).s.running.value).toBe(false)
  })

  it('builds the view once the board has a ledger and a snapshot', () => {
    expect(setup().s.view.value?.left).toBe(2)
    const { s, board } = setup()
    ;(board.snapshot as unknown) = null
    expect(s.view.value).toBeNull()
  })
})

describe('binding a session to a room', () => {
  it('restores my card from the sealed storage and derives the keys of a facilitator link', async () => {
    const read = vi.fn(async () => ({ round: 'r1', index: 1 }))
    const { s } = setup({}, { read, write: vi.fn() } as never)
    await s.bind(ring())
    expect(s.mine.value).toEqual({ round: 'r1', index: 1 })
    expect(s.keyed.value).toBe(true)
    expect(s.signer.value).toBeTruthy()
    await s.bind(ring(true, true))
    expect(s.signer.value).toBeTruthy()
  })

  it('has no key and no card without the link or a storage', async () => {
    const { s } = setup()
    await s.bind(ring(false))
    expect(s.mine.value).toBeNull()
    expect(s.keyed.value).toBe(false)
    expect(s.signer.value).toBeNull()
  })
})

describe('what a participant writes by itself', () => {
  it('takes a seat once and sends back the card kept in this tab', async () => {
    const { s, board, flush, sent } = setup({
      seats: [],
      rounds: [round()],
      facilitators: [],
    })
    await s.bind(ring(false))
    s.mine.value = { round: 'r1', index: 1 }
    board.ledger!.estimation.poker.rounds[0]!.pub = await roundPub(
      { roomId: 'room-1' } as never,
      new Uint8Array(32),
      'r1',
    )
    s.onChange()
    s.onChange()
    await flush()
    expect(sent().filter((c) => c.t === 'seat.join')).toHaveLength(1)
    expect(sent().filter((c) => c.t === 'vote.seal')).toHaveLength(1)
  })

  it('writes nothing when the phase is not running, the card is not for the round or the vote already counts', async () => {
    const off = setup({ agenda: null, seats: [] })
    await off.s.bind(ring(false))
    off.s.onChange()
    await off.flush()
    expect(off.sent()).toEqual([])
    const voted = setup({ rounds: [round({ ballots: { me: 'x' } })] })
    await voted.s.bind(ring(false))
    voted.s.mine.value = { round: 'r1', index: 0 }
    voted.s.onChange()
    await voted.flush()
    const other = setup({ rounds: [round()] })
    await other.s.bind(ring(false))
    other.s.mine.value = { round: 'r9', index: 0 }
    other.s.onChange()
    await other.flush()
    expect([...voted.sent(), ...other.sent()]).toEqual([])
  })

  it('does not write before it is bound', async () => {
    const { s, flush, sent } = setup({ seats: [] })
    s.onChange()
    await flush()
    expect(sent()).toEqual([])
  })

  it('opens the ballots of a revealed round once, and calls a ballot it cannot open unreadable', async () => {
    const r = { roomId: 'room-1', pq: false } as never
    const sec = new Uint8Array(32).fill(3)
    const pub = await roundPub(r, sec, 'r1')
    const revealed = round({
      pub,
      revealKey: await revealKey(r, sec, 'r1'),
      ballots: { a: await sealTo(r, pub, 'a', 2), b: 'garbage' },
    })
    const { s, flush } = setup({ rounds: [revealed] })
    await s.bind({ roomId: 'room-1', roomKey: 'k' } as never)
    s.onChange()
    await flush()
    expect(s.opened.value.get('r1')!.cards).toMatchObject({ picks: { a: 2 }, unreadable: ['b'] })
    const before = s.opened.value
    s.onChange()
    await flush()
    expect(s.opened.value).toBe(before)
  })

  it('survives a failing job', async () => {
    const { s, board, flush } = setup()
    await s.bind(ring())
    board.sendBody.mockImplementation(() => {
      throw new Error('boom')
    })
    s.onChange()
    await flush()
    s.startRound('n1')
    await expect(flush()).resolves.toBeUndefined()
  })
})

describe('voting and revealing', () => {
  it('seals a card, keeps it sealed at rest, and refuses a bad pick', async () => {
    const write = vi.fn()
    const pub = await roundPub({ roomId: 'room-1', pq: false } as never, new Uint8Array(32), 'r1')
    const { s, flush, sent } = setup({ rounds: [round({ pub })] }, { read: async () => null, write } as never)
    await s.bind({ roomId: 'room-1', roomKey: 'k' } as never)
    s.vote(9)
    s.vote(1.5)
    s.vote(-1)
    expect(sent()).toEqual([])
    s.vote(1)
    await flush()
    expect(s.mine.value).toEqual({ round: 'r1', index: 1 })
    expect(write).toHaveBeenCalledOnce()
    expect(sent().map((c) => c.t)).toEqual(['vote.seal'])
  })

  it('refuses a vote with no open round or from a watcher, and keeps the card in memory without a storage', async () => {
    const none = setup()
    none.s.vote(0)
    const watcher = setup({ rounds: [round()], seats: [{ key: 'me', name: 'Me', voter: false }] })
    watcher.s.vote(0)
    expect(none.sent().concat(watcher.sent())).toEqual([])
    const pub = await roundPub({ roomId: 'room-1', pq: false } as never, new Uint8Array(32), 'r1')
    const mem = setup({ rounds: [round({ pub })] })
    await mem.s.bind({ roomId: 'room-1', roomKey: 'k' } as never)
    mem.s.vote(0)
    await mem.flush()
    expect(mem.s.mine.value).toEqual({ round: 'r1', index: 0 })
  })

  it('reveals only from the device that opened the round', async () => {
    const { s, flush, sent } = setup({ rounds: [round()] })
    await s.bind(ring())
    s.reveal()
    await flush()
    expect(sent()).toEqual([])
    const opener = setup({ rounds: [round({ opener: 'will-be-signer' })] })
    await opener.s.bind(ring())
    opener.board.ledger!.estimation.poker.rounds[0]!.opener = opener.s.signer.value!
    opener.s.reveal()
    await opener.flush()
    expect(opener.sent().map((c) => c.t)).toEqual(['round.reveal'])
    expect(setup().s.reveal()).toBeUndefined()
  })
})

describe('what the facilitator writes', () => {
  it('opens a round on a queued ticket, a re-vote included', async () => {
    const { s, flush, sent } = setup()
    await s.bind(ring())
    s.startRound('missing')
    s.startRound('n1')
    s.startRound('n2', true)
    await flush()
    expect(sent()).toMatchObject([
      { t: 'round.start', item: 'n1' },
      { t: 'round.start', item: 'n2', revote: true },
    ])
    const guest = setup()
    await guest.s.bind(ring(false))
    guest.s.startRound('n1')
    expect(guest.sent()).toEqual([])
  })

  it('sends a command, estimates and a decision only as a facilitator', async () => {
    const guest = setup({ facilitators: [], rounds: [round({ revealKey: 'k' })] })
    guest.s.command({ t: 'queue.skip' } as never)
    expect(guest.s.writeEstimates([{ item: 'n1', card: '3' }])).toBe(false)
    guest.s.decide('2')
    expect(guest.sent()).toEqual([])
    const { s, sent } = setup({ rounds: [round({ revealKey: 'k' })] })
    s.command({ t: 'queue.skip' } as never)
    expect(s.writeEstimates([{ item: 'n1', card: '3' }])).toBe(true)
    s.decide('nope')
    s.decide('2')
    expect(sent().map((c) => c.t)).toEqual(['queue.skip', 'estimate.set', 'estimate.decide'])
  })

  it('decides nothing for a round still open or already decided, or with no round', () => {
    for (const rounds of [[], [round()], [round({ revealKey: 'k', decided: '1' })]]) {
      const { s, sent } = setup({ rounds })
      s.decide('2')
      expect(sent()).toEqual([])
    }
  })

  it('recognises a facilitator by the key its link signs with', async () => {
    const { s, board } = setup({ facilitators: [] })
    await s.bind(ring())
    expect(s.facilitator.value).toBe(false)
    board.ledger!.facilitators = [s.signer.value!]
    expect(s.facilitator.value).toBe(true)
  })

  it('goes to the next phase, after a confirmation when a vote is open', () => {
    const calm = setup()
    calm.s.nextPhase()
    expect(calm.board.commands.nextPhase).toHaveBeenCalledOnce()
    const open = setup({ rounds: [round()] })
    open.s.nextPhase()
    expect(open.s.leaving.value).toBe(true)
    expect(open.board.commands.nextPhase).not.toHaveBeenCalled()
  })
})

describe('starting the estimation', () => {
  const plan = { items: ['n1', 'n2'], sources: ['c1'] }

  it('refuses without the facilitator link, a ticket or a snapshot, or where the phase cannot be entered', async () => {
    const guest = setup()
    await guest.s.bind(ring(false))
    expect(guest.s.begin(plan)).toBe(false)
    const { s, board } = setup()
    await s.bind(ring())
    expect(s.begin({ items: [], sources: [] })).toBe(false)
    const closed = setup({ agenda: { current: 1, phases: [{ kind: 'write' }] } })
    await closed.s.bind(ring())
    expect(closed.s.begin(plan)).toBe(false)
    expect(board.sendBody).not.toHaveBeenCalled()
  })

  it('writes the queue, the imported estimates and the first round on a running phase', async () => {
    sessionStorage.setItem('retroboard:ticket-estimates:room-1', JSON.stringify({ 'AB-1': '5' }))
    const { s, flush, sent, board } = setup({ notes: [{ id: 'n1', text: 'AB-1 title' }] })
    await s.bind(ring())
    expect(s.begin({ ...plan, deck: ['1', '2'] })).toBe(true)
    await flush()
    expect(sent()).toMatchObject([
      { t: 'queue.set', deck: ['1', '2'] },
      { t: 'estimate.set', item: 'n1', card: '5', source: 'import' },
      { t: 'round.start', round: 'r1', item: 'n1' },
    ])
    expect(board.commands.startAgenda).not.toHaveBeenCalled()
  })

  it('enters the phase first: a new agenda, or a phase inserted after the running one', async () => {
    const fresh = setup({ agenda: null })
    await fresh.s.bind(ring())
    expect(fresh.s.begin(plan)).toBe(true)
    expect(fresh.board.commands.setAgenda).toHaveBeenCalledWith([{ kind: 'estimate', minutes: 40 }])
    expect(fresh.board.commands.startAgenda).toHaveBeenCalledOnce()
    expect(fresh.sent()[0]).not.toHaveProperty('deck')
    const insert = setup({ agenda: { current: 0, phases: [{ kind: 'write', plannedMs: 60000 }] } })
    await insert.s.bind(ring())
    expect(insert.s.begin(plan)).toBe(true)
    expect(insert.board.commands.setAgenda).toHaveBeenCalledOnce()
    expect(insert.board.commands.nextPhase).toHaveBeenCalledOnce()
    await insert.flush()
  })
})

describe('a board that holds no estimation yet', () => {
  it('starts the first round of a room with no id and a snapshot with no notes', async () => {
    const { s, board, flush, sent } = setup()
    await s.bind(ring())
    delete (board.ledger as { estimation?: unknown }).estimation
    ;(board as { roomId: string | null }).roomId = null
    delete (board.snapshot as { notes?: unknown }).notes
    expect(s.roundOpen.value).toBe(false)
    s.onChange()
    expect(s.begin({ items: ['n1'], sources: [] })).toBe(true)
    await flush()
    expect(sent()).toMatchObject([{ t: 'queue.set' }, { t: 'round.start', round: 'r1', item: 'n1' }])
  })
})
