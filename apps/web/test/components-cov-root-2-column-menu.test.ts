// @vitest-environment happy-dom
import { enableAutoUnmount, mount, type VueWrapper } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ColumnMenu from '../app/components/ColumnMenu.vue'

const groupByAuthorPlan = vi.hoisted(() => vi.fn())
const groupSimilarPlan = vi.hoisted(() => vi.fn())
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  groupByAuthorPlan,
  groupSimilarPlan,
}))
vi.mock('../app/utils/labels', () => ({ errorLabel: (e: string) => `err:${e}` }))

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="close" /></div>',
  setup: () => ({ close: closeFn }),
}
const closeFn = vi.fn()
const ConfirmDialog = {
  props: ['open', 'title', 'message'],
  emits: ['update:open', 'confirm'],
  template: '<div class="cd" :data-open="open" :data-title="title" :data-msg="message" />',
}
const stubs = { Icon, Dropdown, ConfirmDialog }

const commands = {
  groupNotes: vi.fn(),
  recolorNote: vi.fn(),
  ungroupNote: vi.fn(),
  hideColumn: vi.fn(),
  moveColumn: vi.fn(),
  setTurn: vi.fn(),
  resetColumn: vi.fn(),
  deleteColumn: vi.fn(),
}
const board = reactive<Record<string, unknown>>({})
const ui = reactive<Record<string, unknown>>({})
const estimation = reactive<Record<string, unknown>>({})
const push = vi.fn()
vi.stubGlobal('useT', () => ({ t: (k: string, p?: Record<string, unknown>) => (p ? `${k}:${JSON.stringify(p)}` : k) }))
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useUiStore', () => ui)
vi.stubGlobal('useEstimationStore', () => estimation)
vi.stubGlobal('useToasts', () => ({ push }))

const column = { id: 'c1', title: 'Col' }
const props = { column, index: 1, count: 3, noteCount: 2 } as never
const mnt = (p: Record<string, unknown> = {}) =>
  mount(ColumnMenu, { props: { ...(props as object), ...p }, global: { stubs } })
const confirms = (w: VueWrapper) => w.findAllComponents(ConfirmDialog)

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  commands.hideColumn.mockReturnValue({ ok: true })
  Object.assign(board, {
    access: { canSteer: true },
    snapshot: {
      turn: null,
      notes: [
        { id: 'n1', columnId: 'c1', color: 0 },
        { id: 'n2', columnId: 'c1', color: 2 },
        { id: 'n3', columnId: 'c2', color: 0 },
      ],
    },
    columns: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3', hidden: true }],
    noteById: (id: string) => (id === 'g1' ? { groupId: 'x' } : id === 'p1' ? {} : undefined),
    commands,
  })
  Object.assign(ui, { autoGrouped: {}, editColumn: vi.fn(), open: vi.fn() })
  Object.assign(estimation, { column: null })
  groupByAuthorPlan.mockReturnValue([{ author: 'Ann', noteIds: ['n1', 'n2'] }])
  groupSimilarPlan.mockReturnValue([{ label: 'L', noteIds: ['n1'] }])
})

it('ColumnMenu renames, moves, estimates and picks a colour', async () => {
  const w = mnt()
  await w.find('[data-testid="col-rename"]').trigger('click')
  expect(ui.editColumn).toHaveBeenCalledWith('c1')
  const items = w.findAll('.dd-item')
  expect(items[1]!.attributes('disabled')).toBeUndefined()
  await items[1]!.trigger('click')
  expect(commands.moveColumn).toHaveBeenCalledWith('c1', 0)
  await items[2]!.trigger('click')
  expect(commands.moveColumn).toHaveBeenCalledWith('c1', 2)
  await w.find('[data-testid="col-estimate"]').trigger('click')
  expect(estimation.column).toBe('c1')
  expect(ui.open).toHaveBeenCalledWith('estimate')
  await w.find('[data-testid="col-colour-c1-2"]').trigger('click')
  expect(commands.recolorNote).toHaveBeenCalledTimes(1)
  expect(commands.recolorNote).toHaveBeenCalledWith('n1', 2)
  expect(push).toHaveBeenCalledWith('column.colourAll.done:{"n":1}', 'ok')
})

it('ColumnMenu colours with no snapshot and disables edges', async () => {
  board.snapshot = null
  const w = mnt({ index: 0, count: 1, noteCount: 0 })
  const items = w.findAll('.dd-item')
  expect(items[1]!.attributes('disabled')).toBeDefined()
  expect(items[2]!.attributes('disabled')).toBeDefined()
  expect(w.find('[data-testid="col-estimate"]').exists()).toBe(false)
  await w.find('[data-testid="col-colour-c1-0"]').trigger('click')
  expect(push).toHaveBeenCalledWith('column.colourAll.done:{"n":0}', 'ok')
  expect(w.find('[data-testid="col-reset-c1"]').attributes('disabled')).toBeDefined()
  expect(w.find('[data-testid="col-delete"]').attributes('disabled')).toBeDefined()
  expect(confirms(w)[2]!.attributes('data-msg')).toContain('column.delete.msgEmpty')
})

it('ColumnMenu toggles the turn', async () => {
  const w = mnt()
  await w.find('[data-testid="col-turn-c1"]').trigger('click')
  expect(commands.setTurn).toHaveBeenLastCalledWith('c1')
  expect(w.find('[data-testid="col-turn-c1"]').text()).toBe('turn.open')
  ;(board.snapshot as { turn: string }).turn = 'c1'
  await nextTick()
  expect(w.find('[data-testid="col-turn-c1"]').text()).toBe('turn.stop')
  await w.find('[data-testid="col-turn-c1"]').trigger('click')
  expect(commands.setTurn).toHaveBeenLastCalledWith(null)
  board.snapshot = null
  await nextTick()
  expect(w.find('[data-testid="col-turn-c1"]').text()).toBe('turn.open')
})

it('ColumnMenu reports a refused hide, but not silence or offline', async () => {
  const w = mnt()
  const hide = w.find('[data-testid="col-hide-c1"]')
  expect(hide.attributes('title')).toBeUndefined()
  commands.hideColumn.mockReturnValue({ ok: false, error: 'last-column' })
  await hide.trigger('click')
  expect(push).toHaveBeenCalledWith('err:last-column', 'warn')
  push.mockClear()
  commands.hideColumn.mockReturnValue({ ok: false, error: 'offline' })
  await hide.trigger('click')
  commands.hideColumn.mockReturnValue({ ok: false })
  await hide.trigger('click')
  commands.hideColumn.mockReturnValue({ ok: true })
  await hide.trigger('click')
  expect(push).not.toHaveBeenCalled()
  board.columns = [{ id: 'c1' }]
  await nextTick()
  expect(hide.attributes('disabled')).toBeDefined()
  expect(hide.attributes('title')).toBe('column.hide.last')
})

it('ColumnMenu groups by author after confirmation and can undo it', async () => {
  const w = mnt()
  await w.find('[data-testid="col-group-author-c1"]').trigger('click')
  expect(confirms(w)[0]!.attributes('data-open')).toBe('true')
  expect(confirms(w)[0]!.attributes('data-msg')).toContain('Ann (2)')
  expect(confirms(w)[0]!.attributes('data-title')).toBe('column.groupAuthor.title')
  confirms(w)[0]!.vm.$emit('confirm')
  expect(commands.groupNotes).toHaveBeenCalledTimes(1)
  expect(commands.groupNotes).toHaveBeenCalledWith('n2', 'n1')
  expect(ui.autoGrouped).toEqual({ c1: ['n1', 'n2'] })
  expect(w.find('[data-testid="col-group-undo-c1"]').exists()).toBe(false)
})

it('ColumnMenu groups similar ideas, and says so when nothing is found', async () => {
  const w = mnt()
  await w.find('[data-testid="col-group-similar-c1"]').trigger('click')
  expect(confirms(w)[0]!.attributes('data-title')).toBe('column.groupSimilar.title')
  groupSimilarPlan.mockReturnValue([])
  groupByAuthorPlan.mockReturnValue([])
  await w.find('[data-testid="col-group-similar-c1"]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('column.groupSimilar.none', 'info')
  await w.find('[data-testid="col-group-author-c1"]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('column.groupAuthor.none', 'info')
  board.snapshot = null
  push.mockClear()
  await w.find('[data-testid="col-group-author-c1"]').trigger('click')
  expect(push).toHaveBeenCalledWith('column.groupAuthor.none', 'info')
})

it('ColumnMenu undoes an automatic grouping for grouped ideas only', async () => {
  ui.autoGrouped = { c1: ['g1', 'p1', 'gone'] }
  const w = mnt()
  await w.find('[data-testid="col-group-undo-c1"]').trigger('click')
  expect(commands.ungroupNote).toHaveBeenCalledTimes(1)
  expect(commands.ungroupNote).toHaveBeenCalledWith('g1')
  expect(ui.autoGrouped).toEqual({ c1: [] })
})

it('ColumnMenu resets and deletes after confirmation', async () => {
  const w = mnt()
  await w.find('[data-testid="col-reset-c1"]').trigger('click')
  expect(confirms(w)[1]!.attributes('data-open')).toBe('true')
  confirms(w)[1]!.vm.$emit('confirm')
  expect(commands.resetColumn).toHaveBeenCalledWith('c1')
  await w.find('[data-testid="col-delete"]').trigger('click')
  expect(confirms(w)[2]!.attributes('data-open')).toBe('true')
  expect(confirms(w)[2]!.attributes('data-msg')).toContain('column.delete.msgNotes')
  confirms(w)[2]!.vm.$emit('confirm')
  expect(commands.deleteColumn).toHaveBeenCalledWith('c1')
})

it('ColumnMenu hides facilitator items from participants', () => {
  board.access = { canSteer: false }
  const w = mnt()
  expect(w.find('[data-testid="col-estimate"]').exists()).toBe(false)
  expect(w.find('[data-testid="col-turn-c1"]').exists()).toBe(false)
  expect(w.find('[data-testid="col-reset-c1"]').exists()).toBe(false)
  expect(w.find('[data-testid="col-delete"]').exists()).toBe(true)
})

it('ColumnMenu closes its confirmations through the dialog model', async () => {
  const w = mnt()
  await w.find('[data-testid="col-group-author-c1"]').trigger('click')
  await w.find('[data-testid="col-reset-c1"]').trigger('click')
  await w.find('[data-testid="col-delete"]').trigger('click')
  for (const c of confirms(w)) expect(c.attributes('data-open')).toBe('true')
  for (const c of confirms(w)) c.vm.$emit('update:open', false)
  await nextTick()
  for (const c of confirms(w)) expect(c.attributes('data-open')).toBe('false')
})
