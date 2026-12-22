// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_PRESET, presetCards } from '@retroboard/application'
import { pt } from '../app/poker/strings'
import Starter from '../app/components/estimation/Starter.vue'
import { BaseDialog, Icon, t, ToggleSwitch, vueGlobals } from './components-cov-est-export-env'

const estimation = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const ui = reactive<Record<string, unknown>>({})

const DeckGallery = {
  props: ['choices', 'chosenId', 'cards'],
  emits: ['choose', 'make', 'all', 'toggle'],
  template:
    '<div class="gal" :data-chosen="chosenId" :data-names="choices.map((c) => c.name).join(\'|\')" :data-cards="cards.join(\',\')">' +
    '<button class="choose" @click="$emit(\'choose\', choices[1])" /><button class="make" @click="$emit(\'make\')" />' +
    '<button class="all" @click="$emit(\'all\')" /><button class="toggle" @click="$emit(\'toggle\', \'?\')" /></div>',
}
const DeckBuilder = {
  props: ['open', 'initial'],
  emits: ['update:open', 'use'],
  template:
    '<div class="builder" :data-open="open" :data-initial="JSON.stringify(initial)"><button class="use" @click="$emit(\'use\', { cards: [\'1\', \'2\'], look: { l: 1 }, name: \'Mine\' })" />' +
    '<button class="bshut" @click="$emit(\'update:open\', false)" /></div>',
}
const DeckSheet = {
  props: ['open', 'choices'],
  emits: ['update:open', 'use'],
  template:
    '<div class="dsheet" :data-open="open"><button class="suse" @click="$emit(\'use\', choices[2])" /><button class="sshut" @click="$emit(\'update:open\', false)" /></div>',
}
const stubs = { Icon, BaseDialog, ToggleSwitch, DeckGallery, DeckBuilder, DeckSheet }
const mountStarter = () => mount(Starter, { global: { stubs } })

const note = (id: string, columnId: string, over: Record<string, unknown> = {}) => ({
  id,
  columnId,
  groupId: null,
  pending: false,
  createdAt: Number(id.replace(/\D/g, '')) || 1,
  text: id,
  ...over,
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  vi.clearAllMocks()
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useUiStore', () => ui)
  for (const o of [estimation, board, ui]) for (const k of Object.keys(o)) Reflect.deleteProperty(o, k)
  ui.dialog = 'estimate'
  ui.close = vi.fn()
  estimation.column = null
  estimation.estimates = { n2: { card: '3' } }
  estimation.facilitator = true
  estimation.keyed = true
  estimation.enterable = true
  estimation.tab = 'board'
  estimation.begin = vi.fn(() => true)
  board.snapshot = {
    columns: [
      { id: 'c1', title: 'Tickets', hidden: false },
      { id: 'c2', title: 'Ideas', hidden: false },
      { id: 'c3', title: 'Secret', hidden: true },
      { id: 'c4', title: 'Empty', hidden: false },
    ],
    notes: [note('n1', 'c1'), note('n2', 'c1'), note('n3', 'c2'), note('n4', 'c3')],
  }
})

it('lists the columns that have notes, with their counts, all ticked, and starts with the default deck', async () => {
  const w = mountStarter()
  expect(w.find('[data-testid=estimate-col-c1]').exists()).toBe(true)
  expect(w.find('[data-testid=estimate-col-c2]').exists()).toBe(true)
  expect(w.find('[data-testid=estimate-col-c3]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-col-c4]').exists()).toBe(false)
  expect(w.find('.gal').attributes('data-chosen')).toBe(DEFAULT_PRESET)
  expect(w.find('.gal').attributes('data-cards')).toBe(presetCards(DEFAULT_PRESET).join(','))
  expect(w.find('[data-testid=estimate-none]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-cut]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-start-facilitator]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-start-blocked]').exists()).toBe(false)
  await w.find('[data-testid=estimate-go]').trigger('click')
  expect(estimation.begin).toHaveBeenCalledWith({
    items: ['n1', 'n3'],
    sources: ['c1', 'c2'],
    deck: presetCards(DEFAULT_PRESET),
  })
  expect(estimation.tab).toBe('phase')
  expect(ui.close).toHaveBeenCalled()
})

it('unticking and re-ticking a column narrows and widens the queue; estimated ones can be kept', async () => {
  const w = mountStarter()
  await w.find('[data-testid=estimate-col-c2]').trigger('click')
  await w.find('[data-testid=estimate-with-estimated]').trigger('click')
  await w.find('[data-testid=estimate-go]').trigger('click')
  expect(estimation.begin).toHaveBeenLastCalledWith(expect.objectContaining({ items: ['n1', 'n2'], sources: ['c1'] }))
  await w.find('[data-testid=estimate-col-c2]').trigger('click')
  await w.find('[data-testid=estimate-go]').trigger('click')
  expect(estimation.begin).toHaveBeenLastCalledWith(expect.objectContaining({ items: ['n1', 'n2', 'n3'] }))
})

it('the column of the menu opens ticked alone and is forgotten on close', async () => {
  estimation.column = 'c2'
  const w = mountStarter()
  await w.find('[data-testid=estimate-go]').trigger('click')
  expect(estimation.begin).toHaveBeenCalledWith(expect.objectContaining({ items: ['n3'], sources: ['c2'] }))
  w.unmount()
  expect(estimation.column).toBeNull()
})

it('nothing to estimate: the hint shows and the button stays off', async () => {
  board.snapshot = { columns: [], notes: [] }
  const w = mountStarter()
  expect(w.find('[data-testid=estimate-none]').exists()).toBe(true)
  expect(w.find('[data-testid=estimate-go]').attributes('disabled')).toBeDefined()
  board.snapshot = null
  expect(mountStarter().find('[data-testid=estimate-none]').exists()).toBe(true)
  await w.find('[data-testid=estimate-go]').trigger('click')
  expect(estimation.begin).not.toHaveBeenCalled()
})

it('go does nothing unless the facilitator may start, and keeps the dialog when the start is refused', async () => {
  const w = mountStarter()
  ;(w.vm as unknown as { go: () => void }).go()
  expect(estimation.begin).toHaveBeenCalledTimes(1)
  const refuse = vi.fn(() => false)
  estimation.begin = refuse
  estimation.tab = 'board'
  ;(w.vm as unknown as { go: () => void }).go()
  expect(estimation.tab).toBe('board')
  expect(ui.close).toHaveBeenCalledTimes(1)
  estimation.enterable = false
  await w.vm.$nextTick()
  ;(w.vm as unknown as { go: () => void }).go()
  expect(refuse).toHaveBeenCalledTimes(1)
})

it('says why a start is not possible: not facilitator, not keyed, or blocked', () => {
  estimation.facilitator = false
  expect(mountStarter().find('[data-testid=estimate-start-facilitator]').exists()).toBe(true)
  estimation.facilitator = true
  estimation.keyed = false
  expect(mountStarter().find('[data-testid=estimate-start-facilitator]').exists()).toBe(true)
  estimation.keyed = true
  estimation.enterable = false
  const w = mountStarter()
  expect(w.find('[data-testid=estimate-start-blocked]').exists()).toBe(true)
  expect(w.find('[data-testid=estimate-start-facilitator]').exists()).toBe(false)
  expect(w.find('[data-testid=estimate-go]').attributes('disabled')).toBeDefined()
})

it('a long list is cut at the cap and says how many were left out', () => {
  board.snapshot = {
    columns: [{ id: 'c1', title: 'Tickets', hidden: false }],
    notes: Array.from({ length: 103 }, (_, i) => note(`n${i + 1}`, 'c1')),
  }
  const w = mountStarter()
  expect(w.find('[data-testid=estimate-cut]').text()).toBe('estimate.start.cut{"max":100,"n":2}')
})

it('the dialog closes the estimate dialog only, and only when asked to close', async () => {
  const w = mountStarter()
  expect(w.find('.dlg').exists()).toBe(true)
  const dlg = w.findComponent(BaseDialog)
  dlg.vm.$emit('update:open', true)
  expect(ui.close).not.toHaveBeenCalled()
  dlg.vm.$emit('update:open', false)
  expect(ui.close).toHaveBeenCalledTimes(1)
  ui.dialog = 'other'
  await w.vm.$nextTick()
  expect(w.find('.dlg').exists()).toBe(false)
  w.findComponent(BaseDialog).vm.$emit('update:open', false)
  expect(ui.close).toHaveBeenCalledTimes(1)
})

it('picking another deck, building one, toggling a special card and the full gallery', async () => {
  const w = mountStarter()
  await w.find('.choose').trigger('click')
  expect(w.find('.gal').attributes('data-chosen')).not.toBe(DEFAULT_PRESET)
  await w.find('.make').trigger('click')
  expect(w.find('.builder').attributes('data-open')).toBe('true')
  await w.find('.bshut').trigger('click')
  expect(w.find('.builder').attributes('data-open')).toBe('false')
  await w.find('.use').trigger('click')
  expect(w.find('.gal').attributes('data-chosen')).toBe('built')
  expect(w.find('.gal').attributes('data-cards')).toBe('1,2')
  expect(w.find('.gal').attributes('data-names')).toContain('Mine')
  expect(JSON.parse(w.find('.builder').attributes('data-initial')!).name).toBe('Mine')
  await w.find('.toggle').trigger('click')
  expect(w.find('.gal').attributes('data-cards')).toContain('?')
  await w.find('.all').trigger('click')
  expect(w.find('.dsheet').attributes('data-open')).toBe('true')
  await w.find('.sshut').trigger('click')
  expect(w.find('.dsheet').attributes('data-open')).toBe('false')
  await w.find('.suse').trigger('click')
  expect(w.find('.gal').attributes('data-chosen')).not.toBe('built')
  expect(JSON.parse(w.find('.builder').attributes('data-initial')!).name).toBe('')
})

it('a built deck without a name is called "yours"', async () => {
  const w = mountStarter()
  await w.find('.toggle').trigger('click')
  expect(w.find('.gal').attributes('data-chosen')).toBe('built')
  expect(w.find('.gal').attributes('data-names')!.split('|').at(-1)).toBe(pt('poker.gallery.yours'))
})
