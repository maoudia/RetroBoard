// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Loose } from './nuxt-env'
import { ExportAction, Icon, built, vueGlobals } from './components-cov-est-export-env'

vueGlobals()

const label = (n: string) => (k: string, p?: Record<string, unknown>) => `${n}:${k}${p ? JSON.stringify(p) : ''}`
vi.mock('~/i18n', () => ({ td: (k: string, p?: Record<string, unknown>) => `td:${k}${p ? JSON.stringify(p) : ''}` }))
vi.mock('@retroboard/application', () => ({ buildReport: vi.fn(() => ({ report: true })) }))
vi.mock('@retroboard/exporters', () => ({
  toActionsCsv: () => 'ACTIONS-CSV',
  toAgentsBundle: () => 'AGENTS',
  toDocHtml: () => '<p>DOC</p>',
  toPlainText: () => 'PLAIN',
  toRagJsonl: () => 'JSONL',
  toRagMarkdown: () => 'RAGMD',
  toSheetsTsv: () => 'TSV',
  toSlack: () => 'SLACK',
  toSqlite: () => new Uint8Array(2),
}))
vi.mock('~/estimation/report', () => ({ boardEstimation: () => null }))
vi.mock('~/utils/export', () => ({
  exportLabels: {},
  toCsv: () => 'CSV',
  toJson: (_s: unknown, e: unknown) => (e === null ? 'JSON-NOEST' : 'JSON'),
  toMarkdown: () => 'MD',
}))
vi.mock('~/utils/trends', () => ({ trendsFor: () => [] }))
vi.mock('~/utils/passphrase', () => ({ generatePassphrase: () => 'one two three' }))
const slack = vi.hoisted(() => ({ result: 'sent' as string }))
vi.mock('~/utils/slack-webhook', () => ({
  isSlackWebhook: (v: string) => v.startsWith('https://hooks.slack.com/'),
  postToSlack: async () => slack.result,
}))
const kit = vi.hoisted(() => ({
  labels: null as null | ((k: string) => string),
  pt: (k: string) => `pt:${k}`,
  say: (k: string) => `say:${k}`,
  estimatesOnly: (s: Record<string, unknown>) => ({ ...s, only: true }),
  toPokerMarkdown: (_s: unknown, l: (k: string) => string) => ((kit.labels = l), 'P-MD'),
  toPokerCsv: () => 'P-CSV',
  toPokerDocHtml: () => '<p>P-DOC</p>',
  toPokerTsv: () => 'P-TSV',
  toPokerSlack: () => 'P-SLACK',
  toPokerAgents: () => 'P-AGENTS',
  toPokerText: () => 'P-TEXT',
  toPokerJson: () => 'P-JSON',
}))
vi.mock('~/utils/poker-export', () => kit)
const extrasProps = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }))
vi.mock('~/components/export/PokerExportExtras.vue', async () => {
  const { defineComponent: dc, h: hh } = await import('vue')
  return {
    __esModule: true,
    default: dc({
      props: ['voters', 'field', 'dest', 'session', 'placeholder'],
      emits: ['update:voters', 'update:field'],
      setup:
        (p, { emit }) =>
        () => {
          extrasProps.last = p
          return hh('button', {
            class: 'extras',
            onClick: () => (emit('update:voters', true), emit('update:field', ' Pts ')),
          })
        },
    }),
  }
})
vi.mock('~/components/export/PokerReportPane.vue', async () => {
  const { defineComponent: dc, h: hh } = await import('vue')
  return {
    __esModule: true,
    default: dc({
      props: ['session', 'passphrase'],
      emits: ['staged'],
      setup:
        (p, { emit }) =>
        () =>
          hh('button', { class: 'p-report', onClick: () => emit('staged', { name: 'p.html', session: p.session }) }),
    }),
  }
})

const Pane = (cls: string) =>
  defineComponent({
    props: ['report', 'actionsOnly', 'passphrase', 'title', 'markdown', 'json'],
    emits: ['staged'],
    setup:
      (p, { emit }) =>
      () =>
        h('button', { class: cls, 'data-pass': p.passphrase, onClick: () => emit('staged', { name: `${cls}.file` }) }),
  })
const FilePreview = defineComponent({
  props: ['file'],
  emits: ['save', 'back'],
  setup:
    (p, { emit }) =>
    () =>
      h('div', { class: 'fp' }, [
        h('b', p.file.name),
        h('button', { class: 'fp-save', onClick: () => emit('save') }),
        h('button', { class: 'fp-back', onClick: () => emit('back') }),
      ]),
})
const CheckPill = defineComponent({
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit }) =>
    () =>
      h('button', { class: 'only-pill', onClick: () => emit('update:modelValue', !p.modelValue) }, p.label),
})
const Shut = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template:
    '<div v-if="open" class="dlg"><button class="shut" @click="$emit(\'update:open\', false)" /><button class="keep" @click="$emit(\'update:open\', true)" /><slot /></div>',
}
const stubs = {
  Icon,
  BaseDialog: Shut,
  ExportAction,
  FilePreview,
  CheckPill,
  ModeSwitch: true,
  ReportPane: Pane('r-pane'),
  RepoPane: Pane('repo-pane'),
  BackupPane: Pane('backup-pane'),
  LazyEstimationExportPane: Pane('est-pane'),
}

const ui = reactive<Loose>({})
const board = reactive<Loose>({})
const estimation = reactive<Loose>({})
const settings = reactive<Loose>({})
const save = vi.fn()
const push = vi.fn()

function stores(o: { advanced?: boolean; role?: string; open?: boolean; estimates?: boolean } = {}) {
  Object.assign(ui, {
    dialog: o.open === false ? null : 'export',
    exportDest: null,
    close: vi.fn(() => (ui.dialog = null)),
    open: vi.fn(),
  })
  Object.assign(board, {
    settings: { title: 'Sprint' },
    snapshot: { columns: [{ id: 'c' }], notes: [{ id: 'n' }], groups: [] },
    roomId: 'room',
    access: { role: o.role ?? 'facilitator' },
    canUseBoardFile: () => true,
  })
  Object.assign(estimation, { estimates: o.estimates ? { a: 1 } : {}, state: null })
  Object.assign(settings, {
    s: { uiMode: o.advanced === false ? 'simple' : 'advanced', slackWebhook: '' },
    patch: vi.fn(),
  })
}
const session = (o: Loose = {}) => ({ title: 'Room', estimateField: 'Story Points', ...o })
const poker = (build = vi.fn((voters: boolean) => session({ voters }))) => ({ title: 'Poker room', field: 'SP', build })

function show(props: Loose = {}) {
  return mount((globalThis as Loose).__Dialog, { props, global: { stubs } })
}
const id = (w: ReturnType<typeof show>, t: string) => w.find(`[data-testid="${t}"]`)
const dest = (w: ReturnType<typeof show>, d: string) => id(w, d === 'report' ? 'export-report' : `export-dest-${d}`)

enableAutoUnmount(afterEach)
beforeEach(async () => {
  vi.clearAllMocks()
  built.length = 0
  slack.result = 'sent'
  extrasProps.last = null
  vi.stubGlobal('useT', () => ({ t: label('t') }))
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useTeamStore', () => ({ ws: {} }))
  vi.stubGlobal('useToasts', () => ({ push }))
  vi.stubGlobal('useExportAction', () => ({ save }))
  vi.stubGlobal('useSettingsStore', () => settings)
  save.mockReturnValue(true)
  stores()
  ;(globalThis as Loose).__Dialog ??= (await import('../app/components/ExportDialog.vue')).default
})

it('simple mode offers the files and the report, and only those', async () => {
  stores({ advanced: false })
  const w = show()
  expect(w.findAll('.dest').map((b) => b.attributes('data-testid'))).toEqual(['export-dest-files', 'export-report'])
  expect(id(w, 'export-json').exists()).toBe(false)
  expect(id(w, 'export-sqlite').exists()).toBe(false)
  expect(id(w, 'export-actions-only').exists()).toBe(false)
  expect(w.find('#export-pass').exists()).toBe(false)
  expect(w.get('[data-testid=export-preview]').text()).toBe('MD')
  await dest(w, 'report').trigger('click')
  expect(w.find('.r-pane').exists()).toBe(true)
})

it('shows the estimates door as soon as the board holds estimates, even in simple mode', () => {
  stores({ advanced: false, estimates: true })
  const w = show()
  expect(w.findAll('.dest')).toHaveLength(3)
  expect(dest(w, 'estimates').exists()).toBe(true)
})

it('advanced mode lists every door and puts the matching pane behind each', async () => {
  stores({ estimates: true })
  const w = show()
  expect(w.findAll('.dest')).toHaveLength(10)
  await dest(w, 'repo').trigger('click')
  expect(w.find('.repo-pane').exists()).toBe(true)
  await w.get('.only-pill').trigger('click')
  await w.get('.repo-pane').trigger('click')
  expect(w.get('.fp b').text()).toBe('repo-pane.file')
  await w.get('.fp-back').trigger('click')
  await w.get('.only-pill').trigger('click')
  await dest(w, 'estimates').trigger('click')
  expect(w.find('.est-pane').exists()).toBe(true)
  await w.get('.est-pane').trigger('click')
  await dest(w, 'backup').trigger('click')
  expect(w.find('.backup-pane').exists()).toBe(true)
  await w.get('.backup-pane').trigger('click')
  expect(w.get('.fp b').text()).toBe('backup-pane.file')
  // The filter does not apply to a backup, nor to the estimates, nor to Jira.
  expect(id(w, 'export-actions-only').exists()).toBe(false)
  await dest(w, 'jira').trigger('click')
  expect(id(w, 'export-actions-only').exists()).toBe(false)
  await dest(w, 'files').trigger('click')
  expect(id(w, 'export-actions-only').exists()).toBe(true)
})

it('builds the files of the board: markdown, csv, json, sqlite and the copy', async () => {
  const w = show()
  for (const k of ['export-md', 'export-csv', 'export-json', 'export-sqlite']) await id(w, k).trigger('click')
  expect(built.map((b) => (b as Loose).content)).toEqual(['MD', 'CSV', 'JSON-NOEST', expect.any(Uint8Array)])
  expect((built[0] as Loose).name).toMatch(/\.md$/)
  expect(w.findAll('.fp').length).toBe(1)
  expect(w.get('.fp b').text()).toMatch(/\.sqlite$/)
  await w.get('[data-kind=copy]').trigger('click')
  expect(built.at(-1)).toEqual({ text: 'MD' })
})

it('keeps to the actions when asked: plain text, actions csv, json without estimates, a named file', async () => {
  const w = show()
  await w.get('.only-pill').trigger('click')
  expect(w.get('[data-testid=export-preview]').text()).toBe('PLAIN')
  await id(w, 'export-md').trigger('click')
  await id(w, 'export-csv').trigger('click')
  await id(w, 'export-json').trigger('click')
  await id(w, 'export-sqlite').trigger('click')
  expect(built.map((b) => (b as Loose).content).slice(0, 3)).toEqual(['PLAIN', 'ACTIONS-CSV', 'JSON-NOEST'])
  expect((built[0] as Loose).name).toContain('actions')
  await dest(w, 'jira').trigger('click')
  await id(w, 'export-actions').trigger('click')
  expect((built.at(-1) as Loose).content).toBe('ACTIONS-CSV')
  expect((built.at(-1) as Loose).name).not.toContain('actions-actions')
})

it('previews and copies each destination, with a rich twin for Docs', async () => {
  const w = show()
  const text = () => w.get('[data-testid=export-preview]')
  await dest(w, 'docs').trigger('click')
  expect(text().element.tagName).toBe('IFRAME')
  expect(text().attributes('srcdoc')).toBe('<p>DOC</p>')
  await id(w, 'export-copy-docs').trigger('click')
  expect(built.at(-1)).toEqual({ text: 'PLAIN', html: '<p>DOC</p>' })
  await dest(w, 'sheets').trigger('click')
  expect(text().text()).toBe('TSV')
  await id(w, 'export-sheets-file').trigger('click')
  expect((built.at(-1) as Loose).content).toBe('TSV')
  await id(w, 'export-copy-sheets').trigger('click')
  expect(built.at(-1)).toEqual({ text: 'TSV' })
  await dest(w, 'slack').trigger('click')
  expect(text().text()).toBe('SLACK')
  await dest(w, 'agents').trigger('click')
  expect(text().text()).toBe('AGENTS')
  for (const k of ['export-agents-file', 'export-rag-jsonl', 'export-rag-md']) await id(w, k).trigger('click')
  expect(built.slice(-3).map((b) => (b as Loose).content)).toEqual(['AGENTS', 'JSONL', 'RAGMD'])
  await dest(w, 'jira').trigger('click')
  expect(text().text()).toBe('ACTIONS-CSV')
})

it('previews nothing while the board is not there', async () => {
  board.snapshot = null
  const w = show()
  expect(w.find('[data-testid=export-preview]').exists()).toBe(false)
  expect(w.find('.acts').exists()).toBe(false)
  await dest(w, 'report').trigger('click')
  expect(w.find('.r-pane').exists()).toBe(false)
})

it('stages a file, saves it, goes back, and forgets it when the destination changes', async () => {
  const w = show()
  await id(w, 'export-md').trigger('click')
  expect(w.find('.fp').exists()).toBe(true)
  save.mockReturnValueOnce(false)
  await w.get('.fp-save').trigger('click')
  expect(w.find('.fp').exists()).toBe(true)
  await w.get('.fp-save').trigger('click')
  expect(save).toHaveBeenCalledTimes(2)
  expect(w.find('.fp').exists()).toBe(false)
  await id(w, 'export-md').trigger('click')
  await w.get('.fp-back').trigger('click')
  expect(w.find('.fp').exists()).toBe(false)
  await id(w, 'export-md').trigger('click')
  await dest(w, 'docs').trigger('click')
  expect(w.find('.fp').exists()).toBe(false)
  await dest(w, 'report').trigger('click')
  await w.get('.r-pane').trigger('click')
  expect(w.get('.fp b').text()).toBe('r-pane.file')
})

it('seals files with a passphrase, shows a generated one, and drops it when the dialog closes', async () => {
  const w = show()
  const pass = w.get('#export-pass')
  expect(pass.attributes('type')).toBe('password')
  await pass.setValue('typed by hand')
  expect(w.get('[data-testid=export-passphrase]').element).toHaveProperty('value', 'typed by hand')
  await w.get('[data-testid=export-passphrase-generate]').trigger('click')
  expect((pass.element as HTMLInputElement).value).toBe('one two three')
  expect(pass.attributes('type')).toBe('text')
  await dest(w, 'report').trigger('click')
  expect(w.get('.r-pane').attributes('data-pass')).toBe('one two three')
  await dest(w, 'docs').trigger('click')
  expect(w.find('#export-pass').exists()).toBe(false)
  await dest(w, 'slack').trigger('click')
  expect(w.find('#export-pass').exists()).toBe(false)
  ui.dialog = null
  await nextTick()
  ui.dialog = 'export'
  await nextTick()
  await dest(w, 'files').trigger('click')
  expect((w.get('#export-pass').element as HTMLInputElement).value).toBe('')
})

it('opens on the destination a door asks for, within what the mode allows, and then forgets it', async () => {
  ui.exportDest = 'docs'
  const w = show()
  expect(dest(w, 'docs').attributes('aria-pressed')).toBe('true')
  expect(ui.exportDest).toBeNull()
  stores({ advanced: false })
  ui.exportDest = 'docs'
  expect(dest(show(), 'files').attributes('aria-pressed')).toBe('true')
  stores({ advanced: false })
  ui.exportDest = 'report'
  expect(dest(show(), 'report').attributes('aria-pressed')).toBe('true')
})

it('falls back to the files when the mode goes simple, but keeps the report', async () => {
  const w = show()
  await dest(w, 'slack').trigger('click')
  settings.s.uiMode = 'simple'
  await nextTick()
  expect(dest(w, 'files').attributes('aria-pressed')).toBe('true')
  await dest(w, 'report').trigger('click')
  settings.s.uiMode = 'advanced'
  await nextTick()
  settings.s.uiMode = 'simple'
  await nextTick()
  expect(dest(w, 'report').attributes('aria-pressed')).toBe('true')
})

it('closes through the model only while it is the dialog in front, and reads empty while it is shut', async () => {
  const w = show()
  await w.get('.keep').trigger('click')
  expect(ui.close).not.toHaveBeenCalled()
  await w.get('.shut').trigger('click')
  expect(ui.close).toHaveBeenCalledTimes(1)
  stores()
  const other = show()
  ui.dialog = 'other'
  await nextTick()
  other.findComponent(Shut).vm.$emit('update:open', false)
  expect(ui.close).not.toHaveBeenCalled()
  stores({ open: false })
  expect(show().find('.dlg').exists()).toBe(false)
})

it('names the file after an untitled board, and reports an unknown room as empty', async () => {
  board.settings = undefined
  board.roomId = null
  const w = show()
  await id(w, 'export-md').trigger('click')
  expect((built[0] as Loose).name).toBeTruthy()
})

it('posts to Slack with a valid webhook, tells the result, and forgets the webhook', async () => {
  const w = show()
  await dest(w, 'slack').trigger('click')
  const input = w.get('[data-testid=slack-webhook]')
  expect(w.get('[data-testid=slack-post]').attributes('disabled')).toBeDefined()
  expect(w.find('[data-testid=slack-forget]').exists()).toBe(false)
  await input.setValue(' nope ')
  expect(w.find('#slack-webhook-err').exists()).toBe(true)
  expect(input.attributes('aria-describedby')).toBe('slack-webhook-err')
  expect(settings.patch).toHaveBeenLastCalledWith({ slackWebhook: 'nope' })
  await input.setValue('https://hooks.slack.com/services/x')
  expect(w.find('#slack-webhook-err').exists()).toBe(false)
  expect(input.attributes('aria-describedby')).toBeUndefined()
  await w.get('[data-testid=slack-post]').trigger('click')
  await flushPromises()
  expect(push).toHaveBeenLastCalledWith('t:exportHub.slack.post.sent', 'ok')
  slack.result = 'failed'
  await w.get('[data-testid=slack-post]').trigger('click')
  await flushPromises()
  expect(push).toHaveBeenLastCalledWith('t:exportHub.slack.post.failed', 'warn')
  await w.get('[data-testid=slack-forget]').trigger('click')
  expect((input.element as HTMLInputElement).value).toBe('')
})

it('offers the board file door only while the board can hand one over, and sends the person to the backup', async () => {
  const w = show()
  await id(w, 'export-moved-boardfile').trigger('click')
  expect(dest(w, 'backup').attributes('aria-pressed')).toBe('true')
  board.canUseBoardFile = () => false
  const none = show()
  expect(id(none, 'export-moved-boardfile').exists()).toBe(false)
})

it('points to destroying the board after an export, except for a participant', async () => {
  const w = show()
  await id(w, 'export-destroy').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('destroy')
  stores({ role: 'participant' })
  expect(id(show(), 'export-after').exists()).toBe(false)
})

// ---- poker room
const pokerDialog = async (p = poker(), o: Parameters<typeof stores>[0] = {}) => {
  stores(o)
  const w = show({ poker: p })
  await flushPromises()
  return w
}

it('is a room export: its own doors, words and files, with the estimates filter always there', async () => {
  const p = poker()
  const w = show({ poker: p })
  // Before the poker words are loaded the dialog falls back on the shared ones and shows no session.
  expect(w.find('.extras').exists()).toBe(false)
  await flushPromises()
  expect(w.findAll('.dest').map((b) => b.attributes('data-testid'))).toEqual([
    'export-dest-files',
    'export-dest-jira',
    'export-dest-docs',
    'export-dest-sheets',
    'export-dest-slack',
    'export-dest-agents',
    'export-report',
  ])
  expect(dest(w, 'report').text()).toContain('pt:poker.export.reportName')
  expect(dest(w, 'files').text()).toContain('say:hint.files')
  expect(w.get('.only-pill').text()).toBe('pt:poker.export.estimatesOnly')
  expect(w.get('[data-testid=export-preview]').text()).toBe('P-MD')
  expect(id(w, 'export-sqlite').exists()).toBe(false)
  expect(id(w, 'export-after').exists()).toBe(false)
  expect(id(w, 'export-moved-boardfile').exists()).toBe(false)
  expect(extrasProps.last?.placeholder).toBe('SP')
})

it('builds the room files, with the voters and the field the moderator asked for, then forgets the voters', async () => {
  const p = poker()
  const w = await pokerDialog(p)
  await w.get('.extras').trigger('click')
  expect(p.build).toHaveBeenLastCalledWith(true)
  expect((extrasProps.last?.session as Loose).estimateField).toBe('Pts')
  for (const k of ['export-md', 'export-csv', 'export-json']) await id(w, k).trigger('click')
  expect(built.map((b) => (b as Loose).content)).toEqual(['P-MD', 'P-CSV', 'P-JSON'])
  expect(p.build).toHaveBeenLastCalledWith(false)
  await w.get('[data-kind=copy]').trigger('click')
  expect(built.at(-1)).toEqual({ text: 'P-TEXT' })
  await w.get('.only-pill').trigger('click')
  expect((extrasProps.last?.session as Loose).only).toBe(true)
  await id(w, 'export-md').trigger('click')
  expect((built.at(-1) as Loose).name).toContain('estimates')
})

it('words the room files with the poker words for poker keys and the shared ones for the rest', async () => {
  await pokerDialog()
  expect(kit.labels?.('poker.verdict.none')).toBe('pt:poker.verdict.none')
  expect(kit.labels?.('report.title')).toBe('td:report.title')
})

it('previews and copies every room destination', async () => {
  const w = await pokerDialog()
  const text = () => w.get('[data-testid=export-preview]')
  await dest(w, 'jira').trigger('click')
  expect(text().text()).toBe('P-CSV')
  await id(w, 'export-actions').trigger('click')
  expect((built.at(-1) as Loose).name).toContain('jira')
  await dest(w, 'docs').trigger('click')
  expect(text().attributes('srcdoc')).toBe('<p>P-DOC</p>')
  await id(w, 'export-copy-docs').trigger('click')
  expect(built.at(-1)).toEqual({ text: 'P-TEXT', html: '<p>P-DOC</p>' })
  await dest(w, 'sheets').trigger('click')
  expect(text().text()).toBe('P-TSV')
  await id(w, 'export-copy-sheets').trigger('click')
  expect(built.at(-1)).toEqual({ text: 'P-TSV' })
  await dest(w, 'slack').trigger('click')
  expect(text().text()).toBe('P-SLACK')
  await dest(w, 'agents').trigger('click')
  expect(text().text()).toBe('P-AGENTS')
})

it('puts the room report behind the report door, sealed with the passphrase', async () => {
  const w = await pokerDialog()
  await dest(w, 'report').trigger('click')
  await flushPromises()
  await w.get('.p-report').trigger('click')
  expect(w.get('.fp b').text()).toBe('p.html')
})
