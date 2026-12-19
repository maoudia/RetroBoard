// @vitest-environment happy-dom
import { computed, nextTick, reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'
import { raiseAttention } from '../app/utils/attention-bus'

let fresh: () => void
const room = reactive({}) as Record<string, Loose>
let mounted: (() => void)[] = []
let unmounted: (() => void)[] = []
let hidden = false
let head: Loose = null
const digest = { show: vi.fn() }
const announced: string[] = []
const notices: Loose[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(room)) Reflect.deleteProperty(room, k)
  Object.assign(room, { snapshot: null, myKey: 'me', roomId: 'room-1' })
  mounted = []
  unmounted = []
  hidden = false
  head = null
  announced.length = 0
  notices.length = 0
  digest.show.mockClear()
  useToasts().toasts.value = []
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.stubGlobal('useRoomBoard', () => room)
  vi.stubGlobal('useAttentionDigest', () => digest)
  vi.stubGlobal('useLiveAnnouncer', () => ({ collect: () => {}, polite: (t: string) => announced.push(t) }))
  vi.stubGlobal('useHead', (h: Loose) => (head = h))
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => unmounted.push(fn))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('navigator', { languages: ['en'] })
  window.focus = vi.fn()
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  vi.stubGlobal('computed', computed)
})
afterEach(() => {
  unmounted.forEach((f) => f())
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(globalThis, 'Notification')
})

const snap = (over: Loose = {}) => ({
  settings: {},
  notes: [],
  columns: [{ id: 'c1', title: 'Good' }],
  actions: [],
  chat: [],
  talk: { active: null },
  agenda: null,
  reveal: false,
  presenting: null,
  ...over,
})
const ping = (id: string, mine = false) => ({ id, mine, name: 'Bo', text: `hey @Ada ${id}` })
const mount = async () => {
  const { useAttention } = await import('../app/composables/useAttention')
  useIdentityStore().set({ name: 'Ada', showName: true })
  useAttention()
  mounted.forEach((f) => f())
  room.snapshot = snap()
  await nextTick()
}
const visibility = (nowHidden: boolean) => {
  hidden = nowHidden
  document.dispatchEvent(new Event('visibilitychange'))
}
const title = () => head.titleTemplate.value as string

const grantNotifications = (permission = 'granted', request = async () => 'granted') => {
  class N {
    static permission = permission
    static requestPermission = request
    onclick: (() => void) | null = null
    close = vi.fn()
    constructor(
      public title: string,
      public opts: Loose,
    ) {
      notices.push(this)
    }
  }
  vi.stubGlobal('Notification', N)
}

describe('useAttention', () => {
  it('counts what waits while the tab is hidden, prefixes the title, and lists it on return', async () => {
    await mount()
    expect(title()).toBe('%s')
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    expect(title()).toMatch(/^\(\d+\) %s$/)
    visibility(false)
    expect(title()).toBe('%s')
    expect(digest.show).toHaveBeenCalledOnce()
    expect(announced.length).toBe(1)
    visibility(true)
    visibility(false) // nothing waited this time
    expect(digest.show).toHaveBeenCalledOnce()
  })

  it('raises the timer events the page reports outside the snapshot', async () => {
    await mount()
    visibility(true)
    raiseAttention([{ category: 'timer', at: Date.now() }])
    expect(title()).toMatch(/^\(1\)/)
    visibility(false)
    expect(digest.show).toHaveBeenCalledOnce()
  })

  it('stays quiet for my own ideas, a muted board and do-not-disturb', async () => {
    await mount()
    const settings = useSettingsStore()
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1', true)] })
    await nextTick()
    expect(title()).toBe('%s')
    useBoardAttentionStore().mute('room-1', true)
    room.snapshot = snap({ chat: [ping('n1', true), ping('n2')] })
    await nextTick()
    expect(title()).toBe('%s')
    useBoardAttentionStore().mute('room-1', false)
    settings.s.attnDndUntil = -1
    room.snapshot = snap({ chat: [ping('n1', true), ping('n2'), ping('n3')] })
    await nextTick()
    expect(title()).toBe('%s')
  })

  it('blinks the title only when the person asked and motion is allowed', async () => {
    await mount()
    const settings = useSettingsStore()
    settings.s.attentionBlink = true
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    expect(title()).toMatch(/^\(\d+\)/)
    vi.advanceTimersByTime(1600)
    expect(title()).toBe('%s')
    vi.advanceTimersByTime(1500)
    expect(title()).toMatch(/^\(\d+\)/)
    settings.s.attentionBlink = false
    await nextTick()
    vi.advanceTimersByTime(3200)
    expect(title()).toMatch(/^\(\d+\)/)
    settings.s.attentionBlink = true
    settings.s.motion = 'reduced'
    room.snapshot = snap({ chat: [ping('n1'), ping('n2')] })
    await nextTick()
    vi.advanceTimersByTime(3200)
    expect(title()).toMatch(/^\(\d+\)/)
  })

  it('shows a system notification when allowed, and a click opens the panel of its category', async () => {
    grantNotifications()
    await mount()
    const settings = useSettingsStore()
    const chat = useChatStore()
    vi.stubGlobal('useChatStore', () => chat)
    visibility(true)
    room.snapshot = snap({ chat: [ping('m1')] })
    await nextTick()
    expect(notices).toHaveLength(0) // the switch is off
    settings.s.systemNotify = true
    settings.s.sound = true
    room.snapshot = snap({ chat: [ping('m1'), ping('m2')] })
    await nextTick()
    expect(notices.length).toBeGreaterThan(0)
    notices.at(-1)!.onclick()
    expect(window.focus).toHaveBeenCalled()
    expect(chat.open).toBe(true)
    notices.at(-1)!.close.mockClear()
    const action = { id: 'a1', text: 'ship it', owner: 'Ada', status: 'open' }
    useIdentityStore().set({ name: 'Ada', showName: true })
    vi.advanceTimersByTime(61_000) // the notification rate limit is per minute
    room.snapshot = snap({ chat: [], actions: [action] })
    await nextTick()
    const count = notices.length
    notices.at(-1)!.onclick()
    expect(useUiStore().dialog).toBe('actions')
    expect(count).toBeGreaterThan(1)
  })

  it('offers the system notifications once on return, and turns them on from the toast', async () => {
    grantNotifications('default', async () => 'granted')
    await mount()
    const settings = useSettingsStore()
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    visibility(false)
    expect(settings.s.notifyOffer).toBe('shown')
    const offer = useToasts().toasts.value.find((t) => t.action?.testid === 'notify-offer-on')!
    expect(offer).toBeDefined()
    offer.action!.run()
    await vi.advanceTimersByTimeAsync(10)
    expect(settings.s.systemNotify).toBe(true)
    // refused: the toast says so
    fresh()
  })

  it('says so when the offer is refused', async () => {
    grantNotifications('default', async () => 'denied')
    await mount()
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    visibility(false)
    useToasts()
      .toasts.value.find((t) => t.action?.testid === 'notify-offer-on')!
      .action!.run()
    await vi.advanceTimersByTimeAsync(10)
    expect(useToasts().toasts.value.some((t) => t.tone === 'warn')).toBe(true)
    expect(useSettingsStore().s.systemNotify).toBe(false)
  })

  it('puts everything back when the page goes away', async () => {
    await mount()
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    unmounted.forEach((f) => f())
    expect(title()).toBe('%s')
    visibility(false)
    visibility(true)
    raiseAttention([{ category: 'timer', at: 1 }]) // the sink is gone
    expect(title()).toBe('%s')
  })
})
