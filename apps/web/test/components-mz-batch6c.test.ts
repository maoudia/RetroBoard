// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TEMPLATES } from '@retroboard/domain'
import NoteCard from '../app/components/NoteCard.vue'
import NoteMenu from '../app/components/NoteMenu.vue'
import SyncFile from '../app/components/SyncFile.vue'
import SyncRemote from '../app/components/SyncRemote.vue'
import SyncSheet from '../app/components/SyncSheet.vue'
import TemplatePicker from '../app/components/TemplatePicker.vue'
import VoteBar from '../app/components/VoteBar.vue'
import WhatsNewPage from '../app/components/WhatsNewPage.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div class="dlg"><button class="x" @click="$emit(\'update:open\', false)" /><slot /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template:
    '<div v-if="open" class="cd"><button class="no" @click="$emit(\'update:open\', false)" /><button class="ok" @click="$emit(\'confirm\')" /></div>',
}
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot :close="() => {}" /></div>',
}
const TemplateCard = {
  props: ['template', 'selected', 'rank', 'reasons'],
  emits: ['pick'],
  template: '<button class="card" @click="$emit(\'pick\')" />',
}
const ColorPicker = {
  emits: ['pick', 'more'],
  template:
    '<div><button class="cp" @click="$emit(\'pick\', \'blue\')" /><button class="cm" @click="$emit(\'more\')" /></div>',
}
const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button class="tg" @click="$emit(\'update:modelValue\', !modelValue)" />',
}
const stubs = {
  Icon,
  BaseDialog,
  ConfirmDialog,
  NuxtLink,
  Dropdown,
  TemplateCard,
  ColorPicker,
  ToggleSwitch,
  LazyPairJoin: { template: '<i class="pj" />' },
  LazySyncSettings: { template: '<i class="ss" />' },
  SyncFile: { props: ['variant'], template: '<i class="sf" />' },
  SyncRemote: { template: '<i class="sr" />' },
  LiveMarkers: true,
  VoteControl: true,
  LazyEstimationEstimateBadge: true,
  NoteMenu: true,
  IconButton: {
    emits: ['click'],
    template: '<button class="ib" @click="$emit(\'click\', $event)"><slot /></button>',
  },
}

const push = vi.fn()
const head = vi.fn()
const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const vault = reactive<Record<string, unknown>>({})
const live = reactive<Record<string, unknown>>({})
const estimation = reactive<Record<string, unknown>>({})
const route = { path: '/boards' }
const rights = {
  edit: vi.fn(),
  unpublish: vi.fn(),
  reasonText: vi.fn((r: unknown) => (r ? 'why' : undefined)),
}
const unpublishReq = vi.fn()
const entry = { canStart: ref(true), estimate: vi.fn(), inRoom: vi.fn() }
const zoom = { zoomable: vi.fn(() => true), openZoom: vi.fn() }
const noteFit = { clipped: ref(false), open: ref(false) }
const flights = { consume: vi.fn(), fly: vi.fn() }
let gestureOpts: { zoom: () => void; enabled: () => boolean } | null = null
let touchOpts: { enabled: () => boolean; begin: () => void; end: () => void } | null = null
const touch = { touching: vi.fn(() => false) }
const rn = reactive<{ list: unknown[] }>({ list: [] })

const note = (o: Record<string, unknown> = {}) => ({
  id: 'n1',
  columnId: 'c1',
  text: 'Hello',
  color: 'yellow',
  mine: true,
  author: 'Ann',
  votes: 0,
  ...o,
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  gestureOpts = null
  touchOpts = null
  rn.list = [
    {
      version: '1.2.3',
      date: '2026-01-02',
      sections: [
        {
          title: 'Features',
          items: [
            { scope: 'web', text: 'A' },
            { scope: null, text: 'B' },
          ],
        },
        { title: 'Weird', items: [] },
      ],
    },
  ]
  Object.assign(ui, {
    dialog: 'sync',
    close: vi.fn(),
    pairCode: '',
    presenter: false,
    editNoteId: null,
    editInComposer: vi.fn(),
    openActionsFor: vi.fn(),
    openActionFrom: vi.fn(),
    openPalette: vi.fn(),
    open: vi.fn(),
    dragNoteId: null,
    quietScrollUntil: 0,
    spotlightNoteId: null,
  })
  Object.assign(vault, {
    busy: false,
    error: null,
    connected: false,
    step: 'idle',
    choice: null,
    fileReady: false,
    onedrive: null,
    lastBackup: 0,
    remote: { githubApi: '', dropbox: null, gdrive: null },
    loadProviders: vi.fn(),
    chooseFolder: vi.fn(),
    connectOnedrive: vi.fn(),
    chooseFile: vi.fn(),
    exportFile: vi.fn(async () => 'saved'),
    openFile: vi.fn(async () => true),
    cancelFile: vi.fn(),
    connectRemote: vi.fn(async () => true),
    signInRemote: vi.fn(),
  })
  const cmd = (n: string) => [n, vi.fn()] as const
  Object.assign(board, {
    settings: { voteLimit: 3, voteStyle: 'dots', templateId: 't' },
    snapshot: null,
    access: { canSteer: true, role: 'facilitator' },
    commands: Object.fromEntries(
      [
        'closeVoting',
        'reopenVoting',
        'openVotingNow',
        'updateSettings',
        'revealDrafts',
        'groupNotes',
        'approve',
        'deleteNote',
        'recolorNote',
        'freeze',
        'unfreeze',
        'pin',
        'unpin',
        'ungroupNote',
        'moveNote',
      ].map(cmd),
    ),
    votesLeft: 2,
    locked: false,
    votingClosed: false,
    secretVoting: false,
    votingEnabled: true,
    skew: 0,
    actionsBySource: new Map(),
    columns: [
      { id: 'c1', title: 'One', icon: 'a' },
      { id: 'c2', title: 'Two', icon: 'b' },
    ],
    itemsFor: vi.fn(() => []),
    availability: vi.fn(() => ({ allowed: true })),
  })
  Object.assign(live, { editingNote: new Map(), onNote: new Map() })
  Object.assign(estimation, { estimates: {} })
  rights.edit.mockReturnValue({ shown: true, reason: null })
  rights.unpublish.mockReturnValue({ shown: true, reason: null })
  entry.canStart.value = true
  zoom.zoomable.mockReturnValue(true)
  noteFit.clipped.value = false
  noteFit.open.value = false
  flights.consume.mockReturnValue(null)
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    useUiStore: () => ui,
    useBoardStore: () => board,
    useVaultStore: () => vault,
    useLiveStore: () => live,
    useEstimationStore: () => estimation,
    useRoute: () => route,
    useToasts: () => ({ push }),
    useHead: head,
    useNoteRights: () => rights,
    useUnpublish: () => ({ request: unpublishReq }),
    useEstimateEntry: () => entry,
    useNoteZoom: () => zoom,
    useNoteFit: (_el: unknown, text: () => string) => {
      text()
      return noteFit
    },
    useFlights: () => flights,
    useNoteZoomGesture: (_el: unknown, o: typeof gestureOpts) => {
      gestureOpts = o
    },
    useTouchDrag: (_el: unknown, o: typeof touchOpts) => {
      touchOpts = o
      return touch
    },
    __RELEASE_NOTES__: undefined,
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
    reactive,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
  vi.stubGlobal('__RELEASE_NOTES__', rn.list)
  ;(globalThis as { __client?: boolean }).__client = true
  delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker
})
afterEach(() => {
  delete (globalThis as { __client?: boolean }).__client
  vi.restoreAllMocks()
})

// ---------------------------------------------------------------- SyncFile
it('SyncFile path variant picks a file, rejects big ones, forwards small ones', async () => {
  const w = mount(SyncFile, { props: { variant: 'path' }, global: { stubs } })
  const input = w.get('[data-testid="sync-file-input"]')
  const click = vi.spyOn(input.element as HTMLInputElement, 'click')
  await w.get('[data-testid="sync-path-file"]').trigger('click')
  expect(click).toHaveBeenCalled()
  const fire = async (files: unknown[]) => {
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  await fire([])
  expect(vault.chooseFile).not.toHaveBeenCalled()
  await fire([{ size: 1e12, arrayBuffer: async () => new ArrayBuffer(1) }])
  expect(vault.error).toBe('sync.error.file.large')
  await fire([{ size: 3, arrayBuffer: async () => new ArrayBuffer(3) }])
  expect(vault.chooseFile).toHaveBeenCalled()
})

it('SyncFile panel shows last backup, saves and picks', async () => {
  vault.connected = true
  vault.lastBackup = Date.now() - 1000
  const w = mount(SyncFile, { props: { variant: 'panel' }, global: { stubs } })
  expect(w.get('[data-testid="sync-file-last"]').text()).toContain('sync.file.last')
  await w.get('[data-testid="sync-file-save"]').trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledWith('sync.file.saved', 'ok')
  ;(vault.exportFile as ReturnType<typeof vi.fn>).mockResolvedValueOnce('cancelled')
  await w.get('[data-testid="sync-file-save"]').trigger('click')
  ;(vault.exportFile as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null)
  await w.get('[data-testid="sync-file-save"]').trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledTimes(1)
  await w.get('[data-testid="sync-file-pick"]').trigger('click')
})

it('SyncFile panel never-saved line and not connected', () => {
  const w = mount(SyncFile, { props: { variant: 'panel' }, global: { stubs } })
  expect(w.find('[data-testid="sync-file-save"]').exists()).toBe(false)
  vault.connected = true
  return nextTick().then(() => expect(w.get('[data-testid="sync-file-last"]').text()).toBe('sync.file.never'))
})

it('SyncFile open form: password, recovery key, empty, busy, failure, cancel', async () => {
  vault.fileReady = true
  const w = mount(SyncFile, { props: { variant: 'panel' }, global: { stubs } })
  const form = w.get('[data-testid="sync-file-form"]')
  await form.trigger('submit')
  expect(vault.openFile).not.toHaveBeenCalled()
  await w.get('[data-testid="sync-file-secret"]').setValue(' pw ')
  vault.busy = true
  await form.trigger('submit')
  expect(vault.openFile).not.toHaveBeenCalled()
  vault.busy = false
  await form.trigger('submit')
  await flushPromises()
  expect(vault.openFile).toHaveBeenCalledWith({ password: 'pw' })
  expect(push).toHaveBeenCalledWith('sync.file.opened', 'ok')
  await w.get('[data-testid="sync-file-switch"]').trigger('click')
  expect(w.get('[data-testid="sync-file-secret"]').attributes('type')).toBe('text')
  expect(w.text()).toContain('sync.unlock.password')
  await w.get('[data-testid="sync-file-secret"]').setValue('KEY')
  ;(vault.openFile as ReturnType<typeof vi.fn>).mockResolvedValueOnce(false)
  await form.trigger('submit')
  await flushPromises()
  expect(vault.openFile).toHaveBeenLastCalledWith({ recoveryKey: 'KEY' })
  expect(push).toHaveBeenCalledTimes(1)
  await w.get('[data-testid="sync-file-cancel"]').trigger('click')
  expect(vault.cancelFile).toHaveBeenCalled()
})

// -------------------------------------------------------------- SyncRemote
it('SyncRemote toggles, shows providers and forms, connects', async () => {
  vault.remote = { githubApi: 'https://api.x', dropbox: 'db', gdrive: 'gd' }
  const w = mount(SyncRemote, { global: { stubs } })
  expect(vault.loadProviders).toHaveBeenCalled()
  expect(w.find('.row').exists()).toBe(false)
  await w.get('[data-testid="sync-remote-toggle"]').trigger('click')
  await w.get('[data-testid="sync-remote-dropbox"]').trigger('click')
  await w.get('[data-testid="sync-remote-gdrive"]').trigger('click')
  expect(vault.signInRemote).toHaveBeenCalledTimes(2)
  const setAll = async (form: string, keys: string[]) => {
    await w.get(`[data-testid="sync-remote-${form}"]`).trigger('click')
    for (const k of keys) await w.get(`[data-testid="sync-field-${k}"]`).setValue(` ${k} `)
    await w.get(`[data-testid="sync-form-${form}"]`).trigger('submit')
    await flushPromises()
  }
  await w.get('[data-testid="sync-remote-github"]').trigger('click')
  await w.get('[data-testid="sync-form-github"]').trigger('submit')
  expect(vault.connectRemote).not.toHaveBeenCalled()
  await w.get('[data-testid="sync-remote-github"]').trigger('click')
  expect(w.find('form').exists()).toBe(false)
  await setAll('github', ['repository', 'token'])
  expect(vault.connectRemote).toHaveBeenLastCalledWith({
    kind: 'github',
    settings: { repository: 'repository', token: 'token', api: 'https://api.x' },
  })
  vault.remote = { githubApi: '', dropbox: null, gdrive: null }
  vault.remote = { githubApi: '', dropbox: 'db', gdrive: 'gd' }
  await w.get('[data-testid="sync-remote-github"]').trigger('click')
  await setAll('github', ['repository', 'token'])
  expect(vault.connectRemote).toHaveBeenLastCalledWith({
    kind: 'github',
    settings: { repository: 'repository', token: 'token' },
  })
  await setAll('webdav', ['url', 'username', 'password'])
  expect(vault.connectRemote).toHaveBeenLastCalledWith({
    kind: 'webdav',
    settings: { url: 'url', username: 'username', password: ' password ' },
  })
  await setAll('s3', ['endpoint', 'region', 'bucket', 'accessKeyId', 'secretAccessKey'])
  expect(vault.connectRemote).toHaveBeenLastCalledWith({
    kind: 's3',
    settings: {
      endpoint: 'endpoint',
      region: 'region',
      bucket: 'bucket',
      accessKeyId: 'accessKeyId',
      secretAccessKey: 'secretAccessKey',
    },
  })
  await setAll('http', ['url', 'header', 'token'])
  expect(vault.connectRemote).toHaveBeenLastCalledWith({
    kind: 'http',
    settings: { url: 'url', header: 'header', token: 'token' },
  })
  expect(w.get('[data-testid="sync-field-token"]').element).toHaveProperty('value', '')
  // failed connect keeps the secrets; busy blocks
  ;(vault.connectRemote as ReturnType<typeof vi.fn>).mockResolvedValueOnce(false)
  await w.get('[data-testid="sync-field-token"]').setValue('keep')
  await w.get('[data-testid="sync-form-http"]').trigger('submit')
  await flushPromises()
  expect(w.get('[data-testid="sync-field-token"]').element).toHaveProperty('value', 'keep')
  vault.busy = true
  const calls = (vault.connectRemote as ReturnType<typeof vi.fn>).mock.calls.length
  await w.get('[data-testid="sync-form-http"]').trigger('submit')
  expect((vault.connectRemote as ReturnType<typeof vi.fn>).mock.calls.length).toBe(calls)
})

// --------------------------------------------------------------- SyncSheet
it('SyncSheet onboarding lists the paths and handles their clicks', async () => {
  ;(window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = () => {}
  vault.onedrive = {}
  vault.error = 'sync.error.x'
  ui.dialog = 'other'
  const w = mount(SyncSheet, { global: { stubs } })
  ui.dialog = 'sync'
  await nextTick()
  ui.dialog = 'other'
  await nextTick()
  ui.dialog = 'sync'
  await nextTick()
  expect(vault.loadProviders).toHaveBeenCalled()
  await w.get('[data-testid="sync-path-folder"]').trigger('click')
  expect(vault.chooseFolder).toHaveBeenCalled()
  await w.get('[data-testid="sync-path-onedrive"]').trigger('click')
  expect(vault.connectOnedrive).toHaveBeenCalled()
  expect(w.find('.sf').exists()).toBe(true)
  expect(w.get('[data-testid="sync-error"]').text()).toBe('sync.error.x')
  expect(w.find('[data-testid="sync-matrix"]').exists()).toBe(false)
  await w.get('[data-testid="sync-path-device"]').trigger('click')
  expect(w.find('.pj').exists()).toBe(true)
  await w.get('[data-testid="sync-path-device"]').trigger('click')
  expect(w.find('.pj').exists()).toBe(false)
  await w.get('[data-testid="sync-why"]').trigger('click')
  expect(w.find('[data-testid="sync-why-text"]').exists()).toBe(true)
  await w.get('.x').trigger('click')
  expect(ui.close).toHaveBeenCalled()
})

it('SyncSheet without folder picker: matrix text, standalone, pair code, settings when connected', async () => {
  vi.stubGlobal('matchMedia', undefined)
  ;(window as unknown as { matchMedia: unknown }).matchMedia = () => ({ matches: true })
  ui.pairCode = 'ABC'
  const w = mount(SyncSheet, { global: { stubs } })
  expect(w.find('[data-testid="sync-matrix"]').text()).toBe('sync.matrix.plain')
  expect(w.find('[data-testid="sync-standalone"]').exists()).toBe(true)
  expect(w.find('.pj').exists()).toBe(true)
  expect(w.find('[data-testid="sync-path-onedrive"]').exists()).toBe(false)
  expect(w.find('[data-testid="sync-error"]').exists()).toBe(false)
  vault.connected = true
  await nextTick()
  expect(w.find('.ss').exists()).toBe(true)
})

it('SyncSheet closed dialog ignores close and does not load providers', async () => {
  ui.dialog = 'other'
  const w = mount(SyncSheet, { global: { stubs } })
  expect(vault.loadProviders).not.toHaveBeenCalled()
  await w.get('.x').trigger('click')
  expect(ui.close).not.toHaveBeenCalled()
})

it('SyncSheet server side renders without features', () => {
  delete (globalThis as { __client?: boolean }).__client
  const w = mount(SyncSheet, { global: { stubs } })
  expect(w.findAll('li')).toHaveLength(0)
})

// ----------------------------------------------------------- TemplatePicker
it('TemplatePicker wizard: goals, mood, time, pick, tabs', async () => {
  const w = mount(TemplatePicker, { props: { modelValue: null, themeId: 'studio' }, global: { stubs } })
  expect(w.find('[data-testid="suggestions"]').exists()).toBe(true)
  await w.findAll('.goals button')[1]!.trigger('click')
  await w.findAll('.pick-seg button')[0]!.trigger('click')
  await w.get('[data-testid="tp-time-45"]').trigger('click')
  expect(w.emitted('update:minutes')![0]).toEqual([45])
  await w.get('.card').trigger('click')
  expect(w.emitted('update:modelValue')).toHaveLength(1)
  await w.get('[data-testid="tab-all"]').trigger('click')
  expect(w.findAll('.all .card')).toHaveLength(TEMPLATES.length)
  await w.get('.all .card').trigger('click')
  expect(w.emitted('update:modelValue')).toHaveLength(2)
  await w.get('[data-testid="tab-suggest"]').trigger('click')
  expect(w.find('[data-testid="suggestions"]').exists()).toBe(true)
})

it('TemplatePicker showAll opens the full list', () => {
  const w = mount(TemplatePicker, { props: { modelValue: TEMPLATES[0]!.id, showAll: true }, global: { stubs } })
  expect(w.find('[data-testid="all-templates"]').exists()).toBe(true)
})

// ----------------------------------------------------------------- VoteBar
const snap = (extra: Record<string, unknown> = {}) => ({
  settings: { votingEnabled: true, ...extra },
})

it('VoteBar without settings shows zero tickets', () => {
  board.settings = undefined
  const w = mount(VoteBar, { global: { stubs } })
  expect(w.findAll('.tickets .tk')).toHaveLength(0)
})

it('VoteBar tickets, open state toggles to close', async () => {
  const w = mount(VoteBar, { global: { stubs } })
  expect(w.findAll('.tickets .tk')).toHaveLength(3)
  expect(w.get('[data-testid="close-voting"]').attributes('title')).toBe('votebar.closeAction')
  await w.get('[data-testid="close-voting"]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).closeVoting).toHaveBeenCalled()
  expect(w.get('[data-state]').text()).toContain('votebar.voteOpen')
})

it('VoteBar many tickets, updown, lock, closed results, secret and disable toggles', async () => {
  const cmds = board.commands as Record<string, ReturnType<typeof vi.fn>>
  ;(board.settings as Record<string, unknown>).voteLimit = 20
  board.locked = true
  board.votingClosed = true
  const w = mount(VoteBar, { global: { stubs } })
  expect(w.findAll('.tickets .tk')).toHaveLength(1)
  expect(w.find('.lock').exists()).toBe(true)
  expect(w.find('[data-testid="voting-closed"]').exists()).toBe(true)
  await w.get('[data-testid="open-ranking"]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('ranking')
  const tg = w.findAll('.tg')
  await tg[0]!.trigger('click')
  expect(cmds.updateSettings).toHaveBeenCalledWith({ secretVoting: true })
  await tg[1]!.trigger('click')
  expect(cmds.updateSettings).toHaveBeenCalledWith({ votingEnabled: false })
  expect(w.get('[data-testid="reveal-all"]').attributes('disabled')).toBeDefined()
  board.locked = false
  await nextTick()
  await w.get('[data-testid="reveal-all"]').trigger('click')
  expect(cmds.revealDrafts).toHaveBeenCalled()
  ;(board.settings as Record<string, unknown>).voteStyle = 'updown'
  await nextTick()
  expect(w.find('[data-testid="votes-updown"]').exists()).toBe(true)
})

it('VoteBar revealing disables reveal; member without steer is read only', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(0)
  board.snapshot = { reveal: { endsAt: 5000 }, ...snap() }
  const w = mount(VoteBar, { global: { stubs } })
  expect(w.get('[data-testid="reveal-all"]').attributes('disabled')).toBeDefined()
  board.access = { canSteer: false }
  await nextTick()
  expect(w.find('[data-testid="votebar-more"]').exists()).toBe(false)
  expect(w.get('[data-voting-state-chip]').attributes('title')).toBe('roles.askFacilitator')
})

it('VoteBar states: closed, overridden, phase-closed', async () => {
  const cmds = board.commands as Record<string, ReturnType<typeof vi.fn>>
  const vs = await import('@retroboard/application')
  const spy = vi.spyOn(vs, 'votingState')
  board.snapshot = snap()
  spy.mockReturnValue('closed')
  const w = mount(VoteBar, { global: { stubs } })
  expect(w.get('[data-testid="voting-state-text"]').text()).toBe('votebar.stateClosed')
  expect(w.get('[data-voting-state-chip]').attributes('title')).toBe('votebar.openAction')
  await w.get('[data-voting-state-chip]').trigger('click')
  expect(cmds.reopenVoting).toHaveBeenCalled()
  spy.mockReturnValue('phase-closed')
  board.snapshot = snap({ x: 1 })
  await nextTick()
  expect(w.get('[data-testid="voting-state-text"]').text()).toBe('votebar.statePhase')
  expect(w.get('[data-voting-state-chip]').attributes('title')).toBe('votebar.openNow')
  expect(w.get('[data-voting-state-chip]').text()).toContain('votebar.voteWaiting')
  await w.get('[data-voting-state-chip]').trigger('click')
  expect(cmds.openVotingNow).toHaveBeenCalledWith(true)
  spy.mockReturnValue('overridden')
  board.snapshot = snap({ x: 2 })
  await nextTick()
  expect(w.get('[data-testid="voting-state-text"]').text()).toBe('votebar.stateOverridden')
  spy.mockReturnValue('open')
  board.snapshot = snap({ x: 3 })
  await nextTick()
  expect(w.get('[data-testid="voting-state-text"]').text()).toBe('votebar.stateOpen')
})

// -------------------------------------------------------------- WhatsNewPage
it('WhatsNewPage renders releases in both languages', () => {
  const w = mount(WhatsNewPage, { props: { lang: 'fr' }, global: { stubs } })
  expect(w.findAll('[data-testid="release"]')).toHaveLength(1)
  expect(w.findAll('[data-testid="release-item"]')).toHaveLength(2)
  expect(w.find('[data-testid="whats-new-history"]').exists()).toBe(true)
  expect(w.get('[data-testid="whats-new-lang"]').attributes('href')).toBe('/en/whats-new')
  expect(head).toHaveBeenCalled()
  const en = mount(WhatsNewPage, { props: { lang: 'en' }, global: { stubs } })
  expect(en.get('[data-testid="whats-new-lang"]').attributes('href')).toBe('/whats-new')
})

it('WhatsNewPage empty state', () => {
  vi.stubGlobal('__RELEASE_NOTES__', [])
  const w = mount(WhatsNewPage, { props: { lang: 'en' }, global: { stubs } })
  expect(w.find('[data-testid="whats-new-empty"]').exists()).toBe(true)
  expect(w.find('[data-testid="release"]').exists()).toBe(false)
})

// ----------------------------------------------------------------- NoteCard
const card = (n: Record<string, unknown>, props: Record<string, unknown> = {}) =>
  mount(NoteCard, { props: { note: n, ...props } as never, global: { stubs }, attachTo: document.body })

it('NoteCard plain note: text, tilt, long flag, touch and gesture options', async () => {
  const w = card(note({ text: 'x'.repeat(120), color: 'pink' }))
  expect(w.get('[data-testid="note-text"]').text()).toHaveLength(120)
  expect(w.attributes('data-long')).toBeDefined()
  expect(w.find('[data-testid="note-more-n1"]').exists()).toBe(false)
  expect(w.find('[data-testid="agent-n1"]').exists()).toBe(false)
  gestureOpts!.zoom()
  expect(zoom.openZoom).toHaveBeenCalledWith('n1', null)
  expect(gestureOpts!.enabled()).toBe(true)
  expect(touchOpts!.enabled()).toBe(true)
  touchOpts!.begin()
  expect(ui.dragNoteId).toBe('n1')
  touchOpts!.end()
  expect(ui.dragNoteId).toBeNull()
  const short = card(note({ id: 'zz', groupId: 'g1', frozen: true, text: 'a' }))
  expect(short.attributes('data-long')).toBeUndefined()
  gestureOpts!.zoom()
  expect(zoom.openZoom).toHaveBeenLastCalledWith('zz', 'g1')
  expect(touchOpts!.enabled()).toBe(false)
  board.locked = true
  expect(touchOpts!.enabled()).toBe(false)
})

it('NoteCard read more button toggles', async () => {
  noteFit.clipped.value = true
  const w = card(note())
  const b = w.get('[data-testid="note-more-n1"]')
  expect(b.text()).toBe('note.readMore')
  await b.trigger('click')
  expect(b.text()).toBe('note.readLess')
})

it('NoteCard badges, live editing, actions, presenter, estimate, vote', async () => {
  ;(board.actionsBySource as Map<string, unknown[]>).set('n1', [1, 2])
  ;(live.editingNote as Map<string, unknown>).set('n1', [{ name: 'Bob' }, { name: '' }])
  estimation.estimates = { n1: { card: 5, source: 'import' } }
  ui.presenter = true
  const w = card(
    note({
      agent: true,
      pending: true,
      edited: true,
      pinned: true,
      frozen: true,
      votable: true,
      text: 'Q',
      author: '',
    }),
  )
  expect(w.find('[data-testid="agent-n1"]').exists()).toBe(true)
  expect(w.find('[data-testid="pending-n1"]').exists()).toBe(true)
  expect(w.find('[data-testid="edited-n1"]').exists()).toBe(true)
  expect(w.find('[data-testid="being-edited-n1"]').attributes('title')).toContain('Bob')
  expect(w.find('[data-testid="pinned-n1"]').exists()).toBe(true)
  expect(w.find('[data-testid="frozen-n1"]').exists()).toBe(true)
  expect(w.find('.by').exists()).toBe(false)
  await w.get('[data-testid="action-badge-n1"]').trigger('click')
  expect(ui.openActionsFor).toHaveBeenCalledWith('n1')
  await w.get('[data-testid="note-spotlight-n1"]').trigger('click')
  expect(ui.spotlightNoteId).toBe('n1')
  await w.get('[data-testid="approve-n1"]').trigger('click')
  await w.get('[data-testid="reject-n1"]').trigger('click')
  const cmds = board.commands as Record<string, ReturnType<typeof vi.fn>>
  expect(cmds.approve).toHaveBeenCalledWith('n1')
  expect(cmds.deleteNote).toHaveBeenCalledWith('n1')
  board.access = { role: 'participant' }
  await nextTick()
  expect(w.find('[data-testid="approve-n1"]').exists()).toBe(false)
  board.votingEnabled = false
  await nextTick()
})

it('NoteCard participant and unmatched flags', () => {
  board.access = { role: 'participant' }
  const w = card(note({ pending: true, votable: false, author: 'Z' }))
  expect(w.find('[data-testid="approve-n1"]').exists()).toBe(false)
  expect(w.find('.by').text()).toBe('Z')
})

it('NoteCard flight on mount for my note', () => {
  flights.consume.mockReturnValue({ x: 1 })
  const scroll = vi.fn()
  ;(Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = scroll
  const w = card(note())
  expect(w.classes()).toContain('is-flying')
  expect(scroll).toHaveBeenCalled()
  expect(flights.fly).toHaveBeenCalled()
  expect(ui.quietScrollUntil).toBeGreaterThan(0)
  flights.consume.mockClear()
  card(note({ mine: false }))
  expect(flights.consume).not.toHaveBeenCalled()
})

it('NoteCard editNoteId watcher opens the composer only when allowed', async () => {
  card(note())
  ui.editNoteId = 'other'
  await nextTick()
  expect(ui.editInComposer).not.toHaveBeenCalled()
  ui.editNoteId = 'n1'
  await nextTick()
  expect(ui.editInComposer).toHaveBeenCalledWith('n1', 'c1')
  expect(ui.editNoteId).toBeNull()
  rights.edit.mockReturnValue({ shown: true, reason: 'x' })
  ui.editNoteId = 'n1'
  await nextTick()
  rights.edit.mockReturnValue({ shown: false, reason: null })
  ui.editNoteId = 'n1'
  await nextTick()
  expect(ui.editInComposer).toHaveBeenCalledTimes(1)
})

it('NoteCard drag and drop', async () => {
  const w = card(note())
  const setData = vi.fn()
  const dt = { setData, effectAllowed: '' }
  await w.trigger('dragstart', { dataTransfer: dt })
  expect(ui.dragNoteId).toBe('n1')
  expect(setData).toHaveBeenCalledWith('text/plain', 'n1')
  expect(dt.effectAllowed).toBe('move')
  await w.trigger('dragstart')
  await w.trigger('dragover')
  expect(w.classes()).not.toContain('over')
  ui.dragNoteId = 'n2'
  await w.trigger('dragover')
  expect(w.classes()).toContain('over')
  await w.trigger('dragleave')
  expect(w.classes()).not.toContain('over')
  await w.trigger('drop')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).groupNotes).toHaveBeenCalledWith('n2', 'n1')
  ui.dragNoteId = 'n1'
  await w.trigger('drop')
  ui.dragNoteId = null
  await w.trigger('drop')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).groupNotes).toHaveBeenCalledTimes(1)
  await w.trigger('dragend')
  touch.touching.mockReturnValue(true)
  ui.dragNoteId = null
  await w.trigger('dragstart', { dataTransfer: dt })
  expect(ui.dragNoteId).toBeNull()
  touch.touching.mockReturnValue(false)
})

// ----------------------------------------------------------------- NoteMenu
const menu = (n: Record<string, unknown>, props: Record<string, unknown> = {}) =>
  mount(NoteMenu, { props: { note: n, ...props } as never, global: { stubs } })
const C = () => board.commands as Record<string, ReturnType<typeof vi.fn>>

it('NoteMenu basic items: recolor, palette, action, freeze, pin, zoom, estimate', async () => {
  const w = menu(note())
  await w.get('.cp').trigger('click')
  expect(C().recolorNote).toHaveBeenCalledWith('n1', 'blue')
  await w.get('.cm').trigger('click')
  expect(ui.openPalette).toHaveBeenCalledWith('n1')
  await w.get('[data-testid="create-action-n1"]').trigger('click')
  expect(ui.openActionFrom).toHaveBeenCalledWith({ sourceId: 'n1', text: 'Hello', owner: 'Ann' })
  await w.get('[data-testid="freeze-n1"]').trigger('click')
  expect(C().freeze).toHaveBeenCalled()
  await w.get('[data-testid="pin-n1"]').trigger('click')
  expect(C().pin).toHaveBeenCalled()
  await w.get('[data-testid="zoom-n1"]').trigger('click')
  expect(zoom.openZoom).toHaveBeenCalledWith('n1', null)
  await w.get('[data-testid="estimate-n1"]').trigger('click')
  expect(entry.estimate).toHaveBeenCalledWith('n1', 'c1')
  await w.get('[data-testid="estimate-room-n1"]').trigger('click')
  expect(entry.inRoom).toHaveBeenCalledWith('Hello')
  await w.get('[data-testid="edit-n1"]').trigger('click')
  expect(ui.editInComposer).toHaveBeenCalledWith('n1', 'c1')
  await w.get('[data-testid="unpublish-n1"]').trigger('click')
  expect(unpublishReq).toHaveBeenCalledWith('n1')
  expect(w.text()).toContain('note.unpublish')
  const others = w.findAll('.dd-item').filter((b) => b.text() === 'Two')
  await others[0]!.trigger('click')
  expect(C().moveNote).toHaveBeenCalledWith('n1', 'c2')
  await w.get('[data-testid="delete-n1"]').trigger('click')
  expect(C().deleteNote).toHaveBeenCalledWith('n1')
})

it('NoteMenu alternate states: frozen, pinned, grouped, gated, no author, others notes', async () => {
  board.availability = vi.fn(() => ({ allowed: false, closedBy: 'vote' }))
  zoom.zoomable.mockReturnValue(false)
  entry.canStart.value = false
  rights.edit.mockReturnValue({ shown: true, reason: 'r' })
  rights.unpublish.mockReturnValue({ shown: true, reason: 'r' })
  board.columns = [{ id: 'c1', title: 'One', icon: 'a' }]
  const w = menu(note({ frozen: true, pinned: true, groupId: 'g', mine: false, author: undefined }))
  expect(w.find('[data-testid="zoom-n1"]').exists()).toBe(false)
  expect(w.find('[data-testid="estimate-n1"]').exists()).toBe(false)
  expect(w.find('[data-testid="pin-n1"]').exists()).toBe(false)
  expect(w.get('[data-testid="create-action-n1"]').attributes('title')).toContain('agenda.phase.vote')
  expect(w.text()).toContain('note.unpublish.others')
  expect(w.find('[data-testid="delete-n1"]').exists()).toBe(false)
  expect(w.find('.lbl-sm').exists()).toBe(false)
  await w.get('[data-testid="freeze-n1"]').trigger('click')
  expect(C().unfreeze).toHaveBeenCalled()
  await w.get('[data-testid="ungroup-n1"]').trigger('click')
  expect(C().ungroupNote).toHaveBeenCalledWith('n1')
  board.availability = vi.fn(() => ({ allowed: false }))
})

it('NoteMenu gated without closedBy, pinned note unpins, hidden edit, non-steer', async () => {
  board.availability = vi.fn(() => ({ allowed: false }))
  rights.edit.mockReturnValue({ shown: false, reason: null })
  const w = menu(note({ pinned: true }))
  expect(w.get('[data-testid="create-action-n1"]').attributes('title')).toContain('gated.actions.closed')
  expect(w.find('[data-testid="edit-n1"]').exists()).toBe(false)
  await w.get('[data-testid="pin-n1"]').trigger('click')
  expect(C().unpin).toHaveBeenCalled()
  board.access = { canSteer: false }
  await nextTick()
  expect(w.find('[data-testid="freeze-n1"]').exists()).toBe(false)
  expect(w.find('[data-testid="pin-n1"]').exists()).toBe(false)
  rights.unpublish.mockReturnValue({ shown: false })
})

it('NoteMenu action from a note without author has no owner', async () => {
  const w = menu(note({ author: undefined }))
  await w.get('[data-testid="create-action-n1"]').trigger('click')
  expect(ui.openActionFrom).toHaveBeenCalledWith({ sourceId: 'n1', text: 'Hello', owner: '' })
})

it('NoteMenu hides unpublish when not shown and inGroup hides pin', () => {
  rights.unpublish.mockReturnValue({ shown: false, reason: null })
  const w = menu(note(), { inGroup: true })
  expect(w.find('[data-testid="unpublish-n1"]').exists()).toBe(false)
  expect(w.find('[data-testid="pin-n1"]').exists()).toBe(false)
  expect(w.find('[data-testid="ungroup-n1"]').exists()).toBe(true)
})

it('NoteMenu delete asks when pinned or not mine, and confirms', async () => {
  const w = menu(note({ pinned: true }))
  await w.get('[data-testid="delete-n1"]').trigger('click')
  expect(C().deleteNote).not.toHaveBeenCalled()
  await w.get('.no').trigger('click')
  expect(w.find('.cd').exists()).toBe(false)
  await w.get('[data-testid="delete-n1"]').trigger('click')
  await w.get('.ok').trigger('click')
  expect(C().deleteNote).toHaveBeenCalledWith('n1')
  const o = menu(note({ mine: false }))
  await o.get('[data-testid="delete-n1"]').trigger('click')
  expect(o.find('.cd').exists()).toBe(true)
})

it('NoteMenu group with: pick targets, bulk group, toggle off, panel scroll', async () => {
  board.itemsFor = vi.fn(() => [
    { kind: 'note', note: { id: 'n1', text: 'self' } },
    { kind: 'note', note: { id: 'n2', text: 'y'.repeat(60) } },
    { kind: 'group', group: { id: 'g1' }, title: 'G', notes: [{ id: 'n3' }, { id: 'n4' }] },
    { kind: 'group', group: { id: 'g2' }, title: 'Mine', notes: [{ id: 'n1' }] },
  ])
  const w = menu(note(), {})
  document.body.innerHTML = ''
  const mounted = mount(NoteMenu, {
    props: { note: note() } as never,
    global: {
      stubs: {
        ...stubs,
        Dropdown: {
          template:
            '<div class="dd-panel"><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="() => {}" /></div>',
        },
      },
    },
    attachTo: document.body,
  })
  w.unmount()
  const go = mounted.get('[data-testid="group-with-n1"]')
  await go.trigger('click')
  Object.defineProperty(mounted.get('.dd-panel').element, 'scrollHeight', { value: 99, configurable: true })
  expect(mounted.findAll('.gw-pick')).toHaveLength(2)
  expect(mounted.get('[data-testid="group-bulk-go"]').attributes('disabled')).toBeDefined()
  await mounted.get('[data-testid="group-bulk-go"]').trigger('click')
  expect(C().groupNotes).not.toHaveBeenCalled()
  await mounted.get('[data-testid="group-onto-n2"]').trigger('click')
  await mounted.get('[data-testid="group-onto-g1"]').trigger('click')
  await mounted.get('[data-testid="group-onto-g1"]').trigger('click')
  await mounted.get('[data-testid="group-onto-g1"]').trigger('click')
  expect(mounted.get('[data-testid="group-bulk-go"]').text()).toContain('"n":3')
  await mounted.get('[data-testid="group-bulk-go"]').trigger('click')
  expect(C().groupNotes).toHaveBeenNthCalledWith(1, 'n1', 'n2')
  expect(C().groupNotes).toHaveBeenNthCalledWith(2, 'n3', 'n1')
  await go.trigger('click')
  expect(mounted.find('.gw-list').exists()).toBe(false)
  await go.trigger('click')
  await nextTick()
  expect(mounted.find('.gw-list').exists()).toBe(true)
})

it('NoteMenu group list without a panel ancestor and locked board', async () => {
  board.itemsFor = vi.fn(() => [{ kind: 'note', note: { id: 'n2', text: 'y' } }])
  const w = menu(note())
  await w.get('[data-testid="group-with-n1"]').trigger('click')
  await nextTick()
  expect(w.find('.gw-list').exists()).toBe(true)
  board.locked = true
  await nextTick()
  expect(w.find('[data-testid="group-with-n1"]').exists()).toBe(false)
})
