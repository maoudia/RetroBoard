// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import EstimateBadge from '../app/components/estimation/EstimateBadge.vue'
import Tabs from '../app/components/estimation/Tabs.vue'
import Summary from '../app/components/estimation/Summary.vue'
import Exits from '../app/components/estimation/Exits.vue'
import { Icon, t, vueGlobals } from './components-cov-est-export-env'

const boardEstimation = vi.hoisted(() => vi.fn())
vi.mock('../app/estimation/report', () => ({ boardEstimation }))
vi.mock('~/estimation/report', () => ({ boardEstimation }))

const estimation = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({ snapshot: null })
const ui = { openExport: vi.fn() }
const PokerCard = { props: ['value', 'look', 'deck'], template: '<b class="pc">{{ value }}{{ look }}{{ deck }}</b>' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot :close="close" /></div>',
  setup: () => ({ close: closeMenu }),
}
const closeMenu = vi.fn()

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  vi.clearAllMocks()
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useUiStore', () => ui)
  for (const k of Object.keys(estimation)) Reflect.deleteProperty(estimation, k)
})

it('badge: plain, was and without a poker state', () => {
  const stubs = { PokerCard }
  let w = mount(EstimateBadge, { props: { card: '5', id: 'n1' }, global: { stubs } })
  expect(w.attributes('aria-label')).toBe('estimate.badge{"card":"5"}')
  expect(w.find('.word').exists()).toBe(false)
  expect(w.find('.pc').text()).toBe('5')
  estimation.state = { poker: { look: 'L', deck: 'D' } }
  w = mount(EstimateBadge, { props: { card: '8', id: 'n2', was: true }, global: { stubs } })
  expect(w.attributes('aria-label')).toBe('estimate.badge.was{"card":"8"}')
  expect(w.find('.word').text()).toBe('estimate.badge.wasWord')
  expect(w.find('.pc').text()).toBe('8LD')
  expect(w.attributes('data-testid')).toBe('estimate-n2')
})

it('tabs: shows and switches the tab', async () => {
  estimation.tab = 'phase'
  const w = mount(Tabs, { global: { stubs: { Icon } } })
  expect(w.find('[data-testid=estimate-tab-phase]').attributes('aria-pressed')).toBe('true')
  await w.find('[data-testid=estimate-tab-board]').trigger('click')
  expect(estimation.tab).toBe('board')
  expect(w.find('[data-testid=estimate-tab-board]').classes()).toContain('on')
  await w.find('[data-testid=estimate-tab-phase]').trigger('click')
  expect(estimation.tab).toBe('phase')
})

it('summary: lines, export for the facilitator or when closing, nothing without a summary', async () => {
  boardEstimation.mockReturnValue(null)
  let w = mount(Summary, { global: { stubs: { Icon } } })
  expect(w.find('section').exists()).toBe(false)
  boardEstimation.mockReturnValue({
    summary: { estimated: 1, parked: 2, split: 3, total: 4, rounds: 5, longest: 6 },
  })
  w = mount(Summary, { global: { stubs: { Icon } } })
  expect(w.find('[data-testid=estimate-summary]').exists()).toBe(true)
  expect(w.find('[data-testid=estimate-summary-longest]').text()).toBe('6')
  expect(w.find('[data-testid=estimate-summary-export]').exists()).toBe(false)
  estimation.facilitator = true
  w = mount(Summary, { global: { stubs: { Icon } } })
  await w.find('[data-testid=estimate-summary-export]').trigger('click')
  expect(ui.openExport).toHaveBeenCalledWith('estimates')
  estimation.facilitator = false
  w = mount(Summary, { props: { closing: true }, global: { stubs: { Icon } } })
  expect(w.find('[data-testid=estimate-summary-end-export]').exists()).toBe(true)
})

const view = (over: Record<string, unknown> = {}) => ({
  item: 'i1',
  verdict: null,
  special: null,
  stats: { suggestion: '5' },
  round: { decided: null },
  ...over,
})
const exits = () => mount(Exits, { global: { stubs: { Icon, Dropdown } } })

it('exits: nothing without a ticket', () => {
  estimation.view = null
  expect(exits().find('.exits').exists()).toBe(false)
  estimation.view = view({ item: null })
  expect(exits().find('.exits').exists()).toBe(false)
})

it('exits: plain ticket, suggestion, menu actions and revote', async () => {
  estimation.command = vi.fn()
  estimation.decide = vi.fn()
  estimation.startRound = vi.fn()
  estimation.view = view()
  const w = exits()
  expect(w.find('[data-testid=estimate-most]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-split]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-close]').exists()).toBe(false)
  await w.find('[data-testid=estimate-revote]').trigger('click')
  expect(estimation.startRound).toHaveBeenCalledWith('i1', true)
  await w.find('[data-testid=estimate-exit-menu]').trigger('click')
  await w.find('[data-testid=estimate-exit-use]').trigger('click')
  expect(estimation.decide).toHaveBeenCalledWith('5')
  await w.find('[data-testid=estimate-exit-park]').trigger('click')
  expect(estimation.command).toHaveBeenCalledWith({ t: 'item.flag', item: 'i1', flag: 'parked' })
  await w.find('[data-testid=estimate-exit-split]').trigger('click')
  expect(estimation.command).toHaveBeenCalledWith({ t: 'item.flag', item: 'i1', flag: 'split' })
  expect(closeMenu).toHaveBeenCalledTimes(3)
})

it('exits: no suggestion once decided or without one', () => {
  estimation.view = view({ round: { decided: '5' } })
  expect(exits().find('[data-testid=estimate-exit-use]').exists()).toBe(false)
  estimation.view = view({ stats: null })
  expect(exits().find('[data-testid=estimate-exit-use]').exists()).toBe(false)
  estimation.view = view({ round: null })
  expect(exits().find('[data-testid=estimate-exit-use]').exists()).toBe(true)
  estimation.view = view({ stats: {} })
  expect(exits().find('[data-testid=estimate-exit-use]').exists()).toBe(false)
})

it('exits: most split and most known show their own main action', async () => {
  estimation.command = vi.fn()
  estimation.view = view({ special: 'split' })
  let w = exits()
  expect(w.find('[data-testid=estimate-most]').text()).toBe('estimate.exit.mostSplit')
  expect(w.find('[data-testid=estimate-exit-use]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-revote]').classes()).not.toContain('btn-primary')
  await w.find('[data-testid=estimate-split]').trigger('click')
  expect(estimation.command).toHaveBeenCalledWith({ t: 'item.flag', item: 'i1', flag: 'split' })
  estimation.view = view({ special: 'known' })
  w = exits()
  expect(w.find('[data-testid=estimate-most]').text()).toBe('estimate.exit.mostKnown')
  await w.find('[data-testid=estimate-close]').trigger('click')
  expect(estimation.command).toHaveBeenCalledWith({ t: 'item.flag', item: 'i1', flag: 'parked' })
})

it('exits: revote is the main action unless the verdict is a consensus', () => {
  estimation.view = view({ verdict: 'revote' })
  expect(exits().find('[data-testid=estimate-revote]').classes()).toContain('btn-primary')
  estimation.view = view({ verdict: 'all' })
  expect(exits().find('[data-testid=estimate-revote]').classes()).not.toContain('btn-primary')
})
