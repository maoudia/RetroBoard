// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import GroupMenu from '../app/components/GroupMenu.vue'
import HistoryPanel from '../app/components/HistoryPanel.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="() => {}" /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template: '<button class="cd" @click="$emit(\'confirm\')" @contextmenu="$emit(\'update:open\', !open)" />',
}
const ColorPicker = {
  props: ['current'],
  emits: ['pick', 'more'],
  template:
    '<div class="cp"><button class="pick" @click="$emit(\'pick\', 4)" /><button class="more" @click="$emit(\'more\')" /></div>',
}
const stubs = { Icon, Dropdown, ConfirmDialog, ColorPicker }
const G = (o: Record<string, unknown>) => {
  for (const [k, v] of Object.entries(o)) vi.stubGlobal(k, v)
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  G({
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    computed,
    ref,
  })
})
afterEach(() => vi.unstubAllGlobals())

const actions = (has: (k: string) => boolean) => ({
  open: vi.fn(),
  rename: vi.fn(),
  recolor: vi.fn(),
  morePalette: vi.fn(),
  toAction: vi.fn(),
  togglePin: vi.fn(),
  toggleFreeze: vi.fn(),
  moveTo: vi.fn(),
  mergeInto: vi.fn(),
  dissolve: vi.fn(),
  doDissolve: vi.fn(),
  has,
  actionTitle: ref(''),
  otherColumns: ref([{ id: 'c2', icon: 'b', title: 'Two' }]),
  mergeTargets: ref([
    { group: { id: 'g2' }, title: 'x'.repeat(60), notes: [1, 2] },
    { group: { id: 'g3' }, title: 'short', notes: [1] },
  ]),
  dissolveAsk: ref(false),
})
const item = (over: Record<string, unknown> = {}, notes: unknown[] = [{ color: 2 }]) => ({
  kind: 'group',
  group: { id: 'g1', pinned: false, frozen: false, ...over },
  notes,
})

it('GroupMenu offers every action and relays them', async () => {
  const acts = actions(() => true)
  acts.actionTitle.value = 'why'
  const source = vi.fn()
  G({ useGroupActions: (get: () => unknown) => (source(get()), acts) })
  const w = mount(GroupMenu, { props: { item: item() as never }, global: { stubs } })
  expect(source).toHaveBeenCalledWith(w.props('item'))
  const t = (id: string) => w.find(`[data-testid="gmenu-${id}-g1"]`)
  await t('menu').trigger('click')
  await t('open').trigger('click')
  await t('rename').trigger('click')
  expect(w.findComponent(ColorPicker).props('current')).toBe(2)
  await w.find('.pick').trigger('click')
  await w.find('.more').trigger('click')
  expect(acts.recolor).toHaveBeenCalledWith(4)
  expect(acts.morePalette).toHaveBeenCalled()
  expect(t('action').attributes('disabled')).toBeDefined()
  expect(t('action').attributes('title')).toBe('why')
  acts.actionTitle.value = ''
  await nextTick()
  await t('action').trigger('click')
  await t('pin').trigger('click')
  await t('freeze').trigger('click')
  expect(w.text()).toContain('note.pin')
  expect(w.text()).toContain('note.freeze')
  await w.find('[data-testid="gmenu-move-g1-c2"]').trigger('click')
  expect(acts.moveTo).toHaveBeenCalledWith('c2')
  const merges = w.findAll('[data-testid^="gmenu-merge-g1-"]')
  expect(merges[0]!.text()).toBe(`${'x'.repeat(48)}... (2)`)
  expect(merges[1]!.text()).toBe('short (1)')
  await merges[0]!.trigger('click')
  expect(acts.mergeInto).toHaveBeenCalledWith('g2')
  expect(t('dissolve').attributes('disabled')).toBeUndefined()
  expect(t('dissolve').attributes('title')).toBeUndefined()
  await t('dissolve').trigger('click')
  for (const k of ['open', 'rename', 'toAction', 'togglePin', 'toggleFreeze', 'dissolve'] as const)
    expect(acts[k]).toHaveBeenCalled()
  await w.find('.cd').trigger('click')
  expect(acts.doDissolve).toHaveBeenCalled()
  await w.find('.cd').trigger('contextmenu')
  expect(acts.dissolveAsk.value).toBe(true)
})

it('GroupMenu shows the pinned and frozen states and hides actions that do not apply', async () => {
  const acts = actions(() => true)
  G({ useGroupActions: () => acts })
  const w = mount(GroupMenu, {
    props: { item: item({ pinned: true, frozen: true }, []) as never },
    global: { stubs },
  })
  expect(w.text()).toContain('note.unpin')
  expect(w.text()).toContain('note.unfreeze')
  expect(w.findComponent(ColorPicker).props('current')).toBeNull()
  const d = w.find('[data-testid="gmenu-dissolve-g1"]')
  expect(d.attributes('disabled')).toBeDefined()
  expect(d.attributes('title')).toBe('error.frozen')
  const none = mount(GroupMenu, { props: { item: item() as never }, global: { stubs } })
  const bare = actions(() => false)
  G({ useGroupActions: () => bare })
  const w2 = mount(GroupMenu, { props: { item: item() as never }, global: { stubs } })
  expect(w2.findAll('button.dd-item')).toHaveLength(1)
  expect(w2.find('.cp').exists()).toBe(false)
  expect(none.find('.cp').exists()).toBe(true)
})

const entries = [
  { id: 'e1', at: 1, kind: 'add', columnId: 'c1', text: 'one', by: 'Ann' },
  { id: 'e2', at: 2, kind: 'add', columnId: 'h', text: 'two' },
]
function historyBoard() {
  return reactive({
    snapshot: {} as object | null,
    hiddenColumns: [{ id: 'h' }],
    access: { canSteer: true },
    commands: { history: () => entries, rewind: vi.fn() },
  })
}

it('HistoryPanel lists the log newest first and restores one entry', async () => {
  const board = historyBoard()
  const push = vi.fn()
  G({ useBoardStore: () => board, useToasts: () => ({ push }), formatClock: (at: number) => `c${at}` })
  const w = mount(HistoryPanel, { global: { stubs } })
  const rows = w.findAll('[data-testid="history-entry"]')
  expect(rows[0]!.text()).toContain('c2')
  expect(rows[0]!.text()).toContain('"name":"common.anonymous","text":"history.hidden"')
  expect(rows[1]!.text()).toContain('"name":"Ann"')
  const ask = () => w.findAll('[data-testid="history-restore"]')[0]!.trigger('click')
  const confirm = () => w.find('.cd').trigger('click')
  await w.find('.cd').trigger('contextmenu')
  await w.find('.cd').trigger('contextmenu')

  await confirm()
  expect(board.commands.rewind).not.toHaveBeenCalled()

  const outs = [
    { result: { ok: false, error: 'limit-reached' } },
    { result: { ok: false, error: 'other' } },
    { result: { ok: true }, sent: 0 },
    { result: { ok: true }, sent: 2, skipped: 1 },
    { result: { ok: true }, sent: 3, skipped: 0 },
  ]
  const expected = [
    ['history.tooMany', 'warn'],
    ['history.failed', 'warn'],
    ['history.restored.none', 'info'],
    ['history.restored.partial:{"n":2,"skipped":1}', 'ok'],
    ['history.restored:{"n":3,"skipped":0}', 'ok'],
  ]
  for (const [i, out] of outs.entries()) {
    board.commands.rewind.mockReturnValueOnce(out)
    await ask()
    await confirm()
    expect(push).toHaveBeenLastCalledWith(...expected[i]!)
  }
  expect(board.commands.rewind).toHaveBeenCalledWith('e2')
})

it('HistoryPanel is empty without a snapshot and hides restore for non-facilitators', async () => {
  const board = historyBoard()
  G({ useBoardStore: () => board, useToasts: () => ({ push: vi.fn() }), formatClock: () => '' })
  const w = mount(HistoryPanel, { global: { stubs } })
  board.access.canSteer = false
  await nextTick()
  expect(w.find('[data-testid="history-restore"]').exists()).toBe(false)
  board.snapshot = null
  await nextTick()
  expect(w.find('.panel-empty').text()).toBe('history.empty')
})
