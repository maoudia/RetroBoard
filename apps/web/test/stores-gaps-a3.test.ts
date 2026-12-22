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

const snap = (over: Loose = {}) => ({
  settings: {},
  notes: [],
  columns: [{ id: 'c1', title: 'Good' }],
  agenda: null,
  reveal: false,
  ...over,
})
const me = { me: true, key: 'me', conn: 'c0', name: 'Me' }
const other = (key: string, name: string) => ({ me: false, key, conn: `c-${key}`, name })
const note = (id: string, author: string, columnId = 'c1') => ({ id, author, columnId, mine: false })

describe('activity store, publishes', () => {
  it('sums up a crowd, leaves an unknown column untitled and survives the board going away first', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    board.snapshot = snap()
    await nextTick()
    const authors = ['A', 'B', 'C', 'D']
    board.snapshot = snap({ notes: authors.map((n) => note(`n-${n}`, n)) })
    await nextTick()
    vi.advanceTimersByTime(3000)
    expect(a.entries.map((e) => e)).toMatchObject([{ kind: 'published', people: 4, count: 4 }])
    board.snapshot = snap({ notes: [...board.snapshot!.notes, note('x1', 'Ada', 'gone')] })
    await nextTick()
    vi.advanceTimersByTime(3000)
    expect(a.entries.find((e) => e.name === 'Ada')).toMatchObject({ kind: 'published', column: '', count: 1 })
    // the window closes while the snapshot is already gone (its watcher has not run yet)
    board.snapshot = snap({ notes: [...board.snapshot!.notes, note('x2', 'Bo')] })
    await nextTick()
    const before = a.entries.length
    board.snapshot = null
    vi.advanceTimersByTime(3000)
    expect(a.entries).toHaveLength(before + 1)
    expect(a.entries.find((e) => e.name === 'Bo')).toMatchObject({ kind: 'published', column: '' })
    await nextTick()
    expect(a.entries).toEqual([])
  })
})

describe('activity store, arrivals', () => {
  it('keeps quiet about events that are not arrivals', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const { roomTools } = await import('../app/composables/useRoomBoard')
    const a = useActivityStore()
    const room = (played: number) => ({ snapshot: { peers: [me] }, marks: { played, estimates: 0 } }) as never
    roomTools.value = room(0)
    await nextTick()
    const logged = a.entries.length
    roomTools.value = room(1)
    await nextTick()
    vi.advanceTimersByTime(3000)
    expect(a.entries.length).toBeGreaterThan(logged)
    expect(useToasts().toasts.value).toEqual([])
    roomTools.value = null
    await nextTick()
  })
})

describe('activity store, estimates', () => {
  it('logs estimates whether or not the board has a ledger or a facilitator key', async () => {
    const { useActivityStore } = await import('../app/stores/activity')
    const a = useActivityStore()
    const estimates = (card: string) => ({ estimates: { n1: { card, by: 'a' } } })
    board.snapshot = snap({ notes: [{ id: 'n1', text: 'US-1' }] })
    board.peers = [me, other('a', 'Ada')]
    for (const ledger of [null, {}]) {
      estimation.state = null
      await nextTick()
      board.ledger = ledger
      estimation.state = { estimates: {} }
      await nextTick()
      const before = a.entries.length
      estimation.state = estimates(ledger ? '8' : '5')
      await nextTick()
      expect(a.entries.length).toBe(before + 1)
    }
  })
})
