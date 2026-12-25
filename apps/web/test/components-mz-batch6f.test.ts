// @vitest-environment happy-dom
import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { APPEARANCES } from '@retroboard/application'
import { TEMPLATES } from '@retroboard/domain'
import PrivateSection from '../app/components/PrivateSection.vue'
import ProfileDialog from '../app/components/ProfileDialog.vue'
import QrCode from '../app/components/QrCode.vue'
import RecentBoards from '../app/components/RecentBoards.vue'
import RemoveDialog from '../app/components/RemoveDialog.vue'
import RenameDialog from '../app/components/RenameDialog.vue'
import RevealCountdown from '../app/components/RevealCountdown.vue'
import ReviewNudge from '../app/components/ReviewNudge.vue'
import SettingsSearch from '../app/components/SettingsSearch.vue'
import ShortcutsDialog from '../app/components/ShortcutsDialog.vue'
import SyncNudge from '../app/components/SyncNudge.vue'
import SyncShield from '../app/components/SyncShield.vue'
import TalkBanner from '../app/components/TalkBanner.vue'
import TalkQueue from '../app/components/TalkQueue.vue'
import TeamJoin from '../app/components/TeamJoin.vue'
import TeamShare from '../app/components/TeamShare.vue'
import TemplateDialog from '../app/components/TemplateDialog.vue'
import UnpublishConfirm from '../app/components/UnpublishConfirm.vue'
import UpgradeDialog from '../app/components/UpgradeDialog.vue'
import WaitingForBoard from '../app/components/WaitingForBoard.vue'
import WritingHiddenBanner from '../app/components/WritingHiddenBanner.vue'
import WrapUpPopup from '../app/components/WrapUpPopup.vue'
import { DEFAULT_PLACE } from '../app/utils/chat-dock'

vi.mock('~/stores/ui', () => ({ WRITE_SIZES: ['s', 'm', 'l'] }))
vi.mock('../app/stores/ui', () => ({ WRITE_SIZES: ['s', 'm', 'l'] }))
vi.mock('../app/stores/settings', () => ({ AVATAR_HUES: [10, 20] }))
const similarIdeas = vi.hoisted(() => vi.fn())
const reviewState = vi.hoisted(() => vi.fn())
const wrapUpChecklist = vi.hoisted(() => vi.fn())
const votesSetAside = vi.hoisted(() => vi.fn())
const unsealText = vi.hoisted(() => vi.fn())
const parseTeamFile = vi.hoisted(() => vi.fn())
const teamFromHash = vi.hoisted(() => vi.fn())
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  similarIdeas,
  reviewState,
  wrapUpChecklist,
  votesSetAside,
}))
vi.mock('@retroboard/domain', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  movedRing: vi.fn((c: unknown, n: unknown) => ({ c, n })),
  upgradedRing: vi.fn((c: unknown, n: unknown) => ({ c, n })),
}))
vi.mock('../app/utils/sealed-file', () => ({ unsealText }))
vi.mock('../app/utils/team-share', () => ({
  teamLink: vi.fn(async () => 'https://x/#team'),
  buildTeamFile: vi.fn(() => '{}'),
  parseTeamFile,
  teamFromHash,
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const IconButton = {
  props: ['label', 'pressed', 'disabled'],
  template: '<button type="button" :aria-label="label" :disabled="disabled"><slot /></button>',
}
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template: '<div v-if="open" class="cd"><button class="ok" @click="$emit(\'confirm\')" /></div>',
}
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="() => {}" /></div>',
}
const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button class="tg" @click="$emit(\'update:modelValue\', !modelValue)" />',
}
const PersonaPicker = {
  emits: ['update:modelValue'],
  template: '<button class="persona" @click="$emit(\'update:modelValue\', \'fox\')" />',
}
const RecentBoardsStub = { emits: ['open'], template: '<button class="rb" @click="$emit(\'open\')" />' }
const SizePicker = {
  props: ['options', 'optionLabel', 'testid'],
  emits: ['update:modelValue'],
  template:
    '<button class="size" @click="$emit(\'update:modelValue\', \'m\')">{{ optionLabel(options[0]) }}{{ testid(options[0]) }}</button>',
}
const stubs = {
  Icon,
  IconButton,
  BaseDialog,
  ConfirmDialog,
  NuxtLink,
  Dropdown,
  ToggleSwitch,
  PersonaPicker,
  RecentBoards: RecentBoardsStub,
  SizePicker,
  GatedHint: true,
  NoteCounter: true,
  SettingsSearch: true,
  TeamSwitcher: true,
  AvatarBadge: true,
  LazyGravatarField: true,
  AiProviderSetting: true,
  LazyNotificationCentre: true,
  LazySyncSettings: true,
  LazyMyData: true,
  ModeEscape: true,
  LazyProfileHelp: true,
  LegalLinks: true,
}

const state = {
  layout: reactive<Record<string, unknown>>({}),
  ui: reactive<Record<string, unknown>>({}),
  board: reactive<Record<string, unknown>>({}),
  drafts: reactive<Record<string, unknown>>({}),
  settings: reactive<Record<string, unknown>>({}),
  identity: reactive<Record<string, unknown>>({}),
  edit: {} as Record<string, unknown>,
  drop: {} as Record<string, unknown>,
  hidden: ref(false),
  persistence: reactive<Record<string, unknown>>({}),
  recents: reactive<Record<string, unknown>>({}),
  vault: reactive<Record<string, unknown>>({}),
  app: reactive<Record<string, unknown>>({}),
  route: { path: '/' },
}
const publish = vi.fn()
const push = vi.fn()
const saveEdit = vi.fn()
const cancelEdit = vi.fn()
const watchViewport = vi.fn()
const inset = ref(0)
const fieldH = ref<number | null>(null)
const growFns = { startGrow: vi.fn(), resetSize: vi.fn(), setSize: vi.fn(), growKey: vi.fn() }
let deferred: (() => void)[] | null = null

const dropRefs = () => ({
  canEdit: ref(false),
  canUnpublish: ref(false),
  overZone: ref(false),
  overStack: ref(false),
  zone: {},
  stack: {},
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  similarIdeas.mockReturnValue([])
  state.hidden.value = false
  inset.value = 0
  fieldH.value = null
  deferred = null
  const compose = reactive<Record<string, string>>({})
  Object.assign(state.layout, {
    cls: 'desktop',
    writingHidden: false,
    columnWriteHidden: vi.fn(() => false),
    setWritingHidden: vi.fn(),
    setColumnWriteHidden: vi.fn(),
    density: undefined,
    zoom: 100,
    copyable: ['phone', 'tablet'],
    setDensity: vi.fn(),
    setZoom: vi.fn(),
    reset: vi.fn(),
    copyFrom: vi.fn(),
  })
  Object.assign(state.ui, {
    composeColumn: null,
    dialog: 'profile',
    writeSizeOf: () => 's',
    open: vi.fn(),
    close: vi.fn(),
    openExport: vi.fn(),
    closeCompose: vi.fn(),
    openCompose: vi.fn(),
  })
  Object.assign(state.board, {
    roomId: 'r1',
    locked: false,
    noteLimit: 100,
    snapshot: { turn: null, notes: [] },
    availability: vi.fn(() => ({ allowed: true })),
    columns: [
      { id: 'c1', title: 'One', icon: 'a', color: 3 },
      { id: 'c2', title: 'Two', icon: 'b' },
      { id: 'c3', title: 'Hid', icon: 'c', hidden: true },
    ],
    updateIdentity: vi.fn(),
    canUseBoardFile: vi.fn(() => true),
  })
  Object.assign(state.drafts, {
    items: [] as { id: string; text: string; color: number; col: string }[],
    compose: (id: string) => compose[id] ?? '',
    setCompose: vi.fn((id: string, v: string) => (compose[id] = v)),
    add: vi.fn(() => true),
    remove: vi.fn(),
    forColumn(this: { items: { col: string }[] }, id: string) {
      return this.items.filter((d) => d.col === id)
    },
  })
  Object.assign(state.settings, {
    s: {
      linkColumns: false,
      uiMode: 'advanced',
      retentionDays: 7,
      avatarHue: 10,
      persona: 'x',
      locale: 'en',
      variant: 'theme',
      defaultTheme: null,
      motion: 'auto',
      density: 'comfortable',
      shortcuts: false,
      notifyPos: 'left',
      stepperTime: 'elapsed',
      ringTime: 'remaining',
      companion: 'auto',
      chatDock: 'snap',
      chatPlace: DEFAULT_PLACE,
    },
    patch: vi.fn(),
    apply: vi.fn(),
    resetChatPlace: vi.fn(),
  })
  Object.assign(state.identity, {
    name: 'Ann',
    showName: true,
    named: true,
    look: 'name',
    identity: { id: 'i' },
    set: vi.fn(),
    load: vi.fn(),
    setLook: vi.fn(function (this: { look: string; showName: boolean }, a: string) {
      state.identity.look = a
    }),
  })
  Object.assign(state.edit, {
    editing: ref(null),
    editText: ref(''),
    editColour: ref(0),
    editRefusal: ref(null),
    editUnchanged: ref(false),
  })
  Object.assign(state.drop, dropRefs())
  Object.assign(state.persistence, { persisted: true })
  Object.assign(state.recents, { items: [{ id: 'a' }] })
  Object.assign(state.vault, { forgetConnection: vi.fn(async () => {}) })
  Object.assign(state.app, { $ports: { replica: { purge: vi.fn(async () => {}) } } })
  state.route.path = '/'
  Object.assign(window, { matchMedia: () => ({ matches: false }) })
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => f())
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k) }),
    useBoardStore: () => state.board,
    useDraftsStore: () => state.drafts,
    useLayoutStore: () => state.layout,
    useUiStore: () => state.ui,
    useSettingsStore: () => state.settings,
    useIdentityStore: () => state.identity,
    useRecentsStore: () => state.recents,
    usePersistenceStore: () => state.persistence,
    useVaultStore: () => state.vault,
    useNuxtApp: () => state.app,
    useRoute: () => state.route,
    useToasts: () => ({ push }),
    useGravatar: () => ({ src: ref('') }),
    useWritingHidden: () => ({ hidden: state.hidden }),
    usePublish: () => ({ publish }),
    useComposerEdit: (o: { columnId: () => string }) => {
      o.columnId()
      return { ...state.edit, saveEdit, cancelEdit }
    },
    useWritingDrop: (g: () => string) => {
      g()
      return state.drop
    },
    useWriteGrow: (g: () => string) => {
      g()
      return { fieldH, ...growFns }
    },
    useTapAction: () => ({
      tapUp: (_e: unknown, f: () => void) => f(),
      tapClick: (f: () => void) => (deferred ? deferred.push(f) : f()),
    }),
    useKeyboardInset: () => ({ inset, watchViewport }),
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const column = { id: 'c1', title: 'One' }
const mountPriv = (props: { colorIndex?: number } = {}) =>
  mount(PrivateSection, {
    props: { column, colorIndex: props.colorIndex ?? 2 },
    global: { stubs },
    attachTo: document.body,
  })
const s = (k: string) => (state.settings.s as Record<string, unknown>)[k]
const setS = (o: Record<string, unknown>) => Object.assign(state.settings.s as object, o)

it('PrivateSection renders desktop controls and drafts tray', async () => {
  ;(state.drafts.items as unknown[]).push(
    { id: 'd1', text: 'hello', color: 1, col: 'c1' },
    { id: 'd2', text: 'x', color: 2, col: 'zz' },
  )
  const w = mountPriv()
  expect(w.findAll('.draft')).toHaveLength(1)
  await w.find('[data-testid="publish-c1"]').trigger('click')
  expect(publish).toHaveBeenCalledWith(['d1'])
  await w.find('[data-testid="draft-publish-d1"]').trigger('click')
  await w.find('[data-testid="draft-dismiss-d1"]').trigger('click')
  expect(state.drafts.remove).toHaveBeenCalledWith('d1')
  await w.find('.size').trigger('click')
  expect(growFns.setSize).toHaveBeenCalled()
  await w.find('[data-testid="area-all-c1"]').trigger('click')
  expect(state.settings.patch).toHaveBeenCalledWith({ linkColumns: true })
  setS({ linkColumns: true })
  await w.find('[data-testid="area-all-c1"]').trigger('click')
  expect(state.settings.patch).toHaveBeenCalledWith({ linkColumns: false })
  expect(w.find('[data-testid="aria"]').exists()).toBe(false)
})

it('PrivateSection fold and unfold paths', async () => {
  const w = mountPriv()
  await w.find('[data-testid="write-hide-c1"]').trigger('click')
  expect(state.layout.setColumnWriteHidden).toHaveBeenCalledWith('r1', 'c1', true)
  setS({ linkColumns: true })
  await w.find('[data-testid="write-hide-c1"]').trigger('click')
  expect(state.layout.setWritingHidden).toHaveBeenCalledWith(true)
  w.unmount()

  state.board.roomId = undefined
  state.layout.writingHidden = true
  const w2 = mountPriv()
  await w2.find('[data-testid="write-handle-c1"]').trigger('click')
  expect(state.layout.setWritingHidden).toHaveBeenCalledWith(false)
  w2.unmount()

  setS({ linkColumns: false })
  const w3 = mountPriv()
  await w3.find('[data-testid="write-handle-c1"]').trigger('click')
  w3.unmount()

  state.layout.writingHidden = false
  state.layout.columnWriteHidden = vi.fn(() => true)
  const w4 = mountPriv()
  await w4.find('[data-testid="write-handle-c1"]').trigger('click')
  expect(state.layout.setColumnWriteHidden).toHaveBeenCalledWith('', 'c1', false)
  w4.unmount()

  state.layout.columnWriteHidden = vi.fn(() => false)
  state.hidden.value = true
  const w5 = mountPriv()
  expect(w5.find('[data-testid="write-handle-c1"]').exists()).toBe(false)
})

it('PrivateSection placeholders, gate and turn', async () => {
  const ph = async (w: ReturnType<typeof mountPriv>) => {
    await nextTick()
    return w.find('textarea').attributes('placeholder')
  }
  let w = mountPriv()
  expect(await ph(w)).toBe('private.placeholder')
  w.unmount()

  Object.assign(window, { matchMedia: () => ({ matches: true }) })
  w = mountPriv()
  expect(await ph(w)).toBe('private.placeholderTouch')
  w.unmount()

  state.board.availability = vi.fn(() => ({ allowed: false, closedBy: 'phase' }))
  w = mountPriv()
  expect(await ph(w)).toBe('gated.write.placeholder')
  expect(w.find('textarea').attributes('aria-describedby')).toBe('gated-c1')
  w.unmount()

  state.board.availability = vi.fn(() => ({ allowed: true }))
  state.board.snapshot = { turn: 'c9', notes: [] }
  w = mountPriv()
  expect(await ph(w)).toBe('turn.locked')
  w.unmount()

  state.board.snapshot = { turn: 'c1', notes: [] }
  w = mountPriv()
  expect(await ph(w)).toBe('private.placeholderTouch')
  w.unmount()

  state.board.snapshot = null
  state.board.locked = true
  w = mountPriv()
  expect(await ph(w)).toBe('private.locked')
})

it('PrivateSection typing, add, publish and keys', async () => {
  const w = mountPriv()
  const ta = w.find('textarea')
  await ta.setValue('  idea ')
  expect(state.drafts.setCompose).toHaveBeenCalled()
  await w.find('[data-testid="compose-add-c1"]').trigger('click')
  expect(state.drafts.add).toHaveBeenCalledWith('c1', '  idea ', 2)
  await ta.setValue('more')
  state.drafts.add = vi.fn(() => false)
  await w.find('[data-testid="compose-add-c1"]').trigger('pointerup')
  await w.find('[data-testid="compose-add-c1"]').trigger('pointerdown')
  await w.find('[data-testid="compose-add-c1"]').trigger('mousedown')

  state.drafts.add = vi.fn(() => true)
  ;(state.drafts.items as unknown[]).push({ id: 'd1', text: 't', color: 1, col: 'c1' })
  await nextTick()
  await w.find('[data-testid="compose-publish-c1"]').trigger('click')
  expect(publish).toHaveBeenCalledWith(['d1'])
  ;(state.drafts.items as unknown[]).length = 0
  await w.find('[data-testid="compose-publish-c1"]').trigger('pointerup')

  await ta.trigger('keydown', { key: 'Enter', isComposing: true })
  await ta.trigger('keydown', { key: 'Enter', ctrlKey: true })
  await ta.trigger('keydown', { key: 'Enter', metaKey: true })
  await ta.trigger('keydown', { key: 'Enter' })
  await ta.trigger('keydown', { key: 'Enter', shiftKey: true })
  await ta.trigger('keydown', { key: 'a' })
  await ta.setValue('typed')
  await ta.trigger('keydown', { key: 'Escape' })
  expect(state.drafts.setCompose).toHaveBeenLastCalledWith('c1', '')
  ;(state.drafts.compose as unknown) = () => ''
  await ta.trigger('keydown', { key: 'Escape' })
  await w.find('[data-testid="grow-grip-c1"]').trigger('dblclick')
  expect(growFns.resetSize).toHaveBeenCalled()
  await w.find('[data-testid="grow-grip-c1"]').trigger('keydown', { key: 'ArrowUp' })
  expect(growFns.growKey).toHaveBeenCalled()
  expect(w.find('.grow-grip').attributes('aria-valuenow')).toBe('0')
  fieldH.value = 80
  await nextTick()
  expect(w.find('.grow-grip').attributes('aria-valuenow')).toBe('80')
  expect(w.find('textarea').attributes('style')).toContain('80px')
})

it('PrivateSection coarse keys do not add on Enter', async () => {
  Object.assign(window, { matchMedia: () => ({ matches: true }) })
  const w = mountPriv()
  await w.find('textarea').trigger('keydown', { key: 'Enter' })
  expect(state.drafts.add).not.toHaveBeenCalled()
  state.edit.editing = ref('n1')
  w.unmount()
  const w2 = mountPriv()
  await w2.find('textarea').trigger('keydown', { key: 'Enter' })
  expect(saveEdit).not.toHaveBeenCalled()
  await w2.find('textarea').trigger('keydown', { key: 'Enter', ctrlKey: true })
  expect(saveEdit).toHaveBeenCalledTimes(1)
})

it('PrivateSection edit mode', async () => {
  state.edit.editing = ref('n1')
  state.edit.editText = ref('old')
  state.edit.editUnchanged = ref(false)
  const w = mountPriv()
  expect(w.find('.edit-bar').exists()).toBe(true)
  expect(w.find('[data-testid="signature-c1"]').exists()).toBe(false)
  const ta = w.find('textarea')
  await ta.setValue('new')
  expect((state.edit.editText as { value: string }).value).toBe('new')
  await ta.trigger('keydown', { key: 'Enter' })
  expect(saveEdit).toHaveBeenCalledTimes(1)
  await ta.trigger('keydown', { key: 'Enter', shiftKey: true })
  await ta.trigger('keydown', { key: 'Escape' })
  expect(cancelEdit).toHaveBeenCalledTimes(1)
  await ta.trigger('keydown', { key: 'a' })
  await w.find('[data-testid="edit-cancel-c1"]').trigger('click')
  await w.find('[data-testid="edit-cancel-c1"]').trigger('pointerdown')
  await w.find('[data-testid="edit-cancel-c1"]').trigger('mousedown')
  await w.find('[data-testid="edit-save-c1"]').trigger('click')
  await w.find('[data-testid="edit-save-c1"]').trigger('pointerdown')
  await w.find('[data-testid="edit-save-c1"]').trigger('mousedown')
  expect(saveEdit).toHaveBeenCalledTimes(2)
  await w.find('[data-testid="compose-colour-toggle-c1"]').trigger('click')
  await w.find('[data-testid="compose-color-c1-4"]').trigger('click')
  expect((state.edit.editColour as { value: number }).value).toBe(4)
  state.edit.editRefusal = ref('no')
  state.edit.editUnchanged = ref(true)
  const w2 = mountPriv()
  expect(w2.find('textarea').attributes('disabled')).toBeDefined()
})

it('PrivateSection colours, signature and similar', async () => {
  const w = mountPriv()
  await w.find('[data-testid="compose-colour-toggle-c1"]').trigger('click')
  await w.find('[data-testid="compose-color-c1-5"]').trigger('click')
  expect(w.find('[data-testid="compose-color-c1-5"]').classes()).toContain('on')
  await w.find('[data-testid="compose-colour-toggle-c1"]').trigger('click')
  expect(w.find('[data-testid="compose-colors-c1"]').exists()).toBe(false)

  const named = w.find('[data-testid="signature-named-c1"]')
  const anon = w.find('[data-testid="signature-anon-c1"]')
  await named.trigger('click')
  expect(state.identity.set).not.toHaveBeenCalled()
  await anon.trigger('click')
  expect(state.identity.set).toHaveBeenCalledWith({ name: 'Ann', showName: false })
  expect(state.board.updateIdentity).toHaveBeenCalled()
  state.identity.name = '  '
  await named.trigger('click')
  expect(state.ui.open).toHaveBeenCalledWith('name')
  expect(named.attributes('aria-label')).toBe('private.signedNoName')
  state.identity.name = 'Ann'
  state.identity.showName = false
  await nextTick()
  expect(named.attributes('aria-label')).toContain('private.signedAs')
  await named.trigger('click')
  expect(state.identity.set).toHaveBeenCalledWith({ name: 'Ann', showName: true })

  similarIdeas.mockReturnValue([{ id: 'n1', text: 'alike' }])
  await w.find('textarea').setValue('abcd')
  const target = document.createElement('div')
  target.dataset.anchor = 'n1'
  target.scrollIntoView = vi.fn()
  document.body.append(target)
  await w.find('.similar .btn-link').trigger('click')
  expect(target.scrollIntoView).toHaveBeenCalled()
  expect(target.classList.contains('flash')).toBe(true)
  similarIdeas.mockReturnValue([])
  await w.find('textarea').setValue('abcde')
  expect(w.find('.similar').exists()).toBe(false)
  similarIdeas.mockReturnValue([{ id: 'zz', text: 'q' }])
  await w.find('textarea').setValue('abcdef')
  await w.find('.similar .btn-link').trigger('click')
  state.board.snapshot = null
  await w.find('textarea').setValue('abcdefg')
})

it('PrivateSection drop hints and closed gate', async () => {
  ;(state.drop.canEdit as { value: boolean }).value = true
  ;(state.drop.canUnpublish as { value: boolean }).value = true
  ;(state.drop.overZone as { value: boolean }).value = true
  ;(state.drop.overStack as { value: boolean }).value = true
  state.board.availability = vi.fn(() => ({ allowed: false }))
  ;(state.drafts.items as unknown[]).push({ id: 'd1', text: 't', color: 1, col: 'c1' })
  const w = mountPriv()
  expect(w.find('[data-testid="drop-edit-c1"]').exists()).toBe(true)
  expect(w.find('.stack-drop.over').exists()).toBe(true)
  expect(w.find('.composer').classes()).toContain('gated')
})

it('PrivateSection phone tray and sheet', async () => {
  state.layout.cls = 'phone'
  const w = mountPriv()
  expect(w.find('.compose-root').exists()).toBe(false)
  expect(w.find('.priv').attributes('style')).toContain('display: none')
  expect(w.find('[data-testid="write-hide-c1"]').exists()).toBe(false)
  w.unmount()

  ;(state.drafts.items as unknown[]).push({ id: 'd1', text: 't', color: 1, col: 'c1' })
  const w1 = mountPriv()
  expect(w1.find('.title span').text()).toBe('private.tray')
  w1.unmount()

  state.ui.composeColumn = 'c1'
  inset.value = 12
  mountPriv()
  const body = new DOMWrapper(document.body)
  await flushPromises()
  expect(watchViewport).toHaveBeenCalledWith(true)
  expect(body.find('[data-testid="compose-sheet"]').exists()).toBe(true)
  expect(body.find('.compose-root').attributes('style')).toContain('12px')
  expect(body.findAll('.chip')).toHaveLength(2)
  await body.find('[data-testid="compose-chip-c2"]').trigger('click')
  expect(state.ui.openCompose).toHaveBeenCalledWith('c2')
  await body.find('[data-testid="compose-close"]').trigger('click')
  expect(state.ui.closeCompose).toHaveBeenCalledTimes(1)
  await body.find('.compose-root').trigger('click')
  await body.find('.compose-root').trigger('keydown.esc')
  await body.find('.compose').trigger('click')
  expect(state.ui.closeCompose.mock.calls.length).toBeGreaterThan(2)

  const ta = body.find('textarea')
  await ta.setValue('abc')
  await body.find('[data-testid="compose-publish-c1"]').trigger('click')
  expect(state.ui.closeCompose.mock.calls.length).toBeGreaterThan(3)
  const before = (state.ui.closeCompose as ReturnType<typeof vi.fn>).mock.calls.length
  ;(state.drafts.compose as unknown) = () => ''
  await ta.trigger('keydown', { key: 'Escape' })
  expect((state.ui.closeCompose as ReturnType<typeof vi.fn>).mock.calls.length).toBe(before + 1)
  state.ui.composeColumn = 'c2'
  await flushPromises()
  state.ui.composeColumn = null
  await flushPromises()
  expect(watchViewport).toHaveBeenCalledWith(false)
})

it('PrivateSection keeps focus in the field after adding', async () => {
  const frames: (() => void)[] = []
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f))
  const w = mountPriv()
  const el = w.find('textarea').element as HTMLTextAreaElement
  await w.find('textarea').setValue('abc')
  await w.find('[data-testid="compose-add-c1"]').trigger('click')
  el.blur()
  frames.splice(0).forEach((f) => f())
  expect(document.activeElement).toBe(el)
  await w.find('[data-testid="compose-add-c1"]').trigger('click')
  el.blur()
  el.disabled = true
  frames.splice(0).forEach((f) => f())
  expect(document.activeElement).not.toBe(el)
  await w.find('[data-testid="grow-grip-c1"]').trigger('pointerdown')
  expect(growFns.startGrow).toHaveBeenCalled()
  el.disabled = false
  await w.find('textarea').setValue('zz')
  await w.find('[data-testid="compose-publish-c1"]').trigger('pointerdown')
  await w.find('[data-testid="compose-publish-c1"]').trigger('mousedown')
})

it('PrivateSection add after unmount finds no field', async () => {
  deferred = []
  const w = mountPriv()
  await w.find('textarea').setValue('abc')
  await w.find('[data-testid="compose-add-c1"]').trigger('click')
  w.unmount()
  deferred.forEach((f) => f())
  expect(state.drafts.add).toHaveBeenCalled()
})

it('PrivateSection folded handle shows the drafts count; fold without a room', async () => {
  ;(state.drafts.items as unknown[]).push({ id: 'd1', text: 't', color: 1, col: 'c1' })
  state.layout.writingHidden = true
  const w = mountPriv()
  expect(w.find('.priv-handle .n').text()).toBe('1')
  w.unmount()
  state.layout.writingHidden = false
  state.board.roomId = undefined
  const w2 = mountPriv()
  await w2.find('[data-testid="write-hide-c1"]').trigger('click')
  expect(state.layout.setColumnWriteHidden).toHaveBeenCalledWith('', 'c1', true)
})

// ---------------------------------------------------------------- ProfileDialog

const mountProfile = () =>
  mount(ProfileDialog, { global: { stubs, mocks: { cursorsEnabled: () => true } }, attachTo: document.body })
const clickAll = async (w: ReturnType<typeof mountProfile>) => {
  for (const b of w.findAll('button')) {
    if (b.element.isConnected && !b.attributes('disabled') && !b.classes().includes('ok')) await b.trigger('click')
  }
}

it('ProfileDialog advanced: every control calls its setter', async () => {
  setS({ shortcuts: true, density: 'compact' })
  const w = mountProfile()
  await clickAll(w)
  const patch = state.settings.patch as ReturnType<typeof vi.fn>
  expect(patch).toHaveBeenCalledWith({ locale: 'auto' })
  expect(patch).toHaveBeenCalledWith({ persona: 'fox' })
  expect(patch).toHaveBeenCalledWith({ retentionDays: -1 })
  expect(state.layout.reset).toHaveBeenCalled()
  expect(state.layout.copyFrom).toHaveBeenCalledWith('tablet')
  expect(state.layout.setDensity).toHaveBeenCalledWith('dense')
  expect(state.layout.setZoom).toHaveBeenCalled()
  expect(state.settings.apply).toHaveBeenCalled()
  expect(state.ui.close).toHaveBeenCalled()
  expect(state.settings.resetChatPlace).toHaveBeenCalled()
  expect(state.identity.setLook).toHaveBeenCalled()
  expect(w.find('.cd').exists()).toBe(true)
  setS({ chatDock: 'free' })
  await w.find('[data-testid="chat-place-top"]').trigger('click')
  await w.find('[data-testid="chat-dock-snap"]').trigger('click')
  expect(patch.mock.calls.some((c) => (c[0] as { chatDock?: string }).chatDock === 'snap')).toBe(true)
  for (const t of w.findAll('.tg')) await t.trigger('click')
  expect(patch).toHaveBeenCalledWith({ keyHints: true })
  await w.find('select').setValue('')
  await w.find('select').setValue((w.find('select').findAll('option')[1]!.element as HTMLOptionElement).value)
})

it('ProfileDialog advanced edge branches', async () => {
  state.recents.items = []
  state.persistence.persisted = false
  state.settings.s = { ...(state.settings.s as object), defaultTheme: 'studio', retentionDays: -1, companion: '' }
  state.layout.zoom = 0
  state.layout.density = 'dense'
  const w = mountProfile()
  expect(w.find('[data-testid="profile-recents"] p').exists()).toBe(true)
  expect(w.find('[data-testid="durability-volatile"]').exists()).toBe(true)
  await w.find('[data-testid="durability-save"]').trigger('click')
  expect(state.ui.openExport).toHaveBeenCalledWith('backup')
  w.unmount()

  state.route.path = '/poker/room/x'
  const w2 = mountProfile()
  await w2.find('[data-testid="durability-save"]').trigger('click')
  expect(state.ui.open).toHaveBeenCalledWith('export')
  w2.unmount()

  state.route.path = '/'
  state.board.canUseBoardFile = vi.fn(() => false)
  const w3 = mountProfile()
  expect(w3.find('[data-testid="durability-save"]').exists()).toBe(false)
  w3.unmount()

  state.persistence.persisted = null
  state.layout.zoom = 9999
  const w4 = mountProfile()
  expect(w4.find('[data-testid="durability"]').exists()).toBe(false)
  expect(w4.find('[data-testid="zoom-in"]').attributes('disabled')).toBeDefined()
  w4.unmount()

  const w5 = mount(ProfileDialog, { global: { stubs, mocks: { cursorsEnabled: () => false } } })
  expect(w5.find('[data-testid="set-share-cursor"]').exists()).toBe(false)
})

it('ProfileDialog simple mode retention summary', async () => {
  setS({ uiMode: 'simple', retentionDays: 30 })
  const w = mountProfile()
  expect(w.find('[data-testid="profile-recents"]').exists()).toBe(false)
  expect(w.find('[data-testid="retention-current"]').text()).toContain('profile.retention.days')
  await w.find('[data-testid="retention-change"]').trigger('click')
  expect(w.find('[data-testid="retention-summary"]').exists()).toBe(false)
  await w.find('[data-testid="retention-1"]').trigger('click')
  w.unmount()

  setS({ retentionDays: -1 })
  const w2 = mountProfile()
  expect(w2.find('[data-testid="retention-current"]').text()).toBe('profile.retention.forever')
})

it('ProfileDialog identity, looks and open watcher', async () => {
  state.ui.dialog = 'none'
  state.identity.name = ''
  state.identity.showName = false
  state.identity.named = false
  state.identity.look = 'icon'
  const w = mountProfile()
  expect(w.find('.dlg').exists()).toBe(false)
  state.ui.dialog = 'profile'
  await nextTick()
  expect(state.identity.load).toHaveBeenCalled()
  const input = w.find('[data-testid="profile-name"]')
  await input.setValue('Bob')
  await input.trigger('change')
  await input.trigger('blur')
  expect(state.identity.set).toHaveBeenCalledWith({ name: 'Bob', showName: true })
  expect(state.board.updateIdentity).toHaveBeenCalled()
  await w.find('[data-testid="profile-show"]').trigger('click')
  for (const look of APPEARANCES) {
    state.identity.look = look
    for (const n of ['', 'Bob']) {
      await input.setValue(n)
      await nextTick()
    }
    await w.find(`[data-testid="look-${look}"]`).trigger('click')
  }
  expect(w.find('[data-testid="look-preview"]').exists()).toBe(true)
  await w.find('.hue').trigger('click')
  expect(state.settings.patch).toHaveBeenCalledWith({ avatarHue: expect.any(Number) })
  await w.find('[data-testid="pref-lang-en"]').trigger('click')
  await w.find('[data-testid="profile-library"]').trigger('click')
})

it('ProfileDialog dialog open model', async () => {
  const w = mountProfile()
  const dlg = w.findComponent(BaseDialog)
  dlg.vm.$emit('update:open', true)
  dlg.vm.$emit('update:open', false)
  expect(state.ui.close).toHaveBeenCalledTimes(1)
  state.ui.dialog = 'other'
  await nextTick()
  w.findComponent(BaseDialog).vm.$emit('update:open', false)
  expect(state.ui.close).toHaveBeenCalledTimes(1)
})

it('ProfileDialog wipe clears local data', async () => {
  vi.useFakeTimers()
  const assign = vi.fn()
  vi.stubGlobal('location', { assign })
  Object.defineProperty(window, 'location', { value: { assign }, configurable: true })
  localStorage.setItem('retroboard:a', '1')
  localStorage.setItem('other', '1')
  sessionStorage.setItem('retroboard:b', '1')
  const w = mountProfile()
  await w.find('[data-testid="wipe-local"]').trigger('click')
  w.findComponent(ConfirmDialog).vm.$emit('update:open', false)
  await nextTick()
  await w.find('[data-testid="wipe-local"]').trigger('click')
  await w.find('.cd .ok').trigger('click')
  await vi.advanceTimersByTimeAsync(700)
  expect(localStorage.getItem('retroboard:a')).toBeNull()
  expect(localStorage.getItem('other')).toBe('1')
  expect(sessionStorage.getItem('retroboard:b')).toBeNull()
  expect(push).toHaveBeenCalledWith('profile.wiped', 'ok')
  expect(assign).toHaveBeenCalledWith('/')
})

it('ProfileDialog wipe survives every failure', async () => {
  vi.useFakeTimers()
  const assign = vi.fn()
  Object.defineProperty(window, 'location', { value: { assign }, configurable: true })
  state.vault.forgetConnection = vi.fn(async () => {
    throw new Error('x')
  })
  ;(state.app.$ports as { replica: unknown }).replica = {
    purge: vi.fn(async () => {
      throw new Error('y')
    }),
  }
  const w = mountProfile()
  await w.find('[data-testid="wipe-local"]').trigger('click')
  localStorage.setItem('retroboard:a', '1')
  sessionStorage.setItem('retroboard:b', '1')
  const rm = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('z')
  })
  await w.find('.cd .ok').trigger('click')
  rm.mockRestore()
  await vi.advanceTimersByTimeAsync(700)
  expect(push).toHaveBeenCalledWith('profile.wiped', 'ok')
  w.unmount()

  ;(state.app.$ports as { replica: unknown }).replica = undefined
  const w2 = mountProfile()
  await w2.find('[data-testid="wipe-local"]').trigger('click')
  await w2.find('.cd .ok').trigger('click')
  await vi.advanceTimersByTimeAsync(700)
  expect(s('uiMode')).toBe('advanced')
})

// ---------------------------------------------------------------- top-ups of earlier batches

const G = (o: Record<string, unknown>) => Object.entries(o).forEach(([k, v]) => vi.stubGlobal(k, v))
const withLocale = () =>
  G({ useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }) })
const peer = { key: 'k1', name: 'Pat' }
const deferredPromise = <T>() => {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

it('RemoveDialog removes alone or moves the team, once at a time', async () => {
  const sendRole = vi.fn(() => true)
  const move = vi.fn()
  const beginMove = vi.fn(() => 2)
  const boardSend = vi.fn()
  G({
    useBoardStore: () => ({ beginMove, sendRole: boardSend }),
    useRoomBoard: () => ({ sendRole }),
    useFreshLinkMove: () => ({ move }),
    roomTools: ref(null),
  })
  const w = mount(RemoveDialog, { props: { peer }, global: { stubs } })
  expect(w.find('[data-testid="remove-reach"]').text()).toContain('remove.move.count')
  await w.find('[data-testid="remove-only"]').trigger('click')
  expect(w.emitted('close')).toHaveLength(1)
  sendRole.mockReturnValue(false)
  await w.find('[data-testid="remove-only"]').trigger('click')
  expect(push).toHaveBeenCalledWith('roles.failed', 'warn')
  await w.find('.btn-ghost').trigger('click')
  expect(w.emitted('close')).toHaveLength(3)

  const gate = deferredPromise<boolean>()
  move.mockImplementation(async (ring: (c: { pq: boolean }) => unknown, key: string, send: () => void) => {
    ring({ pq: true })
    ring({ pq: false })
    send()
    expect(key).toBe('k1')
    return gate.promise
  })
  await w.find('[data-testid="remove-move"]').trigger('click')
  await w.find('[data-testid="remove-move"]').trigger('click')
  expect(move).toHaveBeenCalledTimes(1)
  expect(boardSend).toHaveBeenCalledWith('participant.remove', 'k1')
  const dlg = w.findComponent(BaseDialog)
  dlg.vm.$emit('update:open', false)
  expect(w.emitted('close')).toHaveLength(3)
  gate.resolve(true)
  await flushPromises()
  expect(w.emitted('close')).toHaveLength(4)
  dlg.vm.$emit('update:open', true)
  dlg.vm.$emit('update:open', false)
  expect(w.emitted('close')).toHaveLength(5)
  move.mockImplementation(async () => false)
  await w.find('[data-testid="remove-move"]').trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledWith('remove.failed', 'warn')
  await w.setProps({ peer: { key: '', name: null } })
  expect(w.find('[data-testid="remove-reach"]').text()).toContain('remove.move.none')
  await w.find('[data-testid="remove-only"]').trigger('click')
  await w.setProps({ peer: null })
  expect(w.find('.dlg').exists()).toBe(false)
  await w.find('[data-testid="remove-only"]').exists()
})

it('RemoveDialog in a poker room hides the move', async () => {
  G({
    useBoardStore: () => ({ beginMove: vi.fn(() => 0) }),
    useRoomBoard: () => ({ sendRole: vi.fn() }),
    useFreshLinkMove: () => ({ move: vi.fn() }),
    roomTools: ref({}),
  })
  const w = mount(RemoveDialog, { props: { peer }, global: { stubs } })
  expect(w.find('[data-testid="remove-move"]').exists()).toBe(false)
  expect(w.find('[data-testid="remove-reach"]').exists()).toBe(false)
})

it('RenameDialog fills the name, saves trimmed and relays open changes', async () => {
  const w = mount(RenameDialog, { props: { open: false, name: 'Pat' }, global: { stubs } })
  await w.setProps({ open: true })
  const input = w.find('[data-testid="rename-input"]')
  expect((input.element as HTMLInputElement).value).toBe('Pat')
  await input.setValue('  Sam ')
  await w.find('form').trigger('submit')
  expect(w.emitted('save')![0]).toEqual(['Sam'])
  await w.find('.btn-ghost').trigger('click')
  w.findComponent(BaseDialog).vm.$emit('update:open', false)
  expect(w.emitted('update:open')!.length).toBe(3)
  await w.setProps({ open: false, name: null })
  await w.setProps({ open: true })
  expect((w.find('[data-testid="rename-input"]').element as HTMLInputElement).value).toBe('')
})

it('RevealCountdown keeps drafts private when asked', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
  const snap = reactive({ reveal: { endsAt: 1_003_000 } })
  const drafts = { count: 2 }
  G({
    useBoardStore: () => ({ snapshot: snap, skew: 0 }),
    useDraftsStore: () => drafts,
    usePublish: () => ({ publish }),
    onBeforeUnmount: vi.fn(),
  })
  const Check = {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<button class="chk" @click="$emit(\'update:modelValue\', !modelValue)" />',
  }
  const w = mount(RevealCountdown, { global: { stubs: { CheckPill: Check } }, attachTo: document.body })
  await nextTick()
  const body = new DOMWrapper(document.body)
  await body.find('.chk').trigger('click')
  await vi.advanceTimersByTimeAsync(3500)
  expect(publish).not.toHaveBeenCalled()
  w.unmount()
})

it('SyncNudge treats an unreadable session as not the creator', async () => {
  ;(globalThis as { __client?: boolean }).__client = true
  vi.useFakeTimers()
  const blocked = () => {
    throw new Error('blocked')
  }
  vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked })
  G({
    useBoardStore: () => ({ roomId: 'r1', snapshot: { agenda: null } }),
    useVaultStore: () => ({ connected: false }),
    useUiStore: () => ({ dialog: null, presenter: false, open: vi.fn() }),
    useLibraryStore: () => ({ entries: [] }),
    onBeforeUnmount: vi.fn(),
  })
  const w = mount(SyncNudge, { global: { stubs } })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(w.find('[data-testid="sync-nudge"]').exists()).toBe(false)
  vi.unstubAllGlobals()
  delete (globalThis as { __client?: boolean }).__client
})

const reviewAgenda = (plannedMs = 600_000, kind = 'review') => ({
  current: 0,
  phases: [{ id: 'p1', kind, plannedMs, actualMs: null }],
  startedAt: Date.now(),
  pausedAt: null,
  rules: true,
})
const mountReview = (snapshot: unknown, opts: { dialog?: unknown; reviewDone?: boolean } = {}) => {
  const rb = reactive<Record<string, unknown>>({
    snapshot,
    roomId: 'r1',
    ready: true,
    skew: 0,
    access: { canSteer: true },
    commands: { nextPhase: vi.fn() },
  })
  const rui = reactive({ dialog: opts.dialog ?? null, reviewDone: opts.reviewDone ?? false })
  G({
    useBoardStore: () => rb,
    useUiStore: () => rui,
    useToasts: () => ({ push, dismiss: vi.fn() }),
    onBeforeUnmount: vi.fn(),
  })
  return mount(ReviewNudge, { global: { stubs }, attachTo: document.body })
}

it('ReviewNudge all-done card, short phase and Escape from inside the card', async () => {
  vi.useFakeTimers()
  reviewState.mockReturnValue('allDone')
  const hidden = mountReview({ actions: [], agenda: reviewAgenda() })
  expect(hidden.find('[data-testid="review-nudge"]').exists()).toBe(false)
  hidden.unmount()
  const w = mountReview({ actions: [], agenda: reviewAgenda(30_000) }, { reviewDone: true })
  expect(w.find('[data-testid="review-nudge-title"]').text()).toBe('review.allDone.title')
  expect(w.find('[data-testid="review-nudge-saved"]').exists()).toBe(false)
  w.find('.nudge').element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await nextTick()
  expect(w.find('[data-testid="review-nudge"]').exists()).toBe(false)
  w.unmount()
  const w2 = mountReview({ actions: [], agenda: reviewAgenda() }, { reviewDone: true })
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await nextTick()
  expect(w2.find('[data-testid="review-nudge"]').exists()).toBe(false)
})

it('ReviewNudge survives a blocked session storage', async () => {
  vi.useFakeTimers()
  reviewState.mockReturnValue('none')
  const blocked = () => {
    throw new Error('blocked')
  }
  vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked })
  const none = mountReview(null)
  expect(none.find('[data-testid="review-nudge"]').exists()).toBe(false)
  none.unmount()
  const w = mountReview({ actions: [], agenda: reviewAgenda() })
  expect(w.find('[data-testid="review-nudge"]').exists()).toBe(true)
  await w.find('[data-testid="review-nudge-dismiss"]').trigger('click')
  expect(w.find('[data-testid="review-nudge"]').exists()).toBe(false)
  vi.unstubAllGlobals()
})

it('TeamShare without a matching team and without a passphrase', async () => {
  const team = reactive({
    teams: [{ id: 'a', name: 'A', emoji: 'x' }],
    current: { id: 'zz' } as { id: string } | undefined,
    update: vi.fn(),
  })
  G({
    useTeamStore: () => team,
    useToasts: () => ({ push }),
    useExportAction: () => ({ copy: vi.fn() }),
  })
  const Export = { props: ['build'], template: '<button class="ea" @click="build()" />' }
  const w = mount(TeamShare, { global: { stubs: { ...stubs, ExportAction: Export } } })
  await w.find('[data-testid="team-link-make"]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid="team-link"]').exists()).toBe(false)
  await w.find('.ea').trigger('click')
  w.unmount()

  team.current = undefined
  const w2 = mount(TeamShare, { global: { stubs: { ...stubs, ExportAction: Export } } })
  await w2.find('[data-testid="team-link-make"]').trigger('click')
  w2.unmount()

  team.current = { id: 'a' }
  const w3 = mount(TeamShare, { global: { stubs: { ...stubs, ExportAction: Export } } })
  await w3.find('.ea').trigger('click')
  await w3.find('[data-testid="team-link-make"]').trigger('click')
  await flushPromises()
  expect(w3.find('[data-testid="team-link"]').exists()).toBe(true)
  const input = w3.find('[data-testid="team-file-input"]')
  Object.defineProperty(input.element, 'files', { value: [{ text: async () => 'x' }], configurable: true })
  unsealText.mockResolvedValueOnce(null)
  await input.trigger('change')
  await flushPromises()
  expect(unsealText).toHaveBeenCalledWith('x', '')
  expect(push).toHaveBeenCalledWith('myData.protected.wrong', 'warn')
})

it('TemplateDialog applies, migrates and handles odd selections', async () => {
  const id = TEMPLATES[0]!.id
  const tb = reactive<Record<string, unknown>>({
    columns: [{ title: 'Old' }],
    settings: null,
    snapshot: { notes: [] },
    noteCount: 0,
    commands: { applyTemplate: vi.fn() },
  })
  const tui = reactive({ dialog: 'none' as string | null, close: vi.fn() })
  const pick = { v: id as string | null }
  const Picker = {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<button class="pick" @click="$emit(\'update:modelValue\', modelValue ? null : pick.v)" />',
    setup: () => ({ pick }),
  }
  G({
    useT: () => ({ t: (k: string) => k, locale: ref('en') }),
    useUiStore: () => tui,
    useBoardStore: () => tb,
    useThemeStore: () => ({ themeId: 'studio' }),
  })
  votesSetAside.mockReturnValue(0)
  const w = mount(TemplateDialog, { global: { stubs: { ...stubs, TemplatePicker: Picker } } })
  tui.dialog = 'template'
  await nextTick()
  await w.find('.pick').trigger('click')
  await w.find('[data-testid="template-apply"]').trigger('click')
  expect(tb.commands.applyTemplate).toHaveBeenCalledWith(id, 'en', 'wipe')
  expect(tui.close).toHaveBeenCalled()

  tb.noteCount = 3
  votesSetAside.mockReturnValue(2)
  await w.find('[data-testid="template-apply"]').trigger('click')
  expect(w.find('[data-testid="template-votes-set-aside"]').exists()).toBe(true)
  expect(w.findAll('[data-testid="template-mapping"] li').length).toBeGreaterThan(0)
  await w.find('[data-testid="template-migrate"]').trigger('click')
  expect(tb.commands.applyTemplate).toHaveBeenLastCalledWith(id, 'en', 'migrate')
  await w.find('[data-testid="template-apply"]').trigger('click')
  await w.find('[data-testid="confirm"]').trigger('click')
  await w.find('[data-testid="template-apply"]').trigger('click')
  await w.find('.cd, .dlg .dlg .btn-ghost').trigger('click')

  votesSetAside.mockReturnValue(null)
  tb.snapshot = { notes: [1] }
  await nextTick()
  await w.find('[data-testid="template-apply"]').trigger('click')
  w.findAllComponents(BaseDialog)[1]!.vm.$emit('update:open', false)
  await nextTick()
  await w.find('[data-testid="template-apply"]').trigger('click')
  tb.snapshot = null
  await nextTick()
  await w.find('.pick').trigger('click')
  await w.find('.dlg .dlg [data-testid="confirm"]').trigger('click')
  pick.v = 'nope'
  await w.find('.pick').trigger('click')
  tb.settings = { templateId: id }
  const dlg = w.findAllComponents(BaseDialog)[0]!
  dlg.vm.$emit('update:open', true)
  dlg.vm.$emit('update:open', false)
  tui.dialog = 'other'
  dlg.vm.$emit('update:open', false)
  expect(tui.close).toHaveBeenCalled()
  tui.dialog = 'none'
  tui.dialog = 'template'
  await nextTick()
})

it('TalkQueue covers an absent snapshot, an empty queue and unnamed hands', async () => {
  const tq = reactive<Record<string, unknown>>({
    settings: undefined,
    snapshot: null,
    myKey: 'me',
    access: { canSteer: false },
    commands: { raiseHand: vi.fn(), lowerHand: vi.fn(), passMic: vi.fn() },
  })
  G({ useBoardStore: () => tq })
  const w = mount(TalkQueue, { global: { stubs } })
  expect(w.find('[data-testid="talk-queue"]').exists()).toBe(false)
  tq.settings = { talkMode: 'banner' }
  await nextTick()
  expect(w.find('[data-testid="talk-queue"]').exists()).toBe(false)
  tq.snapshot = { talk: { queue: [], active: null } }
  await nextTick()
  expect(w.find('[data-testid="talk-hands"]').exists()).toBe(false)
  await w.find('[data-testid="talk-raise"]').trigger('click')
  expect(tq.commands.raiseHand).toHaveBeenCalled()
  tq.snapshot = { talk: { queue: [{ speaker: 'me' }, { speaker: 'x', label: 'Xa' }], active: { speaker: 'z' } } }
  tq.access = { canSteer: true }
  await nextTick()
  await w.find('[data-testid="talk-raise"]').trigger('click')
  expect(tq.commands.lowerHand).toHaveBeenCalled()
  await w.find('[data-testid="talk-pass"]').trigger('click')
  tq.snapshot = { talk: { queue: [], active: { speaker: 'me' } } }
  await nextTick()
  expect(w.find('[data-testid="talk-queue"]').exists()).toBe(false)
  tq.snapshot = { talk: {} }
  await nextTick()
  tq.snapshot = { talk: { queue: [{ speaker: 'x' }], active: { speaker: 'me' } } }
  await nextTick()
  expect(w.find('[data-testid="talk-raise"]').exists()).toBe(false)
})

it('UnpublishConfirm reads the note, its votes and relays answers', async () => {
  const asking = ref<string | null>(null)
  const run = vi.fn()
  const notes: Record<string, unknown> = {
    n1: { mine: true, pinned: false },
    n2: { mine: false, pinned: true },
  }
  G({
    useBoardStore: () => ({ noteById: (id: string) => notes[id] }),
    useNoteRights: () => ({ votes: (n: { pinned: boolean }) => ({ removed: n.pinned ? 2 : 0 }) }),
    useUnpublish: () => ({ asking, run }),
  })
  const w = mount(UnpublishConfirm, { global: { stubs } })
  w.findComponent(ConfirmDialog).vm.$emit('confirm')
  expect(run).not.toHaveBeenCalled()
  asking.value = 'n1'
  await nextTick()
  expect(w.find('.cd').exists()).toBe(true)
  asking.value = 'n2'
  await nextTick()
  w.findComponent(ConfirmDialog).vm.$emit('update:open', true)
  w.findComponent(ConfirmDialog).vm.$emit('confirm')
  expect(run).toHaveBeenCalledWith('n2')
  w.findComponent(ConfirmDialog).vm.$emit('update:open', false)
  expect(asking.value).toBeNull()
})

it('UpgradeDialog moves once, reports failure and refuses closing while busy', async () => {
  const gate = deferredPromise<boolean>()
  const move = vi.fn(async (ring: (c: unknown) => unknown) => {
    ring({})
    return gate.promise
  })
  G({
    useBoardStore: () => ({ beginUpgrade: vi.fn(async () => 0) }),
    useToasts: () => ({ push }),
    useFreshLinkMove: () => ({ move }),
  })
  const w = mount(UpgradeDialog, { props: { open: true }, global: { stubs } })
  await flushPromises()
  expect(w.find('[data-testid="upgrade-reach"]').text()).toContain('upgrade.reach.none')
  const btn = w.find('[data-testid="upgrade-confirm"]')
  await btn.trigger('click')
  w.findComponent(BaseDialog).vm.$emit('update:open', false)
  w.findComponent(BaseDialog).vm.$emit('update:open', true)
  const comp = w.vm as unknown as { $: { setupState: { upgrade: () => Promise<void> } } }
  await comp.$.setupState.upgrade()
  expect(move).toHaveBeenCalledTimes(1)
  gate.resolve(false)
  await flushPromises()
  expect(push).toHaveBeenCalledWith('upgrade.failed', 'warn')
  w.findComponent(BaseDialog).vm.$emit('update:open', false)
  expect(w.emitted('update:open')).toBeTruthy()
})

it('TeamJoin ignores a re-open request of its dialog', async () => {
  vi.stubGlobal('history', { replaceState: vi.fn() })
  teamFromHash.mockResolvedValue({ id: 't', name: 'T' })
  G({ useTeamStore: () => ({ update: vi.fn() }), useToasts: () => ({ push }), onMounted })
  const w = mount(TeamJoin, { global: { stubs } })
  await flushPromises()
  w.findComponent(ConfirmDialog).vm.$emit('update:open', true)
  expect(w.find('.cd').exists()).toBe(true)
  w.findComponent(ConfirmDialog).vm.$emit('update:open', false)
})

it('WaitingForBoard closes its start confirmation', async () => {
  G({
    useBoardStore: () => ({ localCopy: 1, importBoardFile: vi.fn(), startBoard: vi.fn() }),
    useUiStore: () => ({ open: vi.fn() }),
    useToasts: () => ({ push }),
    onBeforeUnmount: vi.fn(),
  })
  const w = mount(WaitingForBoard, { props: { canStart: true }, global: { stubs } })
  await w.find('[data-testid="waiting-start"]').trigger('click')
  w.findComponent(ConfirmDialog).vm.$emit('update:open', false)
  await nextTick()
  expect(w.find('.cd').exists()).toBe(false)
})

it('WrapUpPopup lists done and pending steps and closes', async () => {
  const wb = reactive<Record<string, unknown>>({ snapshot: null })
  const wui = { openExport: vi.fn() }
  G({
    useBoardStore: () => wb,
    useUiStore: () => wui,
    usePopupSlot: () => ({ take: vi.fn(), release: vi.fn() }),
    onBeforeUnmount: vi.fn(),
  })
  wrapUpChecklist.mockReturnValue([
    { id: 'a', done: true },
    { id: 'b', done: false },
  ])
  const w = mount(WrapUpPopup, { global: { stubs } })
  await flushPromises()
  expect(w.findAll('li')).toHaveLength(0)
  wb.snapshot = {}
  await nextTick()
  expect(w.find('[data-done="true"] .sr-only').exists()).toBe(true)
  expect(w.find('[data-done="false"] .sr-only').exists()).toBe(false)
  await w.find('[data-testid="wrap-up"]').trigger('keydown.esc')
  await w.find('[data-testid="wrap-up-report"]').trigger('click')
  expect(w.emitted('close')).toHaveLength(2)
})

it('RecentBoards puts unfiled boards in the rest lane', async () => {
  withLocale()
  G({
    useRecentsStore: () => ({
      items: [
        { id: 'r1', title: 'One', at: Date.now(), hash: '#1', themeId: 'studio' },
        { id: 'r2', title: 'Two', at: Date.now(), hash: '#2', themeId: 'studio' },
      ],
      remove: vi.fn(),
    }),
    useTeamStore: () => ({
      view: '',
      teams: [
        { id: 'a', name: 'A', emoji: 'x' },
        { id: 'b', name: 'B', emoji: 'y' },
      ],
      ws: { boards: { r1: { teamId: 'a' } } },
    }),
  })
  const w = mount(RecentBoards, { global: { stubs: { Icon, NuxtLink } } })
  expect(w.find('[data-testid="lane-__other"]').exists()).toBe(true)
})

it('SettingsSearch tolerates a group without a heading', async () => {
  const host = document.createElement('div')
  host.className = 'dlg-body'
  host.innerHTML = '<section class="grp"><p>Alpha row</p></section>'
  document.body.append(host)
  const w = mount(SettingsSearch, { attachTo: host, global: { stubs } })
  await w.find('input').setValue('alpha')
  expect(w.find('[data-testid="settings-search-count"]').text()).toContain('search.count')
})

it('ShortcutsDialog on a Mac and with a dialog that is not its own', async () => {
  ;(globalThis as { __client?: boolean }).__client = true
  Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true })
  const sui = reactive({ dialog: 'help' as string | null, close: vi.fn() })
  G({
    useUiStore: () => sui,
    useRoomBoard: () => ({ access: { canSteer: true } }),
    useSettingsStore: () => ({ s: { shortcuts: true } }),
  })
  const w = mount(ShortcutsDialog, { global: { stubs } })
  expect(w.text()).toContain('Cmd+Enter')
  w.findComponent(BaseDialog).vm.$emit('update:open', true)
  sui.dialog = 'other'
  w.findComponent(BaseDialog).vm.$emit('update:open', false)
  expect(sui.close).not.toHaveBeenCalled()
  delete (globalThis as { __client?: boolean }).__client
})

it('SyncShield ignores a second press while syncing and names an unknown sync time', async () => {
  withLocale()
  const gate = deferredPromise<undefined>()
  const sv = reactive<Record<string, unknown>>({
    status: 'synced',
    connected: true,
    lastSyncAt: null,
    syncNow: vi.fn(() => gate.promise),
  })
  G({
    useVaultStore: () => sv,
    useUiStore: () => ({ open: vi.fn() }),
    useRoute: () => ({ path: '/' }),
    onBeforeUnmount: vi.fn(),
  })
  const w = mount(SyncShield, { global: { stubs: { ...stubs, IconSyncShield: true } } })
  await w.find('[data-testid="sync-shield"]').trigger('click')
  await w.find('[data-testid="sync-shield"]').trigger('click')
  expect(sv.syncNow).toHaveBeenCalledTimes(1)
  gate.resolve(undefined)
  await flushPromises()
  expect(push).toHaveBeenCalled()
})

it('TalkBanner stays quiet outside popup mode', async () => {
  vi.useFakeTimers()
  const tb = reactive<Record<string, unknown>>({
    settings: { talkMode: 'ring' },
    snapshot: { talk: { active: { speaker: 's', label: null, startedAt: 1, budgetMs: 60_000 } } },
    skew: 0,
    myKey: 'me',
    peers: [],
    access: { canSteer: true },
    commands: { endTurn: vi.fn(), giveBackFloor: vi.fn() },
  })
  G({
    useRoomBoard: () => tb,
    useToasts: () => ({ push }),
    onBeforeUnmount: vi.fn(),
  })
  const w = mount(TalkBanner, { global: { stubs } })
  tb.snapshot = { talk: { active: { speaker: 's', label: null, startedAt: 2, budgetMs: 60_000 } } }
  await nextTick()
  expect(push).not.toHaveBeenCalled()
  expect(w.find('[data-testid="talk-banner"]').exists()).toBe(true)
})

it('QrCode reuses the encoded link it already drew', async () => {
  G({ ref, watch })
  const w = mount(QrCode, { props: { value: 'https://a', label: 'qr' } })
  await vi.waitFor(() => expect(w.find('svg').exists()).toBe(true))
  await w.setProps({ value: 'https://b' })
  await vi.waitFor(() => expect(w.find('svg').exists()).toBe(true))
  await w.setProps({ value: 'https://a' })
  await flushPromises()
  await w.setProps({ value: '' })
  await flushPromises()
  expect(w.find('svg').exists()).toBe(false)
})

it('WritingHiddenBanner names no phase when none is known', async () => {
  vi.useFakeTimers()
  G({
    useWritingHidden: () => ({ hidden: ref(true), kind: ref(null), show: vi.fn() }),
    useLiveAnnouncer: () => ({ polite: vi.fn() }),
    nextTick,
  })
  const w = mount(WritingHiddenBanner, { global: { stubs } })
  expect(w.find('.txt').text()).toContain('"phase":""')
})
