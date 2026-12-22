// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ActivityFeed from '../app/components/ActivityFeed.vue'
import CheckPill from '../app/components/CheckPill.vue'
import ConfirmDialog from '../app/components/ConfirmDialog.vue'
import JsonNode from '../app/components/JsonNode.vue'
import KeyCap from '../app/components/KeyCap.vue'
import LegalPage from '../app/components/LegalPage.vue'
import TurnBar from '../app/components/TurnBar.vue'

vi.mock('~/i18n', () => ({ td: (k: string) => `td:${k}` }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const Dropdown = {
  template:
    '<div><slot name="trigger" :toggle="() => $emit(\'toggled\')" :open="true" /><slot :close="() => {}" /></div>',
}
const ActivityOpened = { emits: ['opened'], template: '<button class="opened" @click="$emit(\'opened\')" />' }
const stubs = { Icon, BaseDialog, NuxtLink, Dropdown, ActivityOpened, LegalLinks: true }

const G = (o: Record<string, unknown>) => {
  for (const [k, v] of Object.entries(o)) vi.stubGlobal(k, v)
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  G({
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    computed,
  })
})
afterEach(() => vi.unstubAllGlobals())

it('CheckPill reflects and updates its model, with a custom or default icon', async () => {
  const w = mount(CheckPill, {
    props: {
      label: 'Go',
      modelValue: true,
      'onUpdate:modelValue': (v: boolean | undefined) => w.setProps({ modelValue: v }),
    },
    attrs: { 'data-testid': 'cp' },
    global: { stubs: { Icon } },
  })
  expect(w.classes()).toContain('on')
  expect(w.find('i').attributes('data-icon')).toBe('lucide:check')
  const input = w.find('[data-testid="cp"]')
  await input.setValue(false)
  expect(w.emitted('update:modelValue')?.[0]).toEqual([false])
  expect(w.classes()).not.toContain('on')
  await w.setProps({ icon: 'lucide:x' })
  expect(w.find('i').attributes('data-icon')).toBe('lucide:x')
})

it('KeyCap shows only with shortcuts and hints on', () => {
  const s = reactive({ s: { shortcuts: true, keyHints: true } })
  G({ useSettingsStore: () => s })
  const w = mount(KeyCap, { props: { k: 'N' } })
  expect(w.text()).toBe('N')
  s.s.keyHints = false
  return nextTick().then(() => expect(w.find('[data-testid="keycap"]').exists()).toBe(false))
})

it('JsonNode folds objects and arrays and prints scalars', () => {
  const w = mount(JsonNode, { props: { value: { a: [1, 'x'], b: null, c: {} } } })
  expect(w.find('details').attributes('open')).toBeDefined()
  expect(w.text()).toContain('{3}')
  expect(w.text()).toContain('[2]')
  expect(w.text()).toContain('a:')
  expect(w.text()).toContain('"x"')
  expect(w.text()).toContain('null')
  const nested = w.findAll('details')[1]!
  expect(nested.attributes('open')).toBeUndefined()
  const bare = mount(JsonNode, { props: { value: 5 } })
  expect(bare.find('.leaf').text()).toBe('5')
  expect(bare.find('.k').exists()).toBe(false)
  const bareList = mount(JsonNode, { props: { value: [] } })
  expect(bareList.text()).toBe('[0]')
})

it('ConfirmDialog confirms and cancels with default and custom labels', async () => {
  const w = mount(ConfirmDialog, { props: { open: true, title: 'T', message: 'M' }, global: { stubs } })
  expect(w.text()).toContain('common.confirm')
  expect(w.find('[data-testid="confirm"]').classes()).toContain('btn-primary')
  expect(w.findAll('i')[1]!.attributes('data-icon')).toBe('lucide:check')
  await w.find('[data-testid="confirm"]').trigger('click')
  expect(w.emitted('confirm')).toHaveLength(1)
  expect(w.emitted('update:open')?.[0]).toEqual([false])
  await w.find('.btn-ghost').trigger('click')
  expect(w.emitted('update:open')).toHaveLength(2)
  w.findComponent(BaseDialog).vm.$emit('update:open', true)
  expect(w.emitted('update:open')?.[2]).toEqual([true])
  await w.setProps({ danger: true, confirmLabel: 'Del', confirmIcon: 'lucide:zap' })
  expect(w.find('[data-testid="confirm"]').classes()).toContain('btn-danger')
  expect(w.text()).toContain('Del')
  expect(w.findAll('i')[1]!.attributes('data-icon')).toBe('lucide:zap')
  await w.setProps({ confirmIcon: undefined })
  expect(w.findAll('i')[1]!.attributes('data-icon')).toBe('lucide:trash')
})

it('LegalPage lists sections and bullets and sets the head and share text', () => {
  const useHead = vi.fn()
  const useShareText = vi.fn()
  G({ useHead, useShareText, useOperator: () => ({ legalText: (k: string) => `lt:${k}` }) })
  const w = mount(LegalPage, {
    props: { doc: 'privacy', sections: [{}, { bullets: 2 }] },
    global: { stubs },
  })
  expect(w.find('[data-testid="page-privacy"]').exists()).toBe(true)
  expect(w.findAll('section')).toHaveLength(2)
  expect(w.findAll('li')).toHaveLength(2)
  expect(w.find('[data-testid="privacy-2-2"]').text()).toBe('lt:privacy.2.li.2')
  expect(w.find('h1').text()).toBe('td:privacy.title')
  expect(useHead.mock.calls[0]![0].title.value).toBe('td:privacy.title - RetroBoard')
  const [title, lead] = useShareText.mock.calls[0]!
  expect(title()).toBe('td:privacy.title - RetroBoard')
  expect(lead()).toBe('td:privacy.lead')
})

it('ActivityFeed lists entries, unread badge and marks read when opened', async () => {
  const activity = reactive({
    unread: 2,
    entries: [
      { id: 1, at: 1, kind: 'published' },
      { id: 2, at: 2, kind: 'phase', phase: 'vote', name: 'Ann', ticket: 'T', card: 'C' },
      { id: 3, at: 3, kind: 'phase' },
    ] as Record<string, unknown>[],
    markRead: vi.fn(),
  })
  G({
    useActivityStore: () => activity,
    formatClock: (at: number) => `clock${at}`,
    publishLabel: (e: { id: number }) => `pub${e.id}`,
  })
  const w = mount(ActivityFeed, { global: { stubs } })
  expect(w.find('[data-testid="activity-unread"]').text()).toBe('2')
  expect(w.find('button.icon-btn').attributes('aria-label')).toBe('activity.unread:{"n":2}')
  const rows = w.findAll('.panel-row')
  expect(rows[0]!.text()).toBe('clock1pub1')
  expect(rows[1]!.text()).toContain('activity.phase:{"phase":"agenda.phase.vote","name":"Ann","ticket":"T","card":"C"}')
  expect(rows[2]!.text()).toContain('"phase":"","name":"common.anonymous","ticket":"","card":""')
  await w.find('.opened').trigger('click')
  expect(activity.markRead).toHaveBeenCalled()
  await w.find('button.icon-btn').trigger('click')
  activity.unread = 0
  activity.entries = []
  await nextTick()
  expect(w.find('[data-testid="activity-unread"]').exists()).toBe(false)
  expect(w.find('button.icon-btn').attributes('aria-label')).toBe('activity.title')
  expect(w.find('.panel-empty').text()).toBe('activity.empty')
})

it('TurnBar steers between visible columns and stops the turns', async () => {
  const board = reactive({
    columns: [
      { id: 'a', title: 'A' },
      { id: 'h', title: 'H', hidden: true },
      { id: 'b', title: 'B' },
    ],
    snapshot: { turn: 'a' } as { turn: string | null } | null,
    access: { canSteer: true },
    commands: { setTurn: vi.fn() },
  })
  G({ useBoardStore: () => board })
  const w = mount(TurnBar, { global: { stubs } })
  expect(w.text()).toContain('1/2')
  expect(w.find('[data-testid="turn-prev"]').attributes('disabled')).toBeDefined()
  await w.find('[data-testid="turn-next"]').trigger('click')
  expect(board.commands.setTurn).toHaveBeenCalledWith('b')
  await w.find('[data-testid="turn-stop"]').trigger('click')
  expect(board.commands.setTurn).toHaveBeenCalledWith(null)
  board.snapshot = { turn: 'b' }
  await nextTick()
  expect(w.find('[data-testid="turn-next"]').attributes('disabled')).toBeDefined()
  await w.find('[data-testid="turn-prev"]').trigger('click')
  expect(board.commands.setTurn).toHaveBeenCalledWith('a')
  await w.find('[data-testid="turn-next"]').element.dispatchEvent(new Event('click'))
  expect(board.commands.setTurn).toHaveBeenCalledTimes(3)
  board.access.canSteer = false
  await nextTick()
  expect(w.find('[data-testid="turn-prev"]').exists()).toBe(false)
  board.snapshot = null
  await nextTick()
  expect(w.find('[data-testid="turn-bar"]').exists()).toBe(false)
})
