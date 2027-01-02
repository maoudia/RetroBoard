// @vitest-environment happy-dom
import { nextTick, reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

const openNewRoom = vi.hoisted(() => vi.fn())
vi.mock('../app/poker/new-room', () => ({ openNewRoom }))

let fresh: () => void
let unmounted: (() => void)[] = []
let mounted: (() => void)[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  unmounted = []
  mounted = []
  openNewRoom.mockClear()
  useToasts().toasts.value = []
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => unmounted.push(fn))
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => vi.useRealTimers())

describe('useKeyboardInset', () => {
  it('measures what the on-screen keyboard takes, and lets go', async () => {
    const { useKeyboardInset } = await import('../app/composables/useKeyboardInset')
    const listeners = new Map<string, () => void>()
    const vv = {
      height: 400,
      offsetTop: 10,
      addEventListener: (t: string, f: () => void) => listeners.set(t, f),
      removeEventListener: (t: string) => listeners.delete(t),
    }
    vi.stubGlobal('visualViewport', vv)
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
    const k = useKeyboardInset()
    k.watchViewport(true)
    expect(k.inset.value).toBe(390)
    vv.height = 900
    listeners.get('resize')!()
    expect(k.inset.value).toBe(0)
    expect([...listeners.keys()].sort()).toEqual(['resize', 'scroll'])
    k.watchViewport(false)
    expect([k.inset.value, listeners.size]).toEqual([0, 0])
    // Brave on an iPhone: the page already ends above the keys while the window says 800. Nothing is added a second time.
    vv.height = 400
    const shrunk = useKeyboardInset({
      value: { getBoundingClientRect: () => ({ bottom: 410 }) } as unknown as HTMLElement,
    })
    shrunk.watchViewport(true)
    expect(shrunk.inset.value).toBe(0)
    shrunk.watchViewport(false)
    unmounted.forEach((f) => f())
    Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true })
    const none = useKeyboardInset()
    none.watchViewport(true)
    expect(none.inset.value).toBe(0)
  })
})

describe('useLiveAnnouncer', () => {
  it('speaks polite and assertive messages again even when they repeat, and merges events over a window', async () => {
    vi.useFakeTimers()
    const { useLiveAnnouncer } = await import('../app/composables/useLiveAnnouncer')
    const a = useLiveAnnouncer()
    a.polite('hello')
    expect(a.politeText.value).toBe('')
    await nextTick()
    expect(a.politeText.value).toBe('hello')
    a.assertive('time is up')
    await nextTick()
    expect(a.assertiveText.value).toBe('time is up')
    a.collect({ kind: 'note', column: 'Good' })
    a.collect({ kind: 'note', column: 'Good' })
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(a.politeText.value.length).toBeGreaterThan(0)
    expect(a.politeText.value).not.toBe('hello')
  })

  it('joins two polite messages that come together, so the second does not erase the first before it is read', async () => {
    vi.useFakeTimers({ now: Date.now() + 60_000 })
    const { useLiveAnnouncer } = await import('../app/composables/useLiveAnnouncer')
    const a = useLiveAnnouncer()
    a.polite('Voting is open')
    vi.advanceTimersByTime(300)
    a.polite('Writing areas hidden')
    await nextTick()
    expect(a.politeText.value).toBe('Voting is open. Writing areas hidden')
    a.polite('2 of 3 voted', true)
    await nextTick()
    expect(a.politeText.value).toBe('2 of 3 voted')
    vi.advanceTimersByTime(3000)
    a.polite('Later')
    await nextTick()
    expect(a.politeText.value).toBe('Later')
  })

  it('says nothing when a window held no event it can word', async () => {
    vi.useFakeTimers({ now: Date.now() + 120_000 })
    const { useLiveAnnouncer } = await import('../app/composables/useLiveAnnouncer')
    const a = useLiveAnnouncer()
    a.polite('before')
    await nextTick()
    a.collect({ kind: 'unknown' } as never)
    vi.advanceTimersByTime(5000)
    await nextTick()
    expect(a.politeText.value).toBe('before')
  })
})

describe('useEstimateEntry', () => {
  it('starts the estimation phase only for who may, and opens a room seeded with a text', async () => {
    const { useEstimateEntry } = await import('../app/composables/useEstimateEntry')
    const begin = vi.fn(() => true)
    const estimation = reactive({ facilitator: true, keyed: true, enterable: true, begin, tab: 'x' })
    vi.stubGlobal('useEstimationStore', () => estimation)
    const e = useEstimateEntry()
    const ui = useUiStore()
    ui.open('share')
    e.estimate('n1', 'c1')
    expect(begin).toHaveBeenCalledWith(expect.objectContaining({ items: ['n1'], sources: ['c1'] }))
    expect([estimation.tab, ui.dialog]).toEqual(['phase', null])
    begin.mockReturnValue(false)
    estimation.tab = 'x'
    e.estimate('n1', 'c1')
    expect(estimation.tab).toBe('x')
    estimation.keyed = false
    begin.mockClear()
    e.estimate('n1', 'c1')
    expect(begin).not.toHaveBeenCalled()
    expect(e.canStart.value).toBe(false)
    e.inRoom('A ticket')
    expect(openNewRoom).toHaveBeenCalledWith(expect.any(String), ['A ticket'])
  })
})

describe('useExportAction', () => {
  it('wires the file and clipboard ports, with the page words', async () => {
    const { useExportAction } = await import('../app/composables/useExportAction')
    const ports = {
      file: { save: vi.fn(async () => true) },
      clipboard: { writeText: vi.fn(async () => {}), writeRich: vi.fn(async () => {}) },
    }
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports }))
    const actions = useExportAction() as Loose
    expect(Object.keys(actions).length).toBeGreaterThan(0)
    const file = { name: 'a.txt', mime: 'text/plain', content: 'x' }
    expect(actions.save(file)).toBe(true)
    expect(await actions.copy({ text: 't', html: '<b>t</b>' })).toBe(true)
    expect(ports.clipboard.writeRich).toHaveBeenCalledWith('<b>t</b>', 't')
    expect(await actions.protect(file, 'short')).toBeNull() // the weak-passphrase words
    ports.file.save.mockImplementationOnce(() => {
      throw new Error('x')
    })
    expect(actions.save(file)).toBe(false) // the save-failed words
    ports.clipboard.writeRich.mockRejectedValueOnce(new Error('x'))
    expect(await actions.copy({ text: 't', html: '<b>t</b>' })).toBe(false) // the copy-failed words
    expect(await actions.copy({ text: 't' })).toBe(true)
    expect(useToasts().toasts.value.length).toBeGreaterThan(2)
    const plain = { file: ports.file, clipboard: { writeText: vi.fn(async () => {}) } }
    vi.stubGlobal('useNuxtApp', () => ({ $ports: plain }))
    const plainActions = useExportAction() as Loose
    expect(await plainActions.copy({ text: 't', html: '<b>t</b>' })).toBe(true)
    expect(plain.clipboard.writeText).toHaveBeenCalledWith('t')
  })
})

describe('useLlm', () => {
  it('offers no model until one is chosen, then the browser one or a local server', async () => {
    const { useLlm } = await import('../app/composables/useLlm')
    const settings = useSettingsStore()
    const llm = useLlm()
    expect([llm.port.value, llm.url.value.length > 0]).toEqual([null, true])
    settings.s.aiProvider = 'chrome'
    expect(llm.port.value).not.toBeNull()
    settings.s.aiProvider = 'local'
    settings.s.aiUrl = 'https://example.com/v1' // not a local address
    expect(llm.port.value).toBeNull()
    settings.s.aiUrl = ''
    expect(llm.port.value).not.toBeNull()
    settings.s.aiUrl = '  http://localhost:11434/v1  '
    expect(llm.url.value).toBe('http://localhost:11434/v1')
  })
})

describe('useOperator', () => {
  const run = async (fetchImpl: () => Promise<Loose>) => {
    vi.resetModules()
    vi.stubGlobal('fetch', vi.fn(fetchImpl))
    vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
    const { useOperator } = await import('../app/composables/useOperator')
    const o = useOperator()
    for (const f of mounted.splice(0)) await f()
    return { o, fetched: (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length }
  }
  const json =
    (body: Loose, type = 'application/json', ok = true) =>
    async () => ({
      ok,
      headers: { get: () => type },
      json: async () => body,
    })

  it('keeps the hosted text when there is no operator, the answer is not json, or the fetch fails', async () => {
    expect((await run(json({}, 'application/json', false))).o.operator.value).toBeNull()
    expect((await run(json({ name: 'X' }, 'text/html'))).o.operator.value).toBeNull()
    expect((await run(json({ name: '  ' }))).o.operator.value).toBeNull()
    expect((await run(json({ name: 12 }))).o.operator.value).toBeNull()
    const failing = await run(async () => {
      throw new Error('offline')
    })
    expect(failing.o.operator.value).toBeNull()
    expect(failing.o.legalText('legal.2.p')).toBe(failing.o.legalText('legal.2.p'))
  })

  it('names the operator in the paragraphs that name the host', async () => {
    const { o } = await run(json({ name: ' Acme ', address: ' 1 Road ', contact: 'a@acme.test' }))
    expect(o.operator.value).toEqual({ name: 'Acme', address: '1 Road', contact: 'a@acme.test' })
    const hosted = (await run(json({}))).o.legalText('legal.2.p')
    expect(o.legalText('legal.2.p')).not.toBe(hosted)
    expect(o.legalText('legal.2.p')).toContain('Acme')
    const withoutContact = await run(json({ name: 'Acme' }))
    expect(withoutContact.o.legalText('legal.4.p')).toBe((await run(json({}))).o.legalText('legal.4.p'))
    expect(withoutContact.o.legalText('legal.2.p')).toContain('Acme')
    expect(withoutContact.o.legalText('not.a.variant')).toBe((await run(json({}))).o.legalText('not.a.variant'))
    const again = await run(json({ name: 'Acme' }))
    expect(again.fetched).toBe(1)
  })
})

describe('system notifications', () => {
  const stubNotification = (
    permission: string,
    request: () => Promise<string> = async () => permission,
    refuses = false,
  ) => {
    const made: Loose[] = []
    class N {
      static permission = permission
      static requestPermission = request
      onclick: (() => void) | null = null
      close = vi.fn()
      constructor(
        public title: string,
        public opts: Loose,
      ) {
        if (refuses) throw new Error('no')
        made.push(this)
      }
    }
    vi.stubGlobal('Notification', N)
    return made
  }

  it('asks once and answers from the permission already given', async () => {
    const { askNotifyPermission, canNotify } = await import('../app/utils/system-notify')
    vi.stubGlobal('Notification', undefined)
    Reflect.deleteProperty(globalThis, 'Notification')
    expect([canNotify(), await askNotifyPermission()]).toEqual([false, false])
    stubNotification('granted')
    expect(await askNotifyPermission()).toBe(true)
    stubNotification('denied')
    expect(await askNotifyPermission()).toBe(false)
    stubNotification('default', async () => 'granted')
    expect(await askNotifyPermission()).toBe(true)
    stubNotification('default', async () => 'denied')
    expect(await askNotifyPermission()).toBe(false)
    stubNotification('default', async () => {
      throw new Error('blocked')
    })
    expect(await askNotifyPermission()).toBe(false)
  })

  it('notifies about the time only for a hidden tab with permission', async () => {
    const { systemNotify } = await import('../app/utils/system-notify')
    const made = stubNotification('granted')
    const hidden = vi.spyOn(document, 'hidden', 'get')
    hidden.mockReturnValue(false)
    expect(systemNotify('t', 'b')).toBe(false)
    hidden.mockReturnValue(true)
    expect(systemNotify('t', 'b')).toBe(true)
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    made[0]!.onclick()
    expect([focus.mock.calls.length, made[0]!.close.mock.calls.length]).toEqual([1, 1])
    stubNotification('denied')
    expect(systemNotify('t', 'b')).toBe(false)
    stubNotification('granted', undefined, true)
    expect(systemNotify('t', 'b')).toBe(false)
  })

  it('shows an attention notice, silent unless sound is on, and runs its click', async () => {
    const { showAttentionNotice } = await import('../app/utils/system-notify')
    const made = stubNotification('granted')
    const onClick = vi.fn()
    expect(showAttentionNotice({ tag: 'chat', title: 'T', body: 'B', sound: false, onClick })).toBe(true)
    expect(showAttentionNotice({ tag: 'chat', title: 'T', body: 'B', sound: true, onClick })).toBe(true)
    expect([made[0]!.opts.silent, made[1]!.opts.silent, made[0]!.opts.tag]).toEqual([true, false, 'chat'])
    made[0]!.onclick()
    expect(onClick).toHaveBeenCalledOnce()
    expect(made[0]!.close).toHaveBeenCalledOnce()
    stubNotification('default')
    expect(showAttentionNotice({ tag: 'x', title: '', body: '', sound: false, onClick })).toBe(false)
    stubNotification('granted', undefined, true)
    expect(showAttentionNotice({ tag: 'x', title: '', body: '', sound: false, onClick })).toBe(false)
    Reflect.deleteProperty(globalThis, 'Notification')
    expect(showAttentionNotice({ tag: 'x', title: '', body: '', sound: false, onClick })).toBe(false)
  })
})
