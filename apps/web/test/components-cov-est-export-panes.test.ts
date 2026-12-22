// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import BackupPane from '../app/components/export/BackupPane.vue'
import PokerExportExtras from '../app/components/export/PokerExportExtras.vue'
import PokerReportPane from '../app/components/export/PokerReportPane.vue'
import ReportPane from '../app/components/export/ReportPane.vue'
import RepoPane from '../app/components/export/RepoPane.vue'
import { built, ExportAction, Icon, t, vueGlobals } from './components-cov-est-export-env'

const reportHtml = vi.hoisted(() => vi.fn(() => '<plain/>'))
const encryptedReport = vi.hoisted(() => vi.fn(async () => '<sealed/>'))
const pokerHtml = vi.hoisted(() => vi.fn(() => '<poker/>'))
const encryptedPoker = vi.hoisted(() => vi.fn(async () => '<poker-sealed/>'))
vi.mock('@retroboard/exporters', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  toReportHtml: reportHtml,
  toEncryptedReportHtml: encryptedReport,
}))
vi.mock('@retroboard/exporters/poker', () => ({
  toPokerReportHtml: pokerHtml,
  toEncryptedPokerReportHtml: encryptedPoker,
}))

const board = reactive<Record<string, unknown>>({})
const push = vi.fn()

enableAutoUnmount(afterEach)
beforeEach(() => {
  vueGlobals()
  vi.clearAllMocks()
  built.length = 0
  vi.stubGlobal('useT', () => ({ t }))
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useToasts', () => ({ push }))
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, {
    settings: { title: 'My Retro' },
    snapshot: { settings: { s: 1 }, columns: [], notes: [], groups: [], actions: [] },
    canUseBoardFile: () => true,
    exportBoardFile: vi.fn(async () => 'TEXT'),
    importBoardFile: vi.fn(async () => 3),
  })
})

const stubs = { Icon, ExportAction }

it('backup: builds the board file and the JSON copy, even without a title or data', async () => {
  const w = mount(BackupPane, { props: { passphrase: 'p' }, global: { stubs } })
  await w.find('[data-testid=export-retro]').trigger('click')
  await w.find('[data-testid=export-backup-json]').trigger('click')
  await flushPromises()
  expect(built[0]).toMatchObject({ content: 'TEXT', opaque: true, encrypted: true })
  expect((built[0] as { name: string }).name).toMatch(/^my-retro-.*\.retro$/)
  expect(built[1]).toMatchObject({ content: expect.stringContaining('"settings"'), mime: 'application/json' })
  expect(w.emitted('staged')).toHaveLength(2)
  board.exportBoardFile = vi.fn(async () => null)
  board.snapshot = null
  board.settings = null
  await w.find('[data-testid=export-retro]').trigger('click')
  await w.find('[data-testid=export-backup-json]').trigger('click')
  await flushPromises()
  expect(built.slice(2)).toEqual([null, null])
})

it('backup: a board without settings gets a nameless file name', async () => {
  board.settings = null
  const w = mount(BackupPane, { props: { passphrase: '' }, global: { stubs } })
  await w.find('[data-testid=export-retro]').trigger('click')
  await w.find('[data-testid=export-backup-json]').trigger('click')
  await flushPromises()
  expect((built[0] as { name: string }).name).toMatch(/^retro-.*\.retro$/)
  expect((built[1] as { name: string }).name).toMatch(/^retro-backup-.*\.json$/)
})

it('backup: no board file when the board cannot use one', () => {
  board.canUseBoardFile = () => false
  const w = mount(BackupPane, { props: { passphrase: '' }, global: { stubs } })
  expect(w.find('[data-testid=export-retro]').exists()).toBe(false)
})

it('backup: restore says how many notes came back, or that the file is invalid', async () => {
  const w = mount(BackupPane, { props: { passphrase: '' }, global: { stubs }, attachTo: document.body })
  const input = w.find('[data-testid=import-retro-input]')
  const click = vi.spyOn(input.element as HTMLInputElement, 'click')
  await w.find('[data-testid=import-retro]').trigger('click')
  expect(click).toHaveBeenCalled()
  const pick = async (files: File[]) => {
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  await pick([])
  expect(push).not.toHaveBeenCalled()
  await pick([new File(['x'], 'a.retro')])
  expect(board.importBoardFile).toHaveBeenCalledWith('x')
  expect(push).toHaveBeenLastCalledWith('boardFile.restored{"n":3}', 'ok')
  board.importBoardFile = vi.fn(async () => null)
  await pick([new File(['y'], 'b.retro')])
  expect(push).toHaveBeenLastCalledWith('boardFile.invalid', 'warn')
})

const report = { r: 1 } as never
const ReportView = { props: ['report', 'actionsOnly'], template: '<i class="rv" />' }
const reportStubs = { ...stubs, ReportView, RotiVote: { template: '<i class="roti" />' } }

it('report pane: plain, sealed and refused-passphrase files; the settings title may be missing', async () => {
  const w = mount(ReportPane, {
    props: { report, actionsOnly: false, passphrase: '' },
    global: { stubs: reportStubs },
  })
  expect(w.find('.roti').exists()).toBe(true)
  await w.find('[data-testid=report-download]').trigger('click')
  expect(built[0]).toMatchObject({ content: '<plain/>', mime: 'text/html' })
  expect((built[0] as { name: string }).name).toMatch(/^my-retro-report-.*\.html$/)
  expect(reportHtml).toHaveBeenCalledWith(report, expect.anything(), { actionsOnly: false })
  await w.setProps({ passphrase: 'abc' })
  await w.find('[data-testid=report-download]').trigger('click')
  expect(built[1]).toMatchObject({ content: '', name: expect.stringMatching(/\.html$/) })
  expect(encryptedReport).not.toHaveBeenCalled()
  board.settings = null
  await w.setProps({ passphrase: 'long enough passphrase', actionsOnly: true })
  await w.find('[data-testid=report-download]').trigger('click')
  await flushPromises()
  expect(built[2]).toMatchObject({ content: '<sealed/>', opaque: true, encrypted: true })
  expect((built[2] as { name: string }).name).toMatch(/^retro-actions-report-.*-encrypted\.html$/)
  expect(w.find('.roti').exists()).toBe(false)
})

it('report pane: print shows a copy under the print flag, then removes both', async () => {
  const print = vi.fn(() => {
    expect(document.documentElement.dataset.print).toBe('report')
    expect(document.querySelector('.report-print')).not.toBeNull()
  })
  vi.stubGlobal('print', print)
  const w = mount(ReportPane, {
    props: { report, actionsOnly: false, passphrase: '' },
    global: { stubs: reportStubs },
    attachTo: document.body,
  })
  await w.find('[data-testid=report-print]').trigger('click')
  await flushPromises()
  expect(print).toHaveBeenCalledOnce()
  expect(document.documentElement.dataset.print).toBeUndefined()
  expect(w.find('.report-print').exists()).toBe(false)
})

const session = { title: 'Sprint', stories: [] } as never
const PokerReportView = { props: ['session'], template: '<i class="prv" />' }
const pokerStubs = { ...stubs, PokerReportView }

it('poker report pane: plain, refused and sealed files', async () => {
  const w = mount(PokerReportPane, { props: { session, passphrase: '' }, global: { stubs: pokerStubs } })
  await w.find('[data-testid=report-download]').trigger('click')
  expect(built[0]).toMatchObject({ content: '<poker/>' })
  expect((built[0] as { name: string }).name).toMatch(/^sprint-report-.*\.html$/)
  await w.setProps({ passphrase: 'abc' })
  await w.find('[data-testid=report-download]').trigger('click')
  expect(built[1]).toMatchObject({ content: '' })
  await w.setProps({ passphrase: 'long enough passphrase' })
  await w.find('[data-testid=report-download]').trigger('click')
  await flushPromises()
  expect(built[2]).toMatchObject({ content: '<poker-sealed/>', opaque: true, encrypted: true })
  expect((built[2] as { name: string }).name).toMatch(/-encrypted\.html$/)
  expect(w.emitted('staged')).toHaveLength(3)
})

it('poker report pane: print shows a copy under the print flag', async () => {
  const print = vi.fn(() => expect(document.querySelector('.report-print .prv')).not.toBeNull())
  vi.stubGlobal('print', print)
  const w = mount(PokerReportPane, {
    props: { session, passphrase: '' },
    global: { stubs: pokerStubs },
    attachTo: document.body,
  })
  await w.find('[data-testid=report-print]').trigger('click')
  await flushPromises()
  expect(print).toHaveBeenCalledOnce()
  expect(document.documentElement.dataset.print).toBeUndefined()
})

const repo = (over: Record<string, unknown> = {}) =>
  mount(RepoPane, {
    props: { title: 'Team', markdown: '# md', json: '{"j":1}', actionsOnly: false, passphrase: '', ...over },
    global: { stubs },
  })

it('repo pane: Markdown then JSON, the snippet follows the saved name', async () => {
  const w = repo()
  expect(w.find('[data-testid=export-preview]').text()).toBe('# md')
  expect(w.find('[data-testid=repo-snippet]').text()).toContain('team-')
  await w.find('[data-testid=export-repo]').trigger('click')
  expect(built[0]).toMatchObject({ content: '# md', mime: 'text/markdown' })
  await w.find('[data-testid=repo-format-json]').trigger('click')
  expect(w.find('[data-testid=repo-format-json]').attributes('aria-pressed')).toBe('true')
  expect(w.find('[data-testid=export-preview]').text()).toBe('{"j":1}')
  await w.find('[data-testid=export-repo]').trigger('click')
  expect(built[1]).toMatchObject({ content: '{"j":1}', mime: 'application/json' })
  await w.find('[data-testid=repo-snippet-copy]').trigger('click')
  expect(built[2]).toEqual({ text: `${w.find('[data-testid=repo-snippet]').text()}\n` })
})

it('repo pane: actions suffix and sealed extension with a passphrase', async () => {
  const plain = repo({ actionsOnly: true })
  await plain.find('[data-testid=export-repo]').trigger('click')
  expect((built[0] as { name: string }).name).toMatch(/^team-actions-.*\.md$/)
  const sealed = repo({ passphrase: 'long enough passphrase' })
  expect(sealed.find('[data-testid=repo-snippet]').text()).not.toBe(plain.find('[data-testid=repo-snippet]').text())
  const short = repo({ passphrase: 'abc' })
  expect(short.find('[data-testid=repo-snippet]').text()).toContain('.md')
})

const CheckPill = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: '<button class="cp" @click="$emit(\'update:modelValue\', !modelValue)">{{ label }}</button>',
}
const extras = (dest: string, stories: { key: string | null }[]) =>
  mount(PokerExportExtras, {
    props: {
      dest,
      session: { stories } as never,
      placeholder: 'Story Points',
      voters: false,
      field: 'F',
      'onUpdate:voters': vi.fn(),
      'onUpdate:field': vi.fn(),
    },
    global: { stubs: { CheckPill } },
  })

it('poker extras: voters switch, Jira field, unkeyed count, empty note', async () => {
  const jira = extras('jira', [{ key: null }, { key: 'A-1' }])
  await jira.find('.cp').trigger('click')
  expect(jira.emitted('update:voters')).toEqual([[true]])
  await jira.find('input').setValue('Points')
  expect(jira.emitted('update:field')).toEqual([['Points']])
  expect(jira.find('[data-testid=export-poker-unkeyed]').exists()).toBe(true)
  expect(jira.find('[data-testid=export-poker-empty]').exists()).toBe(false)
  const keyed = extras('jira', [{ key: 'A-1' }])
  expect(keyed.find('[data-testid=export-poker-unkeyed]').exists()).toBe(false)
  const csv = extras('csv', [])
  expect(csv.find('.field-name').exists()).toBe(false)
  expect(csv.find('[data-testid=export-poker-empty]').exists()).toBe(true)
})
