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

describe('useAttention gaps', () => {
  it('leaves the panels alone when a notification of a plain board category is clicked', async () => {
    grantNotifications()
    await mount()
    useSettingsStore().s.systemNotify = true
    const ui = useUiStore()
    visibility(true)
    raiseAttention([{ category: 'timer', at: Date.now() }])
    expect(notices.length).toBeGreaterThan(0)
    notices.at(-1)!.onclick()
    expect([window.focus, ui.dialog]).toEqual([expect.any(Function), null])
  })

  it('does not offer the notifications on return when they were turned on meanwhile', async () => {
    grantNotifications('default')
    await mount()
    const settings = useSettingsStore()
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    settings.s.systemNotify = true
    visibility(false)
    expect(settings.s.notifyOffer).not.toBe('shown')
  })

  it('derives events for a person who has no name yet', async () => {
    const { useAttention } = await import('../app/composables/useAttention')
    useAttention()
    mounted.forEach((f) => f())
    room.snapshot = snap()
    await nextTick()
    visibility(true)
    room.snapshot = snap({ chat: [ping('n1')] })
    await nextTick()
    expect(title()).toBe('%s')
  })

  it('keeps quiet when the snapshot goes away', async () => {
    await mount()
    visibility(true)
    room.snapshot = null
    await nextTick()
    expect(title()).toBe('%s')
  })
})
