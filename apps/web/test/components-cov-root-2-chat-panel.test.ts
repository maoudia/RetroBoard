// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ChatPanel from '../app/components/ChatPanel.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const ConnDot = { props: ['state'], template: '<i class="dot" :data-state="state" />' }
const ChatMessageRow = {
  props: ['id', 'text', 'mine', 'edited', 'hue'],
  template: '<p class="row" :data-id="id">{{ text }}</p>',
}
const ConfirmDialog = { emits: ['confirm'], template: '<button class="ok" @click="$emit(\'confirm\')" />' }
const stubs = { Icon, ConnDot, ChatMessageRow, ConfirmDialog, ChatBubble: true }

const chat = reactive({ open: true, messages: [] as Record<string, unknown>[], minimize: vi.fn(), close: vi.fn() })
const board = reactive<Record<string, unknown>>({})
const statuses = reactive<Record<string, string>>({})
const live = { status: (c: string) => ({ status: statuses[c] ?? 'online' }) }
const settings = reactive({ s: {} as Record<string, unknown>, patch: vi.fn() })
const layout = reactive<{ chatSide: 'left' | 'right' | null; setChatSide: ReturnType<typeof vi.fn> }>({
  chatSide: null,
  setChatSide: vi.fn(),
})
vi.stubGlobal('useT', () => ({
  t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k),
  locale: vue.ref('en'),
}))
vi.stubGlobal('useChatStore', () => chat)
vi.stubGlobal('useRoomBoard', () => board)
vi.stubGlobal('useLiveStore', () => live)
vi.stubGlobal('useSettingsStore', () => settings)
vi.stubGlobal('useLayoutStore', () => layout)
vi.stubGlobal('formatClock', (at: number) => `T${at}`)

let narrow = false
class Viewport extends EventTarget {
  height = 300.4
  offsetTop = 10.2
}
const msg = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  text: `text ${id}`,
  at: 1000,
  mine: false,
  name: 'Ann',
  ...extra,
})
const people = () => [
  { me: true, key: 'k0', name: 'Me', role: 'facilitator', conn: 'c0', hue: 10 },
  { key: 'k1', name: 'Ann', role: 'participant', conn: 'c1' },
  { key: 'k2', name: null, role: 'facilitator', conn: 'c2' },
  { key: 'k3', name: 'Hid', hidden: true, conn: 'c3' },
]
const mnt = () => mount(ChatPanel, { global: { stubs }, attachTo: document.body })

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  narrow = false
  for (const k of Object.keys(statuses)) Reflect.deleteProperty(statuses, k)
  const mm = () => ({ matches: narrow })
  vi.stubGlobal('matchMedia', mm)
  window.matchMedia = mm as never
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true })
  Object.assign(chat, { open: true, messages: [] })
  layout.chatSide = null
  Object.assign(settings, {
    s: {
      chatDock: 'free',
      chatPlace: { mode: 'free', x: 0.2, y: 0.5 },
      chatSide: 'right',
      avatarHue: 50,
      chatStatus: false,
    },
  })
  Object.assign(board, {
    peers: people(),
    links: null,
    status: 'open',
    openFacilitation: false,
    access: { canSteer: true },
    commands: { postChat: vi.fn(() => ({ ok: true })), clearChat: vi.fn() },
  })
})
afterEach(() => {
  document.body.innerHTML = ''
})

it('ChatPanel shows the roster with roles, typing and connection states', async () => {
  statuses.c1 = 'typing'
  board.links = { direct: ['c1'], p2p: true }
  const w = mnt()
  expect(w.find('[data-testid="chat-people-toggle"]').exists()).toBe(false)
  const rows = w.findAll('[data-testid="chat-roster"] li')
  expect(rows).toHaveLength(3)
  expect(rows[0]!.text()).toContain('chat.me')
  expect(rows[1]!.classes()).toContain('typing')
  expect(rows[2]!.text()).toContain('common.anonymous')
  expect(w.findAll('.role')).toHaveLength(2)
  expect(w.find('.typing-line').text()).toContain('Ann')
  expect(w.find('[data-testid="chat-online"]').attributes('data-state')).toBeTruthy()
  board.openFacilitation = true
  await nextTick()
  expect(w.findAll('.role')).toHaveLength(0)
  statuses.c2 = 'typing'
  await nextTick()
  expect(w.find('.typing-line').text()).toContain('common.anonymous')
})

it('ChatPanel folds a crowd into a strip and opens the full roster', async () => {
  board.peers = Array.from({ length: 9 }, (_, i) => ({
    key: i ? `k${i}` : undefined,
    me: i === 0,
    name: i === 4 ? null : `P${i}`,
    conn: `c${i}`,
  }))
  statuses.c5 = 'typing'
  const w = mnt()
  expect(w.find('[data-testid="chat-roster"]').exists()).toBe(false)
  expect(w.findAll('.strip .av')).toHaveLength(7)
  expect(w.find('.strip .av').classes()).toContain('typing')
  expect(w.find('.more').text()).toBe('+2')
  await w.get('[data-testid="chat-people-toggle"]').trigger('click')
  expect(w.find('[data-testid="chat-roster"]').exists()).toBe(true)
  board.peers = people().slice(0, 2)
  await nextTick()
  expect(w.find('.more').exists()).toBe(false)
})

it('ChatPanel strip puts typing people first', () => {
  board.peers = [
    { me: true, name: 'Me', conn: 'c0' },
    ...Array.from({ length: 5 }, (_, i) => ({ key: `k${i + 1}`, name: `P${i + 1}`, conn: `c${i + 1}` })),
  ]
  statuses.c5 = 'typing'
  const w = mnt()
  expect(w.findAll('.strip .av')[0]!.classes()).toContain('typing')
})

it('ChatPanel groups messages into blocks, tombstones and colours', () => {
  settings.s.avatarHue = 77
  chat.messages = [
    msg('a', { edited: true }),
    msg('b', { at: 2000 }),
    msg('c', { at: 1000 + 300_000 }),
    msg('d', { name: 'Zoe', at: 1000 + 300_001 }),
    msg('e', { mine: true, name: 'Me', at: 1000 + 300_002 }),
    msg('f', { name: 'Zoe', removed: 'author', at: 1000 + 300_003 }),
    msg('g', { name: 'Zoe', removed: 'moderator', at: 1000 + 300_004 }),
    msg('h', { name: null, at: 1000 + 300_005 }),
    msg('i', { name: 'Zoe', at: 1000 + 300_006 }),
    msg('j', { name: 'Zoe', at: 1000 + 300_007 }),
  ]
  const w = mnt()
  const grp = w.findAll('li.grp')
  expect(grp).toHaveLength(8)
  expect(grp[0]!.findAll('.row')).toHaveLength(2)
  expect(grp[0]!.find('[data-hue]').attributes('data-hue')).not.toBe('77')
  expect(grp[0]!.find('.cd').exists()).toBe(true)
  expect(grp[3]!.classes()).toContain('mine')
  expect(grp[3]!.text()).toContain('chat.me')
  expect(w.find('[data-testid="chat-msg-f"]').text()).toBe('chat.msg.removed')
  expect(w.find('[data-testid="chat-msg-g"]').text()).toBe('chat.msg.removedMod')
  expect(grp[6]!.text()).toContain('common.anonymous')
  expect(grp[6]!.find('.av').text()).toBe('?')
  expect(grp[7]!.findAll('.row')).toHaveLength(2)
  expect(grp[2]!.find('.av').attributes('style')).toBeTruthy()
  expect(grp[1]!.find('.cd').exists()).toBe(true)
  expect(grp[2]!.find('.cd').exists()).toBe(false)
})

it('ChatPanel sends with Enter, keeps the text when refused and ignores blank or composing input', async () => {
  const w = mnt()
  const input = w.get('[data-testid="chat-input"]')
  expect(w.get('[data-testid="chat-send"]').attributes('disabled')).toBeDefined()
  await input.setValue('   ')
  await input.trigger('keydown', { key: 'Enter' })
  expect(board.commands.postChat).not.toHaveBeenCalled()
  await w.get('form').trigger('submit')
  await input.setValue(' hi ')
  await input.trigger('keydown', { key: 'Enter', isComposing: true })
  await input.trigger('keydown', { key: 'Enter', shiftKey: true })
  await input.trigger('keydown', { key: 'a' })
  expect(board.commands.postChat).not.toHaveBeenCalled()
  ;(board.commands.postChat as ReturnType<typeof vi.fn>).mockReturnValueOnce({ ok: false })
  await input.trigger('keydown', { key: 'Enter' })
  expect((input.element as HTMLTextAreaElement).value).toBe(' hi ')
  await input.trigger('keydown', { key: 'Enter' })
  expect(board.commands.postChat).toHaveBeenLastCalledWith('hi')
  await flushPromises()
  expect((input.element as HTMLTextAreaElement).value).toBe('')
  await input.trigger('input')
  expect((input.element as HTMLTextAreaElement).style.height).toMatch(/px$/)
})

it('ChatPanel survives a send after it was unmounted (no field to resize)', async () => {
  const w = mnt()
  await w.get('[data-testid="chat-input"]').setValue('bye')
  // No await: the resize is queued by the submit and must run after the panel is gone.
  void w.get('form').trigger('submit')
  w.unmount()
  await flushPromises()
  expect(board.commands.postChat).toHaveBeenCalledWith('bye')
})

it('ChatPanel closes the clear confirmation when the dialog asks to', async () => {
  const Dialog = {
    props: ['open'],
    emits: ['update:open'],
    template: '<i class="clear-stub" @click="$emit(\'update:open\', !open)" />',
  }
  const w = mount(ChatPanel, { global: { stubs: { ...stubs, ConfirmDialog: Dialog } }, attachTo: document.body })
  await w.get('.clear-stub').trigger('click')
  expect(w.getComponent(Dialog).props('open')).toBe(true)
  await w.get('.clear-stub').trigger('click')
  expect(w.getComponent(Dialog).props('open')).toBe(false)
})

it('ChatPanel scrolls down on new messages and focuses the field when it opens', async () => {
  chat.open = false
  const w = mnt()
  chat.messages = [msg('a')]
  await flushPromises()
  chat.open = true
  await flushPromises()
  const log = w.get('[data-testid="chat-log"]').element
  Object.defineProperty(log, 'scrollHeight', { value: 500, configurable: true })
  chat.messages = [msg('a'), msg('b')]
  await flushPromises()
  expect(log.scrollTop).toBe(500)
  expect(document.activeElement).toBe(w.get('[data-testid="chat-input"]').element)
  chat.open = false
  await flushPromises()
  expect(w.find('[data-testid="chat-panel"]').exists()).toBe(false)
  chat.messages = []
  await flushPromises()
})

it('ChatPanel closes on Escape unless a dialog or an edit is in progress', async () => {
  const w = mnt()
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
  expect(chat.close).not.toHaveBeenCalled()
  esc()
  expect(chat.close).toHaveBeenCalledTimes(1)
  chat.open = false
  esc()
  expect(chat.close).toHaveBeenCalledTimes(1)
  chat.open = true
  await nextTick()
  const edit = document.createElement('div')
  edit.setAttribute('data-chat-edit', '')
  const field = document.createElement('input')
  edit.append(field)
  document.body.append(edit)
  field.focus()
  esc()
  expect(chat.close).toHaveBeenCalledTimes(1)
  field.blur()
  edit.remove()
  chat.messages = [msg('a')]
  await nextTick()
  await w.get('[data-testid="chat-clear"]').trigger('click')
  esc()
  expect(chat.close).toHaveBeenCalledTimes(1)
})

it('ChatPanel clears the chat after confirmation, only for facilitators with messages', async () => {
  const w = mnt()
  expect(w.find('[data-testid="chat-clear"]').exists()).toBe(false)
  chat.messages = [msg('a')]
  await nextTick()
  await w.get('[data-testid="chat-clear"]').trigger('click')
  await w.get('.ok').trigger('click')
  expect(board.commands.clearChat).toHaveBeenCalled()
  board.access = { canSteer: false }
  await nextTick()
  expect(w.find('[data-testid="chat-clear"]').exists()).toBe(false)
  await w.get('[data-testid="chat-minimize"]').trigger('click')
  await w.get('[data-testid="chat-close"]').trigger('click')
  expect(chat.minimize).toHaveBeenCalled()
  expect(chat.close).toHaveBeenCalled()
})

it('ChatPanel shows the status line with the focus state', async () => {
  settings.s.chatStatus = true
  const w = mnt()
  expect(w.get('[data-testid="chat-status"]').text()).toContain('presence.')
  const visible = vi.spyOn(document, 'visibilityState', 'get')
  visible.mockReturnValue('hidden')
  window.dispatchEvent(new Event('blur'))
  await nextTick()
  expect(w.get('[data-testid="chat-status"]').text()).toContain('chat.status.away')
  visible.mockReturnValue('visible')
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  window.dispatchEvent(new Event('focus'))
  await nextTick()
  expect(w.get('[data-testid="chat-status"]').text()).toContain('chat.status.focused')
  visible.mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  await nextTick()
  expect(w.get('[data-testid="chat-status"]').text()).toContain('chat.status.away')
  visible.mockRestore()
})

it('ChatPanel picks its side and flips it, moving the button with it when snapped', async () => {
  const w = mnt()
  expect(w.get('[data-testid="chat-panel"]').attributes('data-side')).toBe('right')
  await w.get('[data-testid="chat-flip"]').trigger('click')
  expect(layout.setChatSide).toHaveBeenLastCalledWith('left')
  expect(settings.patch).not.toHaveBeenCalled()
  layout.chatSide = 'left'
  await nextTick()
  expect(w.get('[data-testid="chat-panel"]').attributes('data-side')).toBe('left')
  expect(w.get('[data-testid="chat-minimize"] i').attributes('data-icon')).toBe('lucide:chevrons-left')
  await w.get('[data-testid="chat-flip"]').trigger('click')
  expect(layout.setChatSide).toHaveBeenLastCalledWith('right')

  settings.s.chatDock = 'snap'
  settings.s.chatPlace = { mode: 'free', x: 0.2, y: 0.5 }
  await w.get('[data-testid="chat-flip"]').trigger('click')
  expect(settings.patch).not.toHaveBeenCalled()
  settings.s.chatPlace = { mode: 'snap', edge: 'top', at: 0.2 }
  await w.get('[data-testid="chat-flip"]').trigger('click')
  expect(settings.patch).not.toHaveBeenCalled()
  settings.s.chatPlace = { mode: 'snap', edge: 'left', at: 0.2 }
  await w.get('[data-testid="chat-flip"]').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ chatPlace: { mode: 'snap', edge: 'right', at: 0.2 } })
  settings.s.chatPlace = { mode: 'snap', edge: 'right', at: 0.2 }
  await w.get('[data-testid="chat-flip"]').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ chatPlace: { mode: 'snap', edge: 'left', at: 0.2 } })
})

it('ChatPanel follows the visual viewport on a phone and cleans up its listeners', async () => {
  narrow = true
  const vv = new Viewport()
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
  const w = mnt()
  await nextTick()
  expect(w.get('[data-testid="chat-panel"]').attributes('style')).toContain('height: 300px')
  expect(w.get('[data-testid="chat-panel"]').attributes('style')).toContain('top: 10px')
  expect(w.find('[data-testid="chat-people-toggle"]').exists()).toBe(true)
  vv.height = 200
  vv.dispatchEvent(new Event('resize'))
  await nextTick()
  expect(w.get('[data-testid="chat-panel"]').attributes('style')).toContain('height: 200px')
  narrow = false
  window.dispatchEvent(new Event('resize'))
  await nextTick()
  expect(w.get('[data-testid="chat-panel"]').attributes('style')).toBeUndefined()
  w.unmount()
  narrow = true
  vv.dispatchEvent(new Event('scroll'))
  expect(w.exists()).toBe(false)
})
