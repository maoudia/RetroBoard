// @vitest-environment happy-dom
import { enableAutoUnmount, mount, type VueWrapper } from '@vue/test-utils'
import { createSSRApp, defineComponent, h, nextTick, reactive } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Icon, stubVue } from './components-cov-root-5-env'
import AppToolbar from '../app/components/AppToolbar.vue'

enableAutoUnmount(afterEach)

const Plain = { template: '<span />' }
const Menu = {
  template: '<div class="more-menu"><button class="icon-btn" data-testid="in-more"><span>M</span></button></div>',
}
const Bare = { template: '<button class="icon-btn" data-testid="bare" />' }
const NoRoot = defineComponent({ inheritAttrs: false, setup: () => () => h('span') })
const stubNames = [
  'BrandLogo',
  'EncryptionBadge',
  'SyncShield',
  'BoardsMenu',
  'AgendaRing',
  'ParticipantsMenu',
  'HistoryPanel',
  'ExportMenu',
  'ActivityFeed',
  'VariantToggle',
  'DndIndicator',
  'KeyCap',
]
const baseStubs = () => ({
  Icon,
  TimerWidget: Plain,
  MoreMenu: Menu,
  ProfileButton: Bare,
  ...Object.fromEntries(stubNames.map((n) => [n, Plain])),
})

let frames: { id: number; cb: () => void }[]
let roCallbacks: (() => void)[]
let moCallbacks: (() => void)[]
const disconnected = { ro: 0, mo: 0 }
let matches = false

function stores(over: { advanced?: boolean } = {}) {
  const ui = reactive({
    chromeHidden: false,
    filterOpen: false,
    presenter: false,
    open: vi.fn(),
    resetFilter: vi.fn(),
  })
  const board = reactive({
    settings: { title: 'Sprint' } as { title: string } | undefined,
    snapshot: null as { agenda: boolean } | null,
    undoDepth: 0,
    redoDepth: 0,
    openActions: 0,
    locked: false,
    access: { canSteer: true },
    availability: (() => ({ allowed: true, closedBy: undefined })) as () => { allowed: boolean; closedBy?: string },
  })
  const chat = reactive({ open: false, unread: 0, toggle: vi.fn() })
  const layout = reactive({ writingHidden: false, setWritingHidden: vi.fn() })
  const drafts = reactive({ count: 0 })
  const publish = vi.fn()
  const runUndo = vi.fn()
  vi.stubGlobal('useUndo', () => runUndo)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useChatStore', () => chat)
  vi.stubGlobal('useLayoutStore', () => layout)
  vi.stubGlobal('useThemeStore', () => ({ theme: { name: 'Studio' } }))
  vi.stubGlobal('useDraftsStore', () => drafts)
  vi.stubGlobal('usePublish', () => ({ publish }))
  vi.stubGlobal('useSettingsStore', () => ({ s: { uiMode: over.advanced === false ? 'simple' : 'advanced' } }))
  return { ui, board, chat, layout, drafts, publish, runUndo }
}

const mountBar = (stubs: Record<string, unknown> = {}) =>
  mount(AppToolbar, { attachTo: document.body, global: { stubs: { ...baseStubs(), ...stubs } } })

function measure(
  w: VueWrapper,
  m: { title?: number; slot?: number; toggle?: number; bar?: number; tools?: number; scroll?: number },
) {
  const set = (el: Element | null, prop: string, v: number | undefined) => {
    if (el && v !== undefined) Object.defineProperty(el, prop, { value: v, configurable: true })
  }
  const bar = w.element as HTMLElement
  set(bar.querySelector('.title'), 'offsetWidth', m.title)
  set(bar.querySelector('.timer-slot'), 'offsetWidth', m.slot)
  set(bar.querySelector('.chrome-toggle'), 'offsetWidth', m.toggle)
  set(bar, 'clientWidth', m.bar)
  set(bar.querySelector('.tools'), 'clientWidth', m.tools)
  set(bar.querySelector('.tools'), 'scrollWidth', m.scroll)
}
/** Runs the pending animation frames, as the browser does after a resize. */
function runFrames() {
  const queued = frames.splice(0)
  for (const f of queued) f.cb()
}

beforeEach(() => {
  vi.unstubAllGlobals()
  stubVue()
  frames = []
  roCallbacks = []
  moCallbacks = []
  disconnected.ro = 0
  disconnected.mo = 0
  matches = false
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    frames.push({ id: frames.length + 1, cb })
    return frames.length
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames = frames.filter((f) => f.id !== id)
  })
  vi.stubGlobal('matchMedia', () => ({ matches }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        roCallbacks.push(cb)
      }
      observe() {}
      disconnect() {
        disconnected.ro++
      }
    },
  )
  vi.stubGlobal(
    'MutationObserver',
    class {
      constructor(cb: () => void) {
        moCallbacks.push(cb)
      }
      observe() {}
      disconnect() {
        disconnected.mo++
      }
    },
  )
})

describe('AppToolbar content', () => {
  it('renders the simple tools, the title and the folded chrome toggle', async () => {
    const s = stores({ advanced: false })
    const w = mountBar()
    expect(w.get('[data-testid="board-title"] strong').text()).toBe('Sprint')
    await w.get('[data-testid="board-title"]').trigger('click')
    expect(s.ui.open).toHaveBeenCalledWith('options')
    await w.get('[data-testid="btn-share"]').trigger('click')
    await w.get('[data-testid="btn-actions"]').trigger('click')
    await w.get('[data-testid="btn-options"]').trigger('click')
    expect(s.ui.open.mock.calls.map((c) => c[0])).toEqual(['options', 'share', 'actions', 'options'])
    expect(w.find('[data-testid="btn-filter"]').exists()).toBe(false)
    expect(w.find('[data-testid="btn-writing"]').exists()).toBe(false)
    expect(w.find('[data-testid="btn-undo"]').exists()).toBe(false)
    expect(w.find('.more-menu').exists()).toBe(true)
    await w.get('[data-testid="chrome-hide"]').trigger('click')
    expect(s.ui.chromeHidden).toBe(true)
    expect(w.attributes('data-folded')).toBe('')
    expect(w.get('[data-testid="chrome-show"]').attributes('aria-expanded')).toBe('false')
    await w.get('[data-testid="chrome-show"]').trigger('click')
    expect(w.attributes('data-folded')).toBeUndefined()
    s.board.settings = undefined
    await nextTick()
    expect(w.get('[data-testid="board-title"] strong').text()).toBe('')
  })

  it('shows the single undo button in simple mode, and the pair in advanced mode', async () => {
    const s = stores({ advanced: false })
    s.board.undoDepth = 1
    const simple = mountBar()
    await simple.get('[data-testid="btn-undo"]').trigger('click')
    expect(s.runUndo).toHaveBeenCalledWith(false)
    expect(simple.find('[data-testid="btn-redo"]').exists()).toBe(false)
    simple.unmount()

    const a = stores()
    a.board.redoDepth = 1
    const adv = mountBar()
    expect(adv.get('[data-testid="btn-undo"]').attributes('disabled')).toBeDefined()
    expect(adv.get('[data-testid="btn-redo"]').attributes('disabled')).toBeUndefined()
    await adv.get('[data-testid="btn-redo"]').trigger('click')
    expect(a.runUndo).toHaveBeenCalledWith(true)
    a.board.undoDepth = 2
    a.board.redoDepth = 0
    await nextTick()
    await adv.get('[data-testid="btn-undo"]').trigger('click')
    expect(a.runUndo).toHaveBeenLastCalledWith(false)
    expect(adv.get('[data-testid="btn-redo"]').attributes('disabled')).toBeDefined()
    expect(adv.find('[data-testid="in-more"]').exists()).toBe(false)
  })

  it('hides the advanced menus from a viewer who cannot steer and uses the agenda ring', () => {
    const s = stores()
    s.board.access.canSteer = false
    s.board.snapshot = { agenda: true }
    const w = mountBar({
      AgendaRing: { template: '<i class="ring" />' },
      HistoryPanel: { template: '<i class="hist" />' },
    })
    expect(w.find('.ring').exists()).toBe(true)
    expect(w.find('.hist').exists()).toBe(false)
    const t = stores()
    const w2 = mountBar({ HistoryPanel: { template: '<i class="hist" />' } })
    expect(t.board.access.canSteer).toBe(true)
    expect(w2.find('.hist').exists()).toBe(true)
  })

  it('counts open actions and unread chat, and toggles the chat', async () => {
    const s = stores()
    s.board.openActions = 3
    const w = mountBar()
    expect(w.get('[data-testid="actions-count"]').text()).toBe('3')
    expect(w.get('[data-testid="btn-chat"]').attributes('aria-label')).toBe('chat.title')
    expect(w.find('[data-testid="chat-unread"]').exists()).toBe(false)
    s.chat.unread = 2
    await nextTick()
    expect(w.get('[data-testid="chat-unread"]').text()).toBe('2')
    expect(w.get('[data-testid="btn-chat"]').attributes('aria-label')).toContain('chat.unread')
    await w.get('[data-testid="btn-chat"]').trigger('click')
    expect(s.chat.toggle).toHaveBeenCalled()
  })

  it('opens and resets the filter, toggles the presenter and the writing areas', async () => {
    const s = stores()
    const w = mountBar()
    const filter = w.get('[data-testid="btn-filter"]')
    await filter.trigger('click')
    expect(s.ui.filterOpen).toBe(true)
    await filter.trigger('click')
    expect(s.ui.filterOpen).toBe(false)
    expect(s.ui.resetFilter).toHaveBeenCalledOnce()
    await w.get('[data-testid="btn-presenter"]').trigger('click')
    expect(s.ui.presenter).toBe(true)
    await w.get('[data-testid="btn-writing"]').trigger('click')
    expect(s.layout.setWritingHidden).toHaveBeenCalledWith(true)
    expect(w.get('[data-testid="btn-writing"]').text()).toContain('toolbar.writing.hide')
    s.layout.writingHidden = true
    await nextTick()
    expect(w.get('[data-testid="btn-writing"]').text()).toContain('toolbar.writing.show')
    await w.get('[data-testid="btn-writing"]').trigger('click')
    expect(s.layout.setWritingHidden).toHaveBeenLastCalledWith(false)
  })

  it('publishes every draft unless the phase or a lock closes it', async () => {
    const s = stores()
    const w = mountBar()
    expect(w.find('[data-testid="publish-all"]').exists()).toBe(false)
    s.drafts.count = 3
    await nextTick()
    const btn = w.get('[data-testid="publish-all"]')
    expect(btn.attributes('title')).toContain('toolbar.publishAllN')
    expect(w.get('[data-testid="draft-count"]').text()).toBe('3')
    await btn.trigger('click')
    expect(s.publish).toHaveBeenCalledOnce()
    s.board.availability = () => ({ allowed: false, closedBy: 'vote' })
    await nextTick()
    expect(btn.attributes('disabled')).toBeDefined()
    expect(btn.attributes('title')).toContain('gated.publish.closed')
    expect(btn.attributes('title')).toContain('agenda.phase.vote')
    s.board.availability = () => ({ allowed: false })
    await nextTick()
    expect(btn.attributes('disabled')).toBeUndefined()
    s.board.locked = true
    await nextTick()
    expect(btn.attributes('disabled')).toBeDefined()
  })
})

describe('AppToolbar fit', () => {
  it('goes icon-only when the tools do not fit and gives the buttons their name as tooltip', () => {
    stores({ advanced: false })
    const w = mountBar()
    measure(w, { title: 10, slot: 20, toggle: 10, bar: 1000, tools: 500, scroll: 900 })
    roCallbacks[0]!()
    runFrames()
    const bar = w.element as HTMLElement
    expect(bar.hasAttribute('data-compact')).toBe(true)
    expect(bar.hasAttribute('data-notitle')).toBe(true)
    const share = w.get('[data-testid="btn-share"]')
    expect(share.attributes('title')).toBe('toolbar.share')
    expect(w.get('[data-testid="bare"]').attributes('title')).toBe('')
    expect(w.get('[data-testid="in-more"]').attributes('title')).toBeUndefined()
    expect(w.get('[data-testid="btn-chat"]').attributes('title')).toBe('chat.title')
  })

  it('shows the labels again when there is room, and keeps titles it did not set', async () => {
    const s = stores()
    s.board.undoDepth = 1
    const w = mountBar()
    measure(w, { title: 100, slot: 0, toggle: 0, bar: 2000, tools: 500, scroll: 900 })
    roCallbacks[0]!()
    runFrames()
    const bar = w.element as HTMLElement
    expect(bar.hasAttribute('data-compact')).toBe(false)
    expect(bar.hasAttribute('data-notitle')).toBe(false)
    expect(w.get('[data-testid="btn-share"]').attributes('title')).toBeUndefined()
    expect(w.get('[data-testid="btn-undo"]').attributes('title')).toBe('undo.title')
    measure(w, { scroll: 4000 })
    roCallbacks[0]!()
    runFrames()
    expect(w.get('[data-testid="btn-share"]').attributes('title')).toBe('toolbar.share')
    expect(w.get('[data-testid="btn-undo"]').attributes('title')).toBe('undo.title')
    measure(w, { scroll: 100 })
    moCallbacks[0]!()
    runFrames()
    expect(w.get('[data-testid="btn-share"]').attributes('title')).toBeUndefined()
    expect(w.get('[data-testid="btn-undo"]').attributes('title')).toBe('undo.title')
  })

  it('measures the tools row when stacked, and copes with a missing timer slot', () => {
    matches = true
    stores()
    const w = mountBar({ TimerWidget: NoRoot })
    measure(w, { title: 100, toggle: 5, bar: 100, tools: 500, scroll: 400 })
    roCallbacks[0]!()
    runFrames()
    expect((w.element as HTMLElement).hasAttribute('data-compact')).toBe(false)
    measure(w, { tools: 300 })
    roCallbacks[0]!()
    runFrames()
    expect((w.element as HTMLElement).hasAttribute('data-compact')).toBe(true)
  })

  it('without the timer slot, the unstacked room is the bar minus the rest', () => {
    stores()
    const w = mountBar({ TimerWidget: NoRoot })
    measure(w, { title: 100, toggle: 0, bar: 1000, tools: 1, scroll: 700 })
    roCallbacks[0]!()
    runFrames()
    expect((w.element as HTMLElement).hasAttribute('data-compact')).toBe(false)
  })

  it('keeps the toolbar height in a CSS variable and cleans up when it goes', () => {
    stores()
    const w = mountBar()
    roCallbacks[0]!()
    expect(document.documentElement.style.getPropertyValue('--toolbar-actual')).toBe('0px')
    w.unmount()
    expect(document.documentElement.style.getPropertyValue('--toolbar-actual')).toBe('')
    expect(disconnected).toEqual({ ro: 1, mo: 1 })
  })

  it('ignores a frame or a resize that arrives after it is gone', () => {
    stores()
    const w = mountBar()
    const pending = [...frames]
    w.unmount()
    document.documentElement.style.removeProperty('--toolbar-actual')
    roCallbacks[0]!()
    expect(document.documentElement.style.getPropertyValue('--toolbar-actual')).toBe('0px')
    for (const f of [...pending, ...frames]) f.cb()
    expect(document.querySelector('header')).toBeNull()
  })

  it('does not observe anything without ResizeObserver', () => {
    stores()
    vi.stubGlobal('ResizeObserver', undefined)
    const w = mountBar()
    expect(roCallbacks).toHaveLength(0)
    expect(moCallbacks).toHaveLength(0)
    expect(w.find('header').exists()).toBe(true)
  })

  it('renders on the server without a window', async () => {
    stores()
    vi.stubGlobal('window', undefined)
    const app = createSSRApp(AppToolbar)
    for (const [k, v] of Object.entries(baseStubs())) app.component(k, v)
    const html = await renderToString(app)
    expect(html).toContain('data-testid="board-title"')
    expect(matches).toBe(false)
  })
})
