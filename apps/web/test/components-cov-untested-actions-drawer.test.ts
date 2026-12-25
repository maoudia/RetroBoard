// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { type Loose, nuxtEnv } from './nuxt-env'

const app = vi.hoisted(() => ({ ideas: [] as unknown[], smart: null as unknown }))
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<typeof import('@retroboard/application')>()),
  votedIdeas: () => app.ideas,
  retroStatsOf: () => ({ stats: true }),
  smartActionWithAi: vi.fn(async () => app.smart),
}))
await nuxtEnv()
const ui = reactive({
  dialog: 'actions' as string | null,
  actionFrom: null as null | Record<string, string>,
  focusSource: null as string | null,
  close: vi.fn(),
})
const board = reactive<Record<string, Loose>>({})
const identity = { name: 'Ann' }
const team = { rememberOwner: vi.fn(), saveActions: vi.fn() }
const push = vi.fn()
const jumper = {
  sourceText: vi.fn((id: string): string | null => (id === 'gone' ? null : `note ${id}`)),
  jump: vi.fn(),
}
const entry = { canStart: ref(true), estimate: vi.fn(), inRoom: vi.fn() }
const settings = reactive({ s: { votedSort: 'votes' }, patch: vi.fn() })
const llm = { port: ref<unknown>(null) }
const locale = ref('en')
vi.stubGlobal('useT', () => ({ t: (k: string, p?: object) => (p ? `${k}${JSON.stringify(p)}` : k), locale }))
vi.stubGlobal('useUiStore', () => ui)
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useIdentityStore', () => identity)
vi.stubGlobal('useTeamStore', () => team)
vi.stubGlobal('useToasts', () => ({ push }))
vi.stubGlobal('useJumpToSource', () => jumper)
vi.stubGlobal('useEstimateEntry', () => entry)
vi.stubGlobal('useSettingsStore', () => settings)
vi.stubGlobal('useLlm', () => llm)
const ActionsDrawer = (await import('../app/components/ActionsDrawer.vue')).default

const BaseDialog = defineComponent({
  props: ['open'],
  emits: ['update:open'],
  setup:
    (p, { emit, slots }) =>
    () =>
      h('div', { class: 'dlg' }, [
        h('button', { type: 'button', class: 'close', onClick: () => emit('update:open', false) }),
        ...(p.open ? [slots.default?.(), slots.footer?.()] : []),
      ]),
})
const Owner = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit }) =>
    () =>
      h('input', {
        class: 'owner',
        value: p.modelValue,
        onInput: (e: Event) => emit('update:modelValue', (e.target as HTMLInputElement).value),
      }),
})
const stubs = { BaseDialog, OwnerCombobox: Owner, GatedHint: true, Icon: true }
const mnt = () => mount(ActionsDrawer, { global: { stubs }, attachTo: document.body })
const act = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  text: `action ${id}`,
  owner: '',
  due: '',
  done: false,
  status: 'todo',
  carriedFrom: null,
  sourceNote: null,
  ...extra,
})
const idea = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `idea ${id}`,
  votes: 2,
  columnId: 'c1',
  author: 'Zoe',
  ...extra,
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  app.ideas = []
  app.smart = null
  ui.dialog = 'actions'
  ui.actionFrom = null
  ui.focusSource = null
  identity.name = 'Ann'
  llm.port.value = null
  locale.value = 'en'
  entry.canStart.value = true
  settings.s.votedSort = 'votes'
  Object.assign(board, {
    roomId: 'r1',
    snapshot: { s: 1 },
    columns: [{ id: 'c1', title: 'Col 1' }],
    actions: [],
    actionsBySource: new Map(),
    settings: undefined,
    access: { canSteer: true },
    availability: () => ({ allowed: true }),
    noteById: (id: string) => (id === 'n1' ? { id: 'n1', columnId: 'c1' } : undefined),
    commands: { addAction: vi.fn(), setActionDone: vi.fn(), setActionStatus: vi.fn(), deleteAction: vi.fn() },
  })
})

it('adds an action with Enter or Ctrl/Cmd+Enter, remembers the owner and clears the form', async () => {
  const w = mnt()
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('Ann')
  await w.get('[data-testid="action-form"]').trigger('submit')
  expect(board.commands.addAction).not.toHaveBeenCalled()
  await w.get('.owner').setValue('Ann')
  await w.get('[data-testid="action-text"]').setValue('Fix it')
  await w.get('[data-testid="action-due"]').setValue('2026-12-31')
  await w.get('[data-testid="action-form"]').trigger('submit')
  expect(board.commands.addAction).toHaveBeenCalledWith('Fix it', 'Ann', '2026-12-31', undefined)
  expect(team.rememberOwner).toHaveBeenCalledWith('Ann')
  expect((w.get('[data-testid="action-text"]').element as HTMLTextAreaElement).value).toBe('')
  await w.get('[data-testid="action-text"]').setValue('Second')
  await w.get('[data-testid="action-text"]').trigger('keydown', { key: 'Enter', ctrlKey: true })
  await w.get('[data-testid="action-text"]').setValue('Third')
  await w.get('[data-testid="action-text"]').trigger('keydown', { key: 'Enter', metaKey: true })
  expect(board.commands.addAction).toHaveBeenLastCalledWith('Third', 'Ann', undefined, undefined)
  board.availability = () => ({ allowed: false })
  await w.get('[data-testid="action-text"]').setValue('Closed')
  await w.get('[data-testid="action-form"]').trigger('submit')
  expect(board.commands.addAction).toHaveBeenCalledTimes(3)
  expect(w.get('[data-testid="action-add"]').attributes('disabled')).toBeDefined()
})

it('survives a text change in the tick the dialog closes, and guards the smart helpers', async () => {
  llm.port.value = {}
  const w = mnt()
  const field = w.get('[data-testid="action-text"]')
  ;(field.element as HTMLTextAreaElement).value = 'late'
  void field.trigger('input')
  ui.dialog = null
  await flushPromises()
  expect(w.find('[data-testid="action-text"]').exists()).toBe(false)
  const vm = w.vm as unknown as { askSmart: () => Promise<void>; useSmart: () => void }
  llm.port.value = null
  await vm.askSmart()
  llm.port.value = {}
  await vm.askSmart()
  vm.useSmart()
  expect(w.find('[data-testid="smart-result"]').exists()).toBe(false)
})

it('grows the writing area with its content, up to a cap', async () => {
  const w = mnt()
  const el = w.get('[data-testid="action-text"]').element as HTMLTextAreaElement
  Object.defineProperty(el, 'scrollHeight', { value: 500, configurable: true })
  await w.get('[data-testid="action-text"]').setValue('a long text')
  await nextTick()
  expect(el.style.height).toBe('240px')
  Object.defineProperty(el, 'scrollHeight', { value: 100, configurable: true })
  await w.get('[data-testid="action-text"]').trigger('input')
  expect(el.style.height).toBe('100px')
})

it('fills the form from a note or group menu and detaches the source', async () => {
  ui.dialog = null
  ui.actionFrom = { text: 'x'.repeat(100), owner: 'Bob', sourceId: 'n1' }
  const w = mnt()
  ui.dialog = 'actions'
  await flushPromises()
  expect((w.get('[data-testid="action-text"]').element as HTMLTextAreaElement).value).toHaveLength(100)
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('Bob')
  expect(ui.actionFrom).toBeNull()
  expect(w.get('[data-testid="action-source"]').text()).toContain('...')
  await w.get('[data-testid="action-form"]').trigger('submit')
  expect(board.commands.addAction).toHaveBeenCalledWith(expect.any(String), 'Bob', undefined, 'n1')
  expect(w.find('[data-testid="action-source"]').exists()).toBe(false)
  ui.dialog = null
  await flushPromises()
  ui.actionFrom = { text: 'short', owner: '', sourceId: 'n2' }
  ui.dialog = 'actions'
  await flushPromises()
  expect(w.get('[data-testid="action-source"]').text()).not.toContain('...')
  await w.get('[data-testid="action-source-clear"]').trigger('click')
  expect(w.find('[data-testid="action-source"]').exists()).toBe(false)
})

it('clears the focused source on close and closes the dialog through the store', async () => {
  const w = mnt()
  ui.focusSource = 'n1'
  await w.get('.close').trigger('click')
  expect(ui.close).toHaveBeenCalled()
  ui.dialog = null
  await flushPromises()
  expect(ui.focusSource).toBeNull()
  identity.name = 'Someone else'
  ui.dialog = 'actions'
  await flushPromises()
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('Ann')
  ui.dialog = null
  await flushPromises()
  ui.close.mockClear()
  await w.get('.close').trigger('click')
  expect(ui.close).not.toHaveBeenCalled()
})

it('lists the voted ideas, sorts them, shows more and starts an action from one', async () => {
  app.ideas = Array.from({ length: 10 }, (_, i) => idea(`i${i}`, i === 1 ? { author: null } : {}))
  board.actionsBySource = new Map([['i0', [1, 2]]])
  const w = mnt()
  expect(w.findAll('.idea')).toHaveLength(8)
  expect(w.get('[data-testid="idea-i0"]').text()).toContain('Zoe')
  expect(w.get('[data-testid="idea-i1"]').text()).not.toContain(' - null')
  expect(w.get('[data-testid="idea-i0"] .ui-badge').exists()).toBe(true)
  board.columns = []
  await w.get('[data-testid="voted-more"]').trigger('click')
  expect(w.findAll('.idea')).toHaveLength(10)
  expect(w.get('[data-testid="voted-more"]').text()).toBe('votedIdeas.less')
  await w.get('[data-testid="voted-more"]').trigger('click')
  expect(w.findAll('.idea')).toHaveLength(8)
  const sel = w.get('[data-testid="voted-sort"]')
  ;(sel.element as HTMLSelectElement).value = 'column'
  await sel.trigger('change')
  expect(settings.patch).toHaveBeenCalledWith({ votedSort: 'column' })
  const focus = vi.fn()
  const field = w.get('[data-testid="action-text"]').element as HTMLTextAreaElement
  field.focus = focus
  await w.get('[data-testid="idea-create-i1"]').trigger('click')
  await flushPromises()
  expect(field.value).toBe('idea i1')
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('')
  expect(focus).toHaveBeenCalled()
  await w.get('[data-testid="idea-create-i0"]').trigger('click')
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('Zoe')
  app.ideas = [idea('x', { title: 'y'.repeat(80) })]
  expect(mnt().get('[data-testid="idea-create-x"]').attributes('aria-label')).toContain('...')
  app.ideas = [idea('a')]
  expect(mnt().find('[data-testid="voted-more"]').exists()).toBe(false)
  app.ideas = []
  expect(mnt().find('[data-testid="voted-ideas"]').exists()).toBe(false)
  board.snapshot = null
  expect(mnt().find('[data-testid="voted-ideas"]').exists()).toBe(false)
})

it('sorts previous actions apart from this retro and ticks them or sets their status', async () => {
  const w0 = mnt()
  expect(w0.find('.empty').exists()).toBe(true)
  board.actions = [
    act('a', { carriedFrom: 'Old retro', owner: 'Bob', due: '2026-01-01' }),
    act('b', { carriedFrom: '' }),
    act('c', { done: true, status: 'done', sourceNote: 'n1', agent: true }),
    act('d', { sourceNote: 'gone', status: 'dropped' }),
  ]
  const w = mnt()
  expect(w.find('[data-testid="actions-carried"]').exists()).toBe(true)
  expect(w.findAll('[data-testid="actions"] li')).toHaveLength(2)
  expect(w.get('[data-testid="action-a"]').text()).toContain('actions.from')
  expect(w.get('[data-testid="action-b"]').text()).toContain('actions.carried')
  expect(w.get('[data-testid="action-a"] .ui-badge').text()).toBe('Bob')
  expect(w.get('[data-testid="agent-c"]').exists()).toBe(true)
  expect(w.get('[data-testid="action-c"]').classes()).toContain('done')
  expect(w.get('[data-testid="action-d"]').text()).toContain('actions.fromGone')
  const box = w.get('[data-testid="action-a"] input[type="checkbox"]')
  ;(box.element as HTMLInputElement).checked = true
  await box.trigger('change')
  expect(board.commands.setActionDone).toHaveBeenCalledWith('a', true)
  await w.get('[data-testid="action-from-c"]').trigger('click')
  expect(jumper.jump).toHaveBeenCalledWith('n1')
  await w.get('[data-testid="action-estimate-c"]').trigger('click')
  expect(entry.estimate).toHaveBeenCalledWith('n1', 'c1')
  await w.get('[data-testid="action-estimate-room-a"]').trigger('click')
  expect(entry.inRoom).toHaveBeenCalledWith('action a')
  expect(w.find('[data-testid="action-estimate-a"]').exists()).toBe(false)
  entry.canStart.value = false
  await nextTick()
  expect(w.find('[data-testid="action-estimate-c"]').exists()).toBe(false)
  await w.get('[data-testid="action-a"] [aria-label="actions.delete"]').trigger('click')
  expect(board.commands.deleteAction).toHaveBeenCalledWith('a')
  ui.focusSource = 'n1'
  await nextTick()
  expect(w.get('[data-testid="action-c"]').classes()).toContain('hl')
  expect(w.get('[data-testid="action-a"]').classes()).not.toContain('hl')
})

it('shows no section title when nothing is carried, and the status select in workflow mode', async () => {
  board.actions = [act('a')]
  const plain = mnt()
  expect(plain.find('.sec-h').exists()).toBe(false)
  board.settings = { actionMode: 'workflow', title: 'Retro' }
  const w = mnt()
  const sel = w.get('[data-testid="action-status"]')
  ;(sel.element as HTMLSelectElement).value = 'doing'
  await sel.trigger('change')
  expect(board.commands.setActionStatus).toHaveBeenCalledWith('a', 'doing')
  expect(w.find('input[type="checkbox"]').exists()).toBe(false)
})

it('saves the actions for next time, only for those who can steer', async () => {
  board.actions = [act('a'), act('b', { done: true, status: 'done' })]
  board.settings = { title: 'Retro 5' }
  const w = mnt()
  await w.get('[data-testid="actions-save-team"]').trigger('click')
  expect(team.saveActions).toHaveBeenCalledWith('r1', 'Retro 5', board.actions, { stats: true })
  expect(push).toHaveBeenCalledWith('actions.saved{"n":1}', 'ok')
  board.roomId = null
  board.settings = undefined
  board.snapshot = null
  await w.get('[data-testid="actions-save-team"]').trigger('click')
  expect(team.saveActions).toHaveBeenLastCalledWith('', '', board.actions, undefined)
  board.access = { canSteer: false }
  expect(mnt().find('[data-testid="actions-save-team"]').exists()).toBe(false)
  board.actions = []
  board.access = { canSteer: true }
  expect(mnt().find('[data-testid="actions-save-team"]').exists()).toBe(false)
})

it('offers a SMART rewording from the local AI and applies it on request', async () => {
  expect(mnt().find('[data-testid="smart"]').exists()).toBe(false)
  llm.port.value = {}
  const w = mnt()
  expect(w.get('[data-testid="smart-ask"]').attributes('disabled')).toBeDefined()
  await w.get('[data-testid="smart-ask"]').trigger('click')
  await w.get('[data-testid="action-text"]').setValue('do the thing')
  app.smart = null
  await w.get('[data-testid="smart-ask"]').trigger('click')
  await flushPromises()
  expect(w.get('[data-testid="smart-failed"]').exists()).toBe(true)
  app.smart = { text: 'z'.repeat(2000), result: 'done', owner: 'Cy', due: '2027-01-01' }
  await w.get('[data-testid="smart-ask"]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid="smart-failed"]').exists()).toBe(false)
  expect(w.get('[data-testid="smart-result"]').text()).toContain('Cy - 2027-01-01')
  await w.get('[data-testid="smart-use"]').trigger('click')
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('Cy')
  expect((w.get('[data-testid="action-due"]').element as HTMLInputElement).value).toBe('2027-01-01')
  expect(w.find('[data-testid="smart-result"]').exists()).toBe(false)
  locale.value = 'fr'
  app.smart = { text: 'plain' }
  await w.get('[data-testid="smart-ask"]').trigger('click')
  await flushPromises()
  const card = w.get('[data-testid="smart-result"]')
  expect(card.text()).not.toContain('ai.smart.result')
  expect(card.findAll('p')).toHaveLength(1)
  await w.get('[data-testid="smart-use"]').trigger('click')
  expect((w.get('.owner').element as HTMLInputElement).value).toBe('Cy')
  expect((w.get('[data-testid="action-text"]').element as HTMLTextAreaElement).value).toBe('plain')
})
