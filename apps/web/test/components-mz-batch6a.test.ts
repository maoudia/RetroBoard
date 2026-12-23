// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { formatPairingCode, newPairingCode } from '@retroboard/application'
import ModeEscape from '../app/components/ModeEscape.vue'
import MoreMenu from '../app/components/MoreMenu.vue'
import NameConflict from '../app/components/NameConflict.vue'
import NameDialog from '../app/components/NameDialog.vue'
import NameNudge from '../app/components/NameNudge.vue'
import NotificationCentre from '../app/components/NotificationCentre.vue'
import OwnerCombobox from '../app/components/OwnerCombobox.vue'
import PairHost from '../app/components/PairHost.vue'
import PairJoin from '../app/components/PairJoin.vue'
import { SETTINGS_CATALOGUE } from '../app/utils/settings-catalogue'

const hostPairing = vi.hoisted(() => vi.fn())
const joinPairing = vi.hoisted(() => vi.fn())
const askNotifyPermission = vi.hoisted(() => vi.fn())
const canNotify = vi.hoisted(() => vi.fn())
vi.mock('../app/adapters/pairing/pairing-channel', () => ({ pairingChannelOpener: vi.fn(() => 'opener') }))
vi.mock('../app/adapters/pairing/pairing-flow', () => ({ hostPairing, joinPairing }))
vi.mock('../app/adapters/sync/vault-file', () => ({ createMemoryVaultTarget: vi.fn(() => 'staging') }))
vi.mock('../app/utils/system-notify', () => ({ askNotifyPermission, canNotify }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template:
    '<div v-if="open" class="dlg"><button class="x" @click="$emit(\'update:open\', false)" /><slot /><slot name="footer" /></div>',
}
const closeDd = vi.fn()
const Dropdown = {
  setup: () => ({ close: closeDd }),
  template: '<div><slot name="trigger" :toggle="close" :open="true" /><slot :close="close" /></div>',
}
const CheckPill = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue', 'change'],
  template:
    '<button class="pill" @click="$emit(\'update:modelValue\', !modelValue); $emit(\'change\')">{{ modelValue }}</button>',
}
const ToggleSwitch = {
  props: ['modelValue', 'label', 'hint'],
  emits: ['update:modelValue'],
  template:
    '<button class="tg" :data-hint="hint" @click="$emit(\'update:modelValue\', !modelValue)">{{ label }}</button>',
}
const JoinScanner = {
  props: ['parse'],
  emits: ['found'],
  template: '<button class="scan" @click="$emit(\'found\', \'scanned\')" />',
}
const stubs = {
  Icon,
  BaseDialog,
  Dropdown,
  CheckPill,
  ToggleSwitch,
  JoinScanner,
  QrCode: { props: ['value'], template: '<div class="qr">{{ value }}</div>' },
  HistoryPanel: { template: '<i class="history" />' },
  KeyCap: true,
  ActivityFeed: true,
  BoardsMenu: true,
  VariantToggle: true,
}

const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const identity = reactive<Record<string, unknown>>({})
const settings = reactive<{ s: Record<string, unknown>; patch: (p: Record<string, unknown>) => void }>({
  s: {},
  patch: () => {},
})
const perBoard = reactive<Record<string, unknown>>({})
const activity = reactive<Record<string, unknown>>({})
const layout = reactive<Record<string, unknown>>({})
const team = reactive<Record<string, unknown>>({})
const vault = reactive<Record<string, unknown>>({})
const config = reactive<{ public: Record<string, unknown> }>({ public: {} })
const holder = ref<string | null>(null)
const undo = vi.fn()

const usePopupSlot = () => ({
  heldByOther: (id: string) => holder.value !== null && holder.value !== id,
  claim(id: string) {
    if (holder.value !== null && holder.value !== id) return false
    holder.value = id
    return true
  },
  release(id: string) {
    if (holder.value === id) holder.value = null
  },
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  holder.value = null
  sessionStorage.clear()
  localStorage.clear()
  document.body.innerHTML = ''
  Object.assign(ui, {
    dialog: null,
    presenter: false,
    filterOpen: false,
    pairCode: '',
    close: vi.fn(),
    open: vi.fn(),
    resetFilter: vi.fn(),
  })
  Object.assign(board, {
    ready: true,
    roomId: 'room1',
    peers: [],
    actions: [],
    snapshot: { notes: [] },
    redoDepth: 1,
    access: { canSteer: true },
    updateIdentity: vi.fn(),
  })
  Object.assign(identity, {
    name: '',
    named: false,
    showName: false,
    nudgeOff: false,
    identity: { id: 'me' },
    set: vi.fn(),
    stopNudging: vi.fn(),
  })
  settings.s = {
    uiMode: 'simple',
    systemNotify: false,
    attnCats: {},
    attnDndUntil: 0,
    sound: false,
    attnPrivacy: 'private',
  }
  settings.patch = vi.fn((p: Record<string, unknown>) => Object.assign(settings.s, p))
  Object.assign(perBoard, {
    of: vi.fn(() => undefined),
    setCategory: vi.fn(),
    mute: vi.fn(),
  })
  Object.assign(activity, { unread: 0 })
  Object.assign(layout, { writingHidden: false, setWritingHidden: vi.fn() })
  Object.assign(team, { owners: [] })
  Object.assign(vault, { pairingHost: vi.fn(async () => ({ key: 'k' })), adoptPaired: vi.fn() })
  config.public = {}
  canNotify.mockReturnValue(true)
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    useUiStore: () => ui,
    useBoardStore: () => board,
    useIdentityStore: () => identity,
    useSettingsStore: () => settings,
    useBoardAttentionStore: () => perBoard,
    useActivityStore: () => activity,
    useLayoutStore: () => layout,
    useTeamStore: () => team,
    useVaultStore: () => vault,
    useRuntimeConfig: () => config,
    useUndo: () => undo,
    useId: () => 'uid',
    usePopupSlot,
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
    requestAnimationFrame: (f: () => void) => f(),
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// ---------- ModeEscape ----------
const surface = SETTINGS_CATALOGUE[0]!.surface
function mountEscape(html: string) {
  document.body.innerHTML = `<div class="dlg-body">${html}<div id="m"></div></div>`
  return mount(ModeEscape, {
    props: { surface },
    global: { stubs },
    attachTo: document.getElementById('m')!,
  })
}

it('ModeEscape goes advanced, announces, focuses the heading, then goes back', async () => {
  const w = mountEscape('<section data-advanced><h3>H</h3><input /></section>')
  expect(w.find('[data-testid=mode-simple]').exists()).toBe(false)
  await w.get('[data-testid=mode-advanced]').trigger('click')
  await flushPromises()
  expect(settings.patch).toHaveBeenCalledWith({ uiMode: 'advanced' })
  expect(w.get('[data-testid=mode-escape-live]').text()).toContain('mode.escape.added')
  const h3 = document.querySelector('h3')!
  expect(document.activeElement).toBe(h3)
  expect(h3.getAttribute('tabindex')).toBe('-1')
  expect(w.find('#mode-escape-hint').exists()).toBe(false)
  await w.get('[data-testid=mode-simple]').trigger('click')
  await flushPromises()
  expect(settings.patch).toHaveBeenLastCalledWith({ uiMode: 'simple' })
  expect(w.get('[data-testid=mode-escape-live]').text()).toBe('mode.escape.removed')
})

it('ModeEscape keeps its button in place: it scrolls the dialog body by how far the button moved', async () => {
  settings.s.uiMode = 'simple'
  const w = mountEscape('<section data-advanced><h3>H</h3></section>')
  const body = document.querySelector<HTMLElement>('.dlg-body')!
  body.style.overflowY = 'auto'
  Object.defineProperty(body, 'scrollHeight', { value: 900, configurable: true })
  Object.defineProperty(body, 'clientHeight', { value: 300, configurable: true })
  const tops = [100, 340]
  vi.spyOn(w.get('[data-testid=mode-escape]').element, 'getBoundingClientRect').mockImplementation(
    () => ({ top: tops.shift() ?? 340 }) as DOMRect,
  )
  await w.get('[data-testid=mode-advanced]').trigger('click')
  await flushPromises()
  expect(body.scrollTop).toBe(240)
})

it('ModeEscape scrolls the page when no ancestor scrolls', async () => {
  settings.s.uiMode = 'simple'
  const w = mountEscape('<section data-advanced><h3>H</h3></section>')
  const page = document.documentElement
  page.scrollTop = 0
  const tops = [50, 80]
  vi.spyOn(w.get('[data-testid=mode-escape]').element, 'getBoundingClientRect').mockImplementation(
    () => ({ top: tops.shift() ?? 80 }) as DOMRect,
  )
  await w.get('[data-testid=mode-advanced]').trigger('click')
  await flushPromises()
  expect(page.scrollTop).toBe(30)
})

it('ModeEscape focuses a control, the row itself, or nothing', async () => {
  const w = mountEscape('<div data-advanced><button class="b">go</button></div>')
  await w.get('[data-testid=mode-advanced]').trigger('click')
  await flushPromises()
  const b = document.querySelector('.b')!
  expect(document.activeElement).toBe(b)
  expect(b.hasAttribute('tabindex')).toBe(false)

  settings.s.uiMode = 'simple'
  const row = mountEscape('<p data-advanced class="row">text</p>')
  await row.get('[data-testid=mode-advanced]').trigger('click')
  await flushPromises()
  expect(document.activeElement).toBe(document.querySelector('.row'))

  settings.s.uiMode = 'simple'
  const none = mountEscape('<p>nothing</p>')
  await none.get('[data-testid=mode-advanced]').trigger('click')
  await flushPromises()
  expect(none.get('[data-testid=mode-escape-live]').text()).toContain('mode.escape.added')
})

// ---------- MoreMenu ----------
it('MoreMenu shows the unread badge and runs redo, filter and writing rows', async () => {
  activity.unread = 3
  const w = mount(MoreMenu, { global: { stubs }, attachTo: document.body })
  expect(w.get('[data-testid=more-unread]').text()).toBe('3')
  expect(w.get('[data-testid=btn-more]').attributes('aria-label')).toContain('toolbar.more.unread')
  expect(w.find('.history').exists()).toBe(true)
  await w.get('[data-testid=btn-more]').trigger('click')
  expect(closeDd).toHaveBeenCalled()
  await w.get('[data-testid=btn-redo]').trigger('click')
  expect(undo).toHaveBeenCalledWith(true)
  await w.get('[data-testid=btn-filter]').trigger('click')
  expect(ui.filterOpen).toBe(true)
  await w.get('[data-testid=btn-filter]').trigger('click')
  expect(ui.resetFilter).toHaveBeenCalled()
  expect(ui.filterOpen).toBe(false)
  await w.get('[data-testid=btn-writing]').trigger('click')
  expect(layout.setWritingHidden).toHaveBeenCalledWith(true)
  layout.writingHidden = true
  await nextTick()
  expect(w.text()).toContain('toolbar.writing.show')
})

it('MoreMenu without unread, redo depth or steering', () => {
  board.redoDepth = 0
  board.access = { canSteer: false }
  const w = mount(MoreMenu, { global: { stubs } })
  expect(w.find('[data-testid=more-unread]').exists()).toBe(false)
  expect(w.get('[data-testid=btn-more]').attributes('aria-label')).toBe('toolbar.more')
  expect(w.get('[data-testid=btn-redo]').attributes('disabled')).toBeDefined()
  expect(w.find('.history').exists()).toBe(false)
})

// ---------- NameConflict ----------
const me = { me: true, key: 'm', name: 'Bob' }
const twin = { me: false, key: 'o', name: 'bob' }

it('NameConflict asks the latest joiner and lets them choose or keep', async () => {
  board.peers = [me, twin, { me: false, name: 'nokey' }]
  const w = mount(NameConflict, { global: { stubs } })
  expect(w.get('[data-testid=name-conflict]').text()).toContain('"name":"bob"')
  await w.get('[data-testid=conflict-choose]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('name')
  expect(w.find('[data-testid=name-conflict]').exists()).toBe(false)

  const k = mount(NameConflict, { global: { stubs } })
  await k.get('[data-testid=conflict-keep]').trigger('click')
  expect(k.find('[data-testid=name-conflict]').exists()).toBe(false)
  ui.dialog = 'x'
  await nextTick()
  ui.dialog = null
  await nextTick()
  expect(k.find('[data-testid=name-conflict]').exists()).toBe(false)
})

it('NameConflict waits for readiness and ignores people who came after me', async () => {
  board.ready = false
  board.peers = [me]
  const w = mount(NameConflict, { global: { stubs } })
  expect(w.find('[data-testid=name-conflict]').exists()).toBe(false)
  board.ready = true
  await nextTick()
  board.peers = [me, twin]
  await nextTick()
  expect(w.find('[data-testid=name-conflict]').exists()).toBe(false)
  identity.name = 'Bob'
  await nextTick()
  expect(w.find('[data-testid=name-conflict]').exists()).toBe(true)
  w.unmount()
  expect(holder.value).toBeNull()
})

it('NameConflict stays hidden while another popup holds the slot', async () => {
  holder.value = 'other'
  board.peers = [me, twin]
  const w = mount(NameConflict, { global: { stubs } })
  expect(w.find('[data-testid=name-conflict]').exists()).toBe(false)
  expect(holder.value).toBe('other')
})

// ---------- NameDialog ----------
it('NameDialog opens with the saved name and saves', async () => {
  ui.dialog = null
  identity.name = 'Ann'
  identity.named = true
  identity.showName = true
  const w = mount(NameDialog, { global: { stubs } })
  expect(w.find('.dlg').exists()).toBe(false)
  ui.dialog = 'name'
  await nextTick()
  const input = w.get('[data-testid=name-input]')
  expect((input.element as HTMLInputElement).value).toBe('Ann')
  expect(w.get('.pill').text()).toBe('true')
  await input.setValue('Ann B')
  expect(w.get('.pill').text()).toBe('true')
  await w.get('form').trigger('submit')
  expect(identity.set).toHaveBeenCalledWith({ name: 'Ann B', showName: true })
  expect(board.updateIdentity).toHaveBeenCalledWith({ id: 'me' })
  expect(ui.close).toHaveBeenCalled()
  await w.get('.x').trigger('click')
  expect(ui.close).toHaveBeenCalledTimes(2)
})

it('NameDialog follows the name until the checkbox is touched', async () => {
  ui.dialog = 'name'
  const w = mount(NameDialog, { global: { stubs } })
  await nextTick()
  expect(w.get('.pill').text()).toBe('false')
  await w.get('[data-testid=name-input]').setValue('Zed')
  expect(w.get('.pill').text()).toBe('true')
  await w.get('.pill').trigger('click')
  expect(w.get('.pill').text()).toBe('false')
  await w.get('[data-testid=name-input]').setValue('Zed2')
  expect(w.get('.pill').text()).toBe('false')
  ui.dialog = 'other'
  await nextTick()
  ui.close = vi.fn()
  ;(w.vm as unknown as { open: boolean }).open = false
  expect(ui.close).not.toHaveBeenCalled()
})

// ---------- NameNudge ----------
it('NameNudge shows after the delay and handles its buttons', async () => {
  vi.useFakeTimers()
  board.snapshot = null
  const w = mount(NameNudge, { global: { stubs } })
  expect(w.find('[data-testid=name-nudge]').exists()).toBe(false)
  vi.advanceTimersByTime(9_000)
  await nextTick()
  expect(w.find('[data-testid=name-nudge]').exists()).toBe(true)
  await w.get('[data-testid=nudge-never]').trigger('click')
  expect(identity.stopNudging).toHaveBeenCalled()
  await w.get('[data-testid=nudge-later]').trigger('click')
  expect(sessionStorage.getItem('retroboard:nudge:room1')).toBe('1')
  await nextTick()
  expect(w.find('[data-testid=name-nudge]').exists()).toBe(false)
})

it('NameNudge choose opens the name dialog; own notes show it at once', async () => {
  board.snapshot = { notes: [{ mine: true }, { mine: false }] }
  const w = mount(NameNudge, { global: { stubs } })
  await w.get('[data-testid=nudge-choose]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('name')
  expect(w.find('[data-testid=name-nudge]').exists()).toBe(false)
})

it('NameNudge stays silent when dismissed, solo, or busy', async () => {
  board.snapshot = { notes: [{ mine: true }] }
  sessionStorage.setItem('retroboard:nudge:room1', '1')
  const w = mount(NameNudge, { global: { stubs } })
  await nextTick()
  expect(w.find('[data-testid=name-nudge]').exists()).toBe(false)
  board.roomId = ''
  const solo = mount(NameNudge, { global: { stubs } })
  expect(solo.find('[data-testid=name-nudge]').exists()).toBe(false)
})

it('NameNudge survives a storage that throws', async () => {
  board.snapshot = { notes: [{ mine: true }] }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('private')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('private')
  })
  const w = mount(NameNudge, { global: { stubs } })
  await w.get('[data-testid=nudge-later]').trigger('click')
  expect(w.find('[data-testid=name-nudge]').exists()).toBe(false)
})

// ---------- NotificationCentre ----------
it('NotificationCentre toggles categories, sound and system notifications', async () => {
  askNotifyPermission.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
  const w = mount(NotificationCentre, { global: { stubs } })
  await w.get('[data-testid=set-system-notify]').trigger('click')
  await flushPromises()
  expect(settings.patch).toHaveBeenCalledWith({ systemNotify: true })
  settings.s.systemNotify = true
  await nextTick()
  await w.get('[data-testid=set-system-notify]').trigger('click')
  expect(settings.patch).toHaveBeenCalledWith({ systemNotify: false })
  settings.s.systemNotify = false
  await nextTick()
  await w.get('[data-testid=set-system-notify]').trigger('click')
  await flushPromises()
  expect(settings.patch).toHaveBeenLastCalledWith({ systemNotify: false })
  expect(w.get('[data-testid=set-system-notify]').attributes('data-hint')).toBe('profile.systemNotify.denied')
  await w.get('[data-testid^=attn-cat-]').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ attnCats: expect.any(Object) })
  await w.get('[data-testid=attn-sound]').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ sound: true })
  expect(w.find('[data-testid=attn-board]').exists()).toBe(true)
})

it('NotificationCentre sets do-not-disturb and privacy', async () => {
  const w = mount(NotificationCentre, { global: { stubs } })
  for (const c of ['30', '60', '120', 'forever', 'off']) {
    await w.get(`[data-testid=attn-dnd-${c}]`).trigger('click')
  }
  const calls = (settings.patch as ReturnType<typeof vi.fn>).mock.calls.map(
    (c) => (c[0] as { attnDndUntil: number }).attnDndUntil,
  )
  expect(calls[0]).toBeGreaterThan(1e12)
  expect(calls[3]).toBe(-1)
  expect(calls[4]).toBe(0)
  expect(w.get('[data-testid=attn-dnd-off]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-testid=attn-privacy-full]').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ attnPrivacy: 'full' })
  settings.s.attnDndUntil = -1
  settings.s.attnPrivacy = 'full'
  await nextTick()
  expect(w.get('[data-testid=attn-dnd-forever]').classes()).toContain('on')
  expect(w.get('[data-testid=attn-dnd-off]').attributes('aria-pressed')).toBe('false')
})

it('NotificationCentre per-board choices and mute', async () => {
  ;(perBoard.of as ReturnType<typeof vi.fn>).mockReturnValue({ muted: false, cats: { phase: true, timer: false } })
  const w = mount(NotificationCentre, { global: { stubs } })
  const selects = w.findAll('select')
  expect(selects.length).toBeGreaterThan(1)
  const values = selects.map((s) => (s.element as HTMLSelectElement).value)
  expect(values.slice(0, 3)).toEqual(['on', 'off', 'global'])
  const sel = selects[0]!
  await sel.setValue('on')
  expect(perBoard.setCategory).toHaveBeenLastCalledWith('room1', expect.any(String), true)
  await sel.setValue('off')
  expect(perBoard.setCategory).toHaveBeenLastCalledWith('room1', expect.any(String), false)
  await sel.setValue('global')
  expect(perBoard.setCategory).toHaveBeenLastCalledWith('room1', expect.any(String), null)
  await w.get('[data-testid=attn-board-mute]').trigger('click')
  expect(perBoard.mute).toHaveBeenCalledWith('room1', true)
  ;(perBoard.of as ReturnType<typeof vi.fn>).mockReturnValue({ muted: true })
  const m = mount(NotificationCentre, { global: { stubs } })
  expect(m.get('select').attributes('disabled')).toBeDefined()
})

it('NotificationCentre without a board, notifications or setAppBadge', async () => {
  canNotify.mockReturnValue(false)
  board.roomId = ''
  const w = mount(NotificationCentre, { global: { stubs } })
  expect(w.find('[data-testid=attn-board]').exists()).toBe(false)
  expect(w.find('[data-testid=set-system-notify]').exists()).toBe(false)
  expect(w.find('[data-testid=attn-surfaces]').exists()).toBe(true)
  ;(navigator as unknown as Record<string, unknown>).setAppBadge = () => {}
  const b = mount(NotificationCentre, { global: { stubs } })
  expect(b.find('[data-testid=attn-surfaces]').exists()).toBe(true)
  delete (navigator as unknown as Record<string, unknown>).setAppBadge
  ;(perBoard.of as ReturnType<typeof vi.fn>).mockReturnValue(undefined)
})

it('NotificationCentre starts denied when the browser says so', () => {
  vi.stubGlobal('Notification', { permission: 'denied' })
  const w = mount(NotificationCentre, { global: { stubs } })
  expect(w.get('[data-testid=set-system-notify]').attributes('data-hint')).toBe('profile.systemNotify.denied')
  vi.unstubAllGlobals()
})

it('NotificationCentre guards against an unknown board when picking', async () => {
  ;(perBoard.of as ReturnType<typeof vi.fn>).mockReturnValue({})
  const w = mount(NotificationCentre, { global: { stubs } })
  void (w.vm as unknown as Record<string, unknown>)
  expect(w.findAll('select').length).toBeGreaterThan(0)
})

// ---------- OwnerCombobox ----------
function mountOwner(value = '') {
  board.peers = [{ name: 'Ann' }, { name: 'Hid', hidden: true }]
  board.actions = [{ owner: 'Bob' }]
  team.owners = ['Cy']
  return mount(OwnerCombobox, {
    props: {
      modelValue: value,
      inputId: 'oid',
      'onUpdate:modelValue': (v: string) => w?.setProps({ modelValue: v }),
    },
    global: { stubs },
  })
}
let w: ReturnType<typeof mountOwner> | undefined

it('OwnerCombobox lists connected, used and custom options with sections', async () => {
  w = mountOwner()
  await w.get('input').trigger('focus')
  expect(w.findAll('[data-testid=owner-option-present]').length).toBe(1)
  expect(w.findAll('[data-testid=owner-option-history]').length).toBe(2)
  expect(w.find('[data-testid=owner-section-present]').exists()).toBe(true)
  expect(w.find('[data-testid=owner-section-history]').exists()).toBe(true)
  expect(w.find('[data-testid=owner-option-custom]').exists()).toBe(false)
  await w.get('input').setValue('zzz')
  expect(w.get('[data-testid=owner-option-custom]').text()).toContain('owner.use')
  expect(w.find('[data-testid=owner-section-custom]').exists()).toBe(false)
  await w.get('input').setValue('ann')
  expect(w.find('[data-testid=owner-option-custom]').exists()).toBe(false)
})

it('OwnerCombobox custom-only list has no section header', async () => {
  board.peers = []
  board.actions = []
  team.owners = []
  w = mount(OwnerCombobox, { props: { modelValue: 'solo' }, global: { stubs } })
  await w.get('input').trigger('focus')
  expect(w.findAll('.sec').length).toBe(0)
  expect(w.findAll('[role=option]').length).toBe(1)
})

it('OwnerCombobox keyboard navigation and picking', async () => {
  w = mountOwner()
  const input = w.get('input')
  await input.trigger('keydown', { key: 'Enter' })
  await input.trigger('keydown', { key: 'Escape' })
  await input.trigger('keydown', { key: 'ArrowUp' })
  await input.trigger('keydown', { key: 'ArrowDown' })
  expect(input.attributes('aria-expanded')).toBe('true')
  expect(input.attributes('aria-activedescendant')).toBe('uid-owners-1')
  await input.trigger('keydown', { key: 'ArrowDown' })
  await input.trigger('keydown', { key: 'ArrowDown' })
  await input.trigger('keydown', { key: 'ArrowDown' })
  await input.trigger('keydown', { key: 'ArrowUp' })
  await input.trigger('keydown', { key: 'Enter' })
  expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['Bob'])
  await input.trigger('keydown', { key: 'ArrowDown' })
  await input.trigger('keydown', { key: 'Escape' })
  expect(input.attributes('aria-expanded')).toBe('false')
  await input.trigger('keydown', { key: 'x' })
  await input.trigger('blur')
})

it('OwnerCombobox picks by mouse and ignores a missing option', async () => {
  w = mountOwner()
  await w.get('input').trigger('focus')
  await w.get('[data-testid=owner-option-present]').trigger('mousedown')
  expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['Ann'])
  const vm = w.vm as unknown as { $: { setupState: { pick: (i: number) => void } } }
  const before = w.emitted('update:modelValue')!.length
  vm.$.setupState.pick(99)
  expect(w.emitted('update:modelValue')!.length).toBe(before)
})

// ---------- PairHost ----------
const progressOf = () => hostPairing.mock.calls.at(-1)![0].onProgress as (p: unknown) => void

it('PairHost shows the code and each stage, cancels and restarts', async () => {
  const close = vi.fn()
  hostPairing.mockReturnValue({ close })
  config.public = { iceServers: 'stun:a, ,stun:b', wsUrl: 'wss://x' }
  const w = mount(PairHost, { global: { stubs } })
  expect(w.find('[data-testid=pair-state]').exists()).toBe(false)
  await w.get('[data-testid=pair-add]').trigger('click')
  await flushPromises()
  expect(hostPairing).toHaveBeenCalledTimes(1)
  expect(hostPairing.mock.calls[0]![0].key).toBe('k')
  expect(w.get('[data-testid=pair-state]').text()).toBe('')
  progressOf()({ stage: 'waiting' })
  await nextTick()
  expect(w.get('[data-testid=pair-code]').text()).toMatch(/^\d{4} /)
  expect(w.get('.qr').text()).toContain('/boards#pair=')
  expect(w.find('[data-testid=pair-again]').exists()).toBe(false)
  expect(w.get('[data-testid=pair-cancel]').text()).toContain('common.cancel')
  progressOf()({ stage: 'transfer', done: 1, total: 4 })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toContain('sync.pair.state.progress')
  progressOf()({ stage: 'transfer', total: 3 })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toContain('"done":0')
  progressOf()({ stage: 'transfer' })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toBe('sync.pair.state.transfer')
  progressOf()({ stage: 'failed', problem: 'timeout' })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toBe('sync.pair.error.timeout')
  expect(w.get('[data-testid=pair-cancel]').text()).toContain('common.close')
  await w.get('[data-testid=pair-again]').trigger('click')
  await flushPromises()
  expect(close).toHaveBeenCalledTimes(1)
  expect(hostPairing).toHaveBeenCalledTimes(2)
  progressOf()({ stage: 'done' })
  await nextTick()
  expect(w.find('[data-testid=pair-again]').exists()).toBe(true)
  await w.get('[data-testid=pair-cancel]').trigger('click')
  expect(w.find('[data-testid=pair-add]').exists()).toBe(true)
  expect(close).toHaveBeenCalledTimes(2)
})

it('PairHost does nothing without a vault host and closes on unmount', async () => {
  const w = mount(PairHost, { global: { stubs } })
  ;(vault.pairingHost as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null)
  await w.get('[data-testid=pair-add]').trigger('click')
  await flushPromises()
  expect(hostPairing).not.toHaveBeenCalled()
  expect(w.find('[data-testid=pair-add]').exists()).toBe(true)
  const close = vi.fn()
  hostPairing.mockReturnValue({ close })
  await w.get('[data-testid=pair-add]').trigger('click')
  await flushPromises()
  w.unmount()
  expect(close).toHaveBeenCalled()
})

// ---------- PairJoin ----------
const code = formatPairingCode(newPairingCode((n) => new Uint8Array(n).fill(7)))
const joinArgs = () => joinPairing.mock.calls.at(-1)![0]

it('PairJoin rejects a bad code, connects with a good one and shows the result', async () => {
  const close = vi.fn()
  joinPairing.mockReturnValue({ close })
  config.public = { iceServers: 'stun:a', wsUrl: 'wss://x' }
  const w = mount(PairJoin, { global: { stubs } })
  expect(w.get('[data-testid=pair-connect]').attributes('disabled')).toBeDefined()
  await w.get('[data-testid=pair-input]').setValue('nope')
  await w.get('form').trigger('submit')
  expect(w.find('[data-testid=pair-invalid]').exists()).toBe(true)
  expect(joinPairing).not.toHaveBeenCalled()
  await w.get('[data-testid=pair-input]').trigger('input')
  expect(w.find('[data-testid=pair-invalid]').exists()).toBe(false)

  await w.get('[data-testid=pair-input]').setValue(code)
  await w.get('form').trigger('submit')
  const args = joinArgs()
  expect(args.staging).toBe('staging')
  args.adopt({ key: 'K', vaultId: 'V' }, 'copy')
  expect(vault.adoptPaired).toHaveBeenCalledWith('copy', 'K', 'V')
  args.onProgress({ stage: 'transfer', done: 1, total: 2 })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toContain('sync.pair.state.progress')
  expect(w.get('[data-testid=pair-connect]').attributes('disabled')).toBeDefined()
  await w.get('form').trigger('submit')
  expect(joinPairing).toHaveBeenCalledTimes(1)
  args.onProgress({ stage: 'transfer', total: 2 })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toContain('"done":0')
  args.onProgress({ stage: 'failed', problem: 'timeout' })
  await nextTick()
  expect(w.get('[data-testid=pair-state]').text()).toBe('sync.pair.error.timeout')

  for (const [kind, key] of [
    ['folder', 'sync.pair.carry.folder'],
    ['onedrive', 'sync.pair.carry.onedrive'],
    ['other', 'sync.pair.carry.place'],
  ] as const) {
    await w.get('form').trigger('submit')
    const a = joinArgs()
    a.onGrant({ kind, name: 'N' })
    a.onProgress({ stage: 'done' })
    await nextTick()
    expect(w.get('[data-testid=pair-carry]').text()).toContain(key)
  }
  expect(close).toHaveBeenCalled()
  w.unmount()
})

it('PairJoin connects from a scanned QR and parses scanned links', async () => {
  joinPairing.mockReturnValue({ close: vi.fn() })
  const w = mount(PairJoin, { global: { stubs } })
  await w.get('.scan').trigger('click')
  expect(w.get('[data-testid=pair-invalid]').exists()).toBe(true)
  const parse = w.findComponent(JoinScanner).props('parse') as (v: string) => string | null
  expect(parse('https://x/boards#pair=nothing')).toBeNull()
  expect(parse('https://x/boards')).toBeNull()
  const hash = `#pair=${code.replace(/ /g, '-')}`
  expect(parse(`https://x/boards${hash}`)).toBe(code)
})

it('PairJoin takes a code that came through the QR link', async () => {
  ui.pairCode = code
  joinPairing.mockReturnValue({ close: vi.fn() })
  const w = mount(PairJoin, { global: { stubs } })
  await nextTick()
  expect(ui.pairCode).toBe('')
  expect(joinPairing).toHaveBeenCalledTimes(1)
  expect((w.get('[data-testid=pair-input]').element as HTMLInputElement).value).toBe(code)
})
