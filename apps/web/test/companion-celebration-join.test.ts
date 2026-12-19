// @vitest-environment happy-dom
import { nextTick, reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

const channel = vi.hoisted(() => ({ open: vi.fn() }))
vi.mock('../app/adapters/join-channel', () => ({ openJoinChannel: channel.open }))

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
let mounted: (() => void)[] = []
let unmounted: (() => void)[] = []
const listeners = new Set<(prev: Loose, next: Loose) => void>()
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, {
    snapshot: null,
    access: { canSteer: true },
    commands: { postChat: vi.fn() },
    onSnapshot: (fn: (p: Loose, n: Loose) => void) => (listeners.add(fn), () => listeners.delete(fn)),
  })
  listeners.clear()
  mounted = []
  unmounted = []
  channel.open.mockReset()
  vi.useFakeTimers()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useLiveAnnouncer', () => ({ collect: vi.fn(), polite: () => {} }))
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => unmounted.push(fn))
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { wsUrl: 'wss://relay.test' } }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => vi.useRealTimers())

const agenda = (current: number, kinds = ['write', 'discuss']) => ({
  current,
  startedAt: 0,
  pausedAt: null,
  rules: false,
  autoPublish: false,
  phases: kinds.map((kind, i) => ({ id: `p${i}`, kind, plannedMs: 1000 })),
})

describe('useCompanion', () => {
  it('says a fixed line when the agenda reaches a phase, for the person who turned it on', async () => {
    const { useCompanion } = await import('../app/composables/useCompanion')
    const settings = useSettingsStore()
    const c = useCompanion()
    c.share() // nothing to share
    board.snapshot = { agenda: agenda(0) }
    await nextTick()
    settings.s.companion = 'coach'
    board.snapshot = { agenda: agenda(1) }
    await nextTick()
    await vi.advanceTimersByTimeAsync(10)
    expect(c.message.value).toMatchObject({ persona: 'coach', source: 'fixed' })
    expect(c.message.value!.text.length).toBeGreaterThan(0)
    const first = c.message.value!.id
    board.snapshot = { agenda: agenda(0) }
    await nextTick()
    await vi.advanceTimersByTimeAsync(10)
    expect(c.message.value!.id).toBeGreaterThan(first)
    c.share()
    expect(board.commands.postChat).toHaveBeenCalledOnce()
    expect(c.message.value).toBeNull()
  })

  it('stays quiet when it is off, on a reload, with no running phase, for a typing person, or if muted meanwhile', async () => {
    const { useCompanion } = await import('../app/composables/useCompanion')
    const settings = useSettingsStore()
    const c = useCompanion()
    board.snapshot = { agenda: agenda(0) } // the first snapshot is a baseline
    await nextTick()
    board.snapshot = { agenda: agenda(1) } // off by default
    await nextTick()
    await vi.advanceTimersByTimeAsync(10)
    expect(c.message.value).toBeNull()
    settings.s.companion = 'pirate'
    board.snapshot = { agenda: { ...agenda(0), current: -1 } } // before the start: no phase
    await nextTick()
    board.snapshot = { agenda: null }
    await nextTick()
    board.snapshot = { agenda: agenda(1) }
    document.body.innerHTML = '<textarea id="t"></textarea>'
    document.getElementById('t')!.focus()
    await nextTick()
    await vi.advanceTimersByTimeAsync(10)
    expect(c.message.value).toBeNull() // never over someone typing
    ;(document.activeElement as HTMLElement).blur()
    board.snapshot = { agenda: agenda(0) }
    await nextTick()
    settings.s.companion = ''
    await vi.advanceTimersByTimeAsync(10)
    expect(c.message.value).toBeNull() // muted while it thought
    c.dismiss()
    expect(c.message.value).toBeNull()
  })

  it('keeps the fixed line when the model is too slow, and only a facilitator shares it', async () => {
    const { useCompanion } = await import('../app/composables/useCompanion')
    const settings = useSettingsStore()
    settings.s.companion = 'zen'
    settings.s.aiProvider = 'chrome'
    vi.stubGlobal('LanguageModel', undefined)
    const c = useCompanion()
    board.snapshot = { agenda: agenda(0) }
    await nextTick()
    board.snapshot = { agenda: agenda(1) }
    await nextTick()
    await vi.advanceTimersByTimeAsync(9000)
    expect(c.message.value?.persona).toBe('zen')
    board.access = { canSteer: false }
    c.share()
    expect(board.commands.postChat).not.toHaveBeenCalled()
    expect(c.message.value).not.toBeNull()
  })
})

describe('useDoneCelebration', () => {
  const action = (status: string, at: number, extra: Loose = {}) => ({
    id: 'a1',
    status,
    sourceNote: 'n1',
    history: [{ status, at }],
    ...extra,
  })
  const snap = (a: Loose, now = 1000) => ({ actions: [a], now })

  it('celebrates an action that just went to done, on the idea and in the drawer, then queues the rest', async () => {
    const { useDoneCelebration } = await import('../app/composables/useDoneCelebration')
    vi.stubGlobal('CSS', { escape: (s: string) => s })
    vi.stubGlobal('requestAnimationFrame', () => 0)
    document.body.innerHTML =
      '<div data-anchor="n1"></div><div data-testid="action-a1"></div><div data-testid="action-a2"></div>'
    useDoneCelebration()
    mounted.forEach((f) => f())
    expect(listeners.size).toBe(1)
    const emit = (prev: Loose, next: Loose) => listeners.forEach((l) => l(prev, next))
    emit(null, snap(action('open', 0)))
    expect(document.querySelectorAll('[data-celebration]')).toHaveLength(0)
    emit(snap(action('open', 0)), snap(action('done', 900)))
    expect(document.querySelectorAll('[data-celebration]').length).toBeGreaterThan(0)
    vi.advanceTimersByTime(1500)
    expect(document.querySelectorAll('[data-celebration]')).toHaveLength(0)
    // an action with nothing on screen is skipped, and a burst beyond the queue becomes one combined effect
    const many = (status: string, at: number) => ({
      now: 1000,
      actions: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((id) => ({
        id,
        status,
        sourceNote: null,
        history: [{ status, at }],
      })),
    })
    emit(many('open', 0), many('done', 900))
    vi.advanceTimersByTime(10_000)
    unmounted.forEach((f) => f())
    expect(listeners.size).toBe(0)
  })

  it('plays nothing when celebrations are off, and a static check under reduced motion', async () => {
    const { useDoneCelebration } = await import('../app/composables/useDoneCelebration')
    vi.stubGlobal('CSS', { escape: (s: string) => s })
    document.body.innerHTML = '<div data-testid="action-a1"></div>'
    const settings = useSettingsStore()
    useDoneCelebration()
    mounted.forEach((f) => f())
    const emit = (prev: Loose, next: Loose) => listeners.forEach((l) => l(prev, next))
    settings.s.celebrations = false
    emit(snap(action('open', 0)), snap(action('done', 900)))
    expect(document.querySelectorAll('[data-celebration]')).toHaveLength(0)
    settings.s.celebrations = true
    document.documentElement.dataset.motion = 'reduced'
    emit(snap(action('open', 0)), snap(action('done', 900)))
    expect(document.querySelector('[data-celebration="static"]')).not.toBeNull()
    vi.advanceTimersByTime(1000)
    delete document.documentElement.dataset.motion
  })
})

describe('join code composables', () => {
  it('keeps the holder side reactive and starts a code on the configured relay', async () => {
    channel.open.mockReturnValue({ send: vi.fn(), close: vi.fn() })
    const { useJoinHostStore } = await import('../app/stores/join-host')
    const host = useJoinHostStore()
    expect([host.code, host.knocks, host.connected]).toEqual([null, [], false])
    await host.start(() => 'https://x.test/boards#q=abc')
    expect(channel.open).toHaveBeenCalledWith(expect.any(String), 'wss://relay.test', expect.any(Object))
    expect(host.code).toEqual(expect.any(String))
    host.stop()
    expect(host.code).toBeNull()
    expect(typeof host.admit).toBe('function')
    expect(typeof host.refuse).toBe('function')
  })

  it('keeps the joiner side reactive', async () => {
    const { useJoinByCode } = await import('../app/composables/useJoinByCode')
    vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
    const j = useJoinByCode()
    expect([j.state.value, j.number.value]).toEqual(['idle', ''])
    j.cancel()
    expect(typeof j.join).toBe('function')
  })
})
