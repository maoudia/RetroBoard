// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Queue from '../app/components/estimation/Queue.vue'
import QueueRow from '../app/components/estimation/QueueRow.vue'
import { Icon, t, vueGlobals } from './components-cov-est-export-env'

const estimation = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
let touchOpts: { enabled: () => boolean; begin: () => void; end: () => void }
const touching = vi.fn(() => false)

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  vi.clearAllMocks()
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useTouchDrag', (_el: unknown, o: typeof touchOpts) => {
    touchOpts = o
    return { touching }
  })
  touching.mockReturnValue(false)
  for (const k of Object.keys(estimation)) Reflect.deleteProperty(estimation, k)
})

const row = (over: Record<string, unknown> = {}) => ({
  id: 'a',
  key: 'PAY-1',
  title: 'Pay',
  state: 'queued',
  current: false,
  ...over,
})
const rowWrap = (props: Record<string, unknown>) =>
  mount(QueueRow, {
    props: { row: row(), index: 1, total: 3, facilitator: true, ...props },
    global: { stubs: { Icon } },
  })

it('row: a facilitator moves, skips and picks a queued ticket', async () => {
  const w = rowWrap({})
  expect(w.attributes('tabindex')).toBe('0')
  expect(w.attributes('data-drop')).toBe('')
  expect(w.find('.meta').text()).toBe('2')
  await w.find('[data-testid=estimate-queue-earlier]').trigger('click')
  await w.find('[data-testid=estimate-queue-later]').trigger('click')
  await w.find('[data-testid=estimate-queue-skip]').trigger('click')
  await w.find('[data-testid=estimate-queue-pick]').trigger('click')
  expect(w.emitted('move')).toEqual([[0], [2]])
  expect(w.emitted('skip')).toHaveLength(1)
  expect(w.emitted('pick')).toHaveLength(1)
  expect(w.find('[data-state]').exists()).toBe(false)
  expect(touchOpts.enabled()).toBe(true)
  touchOpts.begin()
  touchOpts.end()
  expect(w.emitted('lift')).toHaveLength(1)
})

it('row: the first and last cannot go further; the current one shows Now and has no pick', () => {
  let w = rowWrap({ index: 0 })
  expect(w.find('[data-testid=estimate-queue-earlier]').attributes('disabled')).toBeDefined()
  w = rowWrap({ index: 2, row: row({ current: true, key: null }) })
  expect(w.find('[data-testid=estimate-queue-later]').attributes('disabled')).toBeDefined()
  expect(w.find('[data-testid=estimate-queue-pick]').exists()).toBe(false)
  expect(w.find('[data-state=now]').text()).toBe('estimate.queue.now')
  expect(w.classes()).toContain('now')
  expect(w.find('b').exists()).toBe(false)
})

it('row: a parked or split ticket is put back; a guest has no buttons and no drag', async () => {
  let w = rowWrap({ row: row({ state: 'parked' }) })
  expect(w.find('[data-state=parked]').text()).toContain('estimate.flag.parked')
  expect(w.find('[data-icon="lucide:pause"]').exists()).toBe(true)
  expect(w.find('.meta').text()).toBe('')
  await w.find('[data-testid=estimate-queue-back]').trigger('click')
  expect(w.emitted('back')).toHaveLength(1)
  expect(touchOpts.enabled()).toBe(false)
  w = rowWrap({ row: row({ state: 'split', current: true }) })
  expect(w.find('[data-icon="lucide:split"]').exists()).toBe(true)
  expect(w.classes()).not.toContain('now')
  w = rowWrap({ facilitator: false })
  expect(w.find('.acts').exists()).toBe(false)
  expect(w.attributes('tabindex')).toBeUndefined()
  expect(w.attributes('data-drop')).toBeUndefined()
})

it('row: drag start sets the id, or yields to a finger; drop emits', async () => {
  const w = rowWrap({})
  const setData = vi.fn()
  const ev = new Event('dragstart', { cancelable: true, bubbles: true })
  Object.defineProperty(ev, 'dataTransfer', { value: { setData } })
  w.element.dispatchEvent(ev)
  expect(setData).toHaveBeenCalledWith('text/plain', 'a')
  expect(w.emitted('lift')).toHaveLength(1)
  const bare = new Event('dragstart', { cancelable: true, bubbles: true })
  w.element.dispatchEvent(bare)
  expect(w.emitted('lift')).toHaveLength(2)
  touching.mockReturnValue(true)
  const blocked = new Event('dragstart', { cancelable: true, bubbles: true })
  w.element.dispatchEvent(blocked)
  expect(blocked.defaultPrevented).toBe(true)
  expect(w.emitted('lift')).toHaveLength(2)
  await w.trigger('dragover')
  await w.trigger('drop')
  expect(w.emitted('drop')).toHaveLength(1)
})

it('row: Alt+keys move a movable row only', async () => {
  const w = rowWrap({})
  await w.trigger('keydown', { key: 'ArrowUp' })
  await w.trigger('keydown', { key: 'x', altKey: true })
  expect(w.emitted('move')).toBeUndefined()
  await w.trigger('keydown', { key: 'ArrowUp', altKey: true })
  await w.trigger('keydown', { key: 'End', altKey: true })
  expect(w.emitted('move')).toEqual([[0], [2]])
  const guest = rowWrap({ facilitator: false })
  await guest.trigger('keydown', { key: 'Home', altKey: true })
  expect(guest.emitted('move')).toBeUndefined()
})

const RowStub = {
  props: ['row', 'index', 'total', 'facilitator'],
  emits: ['move', 'skip', 'pick', 'back', 'lift', 'drop'],
  template:
    '<li :data-ticket="row.id" class="rs"><button class="mv" @click="$emit(\'move\', 0)" /><button class="sk" @click="$emit(\'skip\')" />' +
    '<button class="pk" @click="$emit(\'pick\')" /><button class="bk" @click="$emit(\'back\')" />' +
    '<button class="lf" @click="$emit(\'lift\')" /><button class="dr" @click="$emit(\'drop\')" /></li>',
}
const queue = () =>
  mount(Queue, {
    attachTo: document.body,
    global: { stubs: { Icon, EstimationQueueRow: RowStub, EstimationSummary: true } },
  })
const notes = [
  { id: 'a', text: 'PAY-1 Pay' },
  { id: 'b', text: 'Fix it' },
  { id: 'c', text: 'Spare' },
  { id: 'd', text: 'Late', groupId: 'g' },
]
const setup = (facilitator = true) => {
  estimation.command = vi.fn()
  estimation.facilitator = facilitator
  estimation.estimates = {}
  estimation.state = { queue: ['a', 'b'], flags: { z: 'parked' }, estimates: {}, current: 'a' }
  board.snapshot = { notes }
}

it('queue: nothing without a phase', () => {
  expect(queue().find('.queue').exists()).toBe(false)
})

it('queue: a guest reads it without the hint or the add form', () => {
  setup(false)
  const w = queue()
  expect(w.find('.hint').exists()).toBe(false)
  expect(w.find('form').exists()).toBe(false)
  expect(w.findAll('.rs')).toHaveLength(2)
  expect(w.find('h3').text()).toBe('estimate.queue.title{"n":2}')
})

it('queue: a board without a snapshot has no rows and no options', () => {
  setup()
  board.snapshot = null
  const w = queue()
  expect(w.findAll('.rs')).toHaveLength(0)
  expect(w.find('form').exists()).toBe(false)
})

it('queue: no form when no note can be added', () => {
  setup()
  board.snapshot = { notes: [{ id: 'a', text: 'PAY-1 Pay' }] }
  expect(queue().find('form').exists()).toBe(false)
})

it('queue: commands from rows, announcement and focus after a move', async () => {
  setup()
  const w = queue()
  const first = w.find('.rs')
  await first.find('.sk').trigger('click')
  await first.find('.pk').trigger('click')
  await first.find('.bk').trigger('click')
  expect(estimation.command).toHaveBeenNthCalledWith(1, { t: 'queue.skip', item: 'a' })
  expect(estimation.command).toHaveBeenNthCalledWith(2, { t: 'queue.pick', item: 'a' })
  expect(estimation.command).toHaveBeenNthCalledWith(3, { t: 'item.flag', item: 'a', flag: null })
  await first.find('.mv').trigger('click')
  expect(estimation.command).toHaveBeenLastCalledWith({ t: 'queue.move', item: 'a', to: 0 })
  expect(w.find('[data-testid=estimate-queue-said]').text()).toBe(
    'estimate.queue.moved{"title":"PAY-1","n":1,"total":2}',
  )
  const el = w.find('.rs').element as HTMLElement
  el.tabIndex = 0
  estimation.state = { queue: ['b', 'a'], flags: {}, estimates: {}, current: 'a' }
  await flushPromises()
  expect(document.activeElement?.getAttribute('data-ticket')).toBe('a')
  estimation.state = { queue: ['a', 'b'], flags: {}, estimates: {}, current: 'a' }
  await flushPromises()
  w.unmount()
})

it('queue: a ticket without a key is announced by its title', async () => {
  setup()
  const w = queue()
  await w.findAll('.rs')[1]!.find('.mv').trigger('click')
  expect(w.find('[data-testid=estimate-queue-said]').text()).toContain('"title":"Fix it"')
})

it('queue: drag and drop reorders; a drop with no drag moves nothing', async () => {
  setup()
  const w = queue()
  const rows = w.findAll('.rs')
  await rows[0]!.find('.dr').trigger('click')
  expect(estimation.command).not.toHaveBeenCalled()
  await rows[0]!.find('.lf').trigger('click')
  await rows[1]!.find('.dr').trigger('click')
  expect(estimation.command).toHaveBeenCalledWith({ t: 'queue.move', item: 'a', to: 1 })
  await rows[1]!.find('.dr').trigger('click')
  expect(estimation.command).toHaveBeenCalledTimes(1)
})

it('queue: the facilitator adds a ticket, with a long text cut for the menu', async () => {
  setup()
  const long = 'x'.repeat(80)
  board.snapshot = { notes: [...notes, { id: 'e', text: long }] }
  const w = queue()
  expect(w.find('.hint').exists()).toBe(true)
  const opts = w.findAll('select option')
  expect(opts).toHaveLength(3)
  expect(opts[2]!.text()).toBe('x'.repeat(60))
  expect(w.find('[data-testid=estimate-queue-add]').attributes('disabled')).toBeDefined()
  await w.find('form').trigger('submit')
  expect(estimation.command).not.toHaveBeenCalled()
  await w.find('select').setValue('c')
  await w.find('form').trigger('submit')
  expect(estimation.command).toHaveBeenCalledWith({ t: 'queue.add', items: ['c'] })
  expect((w.find('select').element as HTMLSelectElement).value).toBe('')
})
