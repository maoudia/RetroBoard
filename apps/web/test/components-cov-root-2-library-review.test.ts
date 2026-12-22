// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ActionsReviewDialog from '../app/components/ActionsReviewDialog.vue'
import LibraryList from '../app/components/LibraryList.vue'

const reviewState = vi.hoisted(() => vi.fn())
vi.mock('@retroboard/application', async (orig) => ({ ...(await orig<Record<string, unknown>>()), reviewState }))

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const ConfirmDialog = {
  props: ['open', 'message'],
  emits: ['update:open', 'confirm'],
  template:
    '<div class="cd" :data-open="open" :data-msg="message"><button class="ok" @click="$emit(\'confirm\')" /><button class="no" @click="$emit(\'update:open\', false)" /><button class="yes" @click="$emit(\'update:open\', true)" /></div>',
}
const BaseDialog = {
  props: ['open'],
  emits: ['update:open'],
  template:
    '<div class="dlg" :data-open="open"><button class="x" @click="$emit(\'update:open\', false)" /><button class="y" @click="$emit(\'update:open\', true)" /><slot /><slot name="footer" /></div>',
}
const stubs = { Icon, NuxtLink, ConfirmDialog, BaseDialog }

const library = reactive({
  entries: [] as Record<string, unknown>[],
  archived: [] as Record<string, unknown>[],
  ready: true,
  open: vi.fn(),
  archive: vi.fn(),
  forget: vi.fn(),
})
const team = reactive<{ teams: Record<string, unknown>[]; ws: { boards: Record<string, { teamId: string }> } }>({
  teams: [],
  ws: { boards: {} },
})
const board = reactive<Record<string, unknown>>({})
const ui = reactive<Record<string, unknown>>({})
const commands = { nextPhase: vi.fn(), setActionStatus: vi.fn() }
vi.stubGlobal('useT', () => ({ t: (k: string) => k, locale: vue.ref('en') }))
vi.stubGlobal('useLibraryStore', () => library)
vi.stubGlobal('useTeamStore', () => team)
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useUiStore', () => ui)

const entry = (id: string, extra: Record<string, unknown> = {}) => ({
  boardId: id,
  title: `T${id}`,
  themeId: 'nope',
  fragment: '#f',
  role: 'participant',
  lastActivityAt: Date.now(),
  ...extra,
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  team.teams = [{ id: 't1', emoji: 'E', name: 'Team' }]
  team.ws.boards = {}
  library.ready = true
  library.entries = [
    entry('a', { teamId: 't1', role: 'facilitator', hasPasscode: true, solo: true, phase: 'finished' }),
    entry('b', { kind: 'poker', phase: 'paused' }),
    entry('c'),
  ]
  library.archived = [entry('z', { archived: true })]
})

it('LibraryList lists rows with chips and filters by kind and view', async () => {
  const w = mount(LibraryList, { global: { stubs } })
  expect(w.find('[data-testid="library-team-a"]').text()).toContain('Team')
  expect(w.find('[data-testid="library-phase-a"]').attributes('data-phase')).toBe('finished')
  expect(w.find('[data-testid="library-phase-b"]').text()).toBe('library.phase.paused')
  expect(w.find('[data-testid="library-kind-b"]').exists()).toBe(true)
  expect(w.find('[data-testid="library-team-b"]').exists()).toBe(false)
  await w.find('[data-testid="library-kind-poker"]').trigger('click')
  expect(w.findAll('li.row')).toHaveLength(1)
  await w.find('[data-testid="library-kind-retro"]').trigger('click')
  expect(w.findAll('li.row')).toHaveLength(2)
  await w.find('[data-testid="library-kind-all"]').trigger('click')
  await w.find('[data-testid="library-archived"]').trigger('click')
  expect(w.find('[data-testid="library-row-z"]').exists()).toBe(true)
  await w.find('[data-testid="library-archive-z"]').trigger('click')
  expect(library.archive).toHaveBeenCalledWith('z', false)
  await w.find('[data-testid="library-active"]').trigger('click')
  await w.find('[data-testid="library-archive-c"]').trigger('click')
  expect(library.archive).toHaveBeenLastCalledWith('c', true)
})

it('LibraryList finds the team through the workspace and opens boards', async () => {
  library.entries = [entry('w'), entry('p', { kind: 'poker' })]
  team.ws.boards = { w: { teamId: 't1' } }
  const w = mount(LibraryList, { global: { stubs } })
  expect(w.find('[data-testid="library-team-w"]').exists()).toBe(true)
  await w.findAll('a')[0]!.trigger('click')
  expect(library.open).toHaveBeenCalledWith('w')
  await w.find('a.btn-primary').trigger('click')
  expect(library.open).toHaveBeenCalledTimes(2)
  expect(w.findAllComponents(NuxtLink)[2]!.props('to')).toEqual({ path: '/poker/room', hash: '#f' })
})

it('LibraryList forgets after confirmation and ignores a stray confirm', async () => {
  const w = mount(LibraryList, { global: { stubs } })
  await w.find('.yes').trigger('click')
  await w.find('.ok').trigger('click')
  expect(library.forget).not.toHaveBeenCalled()
  expect(w.find('.cd').attributes('data-msg')).toBe('library.forget.message')
  await w.find('[data-testid="library-forget-c"]').trigger('click')
  expect(w.find('.cd').attributes('data-open')).toBe('true')
  await w.find('.ok').trigger('click')
  expect(library.forget).toHaveBeenCalledWith('c', { deleteLocalCopy: true })
  await w.find('.no').trigger('click')
  expect(w.find('.cd').attributes('data-open')).toBe('false')
  await w.find('[data-testid="library-forget-c"]').trigger('click')
  await w.find('.cd').findAll('button')[1]!.trigger('click')
  expect(w.find('.cd').attributes('data-open')).toBe('false')
})

it('LibraryList shows loading and empty states', async () => {
  library.ready = false
  const w = mount(LibraryList, { global: { stubs } })
  expect(w.find('[data-testid="library-loading"]').exists()).toBe(true)
  library.ready = true
  library.entries = []
  await nextTick()
  expect(w.find('[data-testid="library-empty"]').text()).toBe('library.empty')
  await w.find('[data-testid="library-archived"]').trigger('click')
  library.archived = []
  await nextTick()
  expect(w.find('[data-testid="library-empty"]').text()).toBe('library.empty.archived')
})

const act = (id: string, status: string, carriedFrom: string | null = 'x', owner = 'Ann') => ({
  id,
  text: id,
  status,
  carriedFrom,
  owner,
})

function setBoard(extra: Record<string, unknown> = {}) {
  Object.assign(board, {
    roomId: 'r1',
    ready: true,
    settings: { initialized: true },
    actions: [act('a1', 'open'), act('a2', 'done', 'x', ''), act('a3', 'open', null)],
    snapshot: { agenda: null },
    access: { canSteer: true },
    commands,
    ...extra,
  })
}
const running = { current: 0, phases: [{ kind: 'review' }] }

it('ActionsReviewDialog lists carried actions with quick status and dismisses once', async () => {
  setBoard()
  Object.assign(ui, { dialog: null, reviewDone: false })
  reviewState.mockReturnValue('pending')
  const w = mount(ActionsReviewDialog, { global: { stubs } })
  expect(w.find('.dlg').attributes('data-open')).toBe('true')
  expect(w.findAll('[data-testid="review-list"] li')).toHaveLength(2)
  expect(w.find('[data-testid="review-open"]').text()).toBe('review.open')
  await w.find('[data-testid="review-a1"] [data-testid="review-doing"]').trigger('click')
  expect(commands.setActionStatus).toHaveBeenCalledWith('a1', 'doing')
  expect(w.find('[data-testid="review-start"]').exists()).toBe(false)
  await w.find('[data-testid="review-close"]').trigger('click')
  expect(ui.reviewDone).toBe(true)
  expect(sessionStorage.getItem('retroboard:review:r1')).toBe('1')
  expect(w.find('.dlg').attributes('data-open')).toBe('false')
})

it('ActionsReviewDialog closes through the dialog model and stays closed for a dismissed board', async () => {
  setBoard()
  Object.assign(ui, { dialog: null, reviewDone: false })
  const w = mount(ActionsReviewDialog, { global: { stubs } })
  await w.find('.y').trigger('click')
  expect(sessionStorage.getItem('retroboard:review:r1')).toBeNull()
  await w.find('.x').trigger('click')
  expect(sessionStorage.getItem('retroboard:review:r1')).toBe('1')
  const again = mount(ActionsReviewDialog, { global: { stubs } })
  expect(again.find('.dlg').attributes('data-open')).toBe('false')
  expect(ui.reviewDone).toBe(true)
})

it('ActionsReviewDialog waits for other dialogs, set-up and carried actions', async () => {
  setBoard()
  Object.assign(ui, { dialog: 'profile', reviewDone: false })
  const w = mount(ActionsReviewDialog, { global: { stubs } })
  expect(w.find('.dlg').attributes('data-open')).toBe('false')
  ui.dialog = null
  board.settings = null
  await nextTick()
  expect(w.find('.dlg').attributes('data-open')).toBe('false')
  board.settings = { initialized: true }
  board.actions = [act('a3', 'open', null)]
  await nextTick()
  expect(w.find('.dlg').attributes('data-open')).toBe('false')
})

it('ActionsReviewDialog shows one line when all done, frozen while open, with a start button in the review phase', async () => {
  setBoard({ snapshot: { agenda: running } })
  Object.assign(ui, { dialog: null, reviewDone: false })
  reviewState.mockReturnValue('allDone')
  const w = mount(ActionsReviewDialog, { global: { stubs } })
  expect(w.find('[data-testid="review-all-done"]').exists()).toBe(true)
  expect(w.find('[data-testid="review-list"]').exists()).toBe(false)
  expect(w.find('[data-testid="review-open"]').exists()).toBe(false)
  reviewState.mockReturnValue('pending')
  board.snapshot = { agenda: running }
  await nextTick()
  expect(w.find('[data-testid="review-all-done"]').exists()).toBe(true)
  await w.find('[data-testid="review-start"]').trigger('click')
  expect(commands.nextPhase).toHaveBeenCalled()
  expect(w.find('.dlg').attributes('data-open')).toBe('false')
  expect(w.find('[data-testid="review-all-done"]').exists()).toBe(false)
})

it('ActionsReviewDialog: no start without steering or outside a review phase; no snapshot is not all done', async () => {
  setBoard({ snapshot: { agenda: running }, access: { canSteer: false } })
  Object.assign(ui, { dialog: null, reviewDone: false })
  reviewState.mockReturnValue('allDone')
  const w = mount(ActionsReviewDialog, { global: { stubs } })
  expect(w.find('[data-testid="review-start"]').exists()).toBe(false)
  const other = { current: 0, phases: [{ kind: 'write' }] }
  board.access = { canSteer: true }
  board.snapshot = { agenda: other }
  await nextTick()
  expect(w.find('[data-testid="review-start"]').exists()).toBe(false)
  setBoard({ snapshot: null, roomId: 'r2' })
  const bare = mount(ActionsReviewDialog, { global: { stubs } })
  expect(bare.find('[data-testid="review-all-done"]').exists()).toBe(false)
})

it('ActionsReviewDialog survives a failing session storage', async () => {
  setBoard({ roomId: 'r9' })
  Object.assign(ui, { dialog: null, reviewDone: false })
  const denied = () => {
    throw new Error('denied')
  }
  const original = sessionStorage
  vi.stubGlobal('sessionStorage', { getItem: denied, setItem: denied })
  const w = mount(ActionsReviewDialog, { global: { stubs } })
  expect(w.find('.dlg').attributes('data-open')).toBe('true')
  await w.find('[data-testid="review-close"]').trigger('click')
  expect(w.find('.dlg').attributes('data-open')).toBe('false')
  vi.stubGlobal('sessionStorage', original)
})
