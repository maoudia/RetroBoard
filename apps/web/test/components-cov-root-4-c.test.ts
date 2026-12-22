// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import GroupPanel from '../app/components/GroupPanel.vue'

const suggestClusterTitles = vi.hoisted(() => vi.fn())
const suggestTitlesWithAi = vi.hoisted(() => vi.fn())
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  suggestClusterTitles,
  suggestTitlesWithAi,
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const NoteCard = { props: ['note'], template: '<i class="nc" />' }
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template:
    '<span><button class="cd" @click="$emit(\'confirm\')" /><button class="cd-x" @click="$emit(\'update:open\', true)" /></span>',
}
const ColorPicker = {
  emits: ['pick', 'more'],
  template:
    '<span><button class="pick" @click="$emit(\'pick\', 3)" /><button class="more" @click="$emit(\'more\')" /></span>',
}
const TransitionGroup = { template: '<div><slot /></div>' }

const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const port = ref<unknown>(null)
const allowed = new Set<string>()
const acts = {
  has: (k: string) => allowed.has(k),
  mergeTargets: ref([{ group: { id: 'g2' }, title: 'Other', notes: [1, 2] }]),
  otherColumns: ref([{ id: 'c2', icon: 'x', title: 'Col2' }]),
  actionTitle: ref(''),
  dissolveAsk: ref(false),
  mergeInto: vi.fn(),
  moveTo: vi.fn(),
  recolor: vi.fn(),
  morePalette: vi.fn(),
  toAction: vi.fn(),
  togglePin: vi.fn(),
  toggleFreeze: vi.fn(),
  dissolve: vi.fn(),
  doDissolve: vi.fn(),
}
const renameGroup = vi.fn()
let seen: (() => Item) | null = null
const locale = ref('en')

type Item = {
  group: { id: string; columnId: string; title?: string; pinned?: boolean; frozen?: boolean }
  notes: { id: string; text: string }[]
  votes: number
}
const item = (over: Partial<Item['group']> = {}): Item => ({
  group: { id: 'g1', columnId: 'c1', title: 'Title', ...over },
  notes: [
    { id: 'n1', text: 'one' },
    { id: 'n2', text: 'two' },
  ],
  votes: 4,
})

const mountPanel = (it: Item = item()) =>
  mount(GroupPanel, {
    props: { item: it as never },
    attachTo: document.body,
    global: { stubs: { Icon, NoteCard, ConfirmDialog, ColorPicker, TransitionGroup } },
  })

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string) => k, locale }))
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useGroupActions', (get: () => Item) => {
    seen = get
    return acts
  })
  vi.stubGlobal('useLlm', () => ({ port }))
  vi.stubGlobal('matchMedia', undefined)
  Object.assign(board, { countsHidden: false, commands: { renameGroup } })
  Object.assign(ui, { closeGroup: vi.fn(), renameGroupId: null, dialog: null, lastGroupColumn: 'c1' })
  allowed.clear()
  port.value = null
  locale.value = 'en'
  acts.actionTitle.value = ''
  suggestClusterTitles.mockReturnValue([])
})

it('renders notes and votes, hides counts and follows the title prop', async () => {
  const w = mountPanel()
  expect(w.findAll('.nc')).toHaveLength(2)
  expect(seen!().group.id).toBe('g1')
  expect(w.text()).toContain('4')
  expect(document.activeElement).toBe(w.get('[data-testid=group-panel]').element)
  await w.setProps({ item: item({ title: 'New' }) })
  expect((w.get('[data-testid=group-title]').element as HTMLInputElement).value).toBe('New')
  await w.setProps({ item: item({ title: undefined }) })
  expect((w.get('[data-testid=group-title]').element as HTMLInputElement).value).toBe('')
  board.countsHidden = true
  await flushPromises()
  expect(w.find('.pill').exists()).toBe(false)
})

it('renames only when the title changed, and enter blurs', async () => {
  const w = mountPanel(item({ title: undefined }))
  const input = w.get('[data-testid=group-title]')
  await input.trigger('blur')
  expect(renameGroup).not.toHaveBeenCalled()
  await input.setValue('Mine')
  await input.trigger('blur')
  expect(renameGroup).toHaveBeenCalledWith('g1', 'Mine')
  ;(input.element as HTMLInputElement).focus()
  await input.trigger('keydown.enter')
  expect(document.activeElement).not.toBe(input.element)
})

it('focuses the title when a rename was asked', () => {
  ui.renameGroupId = 'g1'
  const w = mountPanel()
  expect(ui.renameGroupId).toBeNull()
  expect(document.activeElement).toBe(w.get('[data-testid=group-title]').element)
})

it('offers local title ideas that differ from the title', async () => {
  suggestClusterTitles.mockReturnValue(['Title', 'Idea'])
  const w = mountPanel()
  const chips = w.findAll('[data-testid=cluster-suggestion]')
  expect(chips.map((c) => c.text())).toEqual(['Idea'])
  await chips[0]!.trigger('click')
  expect(renameGroup).toHaveBeenCalledWith('g1', 'Idea')
  expect(w.find('.sugg').exists()).toBe(true)
})

it('asks the local AI for titles, in the language of the page', async () => {
  const w0 = mountPanel()
  expect(w0.find('[data-testid=cluster-ai]').exists()).toBe(false)
  w0.unmount()
  port.value = { id: 'llm' }
  let release!: (v: string[]) => void
  suggestTitlesWithAi.mockReturnValueOnce(new Promise((r) => (release = r))).mockResolvedValueOnce([])
  const w = mountPanel()
  await w.get('[data-testid=cluster-ai-ask]').trigger('click')
  expect(w.get('[data-testid=cluster-ai-ask]').attributes('disabled')).toBeDefined()
  release(['Title', 'AI one'])
  await flushPromises()
  expect(suggestTitlesWithAi).toHaveBeenLastCalledWith(port.value, ['one', 'two'], 'en')
  const s = w.findAll('[data-testid=cluster-ai-suggestion]')
  expect(s.map((x) => x.text())).toEqual(['AI one'])
  await s[0]!.trigger('click')
  expect(renameGroup).toHaveBeenCalledWith('g1', 'AI one')
  locale.value = 'fr'
  await w.get('[data-testid=cluster-ai-ask]').trigger('click')
  await flushPromises()
  expect(suggestTitlesWithAi).toHaveBeenLastCalledWith(port.value, ['one', 'two'], 'fr')
})

it('keeps every idea when the group has no title yet', async () => {
  suggestClusterTitles.mockReturnValue(['Idea'])
  suggestTitlesWithAi.mockResolvedValue(['AI'])
  port.value = { id: 'llm' }
  const w = mountPanel(item({ title: undefined }))
  expect(w.findAll('[data-testid=cluster-suggestion]')).toHaveLength(1)
  await w.get('[data-testid=cluster-ai-ask]').trigger('click')
  await flushPromises()
  expect(w.findAll('[data-testid=cluster-ai-suggestion]')).toHaveLength(1)
})

it('shows only the footer actions the rights allow', async () => {
  const w = mountPanel()
  expect(w.find('footer').element.children).toHaveLength(0)
  w.unmount()
  for (const k of ['mergeInto', 'moveTo', 'recolor', 'toAction', 'pin', 'freeze', 'dissolve']) allowed.add(k)
  const w2 = mountPanel(item({ pinned: true, frozen: true }))
  await w2.get('[data-testid=merge-into-g2]').trigger('click')
  expect(acts.mergeInto).toHaveBeenCalledWith('g2')
  await w2.get('[data-testid=move-group-to-c2]').trigger('click')
  expect(acts.moveTo).toHaveBeenCalledWith('c2')
  await w2.get('.pick').trigger('click')
  expect(acts.recolor).toHaveBeenCalledWith(3)
  await w2.get('.more').trigger('click')
  expect(acts.morePalette).toHaveBeenCalled()
  await w2.get('[data-testid=group-create-action]').trigger('click')
  await w2.get('[data-testid=group-pin]').trigger('click')
  await w2.get('[data-testid=group-freeze]').trigger('click')
  expect(w2.get('[data-testid=group-pin]').text()).toBe('note.unpin')
  expect(w2.get('[data-testid=group-freeze]').text()).toBe('note.unfreeze')
  expect(w2.get('[data-testid=group-dissolve]').attributes('title')).toBe('error.frozen')
  expect([acts.toAction, acts.togglePin, acts.toggleFreeze].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
  await w2.get('.cd').trigger('click')
  expect(acts.doDissolve).toHaveBeenCalled()
  await w2.get('.cd-x').trigger('click')
  expect(acts.dissolveAsk.value).toBe(true)
  const bare = mountPanel({ ...item(), notes: [] })
  expect(bare.get('[data-testid=group-title]').attributes('placeholder')).toBeUndefined()
  w2.unmount()
  acts.actionTitle.value = 'done'
  const w3 = mountPanel(item())
  expect(w3.get('[data-testid=group-create-action]').attributes('disabled')).toBeDefined()
  expect(w3.get('[data-testid=group-pin]').text()).toBe('note.pin')
  expect(w3.get('[data-testid=group-freeze]').text()).toBe('note.freeze')
  expect(w3.get('[data-testid=group-dissolve]').attributes('title')).toBeUndefined()
  await w3.get('[data-testid=group-dissolve]').trigger('click')
  expect(acts.dissolve).toHaveBeenCalled()
})

it('closes by button and scrim, and hands focus back to the stack', async () => {
  const stack = document.createElement('button')
  stack.setAttribute('data-source-id', 'g1')
  document.body.append(stack)
  const w = mountPanel()
  await w.get('[data-testid=group-close]').trigger('click')
  await flushPromises()
  expect(ui.closeGroup).toHaveBeenCalledWith('c1')
  expect(document.activeElement).toBe(stack)
  await w.get('.scrim').trigger('click')
  expect(ui.closeGroup).toHaveBeenCalledTimes(2)
  await w.get('[data-testid=group-panel]').trigger('click')
  expect(ui.closeGroup).toHaveBeenCalledTimes(2)
})

function springSetup(rect: { width: number; height: number }) {
  const stack = document.createElement('div')
  stack.setAttribute('data-source-id', 'g1')
  stack.getBoundingClientRect = () => ({ left: 0, top: 0, width: 50, height: 40 }) as DOMRect
  document.body.append(stack)
  const anims: { onfinish?: () => void; oncancel?: () => void }[] = []
  const animate = vi.fn(() => {
    const a = {}
    anims.push(a)
    return a
  })
  Object.assign(HTMLElement.prototype, { animate })
  const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return (this === stack ? { left: 0, top: 0, width: 50, height: 40 } : { left: 100, top: 100, ...rect }) as DOMRect
  })
  return { animate, anims, spy }
}

it('springs open and closes with an animation that ends or is cancelled', async () => {
  const { animate, anims, spy } = springSetup({ width: 200, height: 100 })
  const w = mountPanel()
  expect(animate).toHaveBeenCalledTimes(1)
  await w.get('[data-testid=group-close]').trigger('click')
  expect(animate).toHaveBeenCalledTimes(2)
  await w.get('[data-testid=group-close]').trigger('click')
  expect(animate).toHaveBeenCalledTimes(2)
  expect(ui.closeGroup).not.toHaveBeenCalled()
  anims[1]!.onfinish!()
  expect(ui.closeGroup).toHaveBeenCalledTimes(1)
  anims[1]!.oncancel!()
  expect(ui.closeGroup).toHaveBeenCalledTimes(2)
  spy.mockRestore()
  Reflect.deleteProperty(HTMLElement.prototype, 'animate')
})

it('skips the spring without a stack, with reduced motion or an empty panel', async () => {
  const w0 = mountPanel()
  await w0.get('[data-testid=group-close]').trigger('click')
  expect(ui.closeGroup).toHaveBeenCalledTimes(1)
  w0.unmount()
  const { animate, spy } = springSetup({ width: 200, height: 100 })
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const w1 = mountPanel()
  expect(animate).not.toHaveBeenCalled()
  w1.unmount()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  spy.mockImplementation(function (this: HTMLElement) {
    return (
      this.dataset.sourceId ? { left: 0, top: 0, width: 50, height: 40 } : { left: 0, top: 0, width: 0, height: 0 }
    ) as DOMRect
  })
  mountPanel()
  expect(animate).not.toHaveBeenCalled()
  spy.mockRestore()
  Reflect.deleteProperty(HTMLElement.prototype, 'animate')
})

it('Escape closes the focused panel or the last opened one, unless a menu or dialog owns it', async () => {
  const w = mountPanel()
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
  expect(ui.closeGroup).not.toHaveBeenCalled()
  ui.dialog = 'x'
  esc()
  expect(ui.closeGroup).not.toHaveBeenCalled()
  ui.dialog = null
  const menu = document.createElement('div')
  menu.setAttribute('role', 'menu')
  const mb = document.createElement('button')
  menu.append(mb)
  document.body.append(menu)
  mb.focus()
  esc()
  expect(ui.closeGroup).not.toHaveBeenCalled()
  menu.remove()
  ;(w.get('[data-testid=group-panel]').element as HTMLElement).focus()
  esc()
  expect(ui.closeGroup).toHaveBeenCalledTimes(1)
  const other = document.createElement('section')
  other.setAttribute('data-testid', 'group-panel')
  const ob = document.createElement('button')
  other.append(ob)
  document.body.append(other)
  ob.focus()
  esc()
  expect(ui.closeGroup).toHaveBeenCalledTimes(1)
  other.remove()
  ;(document.activeElement as HTMLElement).blur()
  esc()
  expect(ui.closeGroup).toHaveBeenCalledTimes(2)
  ui.lastGroupColumn = 'zzz'
  esc()
  expect(ui.closeGroup).toHaveBeenCalledTimes(2)
  w.unmount()
  esc()
  expect(ui.closeGroup).toHaveBeenCalledTimes(2)
})
