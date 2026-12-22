// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AgentsDialog from '../app/components/AgentsDialog.vue'
import BoardFilter from '../app/components/BoardFilter.vue'
import FilePreview from '../app/components/FilePreview.vue'
import NameDialog from '../app/components/NameDialog.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open'],
  emits: ['update:open'],
  template:
    '<div class="dlg"><button class="shut" @click="$emit(\'update:open\', false)" /><slot /><slot name="footer" /></div>',
}
const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button class="tg" @click="$emit(\'update:modelValue\', !modelValue)" />',
}
const CheckPill = {
  props: ['modelValue'],
  emits: ['update:modelValue', 'change'],
  template: '<button class="cp" @click="$emit(\'update:modelValue\', !modelValue); $emit(\'change\')" />',
}
const JsonNode = {
  props: ['value', 'name', 'depth'],
  template: '<i class="jn" :data-name="name" :data-depth="depth" />',
}

const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const identity = reactive<Record<string, unknown>>({})
const push = vi.fn()
const copy = vi.fn()

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string, p?: Record<string, unknown>) => (p ? `${k}${JSON.stringify(p)}` : k) }))
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useIdentityStore', () => identity)
  vi.stubGlobal('useToasts', () => ({ push }))
  vi.stubGlobal('useExportAction', () => ({ copy }))
})

// ---- FilePreview
const preview = (file: Record<string, unknown>) =>
  mount(FilePreview, {
    props: { file: { mime: 'x', content: '', ...file } as never },
    global: { stubs: { Icon, JsonNode } },
  })

it('FilePreview shows html and markdown in a sandboxed frame', () => {
  const w = preview({ name: 'a.html', content: '<p>hi</p>', encrypted: true })
  const frame = w.get('[data-testid=file-preview-frame]')
  expect(frame.attributes('sandbox')).toBe('')
  expect(w.get('[data-testid=file-preview-encrypted]').text()).toBe('exportAction.encrypted')
  expect(preview({ name: 'a.md', content: '# T' }).find('[data-testid=file-preview-frame]').exists()).toBe(true)
})

it('FilePreview shows a csv and a tsv as a capped table', () => {
  const csv = 'h1,h2\n' + Array.from({ length: 302 }, (_, i) => `a${i},b${i}`).join('\n')
  const w = preview({ name: 'a.csv', content: csv })
  expect(w.findAll('th').map((x) => x.text())).toEqual(['h1', 'h2'])
  expect(w.findAll('tbody tr')).toHaveLength(300)
  expect(w.text()).toContain('exportHub.preview.moreRows')
  expect(w.get('[data-testid=file-preview-encrypted]').text()).toBe('exportAction.plain')
  const tsv = preview({ name: 'a.tsv', content: 'x\ty\n1\t2' })
  expect(tsv.findAll('td').map((x) => x.text())).toEqual(['1', '2'])
  expect(tsv.text()).not.toContain('moreRows')
  const empty = preview({ name: 'a.csv', content: '' })
  expect(empty.find('thead').exists()).toBe(false)
})

it('FilePreview folds json, bad json and json lines', () => {
  const ok = preview({ name: 'a.json', content: '{"a":1}' })
  expect(ok.get('.jn').attributes('data-depth')).toBe('0')
  expect(ok.get('.jn').attributes('data-name')).toBe('')
  const bad = preview({ name: 'a.json', content: '{nope' })
  expect(bad.findAll('.jn')).toHaveLength(1)
  const lines = preview({ name: 'a.jsonl', content: '{"a":1}\n{"b":2}' })
  expect(lines.findAll('.jn').map((n) => n.attributes('data-name'))).toEqual(['1', '2'])
  expect(lines.get('.jn').attributes('data-depth')).toBe('1')
})

it('FilePreview handles opaque, binary and text files and emits back and save', async () => {
  expect(preview({ name: 'a.retro', opaque: true }).find('[data-testid=file-preview-opaque]').exists()).toBe(true)
  expect(
    preview({ name: 'a.sqlite', content: new Uint8Array(3) })
      .find('[data-testid=file-preview-binary]')
      .exists(),
  ).toBe(true)
  const w = preview({ name: 'a.txt', content: 'plain' })
  expect(w.get('[data-testid=file-preview-text]').text()).toBe('plain')
  await w.get('[data-testid=file-preview-back]').trigger('click')
  await w.get('[data-testid=file-preview-save]').trigger('click')
  expect(w.emitted('back')).toHaveLength(1)
  expect(w.emitted('save')).toHaveLength(1)
})

// ---- NameDialog
const mountName = () => mount(NameDialog, { global: { stubs: { BaseDialog, CheckPill, Icon } } })

it('NameDialog loads the identity on open, follows the name and saves', async () => {
  const set = vi.fn()
  const updateIdentity = vi.fn()
  const close = vi.fn()
  Object.assign(ui, { dialog: null, close })
  Object.assign(identity, { name: '', named: false, showName: false, set, identity: { id: 1 } })
  Object.assign(board, { updateIdentity })
  const w = mountName()
  await w.get('.shut').trigger('click')
  expect(close).not.toHaveBeenCalled()
  ui.dialog = 'name'
  await flushPromises()
  const input = w.get('[data-testid=name-input]')
  await input.setValue('Ada')
  await flushPromises()
  await w.get('form').trigger('submit')
  expect(set).toHaveBeenCalledWith({ name: 'Ada', showName: true })
  expect(updateIdentity).toHaveBeenCalledWith({ id: 1 })
  expect(close).toHaveBeenCalledTimes(1)
  await w.get('.shut').trigger('click')
  expect(close).toHaveBeenCalledTimes(2)
  ui.dialog = null
  await flushPromises()
})

it('NameDialog keeps a saved choice and a manual toggle', async () => {
  const set = vi.fn()
  Object.assign(ui, { dialog: null, close: vi.fn() })
  Object.assign(identity, { name: 'Bo', named: true, showName: false, set, identity: {} })
  Object.assign(board, { updateIdentity: vi.fn() })
  const w = mountName()
  ui.dialog = 'name'
  await flushPromises()
  await w.get('[data-testid=name-input]').setValue('Bob')
  await w.get('form').trigger('submit')
  expect(set).toHaveBeenLastCalledWith({ name: 'Bob', showName: false })
  await w.get('.cp').trigger('click')
  await w.get('form').trigger('submit')
  expect(set).toHaveBeenLastCalledWith({ name: 'Bob', showName: true })
})

// ---- BoardFilter
const filter = () => ({ text: '', colors: [] as number[], author: null as string | null, voted: false })
const mountFilter = () => mount(BoardFilter, { attachTo: document.body, global: { stubs: { Icon, ToggleSwitch } } })

it('BoardFilter edits text, colours, author and voted, and closes', async () => {
  ui.filter = filter()
  ui.resetFilter = vi.fn()
  ui.filterOpen = true
  board.snapshot = {
    notes: [
      { id: 1, author: 'zed', text: 'a', colorIdx: 0 },
      { id: 2, author: 'amy', text: 'b' },
      { id: 3, author: 'amy', text: 'c' },
      { id: 4, text: 'd' },
    ],
  }
  const w = mountFilter()
  expect(document.activeElement?.getAttribute('data-testid')).toBe('filter-text')
  expect(w.get('[data-testid=filter-count]').text()).toBe('')
  await w.get('[data-testid=filter-text]').setValue('b')
  expect((ui.filter as { text: string }).text).toBe('b')
  await w.get('[data-testid=filter-color-1]').trigger('click')
  expect((ui.filter as { colors: number[] }).colors).toEqual([1])
  await w.get('[data-testid=filter-color-1]').trigger('click')
  expect((ui.filter as { colors: number[] }).colors).toEqual([])
  const sel = w.get('[data-testid=filter-author]')
  expect(sel.findAll('option').map((o) => o.text())).toEqual(['filter.anyAuthor', 'amy', 'zed'])
  await sel.setValue('amy')
  expect((ui.filter as { author: string | null }).author).toBe('amy')
  await sel.setValue('')
  expect((ui.filter as { author: string | null }).author).toBeNull()
  await w.get('.tg').trigger('click')
  expect((ui.filter as { voted: boolean }).voted).toBe(true)
  await w.get('[data-testid=filter-text]').trigger('keydown.esc')
  expect(ui.resetFilter).toHaveBeenCalledTimes(1)
  expect(ui.filterOpen).toBe(false)
  ui.filterOpen = true
  await w.get('[data-testid=filter-close]').trigger('click')
  expect(ui.resetFilter).toHaveBeenCalledTimes(2)
  expect(w.get('[data-testid=filter-count]').text()).toContain('filter.count')
})

it('BoardFilter works without a snapshot and hides the author select', () => {
  ui.filter = filter()
  board.snapshot = null
  const w = mountFilter()
  expect(w.find('[data-testid=filter-author]').exists()).toBe(false)
})

// ---- AgentsDialog
const mountAgents = () => mount(AgentsDialog, { global: { stubs: { BaseDialog, ToggleSwitch, Icon } } })

it('AgentsDialog invites an agent, copies the link and reports a failure', async () => {
  const close = vi.fn()
  const inviteAgent = vi.fn().mockResolvedValueOnce(null).mockResolvedValue('frag')
  Object.assign(ui, { dialog: 'agents', close })
  Object.assign(board, { inviteAgent, snapshot: null, changeAgent: vi.fn() })
  const w = mountAgents()
  expect(w.find('[data-testid=agent-sessions]').exists()).toBe(false)
  expect((w.get('[data-testid=agent-create]').element as HTMLButtonElement).disabled).toBe(true)
  await w.get('[data-testid=agent-name]').setValue(' Bot ')
  await w.get('[data-testid=agent-scope-read]').trigger('click')
  expect((w.get('[data-testid=agent-create]').element as HTMLButtonElement).disabled).toBe(false)
  await w.get('[data-testid=agent-scope-read]').trigger('click')
  await w.get('[data-testid=agent-form]').trigger('submit')
  await flushPromises()
  expect(push).toHaveBeenCalledWith('agents.failed', 'warn')
  expect(w.find('[data-testid=agent-result]').exists()).toBe(false)
  await w.get('[data-testid=agent-form]').trigger('submit')
  await flushPromises()
  expect(inviteAgent).toHaveBeenLastCalledWith({
    name: 'Bot',
    scopes: expect.arrayContaining(['read', 'idea', 'feedback']),
    maxIdeas: 5,
    minutes: 30,
  })
  const link = w.get('[data-testid=agent-link]')
  expect((link.element as HTMLInputElement).value).toBe(`${window.location.origin}/boards#frag`)
  await link.trigger('focus')
  await w.get('[data-testid=agent-copy]').trigger('click')
  expect(copy).toHaveBeenCalledWith({ text: `${window.location.origin}/boards#frag`, done: 'share.copied' })
  await w.get('.shut').trigger('click')
  expect(close).toHaveBeenCalledTimes(1)
})

it('AgentsDialog validates the limits', async () => {
  Object.assign(ui, { dialog: 'agents', close: vi.fn() })
  Object.assign(board, { snapshot: null })
  const w = mountAgents()
  await w.get('[data-testid=agent-name]').setValue('x')
  const btn = () => (w.get('[data-testid=agent-create]').element as HTMLButtonElement).disabled
  await w.get('[data-testid=agent-max]').setValue(-1)
  expect(btn()).toBe(true)
  await w.get('[data-testid=agent-max]').setValue(100000)
  expect(btn()).toBe(true)
  await w.get('[data-testid=agent-max]').setValue(3)
  await w.get('[data-testid=agent-minutes]').setValue(0)
  expect(btn()).toBe(true)
  await w.get('[data-testid=agent-minutes]').setValue(5)
  expect(btn()).toBe(false)
})

it('AgentsDialog lists sessions, extends and stops them, and ticks the clock', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
  const now = Date.now()
  const changeAgent = vi.fn()
  Object.assign(ui, { dialog: 'other', close: vi.fn() })
  Object.assign(board, {
    changeAgent,
    snapshot: {
      agents: [
        { key: 'a', name: 'Live', exp: now + 20 * 60_000, used: 1, maxIdeas: 5, revoked: false },
        { key: 'b', name: 'Done', exp: now - 1000, used: 2, maxIdeas: 5, revoked: false },
        { key: 'c', name: 'Off', exp: now + 60_000, used: 0, maxIdeas: 5, revoked: true },
      ],
    },
  })
  const w = mountAgents()
  await w.get('.shut').trigger('click')
  expect(ui.close).not.toHaveBeenCalled()
  const rows = w.findAll('[data-testid=agent-session]')
  expect(rows[0]!.text()).toContain('agents.left{"n":20}')
  expect(rows[1]!.text()).toContain('agents.ended')
  expect(rows[2]!.text()).toContain('agents.stopped')
  expect(rows[2]!.find('button').exists()).toBe(false)
  await rows[0]!.get('[data-testid=agent-extend]').trigger('click')
  expect(changeAgent).toHaveBeenLastCalledWith('a', { t: 'extend', minutes: 30 })
  await rows[1]!.get('[data-testid=agent-extend]').trigger('click')
  expect(changeAgent).toHaveBeenLastCalledWith('b', { t: 'extend', minutes: 10 })
  await rows[0]!.get('[data-testid=agent-stop]').trigger('click')
  expect(changeAgent).toHaveBeenLastCalledWith('a', { t: 'stop' })
  vi.advanceTimersByTime(10_000)
  await flushPromises()
  expect(w.findAll('[data-testid=agent-session]')[0]!.text()).toContain('agents.left{"n":20}')
  w.unmount()
})
