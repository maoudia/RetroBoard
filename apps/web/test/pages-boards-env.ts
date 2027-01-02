import * as vue from 'vue'
import { defineComponent, h, reactive, ref } from 'vue'
import { vi } from 'vitest'
import { formatInvite } from '@retroboard/domain'
import { newKeyRing } from '../app/utils/invite'
import type { Loose } from './nuxt-env'

const PROPS = [
  'open',
  'wrong',
  'title',
  'message',
  'lead',
  'testid',
  'canStart',
  'passcode',
  'mode',
  'column',
  'index',
  'total',
  'ended',
  'to',
]
const EMITS: Record<string, string[]> = {
  WaitingForBoard: ['retry'],
  ShareDialog: ['convert'],
  ConfirmDialog: ['confirm', 'update:open'],
  BoardSetupDialog: ['submit'],
  PasscodeDialog: ['submit'],
  CompanionBubble: ['close', 'share'],
  LazyPhaseEndPopup: ['close'],
  LazyWrapUpPopup: ['close'],
}
const NAMES =
  `AmbientLayer LibraryPage ServicePage NuxtLink Icon AppToolbar LazySyncNudge LazyPokerEstimatesBack PhaseStepper
ReviewNudge WritingHiddenBanner CursorLayer PresenterJoin PresenterFocus PresenterWalk NoteZoom TalkBanner TalkQueue VoteBar
TurnBar RevealCountdown BoardFilter HiddenColumns WaitingForBoard EstimationTabs LazyEstimationPhase BoardColumn ChatPanel
ActionsDrawer ShareDialog RankingDialog LazyAgentsDialog LazyEstimationTicketImport LazyEstimationStarter ConfirmDialog
ExportDialog ActionsReviewDialog OptionsDialog NameDialog LiveRegions NameNudge LazyAttentionDigest NameConflict
LazyPhaseEndPopup CompanionBubble LazyWrapUpPopup TemplateDialog UnpublishConfirm ColumnEditorDialog LazyPaletteDialog
DestroyDialog ShortcutsDialog BoardSetupDialog PasscodeDialog`.split(/\s+/)

export const stubs = Object.fromEntries(
  NAMES.map((name) => [
    name,
    defineComponent({
      name,
      props: PROPS,
      emits: EMITS[name] ?? [],
      setup:
        (_p, { slots }) =>
        () =>
          h('div', { 'data-stub': name }, [slots.default?.(), slots.actions?.()]),
    }),
  ]),
)

export const ring = (extra: Record<string, unknown> = {}) => ({ ...newKeyRing(), ...extra })
export const hashOf = (r: ReturnType<typeof ring>, role: 'participant' | 'facilitator' = 'facilitator') =>
  `#${formatInvite(r as Parameters<typeof formatInvite>[0], role)}`

export function makeEnv() {
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('__client', true)
  const fn = vi.fn
  const board: Loose = reactive({
    ready: true,
    status: 'connected',
    settings: { title: 'Retro', initialized: true, themeId: 'classic', openFacilitation: true },
    snapshot: null,
    lastNotice: null,
    pokerRoom: false,
    access: { removed: false, isLead: false, role: 'participant', canSteer: true },
    moved: null,
    accessDenied: false,
    columns: [],
    hiddenColumns: [],
    myKey: null,
    peers: [],
    roomFull: false,
    replicaFailing: false,
    newerVersion: false,
    votingEnabled: false,
    locked: false,
    lastError: null,
    updateIdentity: fn(),
    disconnect: fn(),
    connect: fn(),
    flush: fn(async () => {}),
    sendRole: fn(),
    commands: Object.fromEntries(
      [
        'initBoard',
        'updateSettings',
        'importActions',
        'setAgenda',
        'startAgenda',
        'setPresenting',
        'advanceAgenda',
        'nextPhase',
        'goToClosing',
      ].map((k) => [k, fn()]),
    ),
  })
  const ui: Loose = reactive({
    moving: false,
    pairCode: '',
    quietScrollUntil: 0,
    chromeHidden: false,
    composeColumn: null,
    presenter: false,
    openGroupIds: {},
    dialog: null,
    takeoverAsked: false,
    reviewDone: false,
    focusColumn: null,
    focusStyle: 'accordion',
    filterOpen: false,
    paletteTarget: null,
    open: fn(),
    openCompose: fn(),
    closeCompose: fn(),
    close: fn(),
    editColumn: fn(),
    reconcileGroups: fn(),
  })
  const estimation: Loose = reactive({
    roundOpen: false,
    running: false,
    tab: 'board',
    leaving: false,
    bind: fn(async () => {}),
  })
  const identity: Loose = reactive({
    identity: { hue: 1, persona: 'a' },
    named: true,
    load: fn(),
  })
  const drafts: Loose = reactive({
    count: 0,
    clear: fn(),
    load: fn(),
    copyTo: fn(),
    prune: fn(),
  })
  const library: Loose = { refresh: fn(async () => {}), get: fn(() => undefined) }
  const recents: Loose = { remove: fn(async () => {}), touch: fn(async () => {}) }
  const theme: Loose = reactive({ themeId: 'classic', use: fn(async () => {}) })
  const layout: Loose = reactive({
    cls: 'desktop',
    writingHidden: false,
    current: { writeOff: {} },
    setWritingHidden: fn(),
  })
  const settings: Loose = { s: { presenterHideMenus: false } }
  const vault: Loose = { get: fn(async () => null), set: fn(async () => {}), delete: fn(async () => {}) }
  const ports: Loose = { vault, encryptedChannelFactory: fn(() => 'channel') }
  const route: Loose = reactive({ hash: '', path: '/boards' })
  const push = fn()
  const phaseEnd: Loose = { ended: ref(null), wrapUp: ref(null), dismiss: fn(), dismissWrapUp: fn() }
  const companion: Loose = { message: ref(null), dismiss: fn(), share: fn() }
  const digest: Loose = { lines: ref([]) }
  const runUndo = fn()
  const publish = fn()
  const navigateTo = fn(async () => {})
  const head = fn()
  const cursors = fn(() => false)
  const g: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: unknown) => (p ? `${k}${JSON.stringify(p)}` : k), locale: ref('fr') }),
    useRoute: () => route,
    useNuxtApp: () => ({ $ports: ports }),
    useBoardStore: () => board,
    useEstimationStore: () => estimation,
    useIdentityStore: () => identity,
    useDraftsStore: () => drafts,
    useLibraryStore: () => library,
    usePhoneHeight: fn(),
    useRecentsStore: () => recents,
    useThemeStore: () => theme,
    useUiStore: () => ui,
    useLayoutStore: () => layout,
    useSettingsStore: () => settings,
    useToasts: () => ({ push }),
    useLiveShare: fn(),
    useDurabilityProposal: fn(),
    useBoardAgentTools: fn(),
    useBoardAnnouncements: fn(),
    useAttention: fn(),
    useRecoveredDrafts: fn(),
    useDoneCelebration: fn(),
    useShortcuts: fn(),
    usePhaseEnd: () => phaseEnd,
    useCompanion: () => companion,
    useAttentionDigest: () => digest,
    useUndo: () => runUndo,
    usePublish: () => ({ publish }),
    keyboardOwner: (t: EventTarget | null) => ({ typing: t instanceof HTMLInputElement }),
    cursorsEnabled: cursors,
    navigateTo,
    useHead: (h: { title?: { value: string } }) => head(h.title),
  }
  for (const [k, v] of Object.entries(g)) vi.stubGlobal(k, v)
  const phone = { matches: false }
  window.matchMedia = (() => phone) as unknown as typeof window.matchMedia
  return {
    board,
    ui,
    estimation,
    identity,
    drafts,
    library,
    recents,
    theme,
    layout,
    settings,
    vault,
    ports,
    route,
    push,
    phaseEnd,
    companion,
    digest,
    runUndo,
    publish,
    navigateTo,
    head,
    cursors,
    phone,
  }
}
export type Env = ReturnType<typeof makeEnv>

/** Mount options: the stubbed children, and `cursorsEnabled`, which the template reads from the instance. */
export const mountOptions = (env: Env) => ({
  global: { stubs, config: { globalProperties: { cursorsEnabled: env.cursors } } },
})
