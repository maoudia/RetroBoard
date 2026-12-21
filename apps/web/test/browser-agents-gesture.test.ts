// @vitest-environment happy-dom
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

const polyfill = vi.hoisted(() => ({ init: vi.fn() }))
vi.mock('@mcp-b/global', () => ({ initializeWebModelContext: polyfill.init }))

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
let unmounted: (() => void)[] = []
let mounted: (() => void)[] = []
const registered: { name: string; execute: (i?: Loose) => Promise<Loose> }[] = []
const unregister = vi.fn()
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, { ready: true, settings: {}, snapshot: null, skew: 0, commands: {}, sendKind: vi.fn() })
  registered.length = 0
  unmounted = []
  mounted = []
  unregister.mockClear()
  polyfill.init.mockReset()
  Reflect.deleteProperty(document, 'modelContext')
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('usePublish', () => ({ publish: vi.fn() }))
  vi.stubGlobal('useRouter', () => ({ push: vi.fn() }))
  vi.stubGlobal('useRoute', () => ({ path: '/' }))
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => unmounted.push(fn))
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => vi.useRealTimers())

const modelContext = () =>
  Object.defineProperty(document, 'modelContext', {
    configurable: true,
    value: {
      registerTool: (t: { name: string; execute: (i?: Loose) => Promise<Loose> }) => {
        registered.push(t)
        return { unregister }
      },
      unregisterTool: unregister,
    },
  })

describe('browser agent tools', () => {
  const call = async (name: string, input: Loose = {}) => {
    const text = (await registered.find((t) => t.name === name)!.execute(input)).content[0].text
    return JSON.parse(text)
  }
  const openBoard = () => {
    board.snapshot = {
      notes: [],
      groups: [],
      columns: [{ id: 'c1', title: 'Good' }],
      settings: {},
      peers: [],
      actions: [],
      agenda: null,
      now: 0,
    }
  }

  it('registers the board tools for an opted-in participant and tells the board when an agent works', async () => {
    modelContext()
    const { useBoardAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    openBoard()
    useBoardAgentTools()
    await nextTick()
    expect(registered.map((t) => t.name)).toContain('retro_get_board')
    await call('retro_list_ideas')
    expect(board.sendKind).toHaveBeenCalledWith('agent')
    useSettingsStore().s.browserAgents = false
    await nextTick()
    expect(board.sendKind).toHaveBeenLastCalledWith('human')
    expect(unregister).toHaveBeenCalled()
    registered.length = 0
    useSettingsStore().s.browserAgents = true
    await nextTick()
    expect(registered.length).toBeGreaterThan(0)
    board.settings = { browserAgentsAllowed: false } // the board forbids agents
    await nextTick()
    unmounted.forEach((f) => f())
  })

  it('drafts and exports through the tools, and exports nothing before a board is open', async () => {
    modelContext()
    const { useBoardAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    openBoard()
    useBoardAgentTools()
    await nextTick()
    const drafts = useDraftsStore()
    await drafts.load('r')
    const written = await call('retro_write_draft', { columnId: 'c1', text: 'an idea' })
    expect(written.ok).toBe(true)
    expect(drafts.drafts.map((d) => d.text)).toEqual(['an idea'])
    expect(JSON.stringify(await call('retro_list_drafts'))).toContain('an idea')
    expect(JSON.stringify(await call('retro_export_markdown'))).toContain('markdown')
    board.snapshot = null
    expect(JSON.stringify(await call('retro_export_markdown'))).not.toContain('"markdown"')
  })

  it('prepares the creation form for the setup tools and goes to it', async () => {
    modelContext()
    const push = vi.fn()
    vi.stubGlobal('useRouter', () => ({ push }))
    const { useSetupAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    useSetupAgentTools()
    await nextTick()
    const formats = await call('retro_list_formats')
    const formatId = JSON.stringify(formats).match(/"id":"([^"]+)"/)![1]!
    await call('retro_prepare_board', { formatId, title: ' Sprint ' })
    expect(useAgentStore().setupDraft).toMatchObject({ templateId: formatId, title: 'Sprint' })
    expect(push).toHaveBeenCalledWith('/new')
  })

  it('publishes the drafts through the tool once the participant confirms', async () => {
    modelContext()
    const publish = vi.fn(() => ({ ok: true }))
    vi.stubGlobal('usePublish', () => ({ publish }))
    const { useBoardAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    openBoard()
    useBoardAgentTools()
    await nextTick()
    const drafts = useDraftsStore()
    await drafts.load('r')
    const d = drafts.add('c1', 'ship it', 1)!
    const done = call('retro_publish_drafts', { draftIds: [d.id] })
    await vi.waitFor(() => expect(useAgentStore().pending).toBeTruthy())
    useAgentStore().answer(true)
    expect(await done).toMatchObject({ ok: true })
    expect(publish).toHaveBeenCalledWith([d.id])
  })

  it('reads the remaining time of a running timer from the board clock', async () => {
    modelContext()
    const { useBoardAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    openBoard()
    Object.assign(board.snapshot as Loose, { timer: { running: true, endsAt: Date.now() + 60_000, remaining: 0 } })
    useBoardAgentTools()
    await nextTick()
    expect(JSON.stringify(await call('retro_get_board'))).toMatch(/"remainingSeconds":(59|60)/)
  })

  it('refuses a theme the app does not know when the form is prepared', async () => {
    modelContext()
    const { useSetupAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    useSetupAgentTools()
    await nextTick()
    const formatId = JSON.stringify(await call('retro_list_formats')).match(/"id":"([^"]+)"/)![1]!
    expect(JSON.stringify(await call('retro_prepare_board', { formatId, themeId: 'nope' }))).toContain('themeId')
  })

  it('reports a draft the store refuses as not saved', async () => {
    modelContext()
    const { useBoardAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    openBoard()
    useBoardAgentTools()
    await nextTick()
    const drafts = useDraftsStore()
    await drafts.load('r')
    vi.spyOn(drafts, 'add').mockReturnValue(null)
    expect(JSON.stringify(await call('retro_write_draft', { columnId: 'c1', text: 'idea' }))).toContain(
      'could not be saved',
    )
  })

  it('exports an empty text when the board closes between the check and the export', async () => {
    modelContext()
    const { useBoardAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    openBoard()
    useBoardAgentTools()
    await nextTick()
    const snap = board.snapshot
    let reads = 0
    Object.defineProperty(board, 'snapshot', { configurable: true, get: () => (reads++ === 0 ? snap : null) })
    expect(JSON.stringify(await call('retro_export_markdown'))).toContain('"markdown":""')
  })

  it('stays on the creation page when the form is prepared from there', async () => {
    modelContext()
    const push = vi.fn()
    vi.stubGlobal('useRouter', () => ({ push }))
    vi.stubGlobal('useRoute', () => ({ path: '/new' }))
    const { useSetupAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    useSetupAgentTools()
    await nextTick()
    const formatId = JSON.stringify(await call('retro_list_formats')).match(/"id":"([^"]+)"/)![1]!
    await call('retro_prepare_board', { formatId, title: 'T' })
    expect(push).not.toHaveBeenCalled()
  })

  it('gives up quietly when the polyfill cannot start, and tries again next time', async () => {
    const { useSetupAgentTools } = await import('../app/composables/useBrowserAgents')
    polyfill.init.mockImplementation(() => {
      throw new Error('no')
    })
    useSettingsStore().s.browserAgents = true
    useSetupAgentTools()
    await vi.waitFor(() => expect(polyfill.init).toHaveBeenCalledOnce())
    await nextTick()
    expect(registered).toHaveLength(0)
  })

  it('loads the polyfill once when the browser has no model context', async () => {
    const { useSetupAgentTools } = await import('../app/composables/useBrowserAgents')
    polyfill.init.mockImplementation(() => modelContext())
    useSettingsStore().s.browserAgents = true
    useSetupAgentTools()
    await vi.waitFor(() => expect(polyfill.init).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(registered.length).toBeGreaterThan(0))
    unmounted.forEach((f) => f())
  })

  it('does not start the polyfill when a model context appears while it loads', async () => {
    vi.resetModules()
    const { useSetupAgentTools } = await import('../app/composables/useBrowserAgents')
    useSettingsStore().s.browserAgents = true
    useSetupAgentTools()
    modelContext()
    await vi.waitFor(() => expect(registered.length).toBeGreaterThan(0))
    expect(polyfill.init).not.toHaveBeenCalled()
  })
})

describe('useNoteZoomGesture', () => {
  const ptr = (type: string, x: number, y: number, timeStamp: number, pointerType = 'touch') => {
    const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })
    Object.defineProperties(e, { pointerType: { value: pointerType }, timeStamp: { value: timeStamp } })
    return e
  }
  const setup = async (opts: { enabled?: boolean; follow?: boolean } = {}) => {
    document.body.innerHTML =
      '<div id="note"><span id="text">x</span><button id="btn">b</button></div><div id="panel"></div>'
    const { useNoteZoomGesture } = await import('../app/composables/useNoteZoomGesture')
    const zoom = vi.fn()
    const el = ref<HTMLElement | null>(document.getElementById('note'))
    useNoteZoomGesture(el as never, {
      enabled: () => opts.enabled ?? true,
      zoom,
      ...(opts.follow ? { follow: true } : {}),
    })
    mounted.forEach((f) => f())
    return { zoom, el }
  }
  const tap = (target: Element, x: number, t: number, kind = 'touch') => {
    target.dispatchEvent(ptr('pointerdown', x, 10, t, kind))
    target.dispatchEvent(ptr('pointerup', x, 10, t + 50, kind))
  }

  it('attaches and detaches nothing while there is no element to listen on', async () => {
    const { useNoteZoomGesture } = await import('../app/composables/useNoteZoomGesture')
    const unmounts: Array<() => void> = []
    vi.stubGlobal('onBeforeUnmount', (fn: () => void) => unmounts.push(fn))
    const zoom = vi.fn()
    useNoteZoomGesture(ref<HTMLElement | null>(null) as never, { enabled: () => true, zoom })
    expect(() => {
      mounted.forEach((f) => f())
      unmounts.forEach((f) => f())
    }).not.toThrow()
    expect(zoom).not.toHaveBeenCalled()
  })

  it('zooms on a double tap, not on a slow, far, long or control tap', async () => {
    const { zoom } = await setup()
    const text = document.getElementById('text')!
    tap(text, 10, 0)
    tap(text, 12, 200)
    expect(zoom).toHaveBeenCalledTimes(1)
    tap(text, 10, 1000)
    tap(text, 10, 1500) // too slow
    tap(text, 10, 3000)
    tap(text, 80, 3100) // too far
    text.dispatchEvent(ptr('pointerdown', 10, 10, 5000))
    text.dispatchEvent(ptr('pointerup', 10, 10, 5900)) // a long press
    tap(document.getElementById('btn')!, 10, 6000) // a control keeps its meaning
    tap(document.getElementById('btn')!, 10, 6100)
    tap(text, 10, 7000, 'mouse') // the mouse has its own double click
    tap(text, 10, 7100, 'mouse')
    expect(zoom).toHaveBeenCalledTimes(1)
    document.getElementById('text')!.dispatchEvent(ptr('pointerup', 10, 10, 9000)) // no press seen
    text.dispatchEvent(ptr('pointerdown', 10, 10, 9100))
    text.dispatchEvent(new Event('pointercancel', { bubbles: true }))
    text.dispatchEvent(ptr('pointerup', 10, 10, 9150))
    expect(zoom).toHaveBeenCalledTimes(1)
  })

  it('zooms on a native double click, except on a control or when disabled', async () => {
    const { zoom } = await setup()
    const dbl = (t: Element) => t.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    dbl(document.getElementById('text')!)
    expect(zoom).toHaveBeenCalledTimes(1)
    dbl(document.getElementById('btn')!)
    dbl(document.getElementById('panel')!)
    expect(zoom).toHaveBeenCalledTimes(1)
    const off = await setup({ enabled: false })
    dbl(document.getElementById('text')!)
    tap(document.getElementById('text')!, 10, 0)
    tap(document.getElementById('text')!, 10, 100)
    expect(off.zoom).not.toHaveBeenCalled()
  })

  it('in follow mode watches the whole document, mouse included, and counts a pair that started inside', async () => {
    const { zoom } = await setup({ follow: true })
    const text = document.getElementById('text')!
    const panel = document.getElementById('panel')!
    tap(text, 10, 0, 'mouse')
    tap(panel, 11, 150, 'mouse') // the second tap lands on the panel that opened
    expect(zoom).toHaveBeenCalledTimes(1)
    tap(panel, 10, 1000) // a first tap outside the stack does not start a pair
    tap(panel, 10, 1100)
    expect(zoom).toHaveBeenCalledTimes(1)
    unmounted.forEach((f) => f())
    tap(text, 10, 2000)
    tap(text, 10, 2100)
    expect(zoom).toHaveBeenCalledTimes(1)
  })
})
