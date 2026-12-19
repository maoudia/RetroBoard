import type { AttentionCategory, AttentionPrivacy } from '@retroboard/application'
import { type LocalePref, currentLocale, detectLocale } from '~/i18n'
import { migrate } from '~/utils/settings-migration'
import { safeStorage } from '~/utils/storage'
import type { ThemeVariantPref } from '~/utils/settings-migration'
import { DEFAULT_ZOOM, type Density } from '~/utils/layout'
import { DEFAULT_PLACE, type DockMode, type Place, validMode, validPlace } from '~/utils/chat-dock'

export interface LocalSettings {
  /** Background atmosphere (snow, bats...) when the theme has one. */
  ambient: boolean
  /** Presentation mode shows the ideas of each group by default (change feedback-wave-7). */
  presentGroups: boolean
  /** Sizes and collapse chosen in one column apply to every column (on by default, change column-defaults-and-collapse). */
  linkColumns: boolean
  /** Show the collapse and expand button in column headers (off by default, change column-defaults-and-collapse). */
  collapseButtons: boolean
  motion: 'auto' | 'reduced'
  density: Density
  /** Play a short chime when the timer ends. */
  sound: boolean
  /**
   * Light or dark on my screen. The board theme itself is the team's choice (imposed);
   * 'theme' keeps the theme's own variant, 'system' follows the device.
   */
  variant: ThemeVariantPref
  /** Theme preselected when creating a board. */
  defaultTheme: string | null
  avatarHue: number
  /** UI language: 'auto' follows the browser. */
  locale: LocalePref
  /** Let AI agents built into the browser use this site's tools (WebMCP). Off by default. */
  browserAgents: boolean
  /** Days the encrypted copy of a board stays in this browser; 0 = delete it when I leave the board. */
  /** Days a board copy is kept on this device; -1 keeps it for ever. */
  retentionDays: -1 | 1 | 7 | 30
  /** A short themed animation when an idea reaches done (change done-celebration); on by default, shown in advanced mode only. */
  celebrations: boolean
  /** Others see my pointer (on touch screens: only while I drag). */
  shareCursor: boolean
  /** I see the others' pointers. */
  showCursors: boolean
  /** Direct links with the other participants (WebRTC). Off: relay only, my IP stays hidden from them. */
  p2p: boolean
  /** Single-key shortcuts on the board (keyboard users). */
  shortcuts: boolean
  /** Key caps next to toolbar actions (desktop with a mouse only). */
  keyHints: boolean
  /** Where toasts and the time-up popup sit horizontally (personal). */
  notifyPos: 'center' | 'left' | 'right'
  /** What the phase stepper shows: time elapsed in the phase or time left (personal). */
  /** Simple shows the essentials with the best defaults, advanced shows every option (change simple-advanced-mode). */
  uiMode: 'simple' | 'advanced'
  /** Presentation mode hides the menu bar (a chevron brings it back); on by default (change ux-irritants-wave-2). */
  presenterHideMenus: boolean
  stepperTime: 'elapsed' | 'remaining'
  /** What the global ring shows: time left or time elapsed of the whole retro (personal). */
  ringTime: 'elapsed' | 'remaining'
  /** Toast one minute before a phase or the countdown ends. */
  phaseWarning: boolean
  /** System notification when time is up and the tab is hidden (asked on opt-in only). */
  systemNotify: boolean
  /** The in-page offer to turn system notifications on: shown once on the first hidden-tab event, then remembered (change attention-and-notifications). */
  notifyOffer: 'new' | 'shown' | 'refused'
  /** The person's own switches over the category defaults of the notification centre (change attention-and-notifications). */
  attnCats: Partial<Record<AttentionCategory, boolean>>
  /** Do not disturb: 0 off, -1 until turned off, else the time it ends. */
  attnDndUntil: number
  /** How much of the board a system notification may say: private (default), names, full. */
  attnPrivacy: AttentionPrivacy
  /** Alternate the tab title with and without the attention count while hidden (off by default, never under reduced motion; change attention-and-notifications). */
  attentionBlink: boolean
  /** Side of the floating chat drawer (personal). */
  chatSide: 'left' | 'right'
  /** The floating chat button snaps to the screen edges (default) or rests where it is dropped (change chat-floating-dock, local only). */
  chatDock: DockMode
  /** Where the chat button rests: an edge and a fraction along it, or two fractions of the window; never pixels, never sent anywhere. */
  chatPlace: Place
  /** Chat header line: connected and focused on the conversation (on by default). */
  chatStatus: boolean
  /** Sort of the voted ideas list in the actions panel. */
  votedSort: 'votes' | 'column' | 'newest' | 'author'
  /** A board opened by link joins the library on its own (change user-drive-storage); off: only "Save to my library". */
  saveJoinedBoards: boolean
  /** New boards start with the publish announcement on (change publish-announcements); off by default. */
  announcePublish: boolean
  /** The persona avatar picked in the profile (change profile-avatars-and-team-space); '' follows the colour and the name. */
  persona: string
  /** SHA-256 of the Gravatar email, '' when Gravatar is off: contacted only while this is set, and kept on this device. */
  gravatar: string
  /** Slack incoming webhook (change export-hub): a secret of this device, never synced, never in a settings file. */
  slackWebhook: string
  /** Local AI provider the person turned on, '' = none (change local-ai-companion). Device only: it depends on what runs on this machine. */
  aiProvider: '' | 'chrome' | 'local' | 'webllm'
  /** Base URL of the localhost OpenAI-compatible server (Ollama, LM Studio). */
  aiUrl: string
  /** The playful companion: '' = off (default), 'auto' = persona of the board theme, or a persona (changes local-ai-companion, funny-local-companion). */
  companion: '' | 'auto' | 'coach' | 'pirate' | 'zen'
  /** Estimation cards as labels without pictures, on this screen only (changes poker-deck-studio 1.4, poker-in-retroboard D15). */
  plainCards: boolean
}

export type { ThemeVariantPref } from '~/utils/settings-migration'
const KEY = 'retroboard:settings'

export const AVATAR_HUES = [8, 32, 52, 140, 175, 210, 260, 320] as const
export const DEFAULTS: LocalSettings = {
  ambient: true,
  presentGroups: true,
  linkColumns: true,
  collapseButtons: false,
  motion: 'auto',
  density: 'comfortable',
  sound: false,
  celebrations: true,
  variant: 'theme',
  defaultTheme: null,
  avatarHue: 210,
  locale: 'auto',
  browserAgents: false,
  retentionDays: -1,
  shareCursor: true,
  showCursors: true,
  p2p: true,
  shortcuts: true,
  keyHints: true,
  phaseWarning: true,
  notifyPos: 'center',
  uiMode: 'simple',
  presenterHideMenus: true,
  stepperTime: 'elapsed',
  ringTime: 'remaining',
  systemNotify: false,
  notifyOffer: 'new',
  attnCats: {},
  attnDndUntil: 0,
  attnPrivacy: 'private',
  attentionBlink: false,
  chatSide: 'right',
  chatDock: 'snap',
  chatPlace: DEFAULT_PLACE,
  chatStatus: true,
  votedSort: 'votes',
  saveJoinedBoards: false,
  announcePublish: false,
  persona: '',
  gravatar: '',
  slackWebhook: '',
  aiProvider: '',
  aiUrl: '',
  companion: '',
  plainCards: false,
}

/** Personal, local-only preferences. Nothing here is sent to the server. */
export const useSettingsStore = defineStore('settings', () => {
  const s = reactive<LocalSettings>({ ...DEFAULTS, ...migrate(safeStorage.get<Record<string, unknown>>(KEY, {})) })
  // A stored value that is not a valid place (an old or edited file) falls back to the defaults.
  s.chatDock = validMode(s.chatDock)
  s.chatPlace = validPlace(s.chatPlace)

  function apply() {
    const root = document.documentElement
    root.dataset.motion = s.motion
    const layout = useLayoutStore()
    root.dataset.density = layout.density ?? s.density
    root.dataset.zoom = String(layout.zoom ?? DEFAULT_ZOOM)
    root.dataset.notify = s.notifyPos
    applyLocale()
  }
  /** The UI language: the setting, else the browser's. On its own because a prerendered page applies it after hydration (plugins/theme.client.ts). */
  function applyLocale() {
    currentLocale.value = detectLocale(s.locale, navigator.languages ?? [])
  }
  function patch(next: Partial<LocalSettings>) {
    Object.assign(s, next)
    s.chatDock = validMode(s.chatDock) // an imported file may hold anything
    s.chatPlace = validPlace(s.chatPlace)
    safeStorage.set(KEY, { ...s })
    apply()
  }
  /** Back to the default place of the chat button: the right edge, in the lower third, snapping. */
  function resetChatPlace() {
    patch({ chatDock: 'snap', chatPlace: { ...DEFAULT_PLACE } })
  }
  return { s, apply, applyLocale, patch, resetChatPlace }
})
