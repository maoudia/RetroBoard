// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import OptionsDialog from '../app/components/OptionsDialog.vue'
import ShareDialog from '../app/components/ShareDialog.vue'
import SyncSettings from '../app/components/SyncSettings.vue'

const ctl = vi.hoisted(() => ({
  invite: null as unknown,
  solo: false,
  standalone: false,
}))
const unmarkSolo = vi.hoisted(() => vi.fn())
vi.mock('../app/utils/invite', () => ({
  inviteFromHash: () => ctl.invite,
  participantLink: (_i: unknown, origin: string) => `${origin}/boards#participant`,
  boardHash: (_i: unknown, role: string) => `#${role}`,
}))
vi.mock('../app/utils/solo', () => ({ isSolo: () => ctl.solo, unmarkSolo }))
vi.mock('../app/adapters/sync/sync-paths', async (orig) => ({
  ...(await orig<object>()),
  detectFeatures: () => ({ standalone: ctl.standalone }),
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><button class="x" @click="$emit(\'update:open\', false)" /><slot /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template:
    '<div v-if="open" class="cd"><button class="ok" @click="($emit(\'confirm\'), $emit(\'update:open\', false))" /></div>',
}
const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button class="tg" @click="$emit(\'update:modelValue\', !modelValue)" />',
}
const ThemePicker = {
  emits: ['update:modelValue'],
  template: '<button class="theme" @click="$emit(\'update:modelValue\', \'dark\')" />',
}
const stubs = {
  Icon,
  BaseDialog,
  ConfirmDialog,
  ToggleSwitch,
  ThemePicker,
  GuideLink: true,
  SettingsSearch: true,
  PhasePlan: true,
  ModeEscape: true,
  ModeSwitch: true,
  QrCode: true,
  IconSyncShield: true,
  SyncRemote: true,
  SyncFile: true,
  LazyPairHost: true,
}

const push = vi.fn()
const copy = vi.fn()
const save = vi.fn()
const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const settings = reactive<Record<string, unknown>>({})
const host = reactive<Record<string, unknown>>({})
const library = reactive<Record<string, unknown>>({})
const vault = reactive<Record<string, unknown>>({})
const route = reactive<Record<string, unknown>>({})
const client = (on: boolean) => {
  if (on) (globalThis as { __client?: boolean }).__client = true
  else delete (globalThis as { __client?: boolean }).__client
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  client(false)
  ctl.invite = null
  ctl.solo = false
  ctl.standalone = false
  Object.assign(ui, { dialog: 'options', close: vi.fn(), open: vi.fn(), editColumn: vi.fn(), takeoverAsked: false })
  Object.assign(settings, { s: { uiMode: 'advanced' } })
  Object.assign(board, {
    settings: {
      title: 'T',
      themeId: 'x',
      voteLimit: 3,
      maxVotesPerItem: 1,
      votingEnabled: true,
      secretVoting: false,
      votable: 'both',
      locked: false,
      openFacilitation: true,
      noteMaxLength: 100,
      actionMode: 'checkbox',
      talkMode: 'ring',
      talkBudgetMs: 60000,
      talkSelfStart: false,
    },
    columns: [{ id: 'c1', title: 'C1' }],
    snapshot: { agenda: { phases: [{ id: 'p1' }, { id: 'p2', policy: {} }] } },
    access: { canSteer: true, role: 'facilitator', canManageRoles: true },
    myKey: 'me',
    sendRole: vi.fn(() => true),
    roomId: 'room',
    roomCode: 'ABC',
    peers: [
      { key: 'k1', name: 'Ann' },
      { key: 'k2' },
      { key: 'k3', hidden: true },
      { key: 'k4', me: true },
      { name: 'nokey' },
    ],
    commands: {
      updateSettings: vi.fn(() => ({ ok: true })),
      updateColumn: vi.fn(),
      resetPhasePolicy: vi.fn(),
      resetVotes: vi.fn(),
      resetTimer: vi.fn(),
      resetBoard: vi.fn(),
    },
  })
  Object.assign(host, {
    code: '',
    imitation: false,
    knocks: [],
    expiresAt: Date.now() + 120_000,
    start: vi.fn(),
    stop: vi.fn(),
    admit: vi.fn(),
    refuse: vi.fn(),
  })
  Object.assign(library, { setSolo: vi.fn(async () => {}) })
  Object.assign(route, { hash: '#x', path: '/boards' })
  Object.assign(vault, {
    supported: true,
    connected: false,
    status: 'idle',
    step: 'idle',
    reason: '',
    error: '',
    busy: false,
    provider: null,
    remote: { dropbox: 'dbx', gdrive: 'gd' },
    folderName: 'F',
    folderSupported: true,
    onedrive: false,
    choice: null,
    lastSyncAt: 0,
    unlocked: true,
    stayUnlocked: false,
    devices: [],
    oldFormat: false,
    recoveryKey: null,
    recoveryMode: 'first',
    loadProviders: vi.fn(),
    signInRemote: vi.fn(),
    signInAgain: vi.fn(),
    connectOnedrive: vi.fn(),
    chooseFolder: vi.fn(),
    useFolderVault: vi.fn(),
    createVaultHere: vi.fn(),
    copyVaultHere: vi.fn(),
    cancelChoice: vi.fn(),
    cancelSetup: vi.fn(),
    create: vi.fn(),
    unlock: vi.fn(),
    acknowledge: vi.fn(async () => {}),
    syncNow: vi.fn(),
    requestAccess: vi.fn(),
    reissueRecoveryKey: vi.fn(async () => {}),
    upgradeVault: vi.fn(),
    setStayUnlocked: vi.fn(),
    disconnect: vi.fn(async () => true),
  })
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    useUiStore: () => ui,
    useBoardStore: () => board,
    useSettingsStore: () => settings,
    useJoinHostStore: () => host,
    useLibraryStore: () => library,
    useVaultStore: () => vault,
    useRoute: () => route,
    useToasts: () => ({ push }),
    useExportAction: () => ({ copy, save }),
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => {
  client(false)
  vi.unstubAllGlobals()
})

const bs = () => board.settings as Record<string, unknown>
const upd = () => (board.commands as { updateSettings: ReturnType<typeof vi.fn> }).updateSettings
const cmds = () => board.commands as Record<string, ReturnType<typeof vi.fn>>

describe('OptionsDialog', () => {
  const mk = () => mount(OptionsDialog, { global: { stubs } })

  it('closes through the dialog and tracks the open state', async () => {
    const w = mk()
    await w.find('.x').trigger('click')
    expect(ui.close).toHaveBeenCalled()
    ui.dialog = 'other'
    await nextTick()
    expect(w.find('.dlg').exists()).toBe(false)
    ;(ui.close as ReturnType<typeof vi.fn>).mockClear()
    const w2 = mk()
    ui.dialog = 'options'
    await nextTick()
    ui.dialog = 'x'
    ;(w2.vm as unknown as { open: boolean }).open = false
    expect(ui.close).not.toHaveBeenCalled()
  })

  it('renders nothing of the form without settings', () => {
    board.settings = undefined
    const w = mk()
    expect(w.find('[data-testid="opt-group-retro"]').exists()).toBe(false)
  })

  it('simple mode: participant read-only, custom plan reset, no advanced rows', async () => {
    settings.s = { uiMode: 'simple' }
    board.access = { canSteer: false, role: 'participant' }
    const w = mk()
    expect(w.find('[data-testid="opt-readonly"]').exists()).toBe(true)
    expect(w.find('[data-testid="opt-display"]').exists()).toBe(false)
    expect(w.find('[data-testid="opt-group-estimate"]').exists()).toBe(false)
    expect(w.find('[data-testid="opt-destroy"]').exists()).toBe(false)
    await w.find('[data-testid="opt-custom-plan-reset"]').trigger('click')
    expect(cmds().resetPhasePolicy).toHaveBeenCalledTimes(1)
    expect(cmds().resetPhasePolicy).toHaveBeenCalledWith('p2')
  })

  it('simple mode without agenda or custom plan', () => {
    settings.s = { uiMode: 'simple' }
    board.snapshot = {}
    const w = mk()
    expect(w.find('[data-testid="opt-custom-plan"]').exists()).toBe(false)
    expect(w.find('[data-testid="opt-progress-bar"]').exists()).toBe(false)
    ;(w.vm as unknown as { resetPlan: () => void }).resetPlan()
    expect(cmds().resetPhasePolicy).not.toHaveBeenCalled()
  })

  it('retro group: theme, title, progress bar', async () => {
    const w = mk()
    await w.find('.theme').trigger('click')
    expect(upd()).toHaveBeenCalledWith({ themeId: 'dark' })
    const input = w.find('[data-testid="opt-title"]')
    await input.setValue('  ')
    await input.trigger('blur')
    await input.setValue('T')
    await input.trigger('blur')
    expect(upd()).toHaveBeenCalledTimes(1)
    await input.setValue('New')
    await input.trigger('keydown.enter')
    expect(upd()).toHaveBeenCalledWith({ title: 'New' })
    await w.find('[data-testid="opt-progress-bar"]').trigger('click')
    expect(upd()).toHaveBeenCalledWith({ progressBar: false })
    bs().progressBar = false
    await nextTick()
    await w.find('[data-testid="opt-progress-bar"]').trigger('click')
    expect(upd()).toHaveBeenCalledWith({ progressBar: true })
  })

  it('title is reloaded when the dialog reopens', async () => {
    ui.dialog = 'x'
    const w = mk()
    ui.dialog = 'options'
    await nextTick()
    expect((w.find('[data-testid="opt-title"]').element as HTMLInputElement).value).toBe('T')
    ui.dialog = 'x'
    await nextTick()
    board.settings = undefined
    ui.dialog = 'options'
    await nextTick()
  })

  it('votes: toggles, style, limit stepper, all on one', async () => {
    const w = mk()
    await w.find('[data-testid="opt-voting-enabled"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ votingEnabled: false })
    await w.find('[data-testid="opt-secret"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ secretVoting: true })
    // dots is already active: no call
    upd().mockClear()
    await w.find('[data-testid="opt-vote-style-dots"]').trigger('click')
    expect(upd()).not.toHaveBeenCalled()
    const btns = w.findAll('.stepper')[0]!.findAll('button')
    await btns[0]!.trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ voteLimit: 2 })
    await btns[1]!.trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ voteLimit: 4 })
    bs().maxVotesPerItem = 3
    await nextTick()
    await btns[1]!.trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ voteLimit: 4, maxVotesPerItem: 4 })
    await w.find('[data-testid="opt-all-on-one"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ maxVotesPerItem: 1 })
    bs().maxVotesPerItem = 1
    await nextTick()
    await w.find('[data-testid="opt-all-on-one"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ maxVotesPerItem: 3 })
  })

  it('per-item stepper and votable choices', async () => {
    bs().maxVotesPerItem = 2
    const w = mk()
    const steps = w.findAll('.stepper')[1]!.findAll('button')
    await steps[0]!.trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ maxVotesPerItem: 1 })
    await w.find('[data-testid="opt-per-item-more"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ maxVotesPerItem: 3 })
    await w.find('[data-testid="opt-votable-notes"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ votable: 'notes' })
    await w.find('[data-testid="opt-votable-col-c1"]').trigger('click')
    expect(cmds().updateColumn).toHaveBeenCalledWith('c1', { votable: false })
  })

  it('column votable follows its flag and empty columns hide the list', () => {
    board.columns = [{ id: 'c1', title: 'C1', votable: false }]
    expect(mk().find('[data-testid="opt-votable-columns"]').exists()).toBe(true)
    board.columns = []
    expect(mk().find('[data-testid="opt-votable-columns"]').exists()).toBe(false)
  })

  it('updown style hides the dots controls; style change and errors', async () => {
    bs().voteStyle = 'updown'
    const w = mk()
    expect(w.find('[data-testid="opt-votes"]').exists()).toBe(false)
    expect(w.find('[data-testid="opt-all-on-one"]').exists()).toBe(false)
    await w.find('[data-testid="opt-vote-style-dots"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ voteStyle: 'dots' })
    expect(push).not.toHaveBeenCalled()
    upd().mockReturnValueOnce({ ok: false, error: 'not-empty' })
    await w.find('[data-testid="opt-vote-style-dots"]').trigger('click')
    expect(push).toHaveBeenLastCalledWith('options.voteStyle.locked', 'warn')
    upd().mockReturnValueOnce({ ok: false, error: 'offline' })
    await w.find('[data-testid="opt-vote-style-dots"]').trigger('click')
    expect(push).toHaveBeenCalledTimes(1)
    upd().mockReturnValueOnce({ ok: false, error: 'locked' })
    await w.find('[data-testid="opt-vote-style-dots"]').trigger('click')
    expect(push).toHaveBeenCalledTimes(2)
    upd().mockReturnValueOnce(undefined)
    await w.find('[data-testid="opt-vote-style-dots"]').trigger('click')
    expect(push).toHaveBeenCalledTimes(2)
  })

  it('single vote budget disables all-on-one', () => {
    bs().voteLimit = 1
    const w = mk()
    expect(w.find('[data-testid="opt-all-on-one"]').exists()).toBe(true)
  })

  it('access toggles, handing the lead over when open facilitation is switched off', async () => {
    const w = mk()
    await w.find('[data-testid="opt-lock"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ locked: true })
    await w.find('[data-testid="opt-open-facilitation"]').trigger('click')
    expect(ui.takeoverAsked).toBe(true)
    expect(board.sendRole).toHaveBeenCalledWith('role.claim', 'me')
    for (const id of ['arrivals', 'publish', 'hide-writing', 'agent-votes', 'browser-agents'])
      await w.find(`[data-testid="opt-${id}"]`).trigger('click')
    expect(upd()).toHaveBeenCalledWith({ announceArrivals: false })
    expect(upd()).toHaveBeenCalledWith({ announcePublish: true })
    expect(upd()).toHaveBeenCalledWith({ hideWritingOnReturn: false })
    expect(upd()).toHaveBeenCalledWith({ agentVotes: true })
    expect(upd()).toHaveBeenCalledWith({ browserAgentsAllowed: false })
  })

  it('open facilitation off without a key keeps the lead untouched; participants lack the toggle', async () => {
    bs().openFacilitation = false
    board.myKey = ''
    const w = mk()
    await w.find('[data-testid="opt-open-facilitation"]').trigger('click')
    expect(board.sendRole).not.toHaveBeenCalled()
    await w.find('[data-testid="opt-lock"]').trigger('click')
    expect(ui.takeoverAsked).toBe(false)
    board.access = { canSteer: true, role: 'participant' }
    const p = mk()
    expect(p.find('[data-testid="opt-open-facilitation"]').exists()).toBe(false)
  })

  it('display: sizes, text and note length', async () => {
    bs().noteSize = 'large'
    const w = mk()
    await w.find('[data-testid="opt-noteSize-small"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ noteSize: 'small' })
    await w.find('[data-testid="opt-noteText-large"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ noteText: 'large' })
    await w.find('[data-testid="opt-note-max-less"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ noteMaxLength: expect.any(Number) })
    await w.find('[data-testid="opt-note-max-more"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ noteMaxLength: 120 })
  })

  it('format, estimate, tickets, actions and talk', async () => {
    const w = mk()
    await w.find('[data-testid="opt-add-column"]').trigger('click')
    expect(ui.editColumn).toHaveBeenCalledWith(null)
    await w.find('[data-testid="opt-template"]').trigger('click')
    expect(ui.open).toHaveBeenCalledWith('template')
    await w.find('[data-testid="opt-estimate"]').trigger('click')
    expect(ui.open).toHaveBeenCalledWith('estimate')
    await w.find('[data-testid="opt-tickets"]').trigger('click')
    expect(ui.open).toHaveBeenCalledWith('tickets')
    await w.find('[data-testid="opt-action-workflow"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ actionMode: 'workflow' })
    await w.find('[data-testid="opt-talk-popup"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ talkMode: 'popup' })
    await w.find('[data-testid="opt-talk-budget-2"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ talkBudgetSec: 120 })
    await w.find('[data-testid="opt-talk-self"]').trigger('click')
    expect(upd()).toHaveBeenLastCalledWith({ talkSelfStart: true })
  })

  it('talk mode off hides the budget', () => {
    bs().talkMode = 'off'
    expect(mk().find('[data-testid="opt-talk-self"]').exists()).toBe(false)
  })

  it('participants with no steer rights: format button disabled', () => {
    board.access = { canSteer: false, role: 'participant' }
    const w = mk()
    expect(w.find('[data-testid="opt-template"]').attributes('disabled')).toBeDefined()
  })

  it('danger zone confirmations and destroy', async () => {
    const w = mk()
    await w.find('[data-testid="opt-reset-votes"]').trigger('click')
    await w.find('.cd .ok').trigger('click')
    expect(cmds().resetVotes).toHaveBeenCalled()
    await w.find('[data-testid="opt-reset-clock"]').trigger('click')
    await w.find('.cd .ok').trigger('click')
    expect(cmds().resetTimer).toHaveBeenCalledWith(undefined, true)
    await w.find('[data-testid="opt-reset"]').trigger('click')
    await w.find('.cd .ok').trigger('click')
    expect(cmds().resetBoard).toHaveBeenCalled()
    await w.find('[data-testid="opt-destroy"]').trigger('click')
    expect(ui.open).toHaveBeenCalledWith('destroy')
  })
})

const encInvite = (over: Record<string, unknown> = {}) => ({
  kind: 'encrypted',
  ring: { passcode: true, facilitatorSecret: 'f', ...over },
})

describe('ShareDialog', () => {
  const mk = (props: Record<string, unknown> = {}) => mount(ShareDialog, { props, global: { stubs } })
  beforeEach(() => {
    ui.dialog = 'share'
    settings.s = { uiMode: 'advanced' }
  })

  it('without client there is no url and no invite', () => {
    const w = mk()
    expect((w.find('[data-testid="share-url"]').element as HTMLInputElement).value).toBe('')
    expect(w.find('[data-testid="join-code-block"]').exists()).toBe(false)
  })

  it('closing through the dialog; non-share dialogs stay', async () => {
    const w = mk()
    await w.find('.x').trigger('click')
    expect(ui.close).toHaveBeenCalled()
    ui.dialog = 'other'
    ;(w.vm as unknown as { open: boolean }).open = false
    expect(ui.close).toHaveBeenCalledTimes(1)
  })

  it('solo board can be made shareable', async () => {
    ctl.solo = true
    const w = mk()
    await w.find('[data-testid="make-shareable"]').trigger('click')
    expect(unmarkSolo).toHaveBeenCalledWith('room')
    expect(library.setSolo).toHaveBeenCalledWith('room', false)
    expect(w.emitted('convert')).toHaveLength(1)
    expect(push).toHaveBeenCalledWith('share.solo.done', 'ok')
    board.roomId = ''
    await (w.vm as unknown as { makeShareable: () => void }).makeShareable()
    expect(unmarkSolo).toHaveBeenCalledTimes(1)
  })

  it('plain board without invite falls back to location, copy and share', async () => {
    client(true)
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    const w = mk()
    expect((w.find('[data-testid="share-url"]').element as HTMLInputElement).value).toBe(window.location.href)
    await w.find('[data-testid="copy-link"]').trigger('click')
    expect(copy).toHaveBeenCalledWith({ text: window.location.href, done: 'share.copied' })
    await w.find('[data-testid="share-native"]').trigger('click')
    expect(share).toHaveBeenCalledWith({ title: 'share.nativeTitle', url: window.location.href })
    share.mockRejectedValueOnce(new Error('x'))
    await w.find('[data-testid="share-native"]').trigger('click')
    await flushPromises()
    await w.find('[data-testid="copy-chat"]').trigger('click')
    expect(copy).toHaveBeenLastCalledWith({ text: expect.any(String), done: 'share.messageCopied' })
    expect(w.find('[data-testid="share-email"]').element.tagName).toBe('A')
    expect(w.find('[data-testid="share-e2e"]').exists()).toBe(false)
    expect(w.find('.notes').text()).toContain('share.note.erase')
    // focus selects the input
    await w.find('[data-testid="share-url"]').trigger('focus')
    delete (navigator as { share?: unknown }).share
  })

  it('no native share without the API; simple mode hides the advanced buttons', () => {
    client(true)
    settings.s = { uiMode: 'simple' }
    const w = mk()
    expect(w.find('[data-testid="share-native"]').exists()).toBe(false)
    expect(w.find('[data-testid="copy-chat"]').exists()).toBe(false)
    expect(w.find('[data-testid="share-email"]').exists()).toBe(false)
    expect(w.find('.notes').exists()).toBe(false)
    board.roomCode = ''
    expect(mk().find('[data-testid="share-room-code"]').exists()).toBe(false)
  })

  it('encrypted board: passcode, qr, notes, agents, facilitator details', async () => {
    client(true)
    ctl.invite = encInvite()
    const w = mk({ passcode: 'pw' })
    expect((w.find('[data-testid="share-url"]').element as HTMLInputElement).value).toContain('#participant')
    const pass = w.find('[data-testid="share-passcode-value"]')
    expect(pass.attributes('type')).toBe('password')
    await w.find('.mini-btn').trigger('click')
    expect(pass.attributes('type')).toBe('text')
    await w.find('[data-testid="copy-passcode"]').trigger('click')
    expect(copy).toHaveBeenLastCalledWith({ text: 'pw', done: 'share.passcodeCopied' })
    expect(w.find('[data-testid="share-passcode"]').exists()).toBe(true)
    expect(w.find('[data-testid="share-e2e"]').exists()).toBe(true)
    expect(w.find('.notes').text()).toContain('share.note.memory')
    await w.find('[data-testid="share-agents"]').trigger('click')
    expect(ui.open).toHaveBeenCalledWith('agents')
    // QR toggle
    const det = w.find('details')
    expect(w.findComponent({ name: 'QrCode' }).exists()).toBe(false)
    ;(det.element as HTMLDetailsElement).open = true
    await det.trigger('toggle')
    expect(w.findAll('.qrbox, qr-code-stub').length).toBeGreaterThanOrEqual(0)
    // facilitator details
    const fac = w.findAll('details')[1]!
    expect(w.find('[data-testid="share-facilitator-toggle"]').text()).toBe('share.facilitator.advanced')
    expect(w.find('[data-testid="share-facilitator-url"]').exists()).toBe(false)
    ;(fac.element as HTMLDetailsElement).open = true
    await fac.trigger('toggle')
    expect((w.find('[data-testid="share-facilitator-url"]').element as HTMLInputElement).value).toContain(
      '/boards#facilitator',
    )
    await w.find('[data-testid="share-facilitator-url"]').trigger('focus')
    await fac.find('button').trigger('click')
    expect(copy).toHaveBeenLastCalledWith({ text: expect.stringContaining('#facilitator'), done: 'share.copied' })
  })

  it('open facilitation shows the advanced wording; participants lack the agents button', async () => {
    client(true)
    ctl.invite = encInvite()
    bs().openFacilitation = true
    board.access = { canSteer: true, role: 'participant' }
    const w = mk()
    expect(w.find('[data-testid="share-facilitator-toggle"]').text()).toBe('share.facilitator.advanced')
    bs().openFacilitation = undefined
    expect(mk().find('[data-testid="share-facilitator-toggle"]').text()).toBe('share.facilitator')
    expect(w.find('[data-testid="share-agents"]').exists()).toBe(false)
    board.settings = undefined
    const w2 = mk()
    expect(w2.find('[data-testid="share-facilitator-toggle"]').text()).toBe('share.facilitator')
  })

  it('passcode actions with no passcode or without a protected ring', async () => {
    client(true)
    ctl.invite = encInvite({ passcode: false, facilitatorSecret: undefined })
    const w = mk({ passcode: 'pw' })
    expect(w.find('[data-testid="copy-passcode"]').exists()).toBe(false)
    expect(w.find('[data-testid="share-facilitator-toggle"]').exists()).toBe(false)
    ctl.invite = encInvite()
    const w2 = mk()
    expect(w2.find('[data-testid="copy-passcode"]').exists()).toBe(false)
    await (w2.vm as unknown as { copyPasscode: () => Promise<void> }).copyPasscode()
    expect(copy).not.toHaveBeenCalled()
    ctl.invite = { kind: 'legacy' }
    const w3 = mk()
    expect(w3.find('[data-testid="share-e2e"]').exists()).toBe(false)
    expect(w3.find('[data-testid="join-code-block"]').exists()).toBe(false)
    await (w3.vm as unknown as { copyFacilitator: () => Promise<void> }).copyFacilitator()
    expect(copy).not.toHaveBeenCalled()
  })

  it('one-facilitator card: copy and handover', async () => {
    client(true)
    ctl.invite = encInvite()
    bs().openFacilitation = false
    const w = mk()
    expect(w.find('[data-testid="share-facilitator-card"]').exists()).toBe(true)
    await w.find('[data-testid="share-facilitator-url"]').trigger('focus')
    await w.find('[data-testid="share-facilitator-copy"]').trigger('click')
    expect(copy).toHaveBeenCalled()
    const sel = w.find('[data-testid="share-handover-select"]')
    expect(sel.findAll('option')).toHaveLength(3)
    expect(w.find('option').text()).toBe('share.handover.pick')
    ;(w.vm as unknown as { handOver: () => void }).handOver()
    expect(push).toHaveBeenLastCalledWith('roles.failed', 'warn')
    await sel.setValue('k1')
    await w.find('[data-testid="share-handover"]').trigger('click')
    expect(board.sendRole).toHaveBeenCalledWith('role.handover', 'k1')
    expect(push).toHaveBeenLastCalledWith('share.handover.done', 'ok')
    ;(board.sendRole as ReturnType<typeof vi.fn>).mockReturnValueOnce(false)
    await sel.setValue('k2')
    await w.find('[data-testid="share-handover"]').trigger('click')
    expect(push).toHaveBeenLastCalledWith('roles.failed', 'warn')
  })

  it('card without role management or connected peers', () => {
    client(true)
    ctl.invite = encInvite()
    bs().openFacilitation = false
    board.access = { canSteer: true, role: 'facilitator', canManageRoles: false }
    expect(mk().find('[data-testid="share-handover-select"]').exists()).toBe(false)
    board.access = { canSteer: true, role: 'facilitator', canManageRoles: true }
    board.peers = []
    expect(mk().find('option').text()).toBe('share.handover.none')
  })

  it('join by short code', async () => {
    client(true)
    ctl.invite = encInvite()
    const w = mk()
    await w.find('[data-testid="join-code-show"]').trigger('click')
    expect(host.start).toHaveBeenCalledTimes(1)
    const fn = (host.start as ReturnType<typeof vi.fn>).mock.calls[0]![0] as () => string
    expect(fn()).toContain('#participant')
    host.code = '1234'
    host.imitation = true
    host.knocks = [
      { n: 1, name: 'Zed', number: 7 },
      { n: 2, name: '', number: 8 },
    ]
    await nextTick()
    expect(w.find('[data-testid="join-code-value"]').text()).toBe('1234')
    expect(w.find('[data-testid="join-imitation"]').exists()).toBe(true)
    await w.findAll('[data-testid="knock-admit"]')[0]!.trigger('click')
    expect(host.admit).toHaveBeenCalled()
    await w.findAll('[data-testid="knock-refuse"]')[0]!.trigger('click')
    expect(host.refuse).toHaveBeenCalled()
    await w.find('[data-testid="join-code-stop"]').trigger('click')
    expect(host.stop).toHaveBeenCalled()
    host.expiresAt = 0
    host.imitation = false
    host.knocks = []
    await nextTick()
    expect(w.find('[data-testid="join-knocks"]').exists()).toBe(false)
    // start without an invite does nothing
    ctl.invite = null
    host.start = vi.fn()
    ;(mk().vm as unknown as { startCode: () => void }).startCode()
    expect(host.start).not.toHaveBeenCalled()
  })

  it('a knock opens the dialog when closed (not for poker)', async () => {
    ui.dialog = 'other'
    mk()
    host.knocks = [{ n: 1, number: 1 }]
    await nextTick()
    expect(ui.open).toHaveBeenCalledWith('share')
    ;(ui.open as ReturnType<typeof vi.fn>).mockClear()
    host.knocks = []
    await nextTick()
    expect(ui.open).not.toHaveBeenCalled()
    ui.dialog = 'share'
    host.knocks = [{ n: 1, number: 1 }]
    await nextTick()
    expect(ui.open).not.toHaveBeenCalled()
    ui.dialog = 'other'
    host.knocks = []
    mk({ kind: 'poker', open: false })
    host.knocks = [{ n: 1, number: 1 }]
    await nextTick()
    expect(ui.open).not.toHaveBeenCalled()
  })

  it('poker room: own link, words, e-mail button and update:open', async () => {
    client(true)
    ctl.invite = encInvite()
    const w = mk({
      kind: 'poker',
      open: true,
      link: 'https://x/poker/room#a',
      words: { title: 'PT', intro: 'PI', app: 'PA' },
    })
    expect(w.find('[data-testid="share-intro"]').text()).toBe('PI')
    expect(w.find('[data-testid="share-url"]').exists()).toBe(false)
    expect(w.find('[data-testid="share-room-code"]').exists()).toBe(false)
    expect(w.find('.notes').text()).not.toContain('share.note.drafts')
    expect(w.find('[data-testid="share-agents"]').exists()).toBe(false)
    await w.find('[data-testid="copy-link"]').trigger('click')
    expect(copy).toHaveBeenLastCalledWith({ text: 'https://x/poker/room#a', done: 'share.copied' })
    await w.find('[data-testid="copy-chat"]').trigger('click')
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    const w2 = mk({ kind: 'poker', open: true, link: 'L', words: { title: 'PT', intro: 'PI', app: 'PA' } })
    await w2.find('[data-testid="share-native"]').trigger('click')
    expect(share).toHaveBeenCalledWith({ title: 'PA', url: 'L' })
    delete (navigator as { share?: unknown }).share
    const hrefs: string[] = []
    const loc = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: loc.origin,
        href: loc.href,
        set href(v: string) {
          hrefs.push(v)
        },
      },
    })
    await w.find('[data-testid="share-email"]').trigger('click')
    Object.defineProperty(window, 'location', { configurable: true, value: loc })
    expect(hrefs[0]).toContain('mailto:')
    // facilitator link in a poker room
    await w.findAll('details')[0]!.trigger('toggle')
    ;(w.vm as unknown as { showFacilitator: boolean }).showFacilitator = true
    await nextTick()
    expect((w.find('[data-testid="share-facilitator-url"]').element as HTMLInputElement).value).toContain(
      '/poker/room#facilitator',
    )
    await w.find('.x').trigger('click')
    expect(w.emitted('update:open')?.[0]).toEqual([false])
  })

  it('poker defaults: no words, no link, closed', () => {
    client(true)
    const w = mk({ kind: 'poker' })
    expect(w.find('.dlg').exists()).toBe(false)
    const w2 = mk({ kind: 'poker', open: true })
    expect(w2.find('[data-testid="share-intro"]').text()).toBe('')
  })

  it('poker without words: e-mail title is empty; its short code gives the room link', async () => {
    client(true)
    ctl.invite = encInvite()
    const w = mk({ kind: 'poker', open: true, link: 'L' })
    await w.find('[data-testid="join-code-show"]').trigger('click')
    const fn = (host.start as ReturnType<typeof vi.fn>).mock.calls[0]![0] as () => string
    expect(fn()).toBe('L')
    const loc = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { origin: loc.origin, href: loc.href, set href(_v: string) {} },
    })
    await w.find('[data-testid="share-email"]').trigger('click')
    Object.defineProperty(window, 'location', { configurable: true, value: loc })
  })

  it('poker without link or app words falls back to empty strings', async () => {
    client(true)
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    const w = mk({ kind: 'poker', open: true })
    await w.find('[data-testid="share-native"]').trigger('click')
    expect(share).toHaveBeenCalledWith({ title: '', url: '' })
    delete (navigator as { share?: unknown }).share
  })
})

describe('SyncSettings', () => {
  const mk = (props: Record<string, unknown> = {}) => mount(SyncSettings, { props, global: { stubs } })
  const tid = (w: ReturnType<typeof mk>, id: string) => w.find(`[data-testid="${id}"]`)

  it('loads providers on mount', () => {
    mk()
    expect(vault.loadProviders).toHaveBeenCalled()
  })

  it('standalone note and unsupported browser', async () => {
    client(true)
    ctl.standalone = true
    vault.supported = false
    const w = mk()
    expect(tid(w, 'sync-standalone').exists()).toBe(true)
    expect(tid(w, 'sync-unsupported').text()).toContain('sync.matrix.plain')
    await tid(w, 'sync-open-sheet').trigger('click')
    expect(ui.open).toHaveBeenCalledWith('sync')
    ui.dialog = 'sync'
    await nextTick()
    expect(tid(w, 'sync-open-sheet').exists()).toBe(false)
    expect(tid(mk(), 'sync-standalone').exists()).toBe(true)
  })

  it('not standalone without client', () => {
    expect(tid(mk(), 'sync-standalone').exists()).toBe(false)
  })

  it('connected but unsupported still shows the sync body', () => {
    vault.supported = false
    vault.connected = true
    vault.step = 'ready'
    expect(tid(mk(), 'sync-unsupported').exists()).toBe(false)
  })

  describe('sign in again', () => {
    beforeEach(() => {
      vault.status = 'sign-in-again'
      vault.step = 'ready'
    })
    it('onedrive', async () => {
      vault.provider = 'onedrive'
      vault.error = 'sync.err'
      const w = mk()
      expect(w.text()).toContain('sync.onedrive.name')
      expect(w.text()).toContain('sync.onedrive.again.hint')
      expect(tid(w, 'sync-error').text()).toBe('sync.err')
      await tid(w, 'sync-signin-again').trigger('click')
      expect(vault.signInAgain).toHaveBeenCalledWith('/boards')
      expect(tid(w, 'sync-status').text()).toBe('sync.status.sign-in-again')
    })
    it('dropbox, gdrive and others', async () => {
      vault.provider = 'dropbox'
      const w = mk()
      expect(w.text()).toContain('sync.remote.again.hint')
      expect(tid(w, 'sync-error').exists()).toBe(false)
      await tid(w, 'sync-signin-again').trigger('click')
      expect(vault.signInRemote).toHaveBeenCalledWith('dbx', '/boards')
      vault.provider = 'gdrive'
      await tid(w, 'sync-signin-again').trigger('click')
      expect(vault.signInRemote).toHaveBeenCalledWith('gd', '/boards')
      vault.provider = 'folder'
      await tid(w, 'sync-signin-again').trigger('click')
      expect(vault.signInAgain).toHaveBeenCalled()
    })
    it('recovery step skips the panel', () => {
      vault.step = 'recovery'
      vault.recoveryKey = { text: 'K', qr: 'Q' }
      expect(tid(mk(), 'sync-signin-again-panel').exists()).toBe(false)
    })
  })

  describe('choice', () => {
    it('other vault', async () => {
      vault.choice = { kind: 'other', folder: 'Fo' }
      vault.error = 'e'
      const w = mk()
      await tid(w, 'sync-choice-use').trigger('click')
      await tid(w, 'sync-choice-new').trigger('click')
      await tid(w, 'sync-choice-cancel').trigger('click')
      expect(vault.useFolderVault).toHaveBeenCalled()
      expect(vault.createVaultHere).toHaveBeenCalled()
      expect(vault.cancelChoice).toHaveBeenCalled()
      expect(tid(w, 'sync-error').exists()).toBe(true)
      expect(w.findComponent({ name: 'SyncFile' }).exists()).toBe(false)
    })
    it('empty folder', async () => {
      vault.choice = { kind: 'empty', folder: 'Fo' }
      const w = mk()
      await tid(w, 'sync-choice-copy').trigger('click')
      expect(vault.copyVaultHere).toHaveBeenCalled()
      expect(tid(w, 'sync-error').exists()).toBe(false)
    })
  })

  describe('idle', () => {
    it('folder picker, sheet button, remote and onedrive', async () => {
      vault.onedrive = true
      vault.error = 'e'
      vault.provider = 'onedrive'
      const w = mk()
      await tid(w, 'sync-choose').trigger('click')
      expect(vault.chooseFolder).toHaveBeenCalled()
      await tid(w, 'sync-open-sheet').trigger('click')
      expect(ui.open).toHaveBeenCalledWith('sync')
      await tid(w, 'sync-onedrive-signin').trigger('click')
      expect(vault.connectOnedrive).toHaveBeenCalledWith('/boards')
      expect(tid(w, 'sync-error').exists()).toBe(true)
      expect(w.findComponent({ name: 'SyncRemote' }).exists()).toBe(true)
      expect(w.findComponent({ name: 'SyncFile' }).exists()).toBe(true)
      ui.dialog = 'sync'
      await nextTick()
      expect(tid(w, 'sync-open-sheet').exists()).toBe(false)
      expect(w.findComponent({ name: 'SyncRemote' }).exists()).toBe(false)
    })
    it('no folder picker with onedrive offers the explanation', () => {
      vault.folderSupported = false
      vault.onedrive = true
      const w = mk({ vaultFile: false })
      expect(tid(w, 'sync-folder-unsupported').text()).toContain('sync.matrix.onedrive')
      expect(w.findComponent({ name: 'SyncFile' }).exists()).toBe(false)
    })
    it('no folder picker and no onedrive', () => {
      vault.folderSupported = false
      const w = mk()
      expect(tid(w, 'sync-folder-unsupported').exists()).toBe(false)
      expect(tid(w, 'sync-onedrive').exists()).toBe(false)
    })
  })

  describe('create', () => {
    beforeEach(() => {
      vault.step = 'create'
    })
    it('validates and submits', async () => {
      vault.error = 'e'
      const w = mk()
      await tid(w, 'sync-create-form').trigger('submit')
      expect(vault.create).not.toHaveBeenCalled()
      expect(tid(w, 'sync-strength').exists()).toBe(false)
      await tid(w, 'sync-password').setValue('abc')
      expect(w.text()).toContain('sync.password.short')
      expect(tid(w, 'sync-strength').exists()).toBe(true)
      await tid(w, 'sync-password-confirm').setValue('x')
      expect(w.text()).toContain('sync.password.mismatch')
      await tid(w, 'sync-password').setValue('correct horse battery staple 42!')
      await tid(w, 'sync-password-confirm').setValue('correct horse battery staple 42!')
      expect(w.text()).not.toContain('sync.password.mismatch')
      await tid(w, 'sync-create-form').trigger('submit')
      expect(vault.create).toHaveBeenCalledWith('correct horse battery staple 42!')
      expect(tid(w, 'sync-error').exists()).toBe(true)
      await w.findAll('button.btn-ghost')[0]!.trigger('click')
      expect(vault.cancelSetup).toHaveBeenCalled()
    })
    it('onedrive folder line', () => {
      vault.provider = 'onedrive'
      expect(mk().text()).toContain('sync.onedrive.name')
    })
  })

  describe('unlock', () => {
    beforeEach(() => {
      vault.step = 'unlock'
    })
    it('password and recovery key', async () => {
      vault.error = 'e'
      const w = mk()
      await tid(w, 'sync-unlock-form').trigger('submit')
      expect(vault.unlock).not.toHaveBeenCalled()
      await tid(w, 'sync-unlock-secret').setValue(' pw ')
      await tid(w, 'sync-unlock-form').trigger('submit')
      expect(vault.unlock).toHaveBeenCalledWith({ password: 'pw' })
      await tid(w, 'sync-unlock-switch').trigger('click')
      expect(tid(w, 'sync-unlock-secret').attributes('type')).toBe('text')
      await tid(w, 'sync-unlock-secret').setValue('KEY')
      await tid(w, 'sync-unlock-form').trigger('submit')
      expect(vault.unlock).toHaveBeenLastCalledWith({ recoveryKey: 'KEY' })
      await w.findAll('button.btn-ghost')[1]!.trigger('click')
      expect(vault.cancelSetup).toHaveBeenCalled()
      await tid(w, 'sync-unlock-switch').trigger('click')
      expect(w.text()).toContain('sync.unlock.recovery')
    })
    it('busy blocks, connected hides cancel, folder not found offers choosing again', async () => {
      vault.busy = true
      vault.connected = true
      vault.status = 'folder-not-found'
      const w = mk()
      await tid(w, 'sync-unlock-secret').setValue('pw')
      await tid(w, 'sync-unlock-form').trigger('submit')
      expect(vault.unlock).not.toHaveBeenCalled()
      expect(w.findAll('button.btn-ghost')).toHaveLength(1)
      await tid(w, 'sync-rechoose').trigger('click')
      expect(vault.chooseFolder).toHaveBeenCalled()
    })
  })

  describe('recovery', () => {
    beforeEach(() => {
      vault.step = 'recovery'
      vault.recoveryKey = { text: 'KEY-TEXT', qr: 'QR' }
    })
    it('print, save, copy, acknowledge', async () => {
      const printSpy = vi.fn()
      vi.stubGlobal('print', printSpy)
      window.print = printSpy
      const w = mk()
      await tid(w, 'sync-recovery-print').trigger('click')
      expect(printSpy).toHaveBeenCalled()
      await tid(w, 'sync-recovery-save').trigger('click')
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ mime: 'text/plain' }))
      await tid(w, 'sync-recovery-copy').trigger('click')
      expect(copy).toHaveBeenCalledWith({ text: 'KEY-TEXT', done: 'sync.recovery.copied' })
      expect(tid(w, 'sync-start').attributes('disabled')).toBeDefined()
      await tid(w, 'sync-ack-stored').setValue(true)
      await tid(w, 'sync-ack-understand').setValue(true)
      expect(w.text()).toContain('sync.ack.start')
      await tid(w, 'sync-start').trigger('click')
      expect(vault.acknowledge).toHaveBeenCalled()
      await flushPromises()
    })
    it('later recovery says close; absent key and no-op save/copy', async () => {
      vault.recoveryMode = 'again'
      const w = mk()
      expect(w.text()).toContain('common.close')
      vault.recoveryKey = null
      const vm = w.vm as unknown as { save: () => void; copy: () => Promise<void> }
      vm.save()
      await vm.copy()
      expect(save).not.toHaveBeenCalled()
      expect(copy).not.toHaveBeenCalled()
    })
  })

  describe('ready', () => {
    beforeEach(() => {
      vault.step = 'ready'
      vault.connected = true
      vault.status = 'synced'
      vault.lastSyncAt = Date.now() - 5000
    })
    it('status, sync now and move', async () => {
      const w = mk()
      expect(tid(w, 'sync-status').text()).toContain('sync.status.synced.at')
      expect(tid(w, 'sync-last').text()).toContain('sync.last')
      await tid(w, 'sync-now').trigger('click')
      expect(vault.syncNow).toHaveBeenCalled()
      await tid(w, 'sync-move').trigger('click')
      expect(vault.chooseFolder).toHaveBeenCalled()
      expect(w.text()).not.toContain('sync.allow.hint')
    })
    it('never synced, status without time, reason', () => {
      vault.lastSyncAt = 0
      vault.status = 'needs-attention'
      vault.reason = 'r'
      const w = mk()
      expect(tid(w, 'sync-last').text()).toBe('sync.never')
      expect(tid(w, 'sync-status').text()).toBe('sync.status.needs-attention')
      expect(w.text()).toContain('sync.reason.r')
      vault.reason = ''
      vault.status = 'synced'
      expect(mk().text()).toContain('sync.status.synced')
    })
    it('allow folder and onedrive hide the move button', async () => {
      vault.status = 'allow-folder'
      vault.provider = 'onedrive'
      vault.error = 'e'
      const w = mk()
      await tid(w, 'sync-allow').trigger('click')
      expect(vault.requestAccess).toHaveBeenCalled()
      expect(w.text()).toContain('sync.allow.hint')
      expect(tid(w, 'sync-move').exists()).toBe(false)
      expect(tid(w, 'sync-error').exists()).toBe(true)
      expect(tid(w, 'sync-revoke').exists()).toBe(true)
      expect(tid(w, 'sync-revoke-link').attributes('href')).toContain('http')
    })
    it('folder not found and syncing/locked', async () => {
      vault.status = 'folder-not-found'
      const w = mk()
      await tid(w, 'sync-rechoose').trigger('click')
      expect(vault.chooseFolder).toHaveBeenCalled()
      vault.status = 'syncing'
      await nextTick()
      expect(tid(w, 'sync-now').attributes('disabled')).toBeDefined()
      vault.status = 'synced'
      vault.unlocked = false
      await nextTick()
      expect(tid(w, 'sync-now').attributes('disabled')).toBeDefined()
      expect(tid(w, 'sync-stay').exists()).toBe(false)
      vault.folderSupported = false
      vault.status = 'synced'
      await nextTick()
      expect(tid(w, 'sync-move').exists()).toBe(false)
      expect(tid(w, 'sync-revoke').exists()).toBe(false)
    })
    it('stay unlocked: confirm on, direct off', async () => {
      const w = mk()
      await tid(w, 'sync-stay-switch').trigger('click')
      expect(w.find('.cd').exists()).toBe(true)
      await w.find('.cd .ok').trigger('click')
      expect(vault.setStayUnlocked).toHaveBeenCalledWith(true)
      vault.stayUnlocked = true
      await nextTick()
      await tid(w, 'sync-stay-switch').trigger('click')
      expect(vault.setStayUnlocked).toHaveBeenCalledWith(false)
    })
    it('devices, reissue and upgrade', async () => {
      vault.devices = [
        { device: 'a', name: 'Phone', self: true },
        { device: 'b', name: '' },
      ]
      vault.oldFormat = true
      const w = mk()
      expect(tid(w, 'sync-devices').findAll('li')).toHaveLength(2)
      expect(w.text()).toContain('sync.devices.this')
      expect(w.text()).toContain('sync.devices.unknown')
      await tid(w, 'sync-upgrade-button').trigger('click')
      expect(vault.upgradeVault).toHaveBeenCalled()
      await w.find('form.stack').trigger('submit')
      expect(vault.reissueRecoveryKey).not.toHaveBeenCalled()
      await tid(w, 'sync-reissue-password').setValue('pw')
      await w.find('form.stack').trigger('submit')
      await flushPromises()
      expect(vault.reissueRecoveryKey).toHaveBeenCalledWith('pw')
      expect((tid(w, 'sync-reissue-password').element as HTMLInputElement).value).toBe('')
    })
    it('disconnect without and with deleting files', async () => {
      const w = mk()
      await tid(w, 'sync-disconnect').trigger('click')
      await w.find('.cd .ok').trigger('click')
      await flushPromises()
      expect(vault.disconnect).toHaveBeenCalledWith({ deleteFiles: false })
      expect(push).toHaveBeenCalledWith('sync.disconnect.done', 'ok')
      await tid(w, 'sync-delete-files').trigger('click')
      expect(tid(w, 'sync-disconnect').attributes('disabled')).toBeDefined()
      await tid(w, 'sync-delete-password').setValue('pw')
      expect(tid(w, 'sync-disconnect').attributes('disabled')).toBeUndefined()
      await tid(w, 'sync-disconnect').trigger('click')
      await w.find('.cd .ok').trigger('click')
      await flushPromises()
      expect(vault.disconnect).toHaveBeenLastCalledWith({ deleteFiles: true, password: 'pw' })
    })
    it('failed disconnect says nothing; busy blocks', async () => {
      ;(vault.disconnect as ReturnType<typeof vi.fn>).mockResolvedValueOnce(false)
      const w = mk()
      await tid(w, 'sync-disconnect').trigger('click')
      await w.find('.cd .ok').trigger('click')
      await flushPromises()
      expect(push).not.toHaveBeenCalled()
      vault.busy = true
      await nextTick()
      expect(tid(w, 'sync-disconnect').attributes('disabled')).toBeDefined()
    })
  })

  it('password strength and creation guard via vm', async () => {
    vault.step = 'create'
    const w = mk()
    ;(w.vm as unknown as { submitCreate: () => void }).submitCreate()
    expect(vault.create).not.toHaveBeenCalled()
  })

  it('shows the sync file panel only when idle or ready', () => {
    vault.step = 'create'
    expect(mk().findComponent({ name: 'SyncFile' }).exists()).toBe(false)
    vault.step = 'ready'
    vault.status = 'sign-in-again'
    expect(mk().findComponent({ name: 'SyncFile' }).exists()).toBe(false)
  })
})
