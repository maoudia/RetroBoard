// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ChatBubble from '../app/components/ChatBubble.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }

type PlaceT = Record<string, unknown>
const chat = reactive({ open: false, minimized: true, unread: 0, show: vi.fn(), close: vi.fn() })
const settings = reactive<{
  s: { chatPlace: PlaceT; chatDock: string; motion: string }
  patch: unknown
  resetChatPlace: unknown
}>({
  s: { chatPlace: { mode: 'snap', edge: 'right', at: 0.8 }, chatDock: 'snap', motion: 'full' },
  patch: vi.fn(),
  resetChatPlace: vi.fn(),
})
const patch = settings.patch as ReturnType<typeof vi.fn>
let frames: (() => void)[] = []
let rects = new Map<string, Record<string, number>>()
let media = false

const flushFrames = () => {
  const run = frames
  frames = []
  run.forEach((f) => f())
}
const REST = { left: 200, top: 300, width: 48, height: 48, right: 248, bottom: 348 }

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  localStorage.clear()
  document.body.innerHTML = ''
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string, p?: Record<string, unknown>) => (p ? `${k}${JSON.stringify(p)}` : k) }))
  vi.stubGlobal('useChatStore', () => chat)
  vi.stubGlobal('useSettingsStore', () => settings)
  frames = []
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
  media = false
  vi.stubGlobal('matchMedia', () => ({ matches: media }))
  Object.assign(chat, { open: false, minimized: true, unread: 0 })
  Object.assign(settings.s, { chatPlace: { mode: 'snap', edge: 'right', at: 0.8 }, chatDock: 'snap', motion: 'full' })
  rects = new Map()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return (rects.get(this.dataset.rect ?? '') ?? REST) as DOMRect
  })
  Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true })
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { value: undefined, configurable: true })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const mountBubble = () => mount(ChatBubble, { attachTo: document.body, global: { stubs: { Icon } } })
const dockOf = (w: ReturnType<typeof mountBubble>) => w.get('.bubble-dock').element as HTMLElement
const btn = (w: ReturnType<typeof mountBubble>) => w.get('[data-testid=chat-bubble]')
const pointer = (w: ReturnType<typeof mountBubble>, type: string, init: Record<string, unknown> = {}) =>
  btn(w).trigger(type, { button: 0, pointerId: 1, clientX: 0, clientY: 0, ...init })
const key = (w: ReturnType<typeof mountBubble>, k: string, init: Record<string, unknown> = {}) =>
  btn(w).trigger('keydown', { key: k, ...init })

it('renders the bubble with its unread count, opens and closes the chat', async () => {
  const w = mountBubble()
  flushFrames()
  expect(dockOf(w).style.transform).toMatch(/^translate3d\(/)
  expect(btn(w).attributes('aria-label')).toBe('chat.title')
  expect(w.find('[data-testid=chat-bubble-unread]').exists()).toBe(false)
  chat.unread = 3
  await nextTick()
  expect(btn(w).attributes('aria-label')).toBe('chat.unread{"n":3}')
  expect(w.get('[data-testid=chat-bubble-unread]').text()).toBe('3')
  expect(frames).toHaveLength(1)
  await btn(w).trigger('click')
  expect(chat.show).toHaveBeenCalledTimes(1)
  await w.get('[data-testid=chat-bubble-close]').trigger('click')
  expect(chat.close).toHaveBeenCalledTimes(1)
})

it('hides while the chat is open, resets its transient state, and settles again when shown', async () => {
  const w = mountBubble()
  flushFrames()
  await w.get('[data-testid=chat-bubble]').trigger('contextmenu')
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(true)
  chat.open = true
  await nextTick()
  expect(w.find('[data-testid=chat-bubble]').exists()).toBe(false)
  chat.open = false
  await nextTick()
  await nextTick()
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
})

it('settle does not fail when the component went away before the next tick', async () => {
  chat.open = true
  const w = mountBubble()
  flushFrames()
  chat.open = false
  await nextTick()
  w.unmount()
  await flushPromises()
})

it('migrates the old pixel key once', () => {
  localStorage.setItem('retroboard:chat-bubble', JSON.stringify({ x: 10, y: 20 }))
  const w = mountBubble()
  expect(patch).toHaveBeenCalledTimes(1)
  expect(localStorage.getItem('retroboard:chat-bubble')).toBeNull()
  w.unmount()
  localStorage.setItem('retroboard:chat-bubble', JSON.stringify({ x: 'a' }))
  mountBubble()
  expect(patch).toHaveBeenCalledTimes(1)
  expect(localStorage.getItem('retroboard:chat-bubble')).toBeNull()
})

it('measures safe-area insets, the keyboard, the avoided boxes and reduced motion', async () => {
  const cs = vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    paddingTop: '10px',
    paddingRight: '',
    paddingBottom: '5px',
    paddingLeft: '3px',
  } as CSSStyleDeclaration)
  Object.defineProperty(window, 'visualViewport', {
    value: { height: 300, offsetTop: 0, addEventListener: vi.fn(), removeEventListener: vi.fn() },
    configurable: true,
  })
  const mk = (rect: string, r: Record<string, number>) => {
    const el = document.createElement('div')
    el.setAttribute('data-avoid-chat', '')
    el.dataset.rect = rect
    rects.set(rect, r)
    document.body.append(el)
  }
  mk('ok', { left: 100, top: 100, width: 100, height: 100, right: 200, bottom: 200 })
  mk('w0', { left: 100, top: 100, width: 0, height: 100, right: 100, bottom: 200 })
  mk('h0', { left: 100, top: 100, width: 100, height: 0, right: 200, bottom: 100 })
  mk('r0', { left: -100, top: 100, width: 100, height: 100, right: 0, bottom: 200 })
  mk('b0', { left: 100, top: -100, width: 100, height: 100, right: 200, bottom: 0 })
  mk('l1', { left: 1000, top: 100, width: 100, height: 100, right: 1100, bottom: 200 })
  mk('t1', { left: 100, top: 800, width: 100, height: 100, right: 200, bottom: 900 })
  const w = mountBubble()
  flushFrames()
  expect(cs).toHaveBeenCalled()
  settings.s.chatPlace = { mode: 'snap', edge: 'right', at: 0.5 }
  await nextTick()
  flushFrames()
  expect(dockOf(w).style.transition).toContain('transform')
  settings.s.motion = 'reduced'
  window.dispatchEvent(new Event('resize'))
  flushFrames()
  expect(dockOf(w).style.transition).toBe('none')
  settings.s.motion = 'full'
  media = true
  settings.s.chatPlace = { mode: 'snap', edge: 'left', at: 0.2 }
  await nextTick()
  flushFrames()
  expect(dockOf(w).style.transition).toBe('none')
  const vv = window.visualViewport as unknown as {
    addEventListener: ReturnType<typeof vi.fn>
    removeEventListener: ReturnType<typeof vi.fn>
  }
  expect(vv.addEventListener).toHaveBeenCalledTimes(2)
  w.unmount()
  expect(vv.removeEventListener).toHaveBeenCalledTimes(2)
})

it('does not move the transform twice for the same place, and ignores frames while hidden or dragging', async () => {
  const w = mountBubble()
  flushFrames()
  const first = dockOf(w).style.transform
  window.dispatchEvent(new Event('resize'))
  window.dispatchEvent(new Event('orientationchange'))
  expect(frames).toHaveLength(1)
  flushFrames()
  expect(dockOf(w).style.transform).toBe(first)
  chat.open = true
  await nextTick()
  window.dispatchEvent(new Event('resize'))
  flushFrames()
  chat.open = false
  await nextTick()
  await pointer(w, 'pointerdown')
})

it('reacts to transitions and DOM changes outside the dock only', async () => {
  const w = mountBubble()
  flushFrames()
  document.body.dispatchEvent(new Event('transitionend'))
  expect(frames).toHaveLength(1)
  flushFrames()
  btn(w).element.dispatchEvent(new Event('transitionend', { bubbles: true }))
  expect(frames).toHaveLength(0)
  const other = document.createElement('div')
  document.body.append(other)
  await flushPromises()
  expect(frames).toHaveLength(1)
  flushFrames()
  btn(w).element.setAttribute('class', 'bubble x')
  await flushPromises()
  expect(frames).toHaveLength(0)
})

it('drags, snaps on release and swallows the click that follows', async () => {
  vi.useFakeTimers()
  const capture = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { value: capture, configurable: true })
  const w = mountBubble()
  flushFrames()
  await pointer(w, 'pointermove', { clientX: 500, clientY: 500 })
  await pointer(w, 'pointerdown', { button: 2 })
  await pointer(w, 'pointerup')
  expect(patch).not.toHaveBeenCalled()
  await pointer(w, 'pointerdown', { clientX: 100, clientY: 100 })
  expect(capture).toHaveBeenCalledWith(1)
  await pointer(w, 'pointermove', { clientX: 102, clientY: 101 })
  expect(dockOf(w).style.transition).not.toBe('none')
  await pointer(w, 'pointermove', { clientX: 5000, clientY: -5000 })
  expect(dockOf(w).style.transition).toBe('none')
  await pointer(w, 'pointermove', { clientX: -5000, clientY: 5000 })
  await pointer(w, 'pointerup')
  expect(patch).toHaveBeenCalledTimes(1)
  await btn(w).trigger('click')
  expect(chat.show).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  await btn(w).trigger('click')
  expect(chat.show).toHaveBeenCalledTimes(1)
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointerup')
  expect(patch).toHaveBeenCalledTimes(1)
  await pointer(w, 'pointerup')
})

it('cancels a press or a drag', async () => {
  vi.useFakeTimers()
  const w = mountBubble()
  flushFrames()
  await pointer(w, 'pointercancel')
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointercancel')
  vi.advanceTimersByTime(600)
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointermove', { clientX: 50, clientY: 50 })
  await pointer(w, 'pointercancel')
  flushFrames()
  expect(dockOf(w).style.transition).toBe('none')
  expect(patch).not.toHaveBeenCalled()
})

it('opens the menu on a long press and ignores a second press timer', async () => {
  vi.useFakeTimers()
  const w = mountBubble()
  flushFrames()
  await pointer(w, 'pointerdown')
  vi.advanceTimersByTime(500)
  await nextTick()
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(true)
  expect(document.activeElement?.getAttribute('data-testid')).toBe('chat-menu-move')
  await btn(w).trigger('click')
  expect(chat.show).not.toHaveBeenCalled()
  await pointer(w, 'pointerup')
  vi.advanceTimersByTime(1)
  // a press whose first timer is orphaned by a second pointerdown, then released before it fires
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointerup')
  vi.advanceTimersByTime(600)
  // an orphaned timer firing while a drag is under way
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-reset]').trigger('click')
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointerdown')
  await pointer(w, 'pointermove', { clientX: 90, clientY: 90 })
  vi.advanceTimersByTime(600)
  await pointer(w, 'pointerup')
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
})

it('opens the menu from the keyboard and the context menu, and walks it', async () => {
  const w = mountBubble()
  flushFrames()
  await key(w, 'F10')
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
  await key(w, 'a')
  await key(w, 'ContextMenu')
  await nextTick()
  const menu = w.get('[data-testid=chat-bubble-menu]')
  const items = () => menu.findAll('[role=menuitem]').map((i) => i.element as HTMLElement)
  const focused = () => items().indexOf(document.activeElement as HTMLElement)
  expect(focused()).toBe(0)
  await menu.trigger('keydown', { key: 'ArrowDown' })
  expect(focused()).toBe(1)
  await menu.trigger('keydown', { key: 'ArrowDown' })
  await menu.trigger('keydown', { key: 'ArrowDown' })
  expect(focused()).toBe(0)
  await menu.trigger('keydown', { key: 'ArrowUp' })
  expect(focused()).toBe(2)
  await menu.trigger('keydown', { key: 'Home' })
  expect(focused()).toBe(0)
  await menu.trigger('keydown', { key: 'End' })
  expect(focused()).toBe(2)
  await menu.trigger('keydown', { key: 'x' })
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(true)
  await menu.trigger('keydown', { key: 'Escape' })
  await nextTick()
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
  expect(document.activeElement).toBe(btn(w).element)
  await key(w, 'F10', { shiftKey: true })
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(true)
  await w.get('[data-testid=chat-bubble-menu]').trigger('keydown', { key: 'Tab' })
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
  await btn(w).trigger('contextmenu')
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(true)
})

it('closes the menu on a press outside, not inside', async () => {
  const w = mountBubble()
  flushFrames()
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-bubble-menu]').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await nextTick()
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(true)
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await nextTick()
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
})

it('places the menu above and to the end depending on the place', async () => {
  const cases: [PlaceT, boolean, boolean][] = [
    [{ mode: 'free', x: 0.9, y: 0.9 }, true, true],
    [{ mode: 'free', x: 0.1, y: 0.1 }, false, false],
    [{ mode: 'snap', edge: 'bottom', at: 0.1 }, true, false],
    [{ mode: 'snap', edge: 'top', at: 0.9 }, false, true],
    [{ mode: 'snap', edge: 'right', at: 0.9 }, true, true],
    [{ mode: 'snap', edge: 'left', at: 0.2 }, false, false],
    [{ mode: 'snap', edge: 'left', at: 0.9 }, true, false],
  ]
  for (const [place, above, end] of cases) {
    settings.s.chatPlace = place
    const w = mountBubble()
    await btn(w).trigger('contextmenu')
    const menu = w.get('[data-testid=chat-bubble-menu]')
    expect([menu.classes().includes('above'), menu.classes().includes('end')], JSON.stringify(place)).toEqual([
      above,
      end,
    ])
    w.unmount()
  }
})

it('toggles the dock mode and resets the place from the menu', async () => {
  const w = mountBubble()
  flushFrames()
  await btn(w).trigger('contextmenu')
  expect(w.get('[data-testid=chat-menu-mode]').text()).toContain('chat.menu.free')
  await w.get('[data-testid=chat-menu-mode]').trigger('click')
  expect(patch).toHaveBeenLastCalledWith(expect.objectContaining({ chatDock: 'free' }))
  settings.s.chatDock = 'free'
  await btn(w).trigger('contextmenu')
  expect(w.get('[data-testid=chat-menu-mode]').text()).toContain('chat.menu.snap')
  await w.get('[data-testid=chat-menu-mode]').trigger('click')
  expect(patch).toHaveBeenLastCalledWith(expect.objectContaining({ chatDock: 'snap' }))
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-reset]').trigger('click')
  expect(settings.resetChatPlace).toHaveBeenCalledTimes(1)
})

it('moves with the arrow keys in snap mode, drops with Enter or Space, cancels with Escape', async () => {
  const w = mountBubble()
  flushFrames()
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-move]').trigger('click')
  await nextTick()
  expect(btn(w).attributes('aria-describedby')).toBe('chat-move-help')
  expect(w.get('[data-testid=chat-move-status]').text()).toBe('chat.move.help')
  await pointer(w, 'pointerdown')
  await btn(w).trigger('click')
  expect(chat.show).not.toHaveBeenCalled()
  await btn(w).trigger('contextmenu')
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
  await key(w, 'ContextMenu')
  expect(w.find('[data-testid=chat-bubble-menu]').exists()).toBe(false)
  await key(w, 'q')
  await key(w, 'ArrowUp')
  expect(w.get('[data-testid=chat-move-status]').text()).toContain('chat.move.at')
  await key(w, 'ArrowLeft')
  await key(w, 'ArrowDown')
  await key(w, 'ArrowRight')
  await key(w, 'Enter')
  expect(patch).toHaveBeenCalledTimes(1)
  expect(w.get('[data-testid=chat-move-status]').text()).toContain('chat.move.done')
  await key(w, 'Enter')
  expect(patch).toHaveBeenCalledTimes(1)

  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-move]').trigger('click')
  await key(w, ' ')
  expect(patch).toHaveBeenCalledTimes(2)
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-move]').trigger('click')
  await key(w, 'ArrowLeft')
  await key(w, 'Escape')
  expect(patch).toHaveBeenCalledTimes(2)
  expect(w.get('[data-testid=chat-move-status]').text()).toBe('chat.move.cancel')
})

it('moves in free mode, commits on blur, and never reports a blur outside a move', async () => {
  settings.s.chatDock = 'free'
  settings.s.chatPlace = { mode: 'free', x: 0.5, y: 0.5 }
  const w = mountBubble()
  flushFrames()
  await btn(w).trigger('blur')
  expect(patch).not.toHaveBeenCalled()
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-move]').trigger('click')
  await key(w, 'ArrowLeft')
  expect(w.get('[data-testid=chat-move-status]').text()).toContain('chat.place.custom')
  await btn(w).trigger('blur')
  expect(patch).toHaveBeenCalledTimes(1)
  expect(w.get('[data-testid=chat-move-status]').text()).toContain('chat.move.done')
})

it('names a snapped place in the announcement and leaves a move when hidden', async () => {
  const w = mountBubble()
  flushFrames()
  await btn(w).trigger('contextmenu')
  await w.get('[data-testid=chat-menu-move]').trigger('click')
  await key(w, 'ArrowDown')
  expect(w.get('[data-testid=chat-move-status]').text()).toContain('chat.place.')
  chat.open = true
  await nextTick()
  chat.open = false
  await nextTick()
  expect(btn(w).attributes('aria-describedby')).toBeUndefined()
})
