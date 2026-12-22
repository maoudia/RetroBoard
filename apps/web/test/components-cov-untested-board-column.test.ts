// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive, ref } from 'vue'
import { type Loose, nuxtEnv } from './nuxt-env'

await nuxtEnv()
const board = reactive<Record<string, Loose>>({})
const ui = reactive<Record<string, Loose>>({})
const live = reactive({ inColumn: new Map<string, unknown>() })
const layout = reactive({ cls: 'desktop' })
const settings = reactive({ s: { collapseButtons: true, presentGroups: false } })
const theme = reactive({ theme: {} })
const over = ref(false)
vi.stubGlobal('useT', () => ({ t: (k: string, p?: object) => (p ? `${k}${JSON.stringify(p)}` : k) }))
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useUiStore', () => ui)
vi.stubGlobal('useLiveStore', () => live)
vi.stubGlobal('useThemeStore', () => theme)
vi.stubGlobal('useLayoutStore', () => layout)
vi.stubGlobal('useSettingsStore', () => settings)
const dropIds: string[] = []
vi.stubGlobal('useColumnDrop', (id: () => string) => {
  dropIds.push(id())
  return { over, bind: { 'data-bound': '1' } }
})
void dropIds
vi.stubGlobal('themeText', () => ({ emptyColumn: 'nothing here' }))
const BoardColumn = (await import('../app/components/BoardColumn.vue')).default

const Dropdown = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', { class: 'dd' }, [
        slots.trigger?.({ toggle: () => undefined, open: false }),
        slots.default?.({ close: vi.fn() }),
      ]),
})
const SizePicker = defineComponent({
  props: ['modelValue', 'optionLabel', 'testid'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit }) =>
    () =>
      h('button', {
        class: 'size-pick',
        title: p.optionLabel('wide'),
        'data-testid': p.testid('wide'),
        onClick: () => emit('update:modelValue', 'wide'),
      }),
})
const NoteCard = defineComponent({
  props: ['note'],
  setup: (p) => () => h('i', { class: 'note', 'data-id': p.note.id }),
})
const GroupCard = defineComponent({
  props: ['item', 'secret', 'expanded'],
  setup: (p) => () => h('i', { class: 'group', 'data-exp': String(p.expanded) }),
})
const stubs = {
  Dropdown,
  SizePicker,
  NoteCard,
  GroupCard,
  Icon: true,
  LiveMarkers: true,
  ColumnMenu: true,
  PrivateSection: true,
  LazyGroupPanel: { props: ['item'], template: '<aside class="panel" />' },
}
const column = { id: 'c1', title: 'Went well', subtitle: 'sub', icon: 'smile', color: undefined }
const note = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  columnId: 'c1',
  text: id,
  votes: 0,
  createdAt: Number(id.replace(/\D/g, '')) || 0,
  ...extra,
})
const mnt = (props: Record<string, unknown> = {}) =>
  mount(BoardColumn, {
    props: { column, index: 1, total: 3, ...props },
    global: { stubs, mocks: { themeText: () => ({ emptyColumn: 'nothing here' }) } },
    attachTo: document.body,
  })
const col = (w: ReturnType<typeof mnt>) => w.get('[data-testid="column-c1"]')

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  const items = [{ kind: 'note', key: 'n1', note: note('n1') }]
  Object.assign(board, {
    roomId: 'r1',
    countsHidden: false,
    locked: false,
    settings: undefined,
    snapshot: { turn: null, notes: [note('n1'), { ...note('n9'), columnId: 'c2' }] },
    itemsFor: vi.fn(() => items),
  })
  Object.assign(ui, {
    presenter: false,
    focusStyle: 'accordion',
    focusColumn: null,
    columnSizes: {},
    columnWidths: {},
    filter: { text: '', colors: [], author: null, voted: false },
    openGroupIds: {},
    expandedColumns: new Set<string>(),
    setColumnWidth: vi.fn(),
    setColumnSize: vi.fn(),
    loadColumnSizes: vi.fn(),
    toggleExpanded: vi.fn(),
  })
  layout.cls = 'desktop'
  settings.s = { collapseButtons: true, presentGroups: false }
})

it('shows its title, its count and its notes, and loads the sizes from the first column only', () => {
  const w = mnt({ index: 0 })
  expect(w.get('[data-testid="column-title"]').text()).toBe('Went well')
  expect(w.get('.muted').text()).toBe('sub')
  expect(w.get('.count').text()).toBe('1')
  expect(w.findAll('.note')).toHaveLength(1)
  expect(w.find('.empty').exists()).toBe(false)
  expect(ui.loadColumnSizes).toHaveBeenCalledWith('r1')
  mnt({ index: 2 })
  expect(ui.loadColumnSizes).toHaveBeenCalledTimes(1)
  expect(col(w).attributes('data-bound')).toBe('1')
  expect(dropIds[0]).toBe('c1')
  void over
  expect(col(w).attributes('style')).toContain('--note-0')
  expect(
    mnt({ column: { ...column, subtitle: '', color: 5 } })
      .find('.muted')
      .exists(),
  ).toBe(false)
  board.itemsFor = vi.fn(() => [])
  expect(mnt().get('.empty').text()).toBe('nothing here')
})

it('shows the turn, the focus and the display of the room', () => {
  expect(col(mnt()).attributes('data-turn')).toBeUndefined()
  board.snapshot.turn = 'c1'
  expect(col(mnt()).attributes('data-turn')).toBe('on')
  board.snapshot.turn = 'c2'
  expect(col(mnt()).attributes('data-turn')).toBe('off')
  board.snapshot = null
  expect(mnt().get('.count').text()).toBe('0')
  board.snapshot = { turn: null, notes: [] }
  ui.presenter = true
  ui.focusColumn = 1
  const p = mnt()
  expect(col(p).attributes('data-focused')).toBe('')
  expect(p.get('.grid').attributes('style')).not.toContain('--note-w')
  ui.presenter = false
  board.settings = { noteSize: 'large', noteText: 'small' }
  const big = mnt()
  expect(big.get('.grid').attributes('style')).toContain('--note-w: 230px')
  expect(big.get('.grid').attributes('style')).toContain('--note-fs: 0.85')
  expect(big.get('.grid').attributes('data-note-size')).toBe('large')
  layout.cls = 'wall'
  expect(mnt().get('.grid').attributes('style')).toContain('--note-w: 345px')
})

it('unfolds a folded column in the accordion, and only then', async () => {
  ui.presenter = true
  ui.focusColumn = 0
  const w = mnt({ index: 1 })
  await col(w).trigger('click')
  expect(ui.focusColumn).toBe(1)
  await col(w).trigger('click')
  expect(ui.focusColumn).toBe(1)
  ui.focusStyle = 'spotlight'
  ui.focusColumn = 0
  await col(w).trigger('click')
  expect(ui.focusColumn).toBe(0)
  ui.focusStyle = 'accordion'
  ui.focusColumn = null
  await col(w).trigger('click')
  expect(ui.focusColumn).toBeNull()
  ui.presenter = false
  await col(w).trigger('click')
})

it('sorts through its menu and cannot sort by votes while counts are hidden', async () => {
  const w = mnt()
  await w.get('[data-testid="sort-votes-c1"]').trigger('click')
  expect(board.itemsFor).toHaveBeenLastCalledWith('c1', 'votes')
  expect(w.get('[data-testid="sort-votes-c1"]').attributes('aria-checked')).toBe('true')
  expect(w.get('[data-testid="sort-time-c1"]').attributes('aria-checked')).toBe('false')
  board.countsHidden = true
  const h = mnt()
  expect(h.get('[data-testid="sort-votes-c1"]').attributes('disabled')).toBeDefined()
  await h.get('[data-testid="sort-votes-c1"]').trigger('click')
  await h.vm.$nextTick()
  expect(board.itemsFor).toHaveBeenLastCalledWith('c1', 'time')
})

it('resizes by the size menu, the keyboard and the grip', async () => {
  const w = mnt()
  expect(w.get('.size-pick').attributes('title')).toBe('column.size.wide')
  expect(w.get('.size-pick').attributes('data-testid')).toBe('size-wide-c1')
  await w.get('.size-pick').trigger('click')
  expect(ui.setColumnSize).toHaveBeenCalledWith('r1', 'c1', 'wide')
  await col(w).trigger('keydown', { key: 'ArrowRight' })
  expect(ui.setColumnSize).toHaveBeenCalledTimes(1)
  await col(w).trigger('keydown', { key: 'ArrowRight', altKey: true })
  expect(ui.setColumnSize).toHaveBeenLastCalledWith('r1', 'c1', 'wide')
  await col(w).trigger('keydown', { key: 'ArrowLeft', altKey: true })
  expect(ui.setColumnSize).toHaveBeenLastCalledWith('r1', 'c1', 'narrow')
  await col(w).trigger('keydown', { key: 'a', altKey: true })
  expect(ui.setColumnSize).toHaveBeenCalledTimes(3)
  const grip = w.get('[data-testid="col-grip-c1"]')
  expect(grip.attributes('aria-valuenow')).toBe('0')
  await grip.trigger('keydown', { key: 'Enter' })
  expect(ui.setColumnWidth).not.toHaveBeenCalled()
  vi.spyOn(col(w).element, 'getBoundingClientRect').mockReturnValue({ width: 400 } as DOMRect)
  await grip.trigger('keydown', { key: 'ArrowRight' })
  expect(ui.setColumnWidth).toHaveBeenLastCalledWith('r1', 'c1', 432)
  ui.columnWidths = { c1: 300 }
  const fixed = mnt()
  expect(fixed.get('[data-testid="col-grip-c1"]').attributes('aria-valuenow')).toBe('300')
  expect(col(fixed).attributes('data-size')).toBe('custom')
  expect(col(fixed).attributes('style')).toContain('--w: 300px')
  await fixed.get('[data-testid="col-grip-c1"]').trigger('keydown', { key: 'ArrowLeft' })
  expect(ui.setColumnWidth).toHaveBeenLastCalledWith('r1', 'c1', 268)
})

it('drags the grip, clamps the width, and keeps it on release or cancel', async () => {
  const w = mnt()
  const grip = w.get('[data-testid="col-grip-c1"]')
  const el = grip.element as HTMLElement
  el.setPointerCapture = vi.fn()
  const rectSpy = vi.spyOn(col(w).element, 'getBoundingClientRect').mockReturnValue({ width: 340 } as DOMRect)
  const ev = (type: string, x: number) => {
    const e = new Event(type, { bubbles: true, cancelable: true }) as Event & { clientX: number; pointerId: number }
    e.clientX = x
    e.pointerId = 1
    return e
  }
  el.dispatchEvent(ev('pointerdown', 100))
  el.dispatchEvent(ev('pointermove', 150))
  await w.vm.$nextTick()
  expect(w.get('[data-testid="column-c1"]').attributes('style')).toContain('--w: 390px')
  el.dispatchEvent(ev('pointermove', 5000))
  el.dispatchEvent(ev('pointerup', 5000))
  expect(ui.setColumnWidth).toHaveBeenLastCalledWith('r1', 'c1', 1400)
  el.dispatchEvent(ev('pointermove', 0))
  expect(ui.setColumnWidth).toHaveBeenCalledTimes(1)
  rectSpy.mockReturnValue({ width: 300 } as DOMRect)
  el.dispatchEvent(ev('pointerdown', 100))
  el.dispatchEvent(ev('pointermove', -500))
  el.dispatchEvent(ev('pointercancel', -500))
  expect(ui.setColumnWidth).toHaveBeenLastCalledWith('r1', 'c1', 200)
  el.dispatchEvent(ev('pointerdown', 100))
  el.dispatchEvent(ev('pointerup', 100))
  expect(ui.setColumnWidth).toHaveBeenCalledTimes(2)
})

it('folds clusters, shows the agent lane and the skip link', async () => {
  const group = {
    kind: 'group',
    key: 'g1',
    group: { id: 'g1', columnId: 'c1' },
    notes: [note('n2')],
    title: 'G',
    votes: 0,
  }
  const agent = { kind: 'note', key: 'a1', note: note('a1', { agent: true }) }
  board.itemsFor = vi.fn(() => [{ kind: 'note', key: 'n1', note: note('n1') }, group, agent, { ...group, key: 'g2' }])
  const w = mnt()
  expect(w.findAll('.group')).toHaveLength(2)
  expect(w.find('.group').attributes('data-exp')).toBe('false')
  await w.get('[data-testid="expand-c1"]').trigger('click')
  expect(ui.toggleExpanded).toHaveBeenCalledWith('c1')
  expect(w.get('[data-testid="agents-toggle-c1"]').text()).toContain('"n":1')
  expect(w.findAll('.note')).toHaveLength(2)
  await w.get('[data-testid="agents-toggle-c1"]').trigger('click')
  expect(w.findAll('.note')).toHaveLength(1)
  settings.s.collapseButtons = false
  expect(mnt().find('[data-testid="expand-c1"]').exists()).toBe(false)
  board.itemsFor = vi.fn(() => [{ kind: 'note', key: 'n1', note: note('n1') }])
  expect(mnt().find('[data-testid="expand-c1"]').exists()).toBe(false)
  // expanded: set by the room, flipped in presentation when groups show by default
  settings.s = { collapseButtons: true, presentGroups: true }
  board.itemsFor = vi.fn(() => [group])
  ui.expandedColumns = new Set(['c1'])
  expect(mnt().find('.group').attributes('data-exp')).toBe('true')
  ui.presenter = true
  expect(mnt().find('.group').attributes('data-exp')).toBe('false')
  expect(mnt().find('[data-testid="skip-write-c1"]').exists()).toBe(false)
})

it('opens an open cluster as a panel and the skip link focuses the writing field', async () => {
  const group = {
    kind: 'group',
    key: 'g1',
    group: { id: 'g1', columnId: 'c1' },
    notes: [note('n2')],
    title: 'G',
    votes: 0,
  }
  board.itemsFor = vi.fn(() => [group])
  ui.openGroupIds = { c1: 'g1' }
  const w = mnt()
  expect(w.find('.panel').exists()).toBe(true)
  const field = document.createElement('textarea')
  field.setAttribute('data-testid', 'draft-c1')
  col(w).element.append(field)
  const spy = vi.spyOn(field, 'focus')
  await w.get('[data-testid="skip-write-c1"]').trigger('click')
  expect(spy).toHaveBeenCalled()
  field.remove()
  const handle = document.createElement('button')
  handle.setAttribute('data-testid', 'write-handle-c1')
  col(w).element.append(handle)
  const hs = vi.spyOn(handle, 'focus')
  await w.get('[data-testid="skip-write-c1"]').trigger('click')
  expect(hs).toHaveBeenCalled()
  handle.remove()
  await w.get('[data-testid="skip-write-c1"]').trigger('click')
  layout.cls = 'phone'
  expect(mnt().find('[data-testid="skip-write-c1"]').exists()).toBe(false)
  ui.openGroupIds = { c1: 'other' }
  expect(mnt().find('.panel').exists()).toBe(false)
})
