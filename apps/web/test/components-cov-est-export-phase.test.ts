// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Phase from '../app/components/estimation/Phase.vue'
import { Icon, t, vueGlobals } from './components-cov-est-export-env'

const statusOf = vi.hoisted(() => vi.fn())
const hintOf = vi.hoisted(() => vi.fn())
const dockOf = vi.hoisted(() => vi.fn())
vi.mock('~/poker/room-view', () => ({ statusOf, hintOf, dockOf }))
vi.mock('../app/poker/room-view', () => ({ statusOf, hintOf, dockOf }))

const estimation = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const layout = reactive<Record<string, unknown>>({})

const PokerTable = {
  props: ['seats', 'revealed'],
  template: '<div class="table" :data-revealed="revealed"><slot name="center" /></div>',
}
const PokerDock = { template: '<div class="dock"><slot /></div>' }
const PokerHand = {
  props: ['deck', 'mine'],
  emits: ['pick'],
  template: '<button class="hand" @click="$emit(\'pick\', \'8\')" />',
}
const PokerResults = {
  props: ['stats', 'decided', 'moderator'],
  emits: ['use'],
  template: '<button class="results" @click="$emit(\'use\', \'13\')" />',
}
const BaseDialog = {
  props: ['open'],
  emits: ['update:open'],
  template:
    '<div class="sheet" :data-open="open"><button class="shut" @click="$emit(\'update:open\', false)" /><slot /></div>',
}
const stubs = {
  Icon,
  PokerTable,
  PokerDock,
  PokerHand,
  PokerResults,
  BaseDialog,
  EstimationQueue: { template: '<i class="queue" />' },
  EstimationSummary: { props: ['closing'], template: '<i class="summary" :data-closing="closing" />' },
  EstimationExits: { template: '<i class="exits" />' },
  NoteCard: { props: ['note'], template: '<i class="note">{{ note.id }}</i>' },
}
const mountPhase = () => mount(Phase, { global: { stubs } })

const baseView = (over: Record<string, unknown> = {}) => ({
  item: 'n1',
  moderator: true,
  onTable: false,
  canReveal: false,
  seats: [{ id: 's' }],
  round: null,
  stats: null,
  verdict: null,
  outliers: [],
  special: null,
  signals: [],
  unreadable: 0,
  mine: null,
  ...over,
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  vi.clearAllMocks()
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useLayoutStore', () => layout)
  for (const o of [estimation, board, layout]) for (const k of Object.keys(o)) Reflect.deleteProperty(o, k)
  layout.cls = 'desktop'
  board.snapshot = { notes: [{ id: 'n1' }, { id: 'n2' }] }
  estimation.command = vi.fn()
  estimation.startRound = vi.fn()
  estimation.reveal = vi.fn()
  estimation.decide = vi.fn()
  estimation.vote = vi.fn()
  estimation.view = baseView()
  statusOf.mockReturnValue(null)
  hintOf.mockReturnValue(null)
  dockOf.mockReturnValue('none')
})

it('renders nothing without a phase', () => {
  estimation.view = null
  expect(mountPhase().find('[data-testid=estimate-phase]').exists()).toBe(false)
})

it('wide: queue beside the ticket, position, note, and the facilitator opens the vote from the table', async () => {
  estimation.progress = { n: 2, total: 5 }
  statusOf.mockReturnValue({ key: 'poker.reveal' })
  const w = mountPhase()
  expect(w.find('.queue').exists()).toBe(true)
  expect(w.find('[data-testid=estimate-position]').text()).toBe('estimate.ticket.of{"n":2,"total":5}')
  expect(w.find('[data-testid=estimate-ticket] .note').text()).toBe('n1')
  expect(w.find('[data-testid=estimate-queue-open]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-bar]').exists()).toBe(false)
  expect(w.find('.table .muted').text()).not.toBe('')
  await w.find('[data-testid=estimate-open]').trigger('click')
  expect(estimation.startRound).toHaveBeenCalledWith('n1')
  expect(w.find('[data-testid=poker-reveal]').exists()).toBe(false)
  layout.cls = 'wall'
  await w.vm.$nextTick()
  expect(w.find('.queue').exists()).toBe(true)
})

it('wide: position falls back to 1 of 1; a missing note shows no ticket; no seats, no table', () => {
  board.snapshot = null
  estimation.view = baseView({ seats: [] })
  const w = mountPhase()
  expect(w.find('[data-testid=estimate-position]').text()).toBe('estimate.ticket.of{"n":1,"total":1}')
  expect(w.find('[data-testid=estimate-ticket]').exists()).toBe(false)
  expect(w.find('.table').exists()).toBe(false)
})

it('wide: the facilitator reveals once somebody voted; nobody can reveal otherwise', async () => {
  estimation.view = baseView({ onTable: true, canReveal: true, round: { revealed: false, voted: 2, deck: [] } })
  const w = mountPhase()
  expect(w.find('[data-testid=estimate-open]').exists()).toBe(false)
  await w.find('.table [data-testid=poker-reveal]').trigger('click')
  expect(estimation.reveal).toHaveBeenCalled()
  estimation.view = baseView({ onTable: true, canReveal: true, round: { revealed: false, voted: 0, deck: [] } })
  expect(mountPhase().find('[data-testid=poker-reveal]').exists()).toBe(false)
  estimation.view = baseView({ onTable: true, canReveal: true, round: { revealed: true, voted: 2, deck: [] } })
  expect(mountPhase().find('[data-testid=poker-reveal]').exists()).toBe(false)
  estimation.view = baseView({ onTable: true, canReveal: true, round: null })
  expect(mountPhase().find('[data-testid=poker-reveal]').exists()).toBe(false)
  estimation.view = baseView({ onTable: true, canReveal: false, round: { revealed: false, voted: 2, deck: [] } })
  expect(mountPhase().find('[data-testid=poker-reveal]').exists()).toBe(false)
})

it('no vote to open for a guest, without a ticket on the table, or when one is already open', () => {
  estimation.view = baseView({ moderator: false })
  expect(mountPhase().find('[data-testid=estimate-open]').exists()).toBe(false)
  estimation.view = baseView({ onTable: true })
  expect(mountPhase().find('[data-testid=estimate-open]').exists()).toBe(false)
})

it('without a ticket: the empty line and the closing summary', () => {
  estimation.view = baseView({ item: null, moderator: true })
  const w = mountPhase()
  expect(w.find('[data-testid=estimate-empty]').exists()).toBe(true)
  expect(w.find('.summary').attributes('data-closing')).toBeDefined()
  expect(w.find('[data-testid=estimate-open]').exists()).toBe(false)
})

it('hint shows unless the results are revealed', () => {
  hintOf.mockReturnValue({ key: 'poker.reveal' })
  dockOf.mockReturnValue('hand')
  expect(mountPhase().find('[data-testid=poker-hint]').exists()).toBe(true)
  dockOf.mockReturnValue('revealed')
  expect(mountPhase().find('[data-testid=poker-hint]').exists()).toBe(false)
  hintOf.mockReturnValue(null)
  dockOf.mockReturnValue('none')
  expect(mountPhase().find('[data-testid=poker-hint]').exists()).toBe(false)
})

it('results of the ticket on the table: use a card', async () => {
  estimation.view = baseView({
    onTable: true,
    stats: { s: 1 },
    round: { revealed: true, voted: 1, decided: '5', deck: [] },
  })
  const w = mountPhase()
  await w.find('.results').trigger('click')
  expect(estimation.decide).toHaveBeenCalledWith('13')
  estimation.view = baseView({ onTable: true, stats: { s: 1 }, round: { revealed: true, voted: 1, deck: [] } })
  expect(mountPhase().find('.results').exists()).toBe(true)
  estimation.view = baseView({ onTable: false, stats: { s: 1 } })
  expect(mountPhase().find('.results').exists()).toBe(false)
})

it('narrow: the queue is in a sheet, the actions in a bar', async () => {
  layout.cls = 'phone'
  estimation.view = baseView({ onTable: false })
  const w = mountPhase()
  expect(w.find('.side').exists()).toBe(false)
  expect(w.find('.sheet').attributes('data-open')).toBe('false')
  expect(w.find('.sheet .queue').exists()).toBe(false)
  await w.find('[data-testid=estimate-queue-open]').trigger('click')
  expect(w.find('.sheet').attributes('data-open')).toBe('true')
  expect(w.find('.sheet .queue').exists()).toBe(true)
  await w.find('.shut').trigger('click')
  expect(w.find('.sheet').attributes('data-open')).toBe('false')
  expect(w.find('.table [data-testid=estimate-open]').exists()).toBe(false)
  await w.find('[data-testid=estimate-bar] [data-testid=estimate-open]').trigger('click')
  expect(estimation.startRound).toHaveBeenCalledWith('n1')
})

it('narrow: the bar reveals, and is absent when there is nothing to do', async () => {
  layout.cls = 'tablet'
  estimation.view = baseView({ onTable: true, canReveal: true, round: { revealed: false, voted: 1, deck: [] } })
  const w = mountPhase()
  await w.find('[data-testid=estimate-bar] [data-testid=poker-reveal]').trigger('click')
  expect(estimation.reveal).toHaveBeenCalled()
  expect(w.find('[data-testid=estimate-bar] [data-testid=estimate-open]').exists()).toBe(false)
  estimation.view = baseView({ moderator: false })
  expect(mountPhase().find('[data-testid=estimate-bar]').exists()).toBe(false)
})

it('dock: the hand votes, the facilitator gets the exits after the reveal, a guest nothing', async () => {
  const round = { revealed: false, voted: 0, deck: ['1', '2'] }
  estimation.view = baseView({ onTable: true, mine: '3', round })
  dockOf.mockReturnValue('hand')
  let w = mountPhase()
  await w.find('.hand').trigger('click')
  expect(estimation.vote).toHaveBeenCalledWith('8')
  expect(w.find('.exits').exists()).toBe(false)
  dockOf.mockReturnValue('revealed')
  w = mountPhase()
  expect(w.find('.exits').exists()).toBe(true)
  estimation.view = baseView({ onTable: true, moderator: false, round })
  w = mountPhase()
  expect(w.find('.dock').exists()).toBe(true)
  expect(w.find('.exits').exists()).toBe(false)
  estimation.view = baseView({ onTable: false, round })
  expect(mountPhase().find('.dock').exists()).toBe(false)
  estimation.view = baseView({ onTable: true, round: null })
  expect(mountPhase().find('.dock').exists()).toBe(false)
  dockOf.mockReturnValue('none')
  estimation.view = baseView({ onTable: true, round })
  expect(mountPhase().find('.dock').exists()).toBe(false)
})
