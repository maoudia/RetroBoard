// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CarryOverPicker from '../app/components/CarryOverPicker.vue'
import ChatMessageRow from '../app/components/ChatMessageRow.vue'

const actionsFromCsv = vi.hoisted(() => vi.fn())
const actionsFromJson = vi.hoisted(() => vi.fn())
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  actionsFromCsv,
  actionsFromJson,
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const show = vi.fn()
const Dropdown = {
  methods: { show },
  template: '<div class="dd"><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="() => {}" /></div>',
}
const commands = { deleteChatMessage: vi.fn(), editChatMessage: vi.fn() }
const push = vi.fn()
const actions = ref<Record<string, unknown>[]>([])
const candidateList = ref<{ at: number }[]>([])
const loadFromLiveBoard = vi.fn()

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  commands.deleteChatMessage.mockReturnValue({ ok: true })
  commands.editChatMessage.mockReturnValue({ ok: true })
  actions.value = []
  candidateList.value = []
  for (const [k, v] of Object.entries({ ref, computed, watch, nextTick, onMounted, onBeforeUnmount }))
    vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string) => k, locale: ref('en') }))
  vi.stubGlobal('useRoomBoard', () => ({ commands }))
  vi.stubGlobal('useToasts', () => ({ push }))
  vi.stubGlobal('useTeamStore', () => ({ carryActions: () => actions.value, candidates: () => candidateList.value }))
  vi.stubGlobal('useLiveCarryOver', () => ({ loadFromLiveBoard }))
})
afterEach(() => vi.useRealTimers())

const baseProps = { id: 'm1', text: 'hello', at: 1, mine: true, hue: 10, canModerate: false, time: '10:00' }
const mountRow = (props: Record<string, unknown> = {}) =>
  mount(ChatMessageRow, {
    props: { ...baseProps, ...props },
    attachTo: document.body,
    global: { stubs: { Dropdown, Icon } },
  })
const t = (id: string) => `[data-testid="${id}"]`

it('ChatMessageRow shows a plain bubble, the edited mark and a menu only when it can delete', async () => {
  const other = mountRow({ mine: false, edited: true })
  expect(other.find('.dd').exists()).toBe(false)
  expect(other.find(t('chat-edited-m1')).exists()).toBe(true)
  const ev = new Event('contextmenu', { cancelable: true })
  other.find(t('chat-msg-m1')).element.dispatchEvent(ev)
  expect(ev.defaultPrevented).toBe(false)
  const mod = mountRow({ mine: false, canModerate: true })
  expect(mod.find(t('chat-edit-m1-item')).exists()).toBe(false)
  const ev2 = new Event('contextmenu', { cancelable: true })
  mod.find(t('chat-msg-m1')).element.dispatchEvent(ev2)
  expect(ev2.defaultPrevented).toBe(true)
  await mod.find(t('chat-delete-m1')).trigger('click')
  expect(commands.deleteChatMessage).toHaveBeenCalledWith('m1')
})

it('ChatMessageRow rests after a refused moderator delete, and re-arms the rest on a second refusal', async () => {
  vi.useFakeTimers()
  commands.deleteChatMessage.mockReturnValue({ ok: false })
  const w = mountRow({ mine: false, canModerate: true })
  await w.find(t('chat-delete-m1')).trigger('click')
  expect(w.find(t('chat-delete-m1')).attributes('disabled')).toBeDefined()
  await w.find(t('chat-delete-m1')).element.dispatchEvent(new Event('click'))
  vi.advanceTimersByTime(1500)
  await nextTick()
  expect(w.find(t('chat-delete-m1')).attributes('disabled')).toBeUndefined()
})

it('ChatMessageRow opens the menu on a long touch press only', () => {
  vi.useFakeTimers()
  const w = mountRow()
  const bub = w.find(t('chat-msg-m1'))
  bub.element.dispatchEvent(new MouseEvent('pointerdown'))
  vi.advanceTimersByTime(600)
  expect(show).not.toHaveBeenCalled()
  const touch = (type: string) => {
    const e = new Event(type) as Event & { pointerType: string }
    e.pointerType = 'touch'
    bub.element.dispatchEvent(e)
  }
  touch('pointerdown')
  touch('pointerup')
  vi.advanceTimersByTime(600)
  expect(show).not.toHaveBeenCalled()
  touch('pointerdown')
  touch('pointerdown')
  vi.advanceTimersByTime(600)
  expect(show).toHaveBeenCalledTimes(1)
})

it('ChatMessageRow deletes an own message behind an undo, sent after the delay', async () => {
  vi.useFakeTimers()
  const w = mountRow()
  await w.find(t('chat-delete-m1')).trigger('click')
  expect(w.find(t('chat-undo-m1')).exists()).toBe(true)
  await w.find(t('chat-undo-btn-m1')).trigger('click')
  expect(w.find(t('chat-msg-m1')).exists()).toBe(true)
  vi.advanceTimersByTime(6000)
  expect(commands.deleteChatMessage).not.toHaveBeenCalled()
  await w.find(t('chat-delete-m1')).trigger('click')
  vi.advanceTimersByTime(5000)
  expect(commands.deleteChatMessage).toHaveBeenCalledTimes(1)
  commands.deleteChatMessage.mockClear()
  await w.setProps({})
  window.dispatchEvent(new Event('pagehide'))
  expect(commands.deleteChatMessage).not.toHaveBeenCalled()
})

it('ChatMessageRow sends a pending delete at once on pagehide and on unmount', async () => {
  const a = mountRow()
  await a.find(t('chat-delete-m1')).trigger('click')
  window.dispatchEvent(new Event('pagehide'))
  expect(commands.deleteChatMessage).toHaveBeenCalledTimes(1)
  a.unmount()
  expect(commands.deleteChatMessage).toHaveBeenCalledTimes(1)
  const b = mountRow()
  await b.find(t('chat-delete-m1')).trigger('click')
  b.unmount()
  expect(commands.deleteChatMessage).toHaveBeenCalledTimes(2)
})

it('ChatMessageRow edits in place: keys, empty or unchanged draft, refused and accepted saves', async () => {
  vi.useFakeTimers()
  const w = mountRow()
  await w.find(t('chat-edit-m1-item')).trigger('click')
  await flushPromises()
  const area = w.find('textarea')
  expect((area.element as HTMLTextAreaElement).value).toBe('hello')
  expect(document.activeElement).toBe(area.element)
  const key = async (init: KeyboardEventInit) => {
    const e = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init })
    area.element.dispatchEvent(e)
    await flushPromises()
    return e
  }
  await key({ key: 'Enter', isComposing: true })
  expect(w.find('textarea').exists()).toBe(true)
  await key({ key: 'a' })
  await key({ key: 'Enter', shiftKey: true })
  expect(commands.editChatMessage).not.toHaveBeenCalled()
  await key({ key: 'Enter' })
  expect(w.find('textarea').exists()).toBe(false)
  expect(commands.editChatMessage).not.toHaveBeenCalled()

  await w.find(t('chat-edit-m1-item')).trigger('click')
  await flushPromises()
  await w.find('textarea').setValue('   ')
  expect(w.find(t('chat-edit-save-m1')).attributes('disabled')).toBeDefined()
  await w.find('textarea').setValue('changed')
  commands.editChatMessage.mockReturnValueOnce({ ok: false })
  await w.find(t('chat-edit-save-m1')).trigger('click')
  expect(w.find('textarea').exists()).toBe(true)
  await w.find(t('chat-edit-save-m1')).trigger('click')
  await flushPromises()
  expect(commands.editChatMessage).toHaveBeenLastCalledWith('m1', 'changed')
  expect(w.find('textarea').exists()).toBe(false)
  expect(document.activeElement).toBe(w.find('[data-chat-more]').element)
  vi.advanceTimersByTime(1500)
  await nextTick()

  await w.find(t('chat-edit-m1-item')).trigger('click')
  await flushPromises()
  const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true })
  w.find('textarea').element.dispatchEvent(esc)
  await flushPromises()
  expect(esc.defaultPrevented).toBe(true)
  expect(w.find('textarea').exists()).toBe(false)
  await w.find(t('chat-edit-m1-item')).trigger('click')
  await flushPromises()
  await w.find(t('chat-edit-cancel-m1')).trigger('click')
  expect(w.find('textarea').exists()).toBe(false)
})

it('ChatMessageRow copes with the row gone or the menu removed while editing', async () => {
  const gone = mountRow()
  const p = gone.find(t('chat-edit-m1-item')).trigger('click')
  gone.unmount()
  await p
  await flushPromises()
  const w = mountRow()
  await w.find(t('chat-edit-m1-item')).trigger('click')
  await flushPromises()
  await w.setProps({ mine: false })
  expect(w.find('textarea').exists()).toBe(true)
  await w.find(t('chat-edit-cancel-m1')).trigger('click')
  await flushPromises()
  expect(w.find('textarea').exists()).toBe(false)
})

const onError = vi.fn()
const mountPicker = (props: Record<string, unknown> = {}) => {
  const holder: { w?: ReturnType<typeof mount> } = {}
  const w = mount(CarryOverPicker, {
    props: {
      modelValue: [],
      teamId: 't',
      project: null,
      ...props,
      'onUpdate:modelValue': (v: unknown) => holder.w?.setProps({ modelValue: v as never }),
    },
    global: { stubs: { Icon }, config: { errorHandler: onError } },
  })
  holder.w = w
  return w
}
const pickFile = async (w: ReturnType<typeof mount>, file: unknown) => {
  const input = w.find(t('carry-file')).element as HTMLInputElement
  Object.defineProperty(input, 'files', { value: file ? [file] : [], configurable: true })
  await w.find(t('carry-file')).trigger('change')
  await flushPromises()
}
const file = (name: string, text: string) => ({ name, text: async () => text })
const act = (text: string, extra: Record<string, unknown> = {}) => ({ text, owner: 'o', status: 'open', ...extra })

it('CarryOverPicker lists the team actions, toggles them and shows the count', async () => {
  const none = mountPicker()
  expect(none.find(t('carry-none')).exists()).toBe(true)
  expect(none.find(t('carry-list')).exists()).toBe(false)
  actions.value = [act('A', { from: 'Retro 1' }), act('B', { owner: '', from: 'Retro 2' }), act('C')]
  candidateList.value = [{ at: 0 }, { at: 0 }]
  const w = mountPicker()
  expect(w.find(t('carry-none')).exists()).toBe(false)
  expect(w.findAll('li')).toHaveLength(3)
  const small = w.findAll('small.muted')
  expect(small[0]!.text()).toContain('Retro 1')
  expect(small[1]!.text()).toContain('common.anonymous')
  expect(small[2]!.text()).not.toContain(',')
  expect(w.emitted('update:modelValue')!.at(-1)![0]).toHaveLength(3)
  await w.find(t('carry-item-1')).setValue(false)
  expect((w.emitted('update:modelValue')!.at(-1)![0] as unknown[]).length).toBe(2)
  await w.find(t('carry-item-1')).setValue(true)
  expect((w.emitted('update:modelValue')!.at(-1)![0] as unknown[]).length).toBe(3)
  actions.value = [act('Z')]
  await flushPromises()
  expect(w.findAll('li')).toHaveLength(1)
})

it('CarryOverPicker imports csv and json files, with fallback and warnings', async () => {
  const w = mountPicker()
  await pickFile(w, null)
  expect(push).not.toHaveBeenCalled()
  actionsFromCsv.mockReturnValueOnce([act('csv1'), act('csv2')])
  await pickFile(w, file('X.CSV', 'a'))
  expect(w.findAll('li')).toHaveLength(2)
  actionsFromJson.mockReturnValueOnce([act('j')])
  await pickFile(w, file('x.json', '{}'))
  expect(w.findAll('li')).toHaveLength(3)
  actionsFromJson.mockReturnValueOnce(null)
  actionsFromCsv.mockReturnValueOnce([act('fb')])
  await pickFile(w, file('x.txt', 'a'))
  expect(w.findAll('li')).toHaveLength(4)
  actionsFromJson.mockReturnValueOnce(null)
  actionsFromCsv.mockReturnValueOnce(null)
  await pickFile(w, file('x.txt', 'a'))
  expect(push).toHaveBeenLastCalledWith('carry.invalid', 'warn')
  actionsFromCsv.mockReturnValueOnce([])
  await pickFile(w, file('y.csv', ''))
  expect(push).toHaveBeenCalledTimes(2)
  expect(w.find(t('carry-count')).text()).toContain('carry.selected')
})

it('CarryOverPicker loads the actions of a live board', async () => {
  const w = mountPicker()
  expect(w.find(t('carry-live-fetch')).attributes('disabled')).toBeDefined()
  await w.find(t('carry-live-fetch')).element.dispatchEvent(new Event('click'))
  await flushPromises()
  expect(loadFromLiveBoard).not.toHaveBeenCalled()
  await w.find(t('carry-live-url')).setValue('  ')
  await w.find(t('carry-live-url')).setValue('https://x')
  loadFromLiveBoard.mockResolvedValueOnce(null)
  await w.find(t('carry-live-fetch')).trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledWith('carry.invalid', 'warn')
  loadFromLiveBoard.mockResolvedValueOnce([])
  await w.find(t('carry-live-fetch')).trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledTimes(2)
  loadFromLiveBoard.mockResolvedValueOnce([act('live')])
  await w.find(t('carry-live-fetch')).trigger('click')
  await flushPromises()
  expect(w.findAll('li')).toHaveLength(1)
  expect((w.find(t('carry-live-url')).element as HTMLInputElement).value).toBe('')
  await w.find(t('carry-live-url')).setValue('https://y')
  loadFromLiveBoard.mockRejectedValueOnce(new Error('boom'))
  await w.find(t('carry-live-fetch')).trigger('click')
  await flushPromises()
  expect(onError).toHaveBeenCalledTimes(1)
  expect(w.find(t('carry-live-fetch')).attributes('disabled')).toBeUndefined()
})
