// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ActivityOpened from '../app/components/ActivityOpened.vue'
import AgentConfirmDialog from '../app/components/AgentConfirmDialog.vue'
import BaseDialog from '../app/components/BaseDialog.vue'
import BoardSetupDialog from '../app/components/BoardSetupDialog.vue'
import BrandLogo from '../app/components/BrandLogo.vue'
import ConnDot from '../app/components/ConnDot.vue'
import ExportMenu from '../app/components/ExportMenu.vue'
import HiddenColumns from '../app/components/HiddenColumns.vue'
import LibraryPage from '../app/components/LibraryPage.vue'

vi.mock('~/utils/new-target', () => ({ newTarget: () => '/new' }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const NuxtLink = { props: ['to'], template: '<a :data-to="to"><slot /></a>' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="toggle" :open="true" /><slot :close="close" /></div>',
  setup: () => ({ toggle: vi.fn(), close: vi.fn() }),
}
const closeSpy = vi.fn()
const stubDropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot :close="close" /></div>',
  setup: () => ({ close: closeSpy }),
}
void Dropdown

const ui = { open: vi.fn(), close: vi.fn() }
const agent = reactive<{ pending: { title: string; items: string[] } | null; answer: ReturnType<typeof vi.fn> }>({
  pending: null,
  answer: vi.fn(),
})
const board = reactive({
  hiddenColumns: [{ id: 'c1', title: 'One' }] as { id: string; title: string }[],
  access: { canSteer: true },
  commands: { showColumn: vi.fn() },
})
const headFn = vi.fn()
const theme = { themeId: 'dark', use: vi.fn() }

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string, p?: Record<string, unknown>) => (p ? `${k}${JSON.stringify(p)}` : k) }))
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useAgentStore', () => agent)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useThemeStore', () => theme)
  vi.stubGlobal('useHead', headFn)
  agent.pending = null
  board.hiddenColumns = [{ id: 'c1', title: 'One' }]
  board.access.canSteer = true
})

it('ActivityOpened tells the feed it was opened', () => {
  const w = mount(ActivityOpened)
  expect(w.emitted('opened')).toHaveLength(1)
})

it('ExportMenu opens the export dialog', async () => {
  const w = mount(ExportMenu, { global: { stubs: { Icon } } })
  await w.get('[data-testid=btn-export]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('export')
})

it('BrandLogo links home', () => {
  const w = mount(BrandLogo, { global: { stubs: { NuxtLink, BrandMark: true } } })
  expect(w.get('[data-testid=app-home]').attributes('data-to')).toBe('/')
})

it('ConnDot labels the state', () => {
  const w = mount(ConnDot, { props: { state: 'relay' } })
  expect(w.attributes('data-state')).toBe('relay')
  expect(w.text()).toBe('presence.relay')
})

it('BoardSetupDialog forwards submit and theme changes', async () => {
  const BaseStub = { props: ['open'], template: '<div><slot /></div>' }
  const Form = {
    props: ['themeId'],
    emits: ['update:themeId', 'submit'],
    template: "<button class=\"f\" @click=\"$emit('update:themeId', 'x'); $emit('submit', { a: 1 })\" />",
  }
  const w = mount(BoardSetupDialog, {
    props: { open: true },
    global: { stubs: { BaseDialog: BaseStub, ModeSwitch: true, BoardSetupForm: Form } },
  })
  await w.get('.f').trigger('click')
  expect(theme.use).toHaveBeenCalledWith('x', false)
  expect(w.emitted('submit')![0]).toEqual([{ a: 1 }])
})

it('LibraryPage focuses its heading and sets the title', async () => {
  const w = mount(LibraryPage, {
    attachTo: document.body,
    global: {
      stubs: {
        NuxtLink,
        Icon,
        LibraryList: true,
        LegalLinks: true,
        BrandSky: true,
        AppBar: { template: '<header><slot name="title" /></header>' },
      },
    },
  })
  await flushPromises()
  expect(w.get('header').text()).toBe('brand.name')
  expect(document.activeElement?.tagName).toBe('H1')
  expect(w.get('[data-testid=library-new]').attributes('data-to')).toBe('/new')
  const head = headFn.mock.calls[0]![0] as { title: { value: string } }
  expect(head.title.value).toBe('library.title - RetroBoard')
})

it('AgentConfirmDialog answers through the buttons and the dialog model', async () => {
  const Base = {
    props: ['open'],
    emits: ['update:open'],
    template:
      '<div class="b"><slot /><slot name="footer" /><button class="x" @click="$emit(\'update:open\', false)" /><button class="y" @click="$emit(\'update:open\', true)" /></div>',
  }
  agent.pending = { title: 'Do it', items: ['a', 'b'] }
  const w = mount(AgentConfirmDialog, { global: { stubs: { BaseDialog: Base, Icon } } })
  expect(w.findAll('li')).toHaveLength(2)
  await w.get('[data-testid=agent-decline]').trigger('click')
  await w.get('[data-testid=agent-approve]').trigger('click')
  expect(agent.answer.mock.calls).toEqual([[false], [true]])
  agent.answer.mockClear()
  await w.get('.y').trigger('click')
  expect(agent.answer).not.toHaveBeenCalled()
  await w.get('.x').trigger('click')
  expect(agent.answer).toHaveBeenCalledWith(false)
  agent.pending = null
  await flushPromises()
  expect(w.find('li').exists()).toBe(false)
})

it('HiddenColumns lets a facilitator show one or all columns', async () => {
  board.hiddenColumns = [
    { id: 'c1', title: 'One' },
    { id: 'c2', title: 'Two' },
  ]
  const w = mount(HiddenColumns, { global: { stubs: { Dropdown: stubDropdown, Icon } } })
  await w.get('[data-testid=show-col-c2]').trigger('click')
  expect(board.commands.showColumn).toHaveBeenCalledWith('c2')
  await w.get('[data-testid=show-all-columns]').trigger('click')
  expect(board.commands.showColumn).toHaveBeenCalledWith(null)
  expect(closeSpy).toHaveBeenCalledTimes(2)
  await w.get('[data-testid=hidden-columns-chip]').trigger('click')
})

it('HiddenColumns only lists the titles for a participant, and no show-all for one column', () => {
  board.access.canSteer = false
  const w = mount(HiddenColumns, { global: { stubs: { Dropdown: stubDropdown, Icon } } })
  expect(w.text()).toContain('column.hidden.ask')
  expect(w.find('[data-testid=show-col-c1]').exists()).toBe(false)
  expect(w.text()).toContain('One')
  board.access.canSteer = true
  const w2 = mount(HiddenColumns, { global: { stubs: { Dropdown: stubDropdown, Icon } } })
  expect(w2.find('[data-testid=show-all-columns]').exists()).toBe(false)
})

const dlg = (props: Record<string, unknown>, slots: Record<string, string> = { default: '<p class="in">x</p>' }) =>
  mount(BaseDialog, {
    props: { title: 'T', open: false, ...props },
    slots,
    attachTo: document.body,
    global: { stubs: { Icon } },
  })

it('BaseDialog opens, closes by the button and reports it', async () => {
  const w = dlg({ open: true, closable: true }, { default: '<p class="in">x</p>', footer: '<b class="ft" />' })
  await flushPromises()
  const el = w.get('dialog').element as HTMLDialogElement
  expect(el.open).toBe(true)
  expect(w.find('.ft').exists()).toBe(true)
  expect(w.get('dialog').attributes('style')).toContain('--dlg-w: 520px')
  await w.get('.ui-ibtn').trigger('click')
  await vi.waitFor(() => expect(w.emitted('update:open')).toEqual([[false]]))
})

it('BaseDialog follows the open prop without reporting its own close', async () => {
  const w = dlg({ open: false })
  expect(w.find('.dlg-head').exists()).toBe(false)
  await w.setProps({ open: true })
  const el = w.get('dialog').element as HTMLDialogElement
  expect(el.open).toBe(true)
  await w.setProps({ open: false })
  await vi.waitFor(() => expect(el.open).toBe(false))
  await flushPromises()
  expect(w.emitted('update:open')).toBeUndefined()
})

it('BaseDialog re-syncs when reopened before the close event arrives', async () => {
  const w = dlg({ open: true })
  await flushPromises()
  const el = w.get('dialog').element as HTMLDialogElement
  await w.setProps({ open: false })
  await w.setProps({ open: true })
  await flushPromises()
  await vi.waitFor(() => expect(el.open).toBe(true))
  expect(w.emitted('update:open')).toBeUndefined()
})

it('BaseDialog backdrop click closes only when closable, cancel is blocked when not', async () => {
  const w = dlg({ open: true })
  await flushPromises()
  const el = w.get('dialog').element as HTMLDialogElement
  await w.get('.in').trigger('click')
  expect(el.open).toBe(true)
  await w.get('dialog').trigger('click')
  await vi.waitFor(() => expect(w.emitted('update:open')).toEqual([[false]]))

  const w2 = dlg({ open: true, closable: false })
  await flushPromises()
  const ev = new Event('cancel', { cancelable: true })
  w2.get('dialog').element.dispatchEvent(ev)
  expect(ev.defaultPrevented).toBe(true)
  expect(w2.find('.ui-ibtn').exists()).toBe(false)
  await w2.get('dialog').trigger('click')
  expect((w2.get('dialog').element as HTMLDialogElement).open).toBe(true)
  const w3 = dlg({ open: true })
  const ev3 = new Event('cancel', { cancelable: true })
  w3.get('dialog').element.dispatchEvent(ev3)
  expect(ev3.defaultPrevented).toBe(false)
})
