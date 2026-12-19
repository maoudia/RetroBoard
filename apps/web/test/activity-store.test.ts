import { nextTick, reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'
import { publishLabel } from '../app/utils/publish-label'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
const estimation = reactive({ state: null as Loose }) as Record<string, Loose>
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
  vi.stubGlobal('publishLabel', publishLabel)
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, { snapshot: null, peers: [], ledger: null })
  estimation.state = null
  useToasts().toasts.value = []
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

const peers = (...others: [string, string][]) => [
  { me: true, key: 'me', conn: 'c0', name: 'Me' },
  ...others.map(([key, name]) => ({ me: false, key, conn: `c-${key}`, name })),
]
const snap = (over: Loose = {}) => ({
  settings: {},
  notes: [],
  columns: [{ id: 'c1', title: 'Good' }],
  agenda: null,
  reveal: false,
  ...over,
})

describe('activity store', () => {
  it('logs who joined and left, announces them together once, and counts what is unread', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    board.snapshot = snap()
    board.peers = peers() // the baseline: nobody is announced
    await nextTick()
    expect(a.entries).toEqual([])
    board.peers = peers(['a', 'Ada'], ['b', 'Bo'])
    await nextTick()
    expect(a.unread).toBe(2)
    expect(a.entries.map((e) => e.kind)).toEqual(expect.arrayContaining(['participant.joined']))
    vi.advanceTimersByTime(1500)
    expect(useToasts().toasts.value).toHaveLength(1)
    board.peers = peers(['b', 'Bo'])
    await nextTick()
    vi.advanceTimersByTime(1500)
    expect(a.entries.some((e) => e.kind === 'participant.left')).toBe(true)
    a.markRead()
    expect(a.unread).toBe(0)
  })

  it('stays silent when the board turns arrival announcements off, and without me in the list', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    board.snapshot = snap({ settings: { announceArrivals: false } })
    board.peers = peers()
    await nextTick()
    board.peers = peers(['a', 'Ada'])
    await nextTick()
    vi.advanceTimersByTime(2000)
    expect(a.unread).toBe(1)
    expect(useToasts().toasts.value).toEqual([])
    board.peers = [{ me: false, key: 'z', conn: 'z', name: 'Zed' }] // no "me": the baseline resets
    await nextTick()
    expect(a.unread).toBe(1)
  })

  it('logs the phases of the retro and clears with the board', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    const agenda = (current: number, pausedAt: number | null = null) => ({
      current,
      pausedAt,
      startedAt: 0,
      rules: false,
      autoPublish: false,
      phases: [
        { id: 'p0', kind: 'write', plannedMs: 1 },
        { id: 'p1', kind: 'vote', plannedMs: 1 },
      ],
    })
    board.snapshot = snap({ agenda: agenda(0) })
    await nextTick()
    board.snapshot = snap({ agenda: agenda(1) })
    await nextTick()
    board.snapshot = snap({ agenda: agenda(1, 5) })
    await nextTick()
    expect(a.entries.map((e) => e.kind)).toEqual(['agenda.paused', 'phase.started'])
    board.snapshot = null
    await nextTick()
    expect([a.entries, a.unread]).toEqual([[], 0])
  })

  it('announces what is published, in a batch, and as a toast only when the board asks', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    const note = (id: string) => ({ id, author: 'Ada', columnId: 'c1', mine: false })
    board.snapshot = snap({ settings: { announcePublish: true }, notes: [note('n0')] })
    await nextTick()
    board.snapshot = snap({ settings: { announcePublish: true }, notes: [note('n0'), note('n1'), note('n2')] })
    await nextTick()
    for (let i = 0; i < 40 && !a.entries.some((e) => e.kind === 'published'); i++) vi.advanceTimersByTime(250)
    expect(a.entries.filter((e) => e.kind === 'published').length).toBeGreaterThan(0)
    expect(useToasts().toasts.value.length).toBeGreaterThan(0)
    useToasts().toasts.value = []
    const ui = useUiStore()
    ui.presenter = true
    board.snapshot = snap({
      settings: { announcePublish: true },
      notes: [note('n0'), note('n1'), note('n2'), note('n3')],
    })
    await nextTick()
    vi.advanceTimersByTime(10_000)
    expect(useToasts().toasts.value).toEqual([])
    board.snapshot = null
    await nextTick()
  })

  it('follows a poker room: its people and its progress', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const { roomTools } = await import('../app/composables/useRoomBoard')
    const a = useActivityStore()
    const room = (others: [string, string][], played: number, estimates: number) =>
      ({ snapshot: { peers: peers(...others) }, marks: { played, estimates } }) as never
    roomTools.value = room([], 0, 0)
    await nextTick()
    roomTools.value = room([['a', 'Ada']], 1, 1)
    await nextTick()
    vi.advanceTimersByTime(2000)
    expect(a.entries.map((e) => e.kind)).toEqual(
      expect.arrayContaining(['participant.joined', 'round.revealed', 'estimate.set']),
    )
    roomTools.value = { snapshot: { peers: [] }, marks: { played: 1, estimates: 1 } } as never // not me: baseline
    await nextTick()
    roomTools.value = null
    await nextTick()
    expect([a.entries, a.unread]).toEqual([[], 0])
  })

  it('logs the estimates of the estimation phase', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    board.snapshot = snap()
    board.peers = peers(['a', 'Ada'])
    board.ledger = { facilitatorKey: 'me' }
    estimation.state = { estimates: {} }
    await nextTick()
    estimation.state = { estimates: { n1: { card: '5', by: 'a' } } }
    board.snapshot = snap({ notes: [{ id: 'n1', text: 'US-1 login' }] })
    await nextTick()
    estimation.state = { estimates: { n1: { card: '8', by: 'me' } } }
    await nextTick()
    expect(a.entries.map((e) => e.kind).filter((k) => k.startsWith('estimate'))).toHaveLength(2)
    estimation.state = null
    await nextTick()
  })
})
