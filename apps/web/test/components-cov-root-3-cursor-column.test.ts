// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ColumnEditorDialog from '../app/components/ColumnEditorDialog.vue'
import CursorLayer from '../app/components/CursorLayer.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template:
    '<div class="dlg" :data-title="title"><slot /><slot name="footer" /><button class="x" @click="$emit(\'update:open\', false)" /></div>',
}
const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button class="tg" @click="$emit(\'update:modelValue\', !modelValue)" />',
}

const live = reactive<{ visible: Record<string, unknown>[]; now: number }>({ visible: [], now: 0 })
const settings = reactive({ s: { showCursors: true } })
const ui = reactive<Record<string, unknown>>({
  presenter: false,
  dialog: 'column',
  editingColumnId: null,
  close: vi.fn(),
})
const board = reactive<Record<string, unknown>>({
  columns: [],
  commands: { updateColumn: vi.fn(), addColumn: vi.fn() },
})
const lead = ref<string | null>(null)
let frames: Array<() => void> = []
let changeCb: ((e: { matches: boolean }) => void) | undefined
let coarse = false

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  frames = []
  changeCb = undefined
  coarse = false
  live.visible = []
  settings.s.showCursors = true
  Object.assign(ui, { presenter: false, dialog: 'column', editingColumnId: null })
  board.columns = []
  lead.value = null
  for (const [k, v] of Object.entries({ ref, computed, watch, onMounted, onBeforeUnmount })) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
  vi.stubGlobal('useLiveStore', () => live)
  vi.stubGlobal('useSettingsStore', () => settings)
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useLead', () => ({ isLeadConn: (c: string) => c === lead.value }))
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('matchMedia', () => ({
    matches: coarse,
    addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => (changeCb = cb),
  }))
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

const mountCursors = () => mount(CursorLayer, { global: { stubs: { Teleport: true, Icon } } })
const runFrame = () => frames.shift()!()

function anchor(id: string, box: Partial<DOMRect>) {
  const el = document.createElement('div')
  el.dataset.anchor = id
  el.getBoundingClientRect = () =>
    ({ width: 100, top: 10, bottom: 110, left: 10, right: 110, height: 100, ...box }) as DOMRect
  document.body.append(el)
  return el
}

it('CursorLayer places and eases a cursor, then ticks the clock and cleans up', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  live.visible = [{ conn: 'a', name: 'Ann', color: 2, anchor: 'n1', x: 0.5, y: 0.5 }]
  const a1 = anchor('n1', {})
  lead.value = 'a'
  const w = mountCursors()
  const el = w.find('[data-testid="cursor-a"]')
  expect(el.element.hasAttribute('hidden')).toBe(true)
  expect(w.find('[data-testid="crown-a"]').exists()).toBe(true)
  expect(w.find('.label').text()).toContain('Ann')
  runFrame()
  expect(el.element.hasAttribute('hidden')).toBe(false)
  const first = (el.element as HTMLElement).style.transform
  expect(first).toContain('translate3d(')
  a1.getBoundingClientRect = () =>
    ({ width: 100, top: 300, bottom: 400, left: 300, right: 400, height: 100 }) as DOMRect
  runFrame()
  expect((el.element as HTMLElement).style.transform).not.toBe(first)
  vi.advanceTimersByTime(2000)
  expect(live.now).toBeGreaterThan(0)
  w.unmount()
  expect(cancelAnimationFrame).toHaveBeenCalled()
})

it('CursorLayer hides a cursor without a usable anchor and skips unbound or anchorless ones', async () => {
  live.visible = [
    { conn: 'none', color: 0, anchor: 'missing', x: 0, y: 0 },
    { conn: 'flat', color: 0, anchor: 'flat', x: 0, y: 0 },
    { conn: 'above', color: 0, anchor: 'above', x: 0, y: 0 },
    { conn: 'below', color: 0, anchor: 'below', x: 0, y: 0 },
    { conn: 'left', color: 0, anchor: 'left', x: 0, y: 0 },
    { conn: 'right', color: 0, anchor: 'right', x: 0, y: 0 },
    { conn: 'free', color: 0, x: 0, y: 0 },
  ]
  anchor('flat', { width: 0 })
  anchor('above', { bottom: -1 })
  anchor('below', { top: innerHeight + 1 })
  anchor('left', { right: -1 })
  anchor('right', { left: innerWidth + 1 })
  const w = mountCursors()
  runFrame()
  for (const c of ['none', 'flat', 'above', 'below', 'left', 'right', 'free'])
    expect(w.find(`[data-testid="cursor-${c}"]`).element.hasAttribute('hidden')).toBe(true)
  live.visible = []
  await flushPromises()
  runFrame()
})

it('CursorLayer ignores a cursor whose element is no longer bound', async () => {
  live.visible = [{ conn: 'a', color: 0, anchor: 'n1', x: 0, y: 0 }]
  anchor('n1', {})
  const w = mountCursors()
  live.visible = []
  await flushPromises()
  expect(w.find('[data-testid="cursor-a"]').exists()).toBe(false)
  runFrame()
})

it('CursorLayer shows only lasers on touch screens and in presenter mode, and follows pointer changes', async () => {
  coarse = true
  live.visible = [
    { conn: 'p', color: 1, x: 0, y: 0 },
    { conn: 'l', color: 1, x: 0, y: 0, laser: true, name: '' },
  ]
  const w = mountCursors()
  await flushPromises()
  expect(w.find('[data-testid="cursor-p"]').exists()).toBe(false)
  expect(w.find('[data-testid="laser-l"]').exists()).toBe(true)
  expect(w.find('.label').text()).toContain('common.anonymous')
  changeCb!({ matches: false })
  await flushPromises()
  expect(w.find('[data-testid="cursor-p"]').exists()).toBe(true)
  ui.presenter = true
  await flushPromises()
  expect(w.find('[data-testid="cursor-p"]').exists()).toBe(false)
  ui.presenter = false
  settings.s.showCursors = false
  await flushPromises()
  expect(w.find('[data-testid="cursor-p"]').exists()).toBe(false)
})

const form = (w: ReturnType<typeof mount>) => w.find('form')

it('ColumnEditorDialog creates a column with the defaults and ignores an empty title', async () => {
  board.columns = [{ id: 'a' }, { id: 'b' }]
  ui.dialog = 'other'
  const w = mount(ColumnEditorDialog, { global: { stubs: { BaseDialog, ToggleSwitch, Icon } } })
  ui.dialog = 'column'
  await flushPromises()
  expect(w.find('.dlg').attributes('data-title')).toBe('column.new')
  await form(w).trigger('submit')
  expect((board.commands as { addColumn: unknown }).addColumn).not.toHaveBeenCalled()
  await w.find('[data-testid="col-title"]').setValue('New')
  await w.find('[data-testid="col-subtitle"]').setValue('Sub')
  await w.findAll('.ico')[1]!.trigger('click')
  await w.find('[data-testid="col-color-3"]').trigger('click')
  await w.find('.tg').trigger('click')
  await form(w).trigger('submit')
  expect((board.commands as { addColumn: ReturnType<typeof vi.fn> }).addColumn).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'New', subtitle: 'Sub', color: 3, votable: false }),
  )
  expect(ui.close).toHaveBeenCalled()
})

it('ColumnEditorDialog edits a column, with its own or a derived colour, and closes through the dialog', async () => {
  board.columns = [
    { id: 'a', title: 'A', subtitle: 'S', icon: 'star', color: 4, votable: false },
    { id: 'b', title: 'B' },
  ]
  ui.dialog = 'x'
  ui.editingColumnId = 'a'
  const w = mount(ColumnEditorDialog, { global: { stubs: { BaseDialog, ToggleSwitch, Icon } } })
  ui.dialog = 'column'
  await flushPromises()
  expect(w.find('.dlg').attributes('data-title')).toBe('column.edit')
  expect((w.find('[data-testid="col-title"]').element as HTMLInputElement).value).toBe('A')
  await form(w).trigger('submit')
  expect((board.commands as { updateColumn: ReturnType<typeof vi.fn> }).updateColumn).toHaveBeenCalledWith(
    'a',
    expect.objectContaining({ title: 'A', icon: 'star', color: 4, votable: false }),
  )
  ui.dialog = 'x'
  ui.editingColumnId = 'b'
  await flushPromises()
  ui.dialog = 'column'
  await flushPromises()
  await form(w).trigger('submit')
  expect((board.commands as { updateColumn: ReturnType<typeof vi.fn> }).updateColumn).toHaveBeenLastCalledWith(
    'b',
    expect.objectContaining({ title: 'B', subtitle: '', color: 1, votable: true }),
  )
  vi.mocked(ui.close as () => void).mockClear()
  await w.find('.x').trigger('click')
  expect(ui.close).toHaveBeenCalledTimes(1)
  ui.dialog = 'other'
  await w.find('.x').trigger('click')
  expect(ui.close).toHaveBeenCalledTimes(1)
  await w.findAll('button.btn-ghost')[0]!.trigger('click')
  expect(ui.close).toHaveBeenCalledTimes(2)
})
