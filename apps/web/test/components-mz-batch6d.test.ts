// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MyData from '../app/components/MyData.vue'
import NoteZoom from '../app/components/NoteZoom.vue'
import ParticipantsMenu from '../app/components/ParticipantsMenu.vue'
import PhaseStepper from '../app/components/PhaseStepper.vue'
import RankingDialog from '../app/components/RankingDialog.vue'

const unsealText = vi.hoisted(() => vi.fn())
const parseSealed = vi.hoisted(() => vi.fn())
const openSealedFile = vi.hoisted(() => vi.fn())
const parseSettingsFile = vi.hoisted(() => vi.fn())
const trendsFor = vi.hoisted(() => vi.fn())
const app = vi.hoisted(() => ({
  buildRanking: vi.fn(),
  podium: vi.fn(),
  voteStats: vi.fn(),
  buildInsights: vi.fn(),
}))
const dom = vi.hoisted(() => ({ talkClock: vi.fn(), talkShares: vi.fn() }))
vi.mock('../app/utils/sealed-file', () => ({ unsealText, parseSealed, openSealedFile }))
vi.mock('../app/utils/settings-file', () => ({ buildSettingsFile: vi.fn(() => '{}'), parseSettingsFile }))
vi.mock('../app/stores/settings', () => ({ DEFAULTS: { a: 1 } }))
vi.mock('../app/utils/trends', () => ({ trendsFor }))
vi.mock('@retroboard/application', async (orig) => ({ ...(await orig<object>()), ...app }))
vi.mock('@retroboard/domain', async (orig) => ({ ...(await orig<object>()), ...dom }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><button class="x" @click="$emit(\'update:open\', false)" /><slot /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template:
    '<div v-if="open" class="confirm"><button class="ok" @click="$emit(\'confirm\')" /><button class="no" @click="$emit(\'update:open\', false)" /></div>',
}
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => $emit(\'t\')" :open="true" /><slot :close="() => {}" /></div>',
}
const ExportAction = {
  props: ['build'],
  setup(p: { build: () => unknown }) {
    ;(globalThis as { __built?: unknown }).__built = p.build()
    return () => null
  },
}
const ChartBars = { props: ['rows'], template: '<div class="bars" :data-n="rows.length" />' }
const ChartGauge = { props: ['share'], template: '<div class="gauge" />' }
const AvatarBadge = { template: '<span class="av"><slot /></span>' }
const ConnDot = { props: ['state'], template: '<i class="dot" />' }
const RenameDialog = {
  props: ['open', 'name'],
  emits: ['update:open', 'save'],
  template:
    '<div v-if="open" class="rn"><button class="save" @click="$emit(\'save\', \'N\')" /><button class="close" @click="$emit(\'update:open\', false)" /></div>',
}
const RemoveDialog = {
  props: ['peer'],
  emits: ['close'],
  template: '<div v-if="peer" class="rm"><button class="rmx" @click="$emit(\'close\')" /></div>',
}
const stubs = {
  Icon,
  BaseDialog,
  ConfirmDialog,
  Dropdown,
  ExportAction,
  ChartBars,
  ChartGauge,
  AvatarBadge,
  ConnDot,
  RenameDialog,
  RemoveDialog,
  LazyTeamShare: true,
  LazyLibraryList: true,
  SyncFile: true,
}

const push = vi.fn()
const save = vi.fn()
const patch = vi.fn()
const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const settings = reactive<Record<string, unknown>>({})
const estimation = reactive<Record<string, unknown>>({})
const vault = reactive<Record<string, unknown>>({})
const live = { status: vi.fn() }
const identity = reactive<Record<string, unknown>>({})
const team = reactive<Record<string, unknown>>({})
const flags = globalThis as { __client?: boolean }

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  flags.__client = true
  Object.assign(ui, {
    zoomNoteId: null,
    spotlightNoteId: null,
    zoomGroupId: null,
    dialog: null,
    close: vi.fn(),
  })
  Object.assign(board, {
    snapshot: null,
    columns: [{ id: 'c1', title: 'Col' }],
    itemsFor: vi.fn(() => []),
    skew: 0,
    roomId: 'room',
    roomCode: null,
    peers: [],
    links: null,
    status: 'open',
    access: { canSteer: true, canManageRoles: true },
    settings: {},
    commands: {
      addAction: vi.fn(() => ({ ok: true })),
      takeFloor: vi.fn(() => ({ ok: true })),
      giveFloor: vi.fn(() => ({ ok: true })),
    },
    sendRename: vi.fn(() => true),
    sendRole: vi.fn(() => true),
  })
  Object.assign(settings, { s: { stepperTime: 'remaining' }, patch })
  Object.assign(estimation, { progress: null })
  Object.assign(vault, { step: 'idle', choice: null, status: 'synced' })
  Object.assign(identity, { name: '' })
  Object.assign(team, { ws: {} })
  live.status.mockReturnValue({ status: 'online' })
  trendsFor.mockReturnValue(null)
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k) }),
    useToasts: () => ({ push }),
    useUiStore: () => ui,
    useBoardStore: () => board,
    useRoomBoard: () => board,
    useSettingsStore: () => settings,
    useEstimationStore: () => estimation,
    useVaultStore: () => vault,
    useLiveStore: () => live,
    useIdentityStore: () => identity,
    useTeamStore: () => team,
    useExportAction: () => ({ save }),
    useGravatar: () => ({ src: ref('pic') }),
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

// ---------- NoteZoom ----------
type N = { id: string; text: string; columnId: string; groupId?: string; color?: string }
const note = (id: string, text = 'x', extra: Partial<N> = {}): N => ({
  id,
  text,
  columnId: 'c1',
  color: 'yellow',
  ...extra,
})
const key = (k: string, extra: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...extra })
  document.dispatchEvent(e)
  return e
}
const mountZoom = (mode: 'zoom' | 'presenter') =>
  mount(NoteZoom, { props: { mode }, attachTo: document.body, global: { stubs } })

it('NoteZoom presenter walks, sizes text and closes', async () => {
  board.snapshot = { notes: [note('a', 'x'.repeat(100)), note('b', 'x'.repeat(200)), note('c', 'x'.repeat(400))] }
  ui.spotlightNoteId = 'b'
  const w = mountZoom('presenter')
  expect(w.get('[data-testid=spotlight-text]').attributes('data-size')).toBe('m')
  key('PageDown')
  expect(ui.spotlightNoteId).toBe('b')
  key('Tab')
  key('ArrowRight')
  expect(ui.spotlightNoteId).toBe('c')
  await nextTick()
  expect(w.get('[data-testid=spotlight-text]').attributes('data-size')).toBe('s')
  expect(w.find('[data-testid=zoom-live]').exists()).toBe(false)
  key('ArrowRight')
  expect(ui.spotlightNoteId).toBe('c')
  key('ArrowUp')
  expect(ui.spotlightNoteId).toBe('b')
  await nextTick()
  await w.get('[data-testid=spotlight-next]').trigger('click')
  await w.get('[data-testid=spotlight-prev]').trigger('click')
  expect(ui.spotlightNoteId).toBe('b')
  expect(w.get('[data-testid=spotlight-text]').attributes('data-size')).toBe('m')
  ui.dialog = 'x'
  key('Escape')
  expect(ui.spotlightNoteId).toBe('b')
  ui.dialog = null
  key('Escape')
  expect(ui.spotlightNoteId).toBeNull()
  key('Escape')
  await nextTick()
  expect(w.find('.spot').exists()).toBe(false)
  ui.spotlightNoteId = 'a'
  await nextTick()
  expect(w.get('[data-testid=spotlight-text]').attributes('data-size')).toBe('l')
  await w.get('.scrim').trigger('click')
  expect(ui.spotlightNoteId).toBeNull()
  ui.spotlightNoteId = 'ghost'
  await nextTick()
  expect(w.find('.spot').exists()).toBe(false)
})

it('NoteZoom presenter closes without notice when the idea disappears or the snapshot is empty', async () => {
  board.snapshot = { notes: [note('a', 'short')] }
  ui.spotlightNoteId = 'a'
  mountZoom('presenter')
  board.snapshot = { notes: [] }
  await nextTick()
  expect(ui.spotlightNoteId).toBeNull()
  expect(push).not.toHaveBeenCalled()
  board.snapshot = null
  ui.spotlightNoteId = 'q'
  await nextTick()
})

it('NoteZoom zoom: cluster heading, announce, focus, trap and focus return', async () => {
  board.snapshot = {
    notes: [
      note('a', 'A', { groupId: 'g' }),
      note('b', 'B', { groupId: 'g' }),
      note('d', 'D', { groupId: 'g' }),
      note('c', 'C'),
    ],
  }
  ;(board.itemsFor as ReturnType<typeof vi.fn>).mockReturnValue([
    { kind: 'note' },
    { kind: 'group', group: { id: 'other' }, title: 'No' },
    { kind: 'group', group: { id: 'g' }, title: 'Cluster' },
  ])
  const opener = document.createElement('button')
  document.body.append(opener)
  opener.focus()
  ui.zoomGroupId = 'g'
  const w = mountZoom('zoom')
  ui.zoomNoteId = 'b'
  await flushPromises()
  expect(w.get('.chip-col').text()).toBe('Cluster')
  expect(w.get('[data-testid=zoom-live]').text()).toContain('zoom.announce')
  expect(w.get('[data-testid=zoom-live]').text()).toContain('"n":3')
  const card = w.get('.card').element as HTMLElement
  expect(document.activeElement).toBe(card)
  // shift+tab on the card goes to the last button
  const e = key('Tab', { shiftKey: true })
  expect(e.defaultPrevented).toBe(true)
  const btns = [...card.querySelectorAll<HTMLElement>('button:not(:disabled)')]
  expect(document.activeElement).toBe(btns[btns.length - 1])
  // tab on the last goes to the first
  key('Tab')
  expect(document.activeElement).toBe(btns[0])
  // shift+tab on the first goes to the last
  key('Tab', { shiftKey: true })
  expect(document.activeElement).toBe(btns[btns.length - 1])
  // focus outside the card is pulled back
  opener.focus()
  key('Tab')
  expect(document.activeElement).toBe(btns[0])
  // inside, in the middle: left alone
  btns[1]!.focus()
  expect(key('Tab').defaultPrevented).toBe(false)
  key('PageDown')
  expect(ui.zoomNoteId).toBe('d')
  key('PageUp')
  expect(ui.zoomNoteId).toBe('b')
  // an empty trap
  card.querySelectorAll('button').forEach((b) => b.remove())
  expect(key('Tab').defaultPrevented).toBe(true)
  key('Escape')
  await flushPromises()
  expect(document.activeElement).toBe(opener)
  ui.zoomGroupId = null
  ui.zoomNoteId = 'c'
  await flushPromises()
  expect(w.get('.chip-col').text()).toBe('Col')
  w.unmount()
  expect(ui.zoomGroupId).toBeNull()
})

it('NoteZoom zoom: heading falls back to the column, dialog closes it, gone notes move on', async () => {
  board.snapshot = { notes: [note('a', 'x', { groupId: 'g' }), note('b', 'x', { groupId: 'g' }), note('c')] }
  ui.zoomGroupId = 'g'
  ui.zoomNoteId = 'b'
  const w = mountZoom('zoom')
  await flushPromises()
  expect(w.get('.chip-col').text()).toBe('Col')
  ui.zoomGroupId = null
  ui.zoomNoteId = 'c'
  await nextTick()
  ui.zoomNoteId = 'b'
  await nextTick()
  // the middle idea goes: a neighbour is shown
  board.snapshot = { notes: [note('a'), note('c')] }
  await nextTick()
  expect(ui.zoomNoteId).toBe('c')
  // everything goes: closes with a notice
  board.snapshot = { notes: [] }
  await nextTick()
  expect(ui.zoomNoteId).toBeNull()
  expect(push).toHaveBeenCalledWith('zoom.gone', 'info', 3000)
  // heading without column
  board.columns = []
  board.snapshot = { notes: [note('a')] }
  ui.zoomNoteId = 'a'
  await flushPromises()
  expect(w.find('.chip-col').exists()).toBe(false)
  ui.dialog = 'profile'
  await nextTick()
  expect(ui.zoomNoteId).toBeNull()
  ui.dialog = null
  await flushPromises()
  // closing with no element to return to
  ui.zoomNoteId = 'a'
  await flushPromises()
  ui.zoomNoteId = null
  await flushPromises()
  ui.dialog = 'x'
  await nextTick()
})

it('NoteZoom zoom keeps the previous neighbour when the last idea goes, and ignores a missing return target', async () => {
  board.snapshot = { notes: [note('a'), note('b')] }
  const opener = document.createElement('button')
  document.body.append(opener)
  opener.focus()
  ui.zoomNoteId = 'a'
  mountZoom('zoom')
  await flushPromises()
  ui.zoomNoteId = 'b'
  await flushPromises()
  board.snapshot = { notes: [note('a')] }
  await nextTick()
  expect(ui.zoomNoteId).toBe('a')
  opener.remove()
  ui.zoomNoteId = null
  await flushPromises()
})

// ---------- RankingDialog ----------
type R = {
  id: string
  title: string
  columnId: string
  kind: string
  size?: number
  votes: number
  rank: number
  ups?: number
  downs?: number
}
const item = (id: string, rank: number, extra: Partial<R> = {}): R => ({
  id,
  title: `T${id}`,
  columnId: 'c1',
  kind: 'note',
  votes: 3,
  rank,
  ...extra,
})
const setRanking = (items: R[], top: R[] = items) => {
  board.snapshot = { peers: [1, 2] }
  app.buildRanking.mockReturnValue(items)
  app.podium.mockReturnValue(top)
}
const mountRank = () => mount(RankingDialog, { global: { stubs } })

it('RankingDialog hidden and empty states', async () => {
  ui.dialog = 'ranking'
  const w = mountRank()
  expect(w.text()).toContain('ranking.hidden')
  setRanking([], [])
  app.voteStats.mockReturnValue(null)
  app.buildInsights.mockReturnValue(null)
  await w.setProps({})
  const w2 = mountRank()
  expect(w2.find('[data-testid=ranking-empty]').exists()).toBe(true)
  expect(w2.find('[data-testid=vote-charts]').exists()).toBe(false)
  expect(w2.find('[data-testid=insights]').exists()).toBe(false)
  await w2.get('.x').trigger('click')
  expect(ui.close).toHaveBeenCalled()
  ui.dialog = 'other'
  await nextTick()
  ;(ui.close as ReturnType<typeof vi.fn>).mockClear()
  ui.dialog = 'ranking'
  await nextTick()
})

it('RankingDialog closing does nothing when another dialog is open', async () => {
  ui.dialog = 'ranking'
  setRanking([], [])
  app.voteStats.mockReturnValue(null)
  app.buildInsights.mockReturnValue(null)
  const w = mountRank()
  const btn = w.get('.x')
  ui.dialog = 'else'
  await btn.trigger('click')
  expect(ui.close).not.toHaveBeenCalled()
})

it('RankingDialog podium, charts, insights, trends and actions', async () => {
  ui.dialog = 'ranking'
  const items = [
    item('a', 1, { ups: 3, downs: 1 }),
    item('e', 3, { ups: 1 }),
    item('b', 2, { kind: 'cluster', size: 3 }),
    item('c', 2, { votes: 3 }),
    item('d', 3),
  ]
  setRanking(items)
  app.voteStats.mockReturnValue({
    totalVotes: 9,
    usedShare: 0.5,
    votesAvailable: 18,
    spread: 'even',
    top: [
      { id: 'a', title: 'Ta', votes: 3, ratio: 1, rank: 1, tied: true },
      { id: 'b', title: 'Tb', votes: 2, ratio: 0.5, rank: 2, tied: false },
    ],
    perColumn: [{ columnId: 'c1', share: 0.4 }],
  })
  app.buildInsights.mockReturnValue({
    list: [
      { id: 'one', n: { k: 1 }, columnId: 'c1' },
      { id: 'two', n: {} },
      { id: 'three', n: {}, columnId: 'zz' },
    ],
    notesPerColumn: [{ columnId: 'c1', notes: 4, share: 1 }],
    keywords: [
      { word: 'ship', count: 4 },
      { word: 'bug', count: 2 },
    ],
  })
  trendsFor.mockReturnValue({ lines: [{ key: 'trends.up', params: { n: 1 } }] })
  const w = mountRank()
  expect(w.findAll('.step')).toHaveLength(3)
  expect(w.get('[data-testid=podium-score-a]').text()).toContain('ranking.score')
  expect(w.get('[data-testid=podium-score-b]').text()).toContain('ranking.votes')
  expect(w.get('[data-testid=vote-participation]').text()).toContain('ranking.charts.used')
  expect(w.get('[data-testid=vote-spread]').exists()).toBe(true)
  expect(w.find('.gauge').exists()).toBe(true)
  expect(w.get('[data-testid=insight-one]').text()).toContain('"column":"Col"')
  expect(w.get('[data-testid=insight-two]').text()).toContain('"column":""')
  expect(w.find('[data-testid=chart-energy]').exists()).toBe(true)
  expect(w.find('[data-testid=chart-words]').exists()).toBe(true)
  expect(w.get('[data-testid=trend-up]').exists()).toBe(true)
  expect(w.get('[data-testid=rank-b]').text()).toContain('ranking.cluster')
  expect(w.get('[data-testid=rank-score-a]').attributes('title')).toContain('ranking.score')
  expect(w.get('[data-testid=rank-score-b]').attributes('title')).toBeUndefined()
  // actions
  await w.get('[data-testid=to-action-a]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('ranking.actionCreated', 'ok')
  expect(w.get('[data-testid=to-action-a]').attributes('disabled')).toBeDefined()
  const add = (board.commands as { addAction: ReturnType<typeof vi.fn> }).addAction
  add.mockReturnValueOnce({ ok: false, error: 'offline' })
  await w.get('[data-testid=to-action-b]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('board.connecting', 'warn')
  add.mockReturnValueOnce({ ok: false, error: 'forbidden' })
  await w.get('[data-testid=to-action-b]').trigger('click')
  expect(push).toHaveBeenCalledTimes(3)
  board.access = { canSteer: false }
  await nextTick()
  expect(w.find('[data-testid=to-action-a]').exists()).toBe(false)
})

it('RankingDialog charts without participation data, energy all zero and no keywords', () => {
  ui.dialog = 'ranking'
  setRanking([item('a', 1)])
  app.voteStats.mockReturnValue({
    totalVotes: 2,
    usedShare: null,
    votesAvailable: null,
    spread: null,
    top: [],
    perColumn: [],
  })
  app.buildInsights.mockReturnValue({
    list: [],
    notesPerColumn: [{ columnId: 'c1', notes: 0, share: 0 }],
    keywords: [{ word: 'w', count: 1 }],
  })
  const w = mountRank()
  expect(w.find('.gauge').exists()).toBe(false)
  expect(w.get('[data-testid=vote-participation]').text()).toContain('ranking.charts.cast')
  expect(w.find('[data-testid=vote-spread]').exists()).toBe(false)
  expect(w.find('[data-testid=chart-energy]').exists()).toBe(false)
  expect(w.find('.sentences').exists()).toBe(false)
  expect(w.find('[data-testid=trends]').exists()).toBe(false)
})

it('RankingDialog insights with no list and no keywords stay hidden; no votes hides charts; missing room id', () => {
  ui.dialog = 'ranking'
  board.roomId = null
  setRanking([item('a', 1)])
  app.voteStats.mockReturnValue({ totalVotes: 0, top: [], perColumn: [] })
  app.buildInsights.mockReturnValue({ list: [], notesPerColumn: [], keywords: [] })
  const w = mountRank()
  expect(w.find('[data-testid=vote-charts]').exists()).toBe(false)
  expect(w.find('[data-testid=insights]').exists()).toBe(false)
  expect(trendsFor).toHaveBeenCalledWith(team.ws, '', board.snapshot)
})

it('RankingDialog tolerates undefined stat and insight parts', () => {
  ui.dialog = 'ranking'
  setRanking([item('a', 1)])
  app.voteStats.mockReturnValue({ totalVotes: 1, usedShare: null, votesAvailable: null })
  app.buildInsights.mockReturnValue({ list: [{ id: 'x', n: {} }] })
  const w = mountRank()
  expect(w.find('[data-testid=insight-x]').exists()).toBe(true)
  trendsFor.mockReturnValue({})
  app.buildInsights.mockReturnValue({ list: [], keywords: [{ word: 'k', count: 1 }] })
  mountRank()
})

// ---------- PhaseStepper ----------
const phase = (id: string, kind: string, plannedMs = 60_000, actualMs?: number) => ({ id, kind, plannedMs, actualMs })
const agenda = (extra: Record<string, unknown> = {}) => ({
  phases: [phase('p1', 'write', 120_000, 5000), phase('p2', 'estimate', 60_000), phase('p3', 'vote', 60_000)],
  current: 1,
  startedAt: Date.now(),
  pausedAt: null,
  rules: false,
  autoPublish: false,
  ...extra,
})
const mountStepper = () => mount(PhaseStepper, { global: { stubs } })

it('PhaseStepper renders nothing without agenda', () => {
  board.snapshot = {}
  expect(mountStepper().find('nav').exists()).toBe(false)
})

it('PhaseStepper running: line, toggle, ticket, paused, pop-ups', async () => {
  vi.useFakeTimers()
  board.snapshot = { agenda: agenda({ pausedAt: Date.now() }) }
  estimation.progress = { i: 1, n: 3 }
  const w = mountStepper()
  expect(w.get('[data-testid=stepper-mode]').text()).toContain('agenda.phase.estimate')
  expect(w.get('[data-testid=stepper-mode]').text()).toContain('estimate.ticket.of')
  expect(w.get('[data-testid=stepper-mode]').text()).toContain('stepper.paused')
  expect(w.get('[data-testid=stepper-mode]').text()).toContain('stepper.left')
  expect(w.get('[data-testid=stepper-next]').exists()).toBe(true)
  expect(w.get('[data-testid=step-pop-0]').text()).toContain('stepper.spent')
  expect(w.get('[data-testid=step-pop-1]').text()).toContain('stepper.spent')
  expect(w.get('[data-testid=step-pop-2]').text()).toContain('stepper.todo')
  expect(w.get('[data-testid=stepper-all]').text()).toContain('stepper.planned')
  await w.get('[data-testid=stepper-mode]').trigger('click')
  expect(patch).toHaveBeenCalledWith({ stepperTime: 'elapsed' })
  settings.s = { stepperTime: 'elapsed' }
  await nextTick()
  expect(w.get('[data-testid=stepper-mode]').text()).toContain('stepper.elapsed')
  await w.get('[data-testid=stepper-mode]').trigger('click')
  expect(patch).toHaveBeenLastCalledWith({ stepperTime: 'remaining' })
  vi.advanceTimersByTime(1500)
  await nextTick()
  w.unmount()
})

it('PhaseStepper overtime, no ticket outside estimate', async () => {
  board.snapshot = { agenda: agenda({ current: 0, startedAt: Date.now() - 10 * 60_000 }) }
  const w = mountStepper()
  expect(w.get('[data-testid=stepper-over]').exists()).toBe(true)
  expect(w.get('[data-testid=stepper-mode]').classes()).toContain('over')
  expect(w.get('[data-testid=stepper-mode]').text()).not.toContain('estimate.ticket.of')
  expect(w.get('[data-testid=stepper-mode]').text()).not.toContain('stepper.paused')
  await nextTick()
})

it('PhaseStepper estimate without progress, skipped phase, last phase has no next', () => {
  board.snapshot = {
    agenda: {
      ...agenda({ current: 2 }),
      phases: [phase('p1', 'write', 60_000, 0), phase('p2', 'estimate', 60_000, 1000), phase('p3', 'vote')],
    },
  }
  const w = mountStepper()
  expect(w.get('[data-testid=step-pop-0]').text()).toContain('stepper.skipped')
  expect(w.get('[data-testid=stepper-all]').text()).toContain('stepper.skipped')
  expect(w.find('[data-testid=stepper-next]').exists()).toBe(false)
})

it('PhaseStepper not started and ended', () => {
  board.snapshot = { agenda: agenda({ current: -1 }) }
  const w = mountStepper()
  expect(w.get('[data-testid=stepper-mode]').text()).toContain('stepper.notStarted')
  const ended = { ...agenda({ current: 3 }) }
  board.snapshot = { agenda: ended }
  const w2 = mountStepper()
  expect(w2.get('[data-testid=stepper-mode]').text()).toContain('agenda.ended')
  expect(w2.find('[data-testid=stepper-next]').exists()).toBe(false)
  board.snapshot = { agenda: { ...agenda({ current: -1 }), phases: [] } }
  expect(mountStepper().get('[data-testid=stepper-mode]').text()).toBe('')
  board.snapshot = { agenda: { ...agenda({ current: 0 }), phases: [phase('p1', 'write')] } }
  expect(mountStepper().find('[data-testid=stepper-next]').exists()).toBe(false)
})

// ---------- MyData ----------
const file = (text: string) => ({ text: async () => text }) as unknown as File
const pick = async (w: ReturnType<typeof mountMy>, testid: string, f?: File) => {
  const el = w.get(`[data-testid=${testid}]`).element as HTMLInputElement
  Object.defineProperty(el, 'files', { value: f ? [f] : [], configurable: true })
  await w.get(`[data-testid=${testid}]`).trigger('change')
  await flushPromises()
}
const mountMy = () => mount(MyData, { global: { stubs } })

it('MyData exports, toggles library and gates the protected button', async () => {
  const w = mountMy()
  expect((globalThis as { __built?: { mime: string } }).__built?.mime).toBe('application/json')
  expect(w.find('sync-file-stub').exists()).toBe(true)
  expect(w.find('lazy-library-list-stub').exists()).toBe(false)
  await w.get('[data-testid=my-data-library-toggle]').trigger('click')
  expect(w.find('lazy-library-list-stub').exists()).toBe(true)
  expect(w.get('[data-testid=my-data-protected]').attributes('disabled')).toBeDefined()
  await w.get('[data-testid=my-data-passphrase]').setValue('a long enough passphrase 123')
  expect(w.get('[data-testid=my-data-protected]').attributes('disabled')).toBeUndefined()
  const clicked = vi.fn()
  ;(w.get('[data-testid=my-data-protected-file]').element as HTMLInputElement).click = clicked
  ;(w.get('[data-testid=settings-import-file]').element as HTMLInputElement).click = clicked
  await w.get('[data-testid=my-data-protected]').trigger('click')
  await w.get('[data-testid=settings-import]').trigger('click')
  expect(clicked).toHaveBeenCalledTimes(2)
  vault.step = 'busy'
  await nextTick()
  expect(w.find('sync-file-stub').exists()).toBe(false)
  vault.step = 'ready'
  vault.choice = {}
  await nextTick()
  expect(w.find('sync-file-stub').exists()).toBe(false)
  vault.choice = null
  vault.status = 'sign-in-again'
  await nextTick()
  expect(w.find('sync-file-stub').exists()).toBe(false)
})

it('MyData imports settings', async () => {
  const w = mountMy()
  await pick(w, 'settings-import-file')
  expect(unsealText).not.toHaveBeenCalled()
  unsealText.mockResolvedValueOnce(null)
  await pick(w, 'settings-import-file', file('x'))
  expect(push).toHaveBeenLastCalledWith('myData.protected.wrong', 'warn')
  unsealText.mockResolvedValueOnce('{}')
  parseSettingsFile.mockReturnValueOnce(null)
  await pick(w, 'settings-import-file', file('x'))
  expect(push).toHaveBeenLastCalledWith('profile.settingsFile.invalid', 'warn')
  unsealText.mockResolvedValueOnce('{}')
  parseSettingsFile.mockReturnValueOnce({ a: 1 })
  await pick(w, 'settings-import-file', file('x'))
  expect(patch).toHaveBeenCalledWith({ a: 1 })
  expect(push).toHaveBeenLastCalledWith('profile.settingsFile.imported:{"n":1}', 'ok')
})

it('MyData opens a protected file', async () => {
  const w = mountMy()
  await pick(w, 'my-data-protected-file')
  expect(parseSealed).not.toHaveBeenCalled()
  parseSealed.mockReturnValueOnce(null)
  await pick(w, 'my-data-protected-file', file('x'))
  expect(push).toHaveBeenLastCalledWith('myData.protected.invalid', 'warn')
  parseSealed.mockReturnValueOnce({ e: 1 })
  openSealedFile.mockResolvedValueOnce(null)
  await pick(w, 'my-data-protected-file', file('x'))
  expect(push).toHaveBeenLastCalledWith('myData.protected.wrong', 'warn')
  parseSealed.mockReturnValueOnce({ e: 1 })
  openSealedFile.mockResolvedValueOnce({ name: 'f' })
  await pick(w, 'my-data-protected-file', file('x'))
  expect(save).toHaveBeenCalledWith({ name: 'f' })
})

// ---------- ParticipantsMenu ----------
type P = Record<string, unknown>
const peers = (): P[] => [
  { me: true, key: 'k0', name: null, role: 'facilitator', conn: 'c0', look: 'icon-name' },
  { key: 'k1', name: 'Ann', role: 'participant', conn: 'c1', look: 'icon', persona: 'cat' },
  { key: 'k2', name: 'Ann', role: 'co-facilitator', conn: 'c2', look: 'name', renamed: true, kind: 'agent' },
  { key: 'k3', name: 'Bob', role: 'participant', conn: 'c3', look: 'anonymous', hidden: true },
  { key: 'k4', name: null, role: 'participant', conn: 'c4', look: 'icon-name' },
  { me: true, key: 'k5', name: 'Zed', role: 'participant', look: 'icon-name' },
  { key: 'k7', role: 'co-facilitator', conn: 'c7' },
  { key: 'k8', role: 'participant', conn: 'c8', hidden: true },
]
const mountMenu = () => mount(ParticipantsMenu, { global: { stubs, mocks: { peerHue: () => 7 } } })

it('ParticipantsMenu lists peers with every badge and status', async () => {
  identity.name = ' Moi '
  live.status.mockImplementation((c: string) =>
    c === 'c1'
      ? { status: 'typing', column: 'c1' }
      : c === 'c2'
        ? { status: 'typing', column: 'nope' }
        : c === 'c3'
          ? { status: 'idle' }
          : { status: 'online' },
  )
  Object.assign(board, {
    peers: peers(),
    roomCode: 'ABC',
    settings: { talkMode: 'on', talkSelfStart: true },
    snapshot: { talk: { active: { speaker: 'k4', budgetMs: 1000 } } },
    links: { direct: ['c1'], p2p: true, peers: 2 },
  })
  dom.talkClock.mockReturnValue({ remainingMs: 500, overtime: true })
  dom.talkShares.mockReturnValue([
    { label: 'Ann', ms: 5, share: 0.5 },
    { label: null, ms: 5, share: 0.25 },
    { label: 'Zero', ms: 0, share: 0 },
  ])
  const w = mountMenu()
  expect(w.get('[data-testid=peer-count]').text()).toBe('8')
  expect(w.get('[data-testid=peers-room-code]').text()).toContain('ABC')
  expect(w.get('[data-testid=peer-hidden-self]').exists()).toBe(true)
  expect(w.get('[data-testid=peer-rank-1]').text()).toBe('#1')
  expect(w.get('[data-testid=peer-rank-2]').text()).toBe('#2')
  expect(w.get('[data-testid=peer-renamed-2]').exists()).toBe(true)
  expect(w.get('[data-testid=peer-status-1]').text()).toContain('live.typingIn')
  expect(w.get('[data-testid=peer-status-2]').text()).toBe('live.typing')
  expect(w.get('[data-testid=peer-status-3]').text()).toBe('live.idle')
  expect(w.get('[data-testid=peer-conn-2]').text()).toBe('presence.relay')
  expect(w.find('[data-testid=peer-conn-1]').exists()).toBe(false)
  expect(w.get('[data-testid=badge-facilitator]').exists()).toBe(true)
  expect(w.get('[data-testid=badge-co]').exists()).toBe(true)
  expect(w.get('[data-testid=badge-agent]').exists()).toBe(true)
  expect(w.get('[data-testid=badge-hidden]').exists()).toBe(true)
  expect(w.get('[data-testid=badge-speaking]').exists()).toBe(true)
  expect(w.get('[data-testid=speaker-ring]').exists()).toBe(true)
  expect(w.get('[data-testid=talk-balance]').text()).toContain('report.anonymous')
  expect(w.findAll('.bar')).toHaveLength(2)
  expect(w.get('[data-testid=links-state]').text()).toContain('links.p2p:{"n":2}')
  expect(w.get('[data-testid=links-state]').text()).toContain('links.relay.idle')
  expect(w.find('[data-testid=my-conn]').exists()).toBe(false)
  // talk buttons: facilitator gives; me (k0) takes
  await w.get('[data-testid=talk-give-1]').trigger('click')
  expect(board.commands.giveFloor).toHaveBeenCalledWith('k1', 'Ann')
  ;(board.commands as { giveFloor: ReturnType<typeof vi.fn> }).giveFloor.mockReturnValueOnce({ ok: false })
  await w.get('[data-testid=talk-give-1]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('roles.failed', 'warn')
  board.access = { canSteer: false, canManageRoles: false }
  await nextTick()
  await w.get('[data-testid=talk-give-5]').trigger('click')
  expect(board.commands.takeFloor).toHaveBeenCalled()
  expect(w.find('[data-testid=talk-give-1]').exists()).toBe(false)
  expect(w.find('[data-testid=talk-balance]').exists()).toBe(false)
  expect(w.find('[data-testid=role-promote]').exists()).toBe(false)
})

it('ParticipantsMenu role actions and dialogs', async () => {
  Object.assign(board, { peers: peers(), settings: { openFacilitation: false } })
  const send = board.sendRole as ReturnType<typeof vi.fn>
  const w = mountMenu()
  await w.get('[data-testid=role-promote]').trigger('click')
  expect(send).toHaveBeenLastCalledWith('role.delegate', 'k1')
  await w.get('[data-testid=role-revoke]').trigger('click')
  expect(send).toHaveBeenLastCalledWith('role.revoke', 'k2')
  await w.get('[data-testid=role-hide]').trigger('click')
  expect(send).toHaveBeenLastCalledWith('participant.hide', 'k1')
  expect(push).toHaveBeenLastCalledWith('roles.hidden.newBoard', 'warn')
  await w.get('[data-testid=role-unhide]').trigger('click')
  expect(send).toHaveBeenLastCalledWith('participant.unhide', 'k3')
  send.mockReturnValueOnce(false)
  await w.get('[data-testid=role-promote]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('roles.failed', 'warn')
  // rename
  await w.get('[data-testid=role-rename]').trigger('click')
  await w.get('.rn .save').trigger('click')
  expect(board.sendRename).toHaveBeenCalledWith('k1', 'N')
  ;(board.sendRename as ReturnType<typeof vi.fn>).mockReturnValueOnce(false)
  await w.get('.rn .save').trigger('click')
  expect(push).toHaveBeenLastCalledWith('roles.failed', 'warn')
  await w.get('.rn .close').trigger('click')
  expect(w.find('.rn').exists()).toBe(false)
  // remove
  await w.get('[data-testid=role-remove]').trigger('click')
  expect(w.find('.rm').exists()).toBe(true)
  await w.get('.rmx').trigger('click')
  expect(w.find('.rm').exists()).toBe(false)
  // handover confirm and cancel
  await w.get('[data-testid=role-handover]').trigger('click')
  await w.get('.confirm .no').trigger('click')
  expect(w.find('.confirm').exists()).toBe(false)
  await w.get('[data-testid=role-handover]').trigger('click')
  await w.get('.confirm .ok').trigger('click')
  expect(send).toHaveBeenLastCalledWith('role.handover', 'k1')
  expect(w.find('.confirm').exists()).toBe(false)
})

it('ParticipantsMenu handles peers without keys and open facilitation', async () => {
  Object.assign(board, {
    peers: [
      { key: 'k1', role: 'participant', conn: 'c1', look: 'icon-name' },
      { name: 'NoKey', role: 'participant', look: 'icon-name' },
      { me: true, name: 'Me', role: 'facilitator', look: 'icon-name' },
    ],
    settings: { openFacilitation: true, talkMode: 'on' },
    snapshot: { talk: { active: null } },
    links: { direct: [], p2p: false, peers: 0 },
  })
  const w = mountMenu()
  expect(w.find('[data-testid=badge-facilitator]').exists()).toBe(false)
  expect(w.find('[data-testid=talk-give-1]').exists()).toBe(false)
  expect(w.find('[data-testid=peer-status-0]').exists()).toBe(false)
  expect(w.get('[data-testid=my-conn]').text()).toBe('presence.mine.relay')
  expect(w.get('[data-testid=links-state]').text()).toContain('links.p2p.idle')
  expect(w.get('[data-testid=links-state]').text()).toContain('links.relay')
  board.access = { canSteer: true, canManageRoles: true }
  await nextTick()
  expect(w.find('[data-testid=role-promote]').exists()).toBe(true)
  expect(w.findAll('[data-testid=role-handover]')).toHaveLength(1)
})

it('ParticipantsMenu: reconnecting, solo and talk off, no links', async () => {
  vi.useFakeTimers()
  Object.assign(board, { peers: [{ me: true, role: 'participant', look: 'icon-name' }], status: 'reconnecting' })
  const w = mountMenu()
  expect(w.get('[data-testid=my-conn]').text()).toBe('presence.mine.reconnecting')
  expect(w.find('[data-testid=links-state]').exists()).toBe(false)
  expect(w.find('[data-testid=peers-room-code]').exists()).toBe(false)
  vi.advanceTimersByTime(1200)
  w.unmount()
  localStorage.setItem('retroboard:solo', JSON.stringify(['solo-room']))
  board.roomId = 'solo-room'
  board.links = { direct: [], p2p: false, peers: 0 }
  board.peers = [{ me: true, role: 'participant', name: 'A', look: 'icon-name' }]
  board.status = 'open'
  const w2 = mountMenu()
  expect(w2.find('[data-testid=solo-presence]').exists()).toBe(true)
  expect(w2.find('[data-testid=links-state]').exists()).toBe(false)
  expect(w2.find('[data-testid=my-conn]').exists()).toBe(false)
})

it('ParticipantsMenu: talk on with an active turn for nobody and no snapshot', () => {
  Object.assign(board, {
    peers: [{ key: 'k1', name: 'A', role: 'participant', look: 'icon-name' }],
    settings: { talkMode: 'on' },
    snapshot: { talk: { active: { speaker: 'zz', budgetMs: 10 } } },
    links: undefined,
    status: 'open',
  })
  const w = mountMenu()
  expect(w.find('[data-testid=speaker-ring]').exists()).toBe(false)
  board.snapshot = null
  board.settings = undefined
  mountMenu()
})
