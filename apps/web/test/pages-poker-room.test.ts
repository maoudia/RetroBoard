// @vitest-environment happy-dom
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PokerView, RoundView, SeatView, StoryView } from '../app/poker/client'
import type { Loose } from './nuxt-env'

import Room from '../app/pages/poker/room.vue'
import PokerBar from '../app/components/poker/PokerBar.vue'
import PokerDeckSwitch from '../app/components/poker/PokerDeckSwitch.vue'
import PokerHand from '../app/components/poker/PokerHand.vue'
import PokerFromRetro from '../app/components/poker/PokerFromRetro.vue'
import PokerToRetro from '../app/components/poker/PokerToRetro.vue'
import PokerImport from '../app/components/poker/PokerImport.vue'
import PokerStories from '../app/components/poker/PokerStories.vue'
import PokerSummary from '../app/components/poker/PokerSummary.vue'
import PokerRoles from '../app/components/poker/PokerRoles.vue'
import PokerResults from '../app/components/poker/PokerResults.vue'
import PokerTable from '../app/components/poker/PokerTable.vue'
import PokerThrows from '../app/components/poker/PokerThrows.vue'
import { chime } from '../app/utils/sound'
import { raiseAttention } from '../app/utils/attention-bus'
import { createSealedStorage } from '../app/adapters/sealed-storage'
import { pokerLibraryEntry } from '../app/poker/library'

const S = vi.hoisted(() => ({
  invite: null as Loose,
  init: undefined as Loose,
  preset: null as Loose,
  validDeck: true,
  clients: [] as Loose[],
  entry: null as Loose,
  shown: undefined as string | undefined,
  planned: 'planned',
  stub: null as unknown as (name: string) => Loose,
}))

const stubOf = vi.hoisted(async () => {
  const { h, defineComponent } = await import('vue')
  return (name: string) =>
    defineComponent({
      name,
      inheritAttrs: false,
      render() {
        return h('div', { 'data-stub': name }, [this.$slots.default?.(), this.$slots.center?.()])
      },
    })
})

vi.mock('@retroboard/domain', async (orig) => ({
  ...(await orig<typeof import('@retroboard/domain')>()),
  parseInvite: () => S.invite,
  participantRing: (r: unknown) => r,
  formatInvite: () => 'inv',
  isValidDeck: () => S.validDeck,
}))
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<typeof import('@retroboard/application')>()),
  presetOf: () => S.preset,
  presetOfId: () => ({ look: 'preset-look' }),
  buildPokerSession: (input: unknown, o: unknown) => ({ input, o }),
}))
vi.mock('../app/poker/client', () => {
  const calls = [
    'start',
    'close',
    'reveal',
    'nextRound',
    'nextStory',
    'vote',
    'throwEmoji',
    'decide',
    'explain',
    'setJira',
    'importIssues',
    'importStories',
    'addStory',
    'selectStory',
    'editStory',
    'removeStory',
    'moveStory',
    'setDeck',
    'transfer',
    'rename',
    'setEveryone',
    'setTheme',
    'setVelocity',
    'setRhythm',
    'sendCommand',
    'sendRole',
    'sendRename',
  ]
  class PokerClient {
    opts: unknown
    constructor(o: unknown) {
      this.opts = o
      S.clients.push(this)
      for (const c of calls) (this as Loose)[c] = vi.fn(() => true)
      ;(this as Loose).newStoryId = vi.fn(() => 'sid')
      ;(this as Loose).sessionInput = vi.fn(() => 'session-input')
    }
  }
  return { PokerClient }
})
vi.mock('../app/poker/strings', async (orig) => ({
  ...(await orig<typeof import('../app/poker/strings')>()),
  pt: (k: string, p?: unknown) => (p ? `${k}${JSON.stringify(p)}` : k),
}))
vi.mock('../app/poker/library', () => ({ pokerLibraryEntry: vi.fn(() => S.entry) }))
vi.mock('../app/utils/role-link', () => ({
  keepRoleLink: vi.fn(async (hash: string) => ({ hash, shown: S.shown ?? hash })),
}))
vi.mock('../app/poker/init', () => ({ readPokerInit: vi.fn(() => S.init) }))
vi.mock('../app/poker/import', () => ({
  planStories: vi.fn((plan: unknown, id: () => string) => `${S.planned}:${String(plan)}:${id()}`),
}))
vi.mock('../app/adapters/device-key', () => ({ createLocalSealer: () => 'sealer' }))
vi.mock('../app/adapters/sealed-storage', () => ({ createSealedStorage: vi.fn(() => 'sealed') }))
vi.mock('../app/utils/sound', () => ({ chime: vi.fn() }))
vi.mock('../app/utils/attention-bus', () => ({ raiseAttention: vi.fn() }))

vi.mock('../app/components/poker/PokerBar.vue', async () => ({ default: (await stubOf)('PokerBar') }))
vi.mock('../app/components/poker/PokerDeckSwitch.vue', async () => ({ default: (await stubOf)('PokerDeckSwitch') }))
vi.mock('../app/components/poker/PokerDock.vue', async () => ({ default: (await stubOf)('PokerDock') }))
vi.mock('../app/components/poker/PokerHand.vue', async () => ({ default: (await stubOf)('PokerHand') }))
vi.mock('../app/components/poker/PokerFromRetro.vue', async () => ({ default: (await stubOf)('PokerFromRetro') }))
vi.mock('../app/components/poker/PokerToRetro.vue', async () => ({ default: (await stubOf)('PokerToRetro') }))
vi.mock('../app/components/poker/PokerImport.vue', async () => ({ default: (await stubOf)('PokerImport') }))
vi.mock('../app/components/poker/PokerStories.vue', async () => ({ default: (await stubOf)('PokerStories') }))
vi.mock('../app/components/poker/PokerSummary.vue', async () => ({ default: (await stubOf)('PokerSummary') }))
vi.mock('../app/components/poker/PokerRoles.vue', async () => ({ default: (await stubOf)('PokerRoles') }))
vi.mock('../app/components/poker/PokerResults.vue', async () => ({ default: (await stubOf)('PokerResults') }))
vi.mock('../app/components/poker/PokerTable.vue', async () => ({ default: (await stubOf)('PokerTable') }))
vi.mock('../app/components/poker/PokerThrows.vue', async () => ({ default: (await stubOf)('PokerThrows') }))

const seat = (name: string, o: Partial<SeatView> = {}): SeatView => ({
  key: name,
  name,
  me: false,
  moderator: false,
  voter: true,
  voted: false,
  hue: 1,
  presence: 'connected' as never,
  card: null,
  outlier: null,
  ...o,
})
const round = (o: Partial<RoundView> = {}): RoundView => ({
  n: 1,
  revealed: false,
  revote: false,
  voted: 0,
  voters: 2,
  deck: ['1', '2'],
  decided: null,
  look: 'plain' as never,
  at: 0,
  countdown: 0,
  ...o,
})
const story = (o: Partial<StoryView> = {}): StoryView => ({
  id: 's1',
  title: 'Login',
  key: null,
  type: null,
  prior: null,
  current: false,
  estimate: null,
  rounds: 0,
  ...o,
})
const view = (o: Partial<PokerView> = {}): PokerView => ({
  status: 'live',
  moderator: false,
  steerer: false,
  everyone: false,
  autoReveal: false,
  countdown: 0,
  quick: false,
  canReveal: false,
  seats: [seat('Ann', { me: true }), seat('Bob')],
  round: round(),
  stories: [],
  story: null,
  jiraSite: null,
  estimateField: null,
  themeId: null,
  velocity: { pointsPerDay: 1, enabled: true },
  deck: ['1', '2'],
  look: 'plain' as never,
  deckName: null,
  mine: null,
  voter: true,
  stats: null,
  verdict: null,
  outliers: null,
  special: null,
  signals: [],
  unreadable: 0,
  history: [],
  summary: { rounds: 0 } as never,
  phase: 'paused',
  played: 0,
  links: { p2p: false, peers: 0, direct: [] },
  net: 'connected' as never,
  manageRoles: false,
  closed: false,
  removed: false,
  tools: {} as never,
  ...o,
})
const revealed = (o: Partial<PokerView> = {}) =>
  view({
    round: round({ revealed: true, voted: 2 }),
    stats: { counted: 2, average: 1.5, median: 1.5, suggestion: '2' } as never,
    verdict: 'strong' as never,
    ...o,
  })

const ring = (o: Loose = {}) => ({ roomId: 'room1', ...o })

let ui: Loose
let layout: Loose
let settings: Loose
let identity: Loose
let host: Loose
let theme: Loose
let team: Loose
let chat: Loose
let library: Loose
let roomBoard: Loose
let announcer: Loose
let ports: Loose
let durability: Loose[]
let tools: { value: Loose }
let head: Loose
let provided: Loose[]
let initialRoomId: unknown[]
const T = (k: string, p?: Record<string, string>) => (p?.name ? `${k}:${p.name}` : k)

beforeEach(() => {
  S.invite = { kind: 'encrypted', ring: ring() }
  S.init = undefined
  S.preset = null
  S.validDeck = true
  S.clients = []
  S.entry = null
  vi.clearAllMocks()
  ui = reactive({
    dialog: null,
    presenter: false,
    open: vi.fn((d: string) => {
      ui.dialog = d
    }),
  })
  layout = reactive({ cls: 'desktop' })
  settings = reactive({
    s: { shortcuts: true, sound: false, presenterHideMenus: false, defaultTheme: null, saveJoinedBoards: true },
  })
  identity = reactive({ name: 'Ann', identity: { hue: 3 }, load: vi.fn() })
  host = reactive({ knocks: [] as unknown[], stop: vi.fn() })
  theme = { themeId: 'classic', use: vi.fn(async () => {}) }
  team = { ws: { boards: { room1: { teamId: 't1' } } }, update: vi.fn() }
  chat = { close: vi.fn() }
  library = { forget: vi.fn(async () => {}), get: vi.fn(() => 'known'), save: vi.fn(async () => {}) }
  roomBoard = reactive({ myKey: null, ready: false, commands: { setPresenting: vi.fn() } })
  announcer = { polite: vi.fn() }
  ports = {
    vault: { get: vi.fn(async () => 'code'), set: vi.fn(async () => {}), delete: vi.fn(async () => {}) },
    pokerChannel: vi.fn(() => 'channel'),
  }
  durability = []
  initialRoomId = []
  provided = []
  head = vi.fn()
  tools = ref(null) as never
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  const globals: Record<string, unknown> = {
    useHead: (h: Loose) => head({ title: h.title.value, meta: h.meta }),
    provide: (k: unknown, v: unknown) => provided.push([k, v]),
    useLayoutStore: () => layout,
    useRouter: () => ({ replace }),
    usePhoneHeight: vi.fn(),
    useUiStore: () => ui,
    useSettingsStore: () => settings,
    useIdentityStore: () => identity,
    useJoinHostStore: () => host,
    useThemeStore: () => theme,
    useTeamStore: () => team,
    useChatStore: () => chat,
    useLibraryStore: () => library,
    useRoomBoard: () => roomBoard,
    useNuxtApp: () => ({ $ports: ports }),
    useT: () => ({ t: T, locale: ref('en') }),
    useLiveAnnouncer: () => announcer,
    usePokerDurability: (...a: Loose[]) => {
      initialRoomId.push(a[0].value)
      durability.push(a)
    },
    useAttention: vi.fn(),
    roomTools: tools,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
const mounted = new Set<VueWrapper>()
afterEach(() => {
  for (const w of mounted) w.unmount()
  mounted.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  delete (globalThis as Loose).__client
  document.body.innerHTML = ''
  location.hash = ''
})

const replace = vi.fn(async () => undefined)
const stubs = {
  Icon: { props: ['name'], template: '<i :data-icon="name" />' },
  NuxtLink: { props: ['to'], template: '<a class="nuxtlink" :data-to="to"><slot /></a>' },
  AmbientLayer: { template: '<i class="ambient" />' },
  NameDialog: { template: '<i class="name-dialog" />' },
  LazySyncNudge: { props: ['room'], template: '<i class="nudge" :data-room="room" />' },
  ChatPanel: { template: '<i class="chat" />' },
  ShortcutsDialog: { props: ['poker'], template: '<i class="shortcuts" />' },
  PresenterJoin: { template: '<i class="presenter-join" />' },
  DestroyDialog: { props: ['phrase'], template: '<i class="destroy" :data-phrase="phrase" />' },
  ConfirmDialog: {
    props: ['open', 'title', 'message'],
    emits: ['confirm', 'update:open'],
    template: '<i class="confirm" :data-msg="message" />',
  },
  TalkBanner: { template: '<i class="talk" />' },
  LiveRegions: { template: '<i class="live-regions" />' },
  ShareDialog: {
    props: ['open', 'link', 'passcode', 'words', 'kind'],
    emits: ['update:open'],
    template: '<i class="share" />',
  },
  LazyExportDialog: { props: ['poker'], template: '<i class="export" />' },
  PasscodeDialog: { props: ['open', 'wrong'], emits: ['submit'], template: '<i class="passcode" />' },
}

async function open(): Promise<VueWrapper> {
  const w = mount(Room, { global: { stubs } })
  mounted.add(w)
  const unmount = w.unmount.bind(w)
  w.unmount = () => {
    mounted.delete(w)
    unmount()
  }
  await flushPromises()
  return w
}
const lastClient = () => S.clients[S.clients.length - 1]
async function push(v: PokerView) {
  lastClient().opts.onChange(v)
  await flushPromises()
}
async function live(v: PokerView = view()) {
  const w = await open()
  await push(v)
  return w
}
const attrs = (w: VueWrapper, c: Loose) => w.findComponent(c).vm.$attrs as Loose
const emit = (w: VueWrapper, c: Loose, ev: string, ...a: unknown[]) => w.findComponent(c).vm.$emit(ev, ...a)

describe('entering the room', () => {
  it('works with the full link and leaves the participant link in the address', async () => {
    location.hash = '#full'
    S.shown = '#participant'
    await live()
    S.shown = undefined
    expect(replace).toHaveBeenCalledWith({ hash: '#participant' })
    expect(vi.mocked(pokerLibraryEntry).mock.lastCall![0].hash).toBe('#full')
  })

  it('shows a bad-link callout when the link is not an encrypted invite', async () => {
    S.invite = null
    const w = await open()
    expect(w.find('[data-testid="poker-bad-link"]').text()).toContain('poker.error.link')
    expect(w.find('.nuxtlink').attributes('data-to')).toBe('/poker')
    expect(S.clients).toHaveLength(0)
    S.invite = { kind: 'plain' }
    const w2 = await open()
    expect(w2.find('[data-testid="poker-bad-link"]').exists()).toBe(true)
  })

  it('asks for a name when the profile has none, then joins when one is saved', async () => {
    identity.name = ''
    const w = await open()
    expect(identity.load).toHaveBeenCalled()
    expect(ui.open).toHaveBeenCalledWith('name')
    expect(S.clients).toHaveLength(0)
    ui.open.mockClear()
    ui.dialog = 'help'
    await flushPromises()
    expect(ui.open).toHaveBeenCalledWith('name')
    ui.open.mockClear()
    identity.name = '  '
    await flushPromises()
    expect(S.clients).toHaveLength(0)
    identity.name = ' Zed '
    await flushPromises()
    expect(S.clients).toHaveLength(1)
    expect(lastClient().opts.name).toBe('Zed')
    expect(lastClient().start).toHaveBeenCalled()
    ui.dialog = 'help'
    await flushPromises()
    expect(ui.open).not.toHaveBeenCalled()
    w.unmount()
  })

  it('does not ask again while the name dialog itself is open', async () => {
    identity.name = ''
    await open()
    ui.open.mockClear()
    ui.dialog = 'name'
    await flushPromises()
    expect(ui.open).not.toHaveBeenCalled()
  })

  it('joins with the known name and the participant link', async () => {
    const w = await open()
    expect(lastClient().opts).toMatchObject({ name: 'Ann', profile: { hue: 3 }, deck: undefined, style: undefined })
    expect(lastClient().opts.sealed).toBeUndefined()
    expect(w.find('[data-testid="poker-board-hint"]').exists()).toBe(false)
    await push(view())
    expect(attrs(w, PokerBar).title).toContain('poker.round')
    // the link is the participant one
    expect(w.find('.share').exists()).toBe(true)
    const share = w.findComponent('.share').vm.$props as Loose
    expect(share.link).toBe(`${location.origin}/poker/room#inv`)
    expect(w.find('.nudge').attributes('data-room')).toBe('room1')
    expect(lastClient().opts.channel('signer', 'handlers')).toBe('channel')
    expect(ports.pokerChannel).toHaveBeenCalledWith(ring(), undefined, 'signer', 'handlers')
  })

  it('carries the init of the creation page into the client', async () => {
    S.init = {
      deck: ['1', '2', '3'],
      themeId: 'th',
      everyone: true,
      look: 'neon',
      deckName: 'Mine',
      stories: ['a', 'b'],
    }
    vi.stubGlobal('indexedDB', {})
    await open()
    expect(lastClient().opts).toMatchObject({
      deck: ['1', '2', '3'],
      themeId: 'th',
      everyone: true,
      style: { look: 'neon', name: 'Mine' },
      sealed: 'sealed',
    })
    expect(createSealedStorage).toHaveBeenCalledWith('sealer', sessionStorage)
    // the stories are seeded once, by the moderator, in a live room
    await push(view({ moderator: true }))
    await push(view({ moderator: true }))
    expect(lastClient().importStories).toHaveBeenCalledTimes(1)
    expect(lastClient().importStories).toHaveBeenCalledWith('a\nb')
  })

  it('does not seed the stories for a participant, or an init without stories', async () => {
    S.init = { stories: ['a'] }
    await open()
    await push(view({ moderator: false }))
    expect(lastClient().importStories).not.toHaveBeenCalled()
    S.init = { stories: [] }
    await open()
    await push(view({ moderator: true }))
    expect(lastClient().importStories).not.toHaveBeenCalled()
  })

  it('names a look without a deck name, a preset look for a family deck and an invalid deck', async () => {
    S.init = { deck: ['1', '2'], look: 'neon' }
    await open()
    expect(lastClient().opts.style).toEqual({ look: 'neon' })
    S.init = { deck: ['1', '2'] }
    S.preset = 'fib'
    await open()
    expect(lastClient().opts.style).toEqual({ look: 'preset-look' })
    S.validDeck = false
    await open()
    expect(lastClient().opts.deck).toBeUndefined()
  })

  it('works without a session storage', async () => {
    const was = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
    vi.stubGlobal('indexedDB', {})
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('denied')
      },
    })
    try {
      await open()
    } finally {
      if (was) Object.defineProperty(globalThis, 'sessionStorage', was)
    }
    expect(lastClient().opts.sealed).toBeUndefined()
  })
})

describe('protected rooms', () => {
  beforeEach(() => {
    S.invite = { kind: 'encrypted', ring: ring({ passcode: 'p' }) }
  })

  it('starts with the passcode remembered in the vault', async () => {
    await open()
    expect(ports.vault.get).toHaveBeenCalledWith('room1')
    ;(lastClient().opts.channel as Loose)('s', 'h')
    expect(ports.pokerChannel).toHaveBeenCalledWith(expect.anything(), 'code', 's', 'h')
  })

  it('asks for the code when the vault has none, or fails, and starts once it is typed', async () => {
    ports.vault.get.mockResolvedValue(null)
    const w = await open()
    expect(S.clients).toHaveLength(0)
    expect(w.find('.passcode').exists()).toBe(true)
    expect(w.findComponent('.passcode').vm.$props).toMatchObject({ open: true, wrong: false })
    w.findComponent('.passcode').vm.$emit('submit', 'abc')
    await flushPromises()
    expect(ports.vault.set).toHaveBeenCalledWith('room1', 'abc')
    expect(S.clients).toHaveLength(1)
    expect(w.find('.passcode').exists()).toBe(false)
  })

  it('treats a vault error as no remembered code', async () => {
    ports.vault.get.mockRejectedValue(new Error('x'))
    const w = await open()
    expect(S.clients).toHaveLength(0)
    expect(w.find('.passcode').exists()).toBe(true)
  })

  it('forgets a wrong code and asks again', async () => {
    const w = await open()
    await push(view({ status: 'locked' }))
    expect(ports.vault.delete).toHaveBeenCalledWith('room1')
    expect(lastClient().close).toHaveBeenCalled()
    expect(w.findComponent('.passcode').vm.$props).toMatchObject({ wrong: true })
    expect(w.find('[data-testid="poker-room"]').classes()).not.toContain('live')
  })
})

describe('outside the live room', () => {
  it('says a board link is a board', async () => {
    location.hash = '#abc'
    const w = await open()
    await push(view({ status: 'board' }))
    expect(w.find('[data-testid="poker-board-hint"]').text()).toContain('poker.board.hint')
    expect(w.find('[data-testid="poker-board-hint"] a').attributes('href')).toBe('/boards#abc')
  })

  it('says the room is closed or the seat removed, and forgets the local copy', async () => {
    const w = await open()
    await push(view({ closed: true }))
    expect(w.find('[data-testid="poker-closed"]').text()).toContain('poker.closed')
    expect(lastClient().close).toHaveBeenCalled()
    expect(library.forget).toHaveBeenCalledWith('room1', { deleteLocalCopy: true })
    const w2 = await open()
    await push(view({ removed: true }))
    expect(w2.find('[data-testid="poker-closed"]').text()).toContain('poker.removed')
    expect(library.forget).toHaveBeenCalledTimes(2)
  })

  it('is never indexed and says what it is', async () => {
    await open()
    expect(head).toHaveBeenCalledWith({
      title: 'poker.pageTitle',
      meta: [{ name: 'robots', content: 'noindex, nofollow' }],
    })
  })

  it('shows nothing of the room before the first view', async () => {
    const w = await open()
    expect(w.find('[data-testid="poker-closed"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-bad-link"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-board-hint"]').exists()).toBe(false)
  })
})

describe('layout', () => {
  it('desktop: oval table with the round in the middle and a quiet panel beside it', async () => {
    const w = await live(view({ moderator: true, canReveal: false, seats: [seat('Ann', { me: true })] }))
    expect(w.find('[data-testid="poker-room"]').classes()).toContain('live')
    expect(w.find('.region').classes()).toContain('beside')
    expect(w.find('[data-testid="poker-panel"]').exists()).toBe(true)
    expect(w.find('[data-testid="poker-invite-cta"]').exists()).toBe(true)
    expect(w.findComponent(PokerThrows).exists()).toBe(false)
  })

  it('phone: the primary action and the hint go to the dock and the hand', async () => {
    layout.cls = 'phone'
    const w = await live(view({ moderator: true, seats: [seat('Ann', { me: true })] }))
    expect(w.find('.region').classes()).not.toContain('beside')
    expect(w.find('[data-testid="poker-panel"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-hint"]').text()).toContain('poker.hint.holder')
    w.get('[data-testid="poker-invite-cta"]').trigger('click')
    await flushPromises()
    expect((w.findComponent('.share').vm.$props as Loose).open).toBe(true)
    expect(w.findComponent(PokerThrows).exists()).toBe(false)
  })

  it('tablet: oval table, hint under it, the reveal button in the table', async () => {
    layout.cls = 'tablet'
    const w = await live(view({ moderator: true, canReveal: true, round: round({ voted: 1 }), mine: 0 }))
    expect(w.find('[data-testid="poker-hint"]').exists()).toBe(true)
    w.get('[data-testid="poker-reveal"]').trigger('click')
    expect(lastClient().reveal).toHaveBeenCalled()
    expect(w.findComponent(PokerThrows).exists()).toBe(true)
  })

  it('phone: reveal button sits in the dock', async () => {
    layout.cls = 'phone'
    const w = await live(view({ moderator: true, canReveal: true, round: round({ voted: 1 }) }))
    w.get('[data-testid="poker-reveal"]').trigger('click')
    expect(lastClient().reveal).toHaveBeenCalled()
  })

  it('wall counts as beside; a table with an auto-reveal has no reveal button', async () => {
    layout.cls = 'wall'
    const w = await live(
      view({ moderator: true, canReveal: true, autoReveal: true, round: round({ voted: 1, countdown: 0 }) }),
    )
    expect(w.find('.region').classes()).toContain('beside')
    expect(w.find('[data-testid="poker-reveal"]').exists()).toBe(false)
  })

  it('a reveal button stays with an auto-reveal that has a countdown, and none for a participant', async () => {
    const w = await live(
      view({ moderator: true, canReveal: true, autoReveal: true, round: round({ voted: 1, countdown: 30 }) }),
    )
    expect(w.find('[data-testid="poker-reveal"]').exists()).toBe(true)
    await push(view({ moderator: false, canReveal: true, round: round({ voted: 1 }) }))
    expect(w.find('[data-testid="poker-reveal"]').exists()).toBe(false)
    await push(view({ moderator: true, canReveal: false, round: round({ voted: 1 }) }))
    expect(w.find('[data-testid="poker-reveal"]').exists()).toBe(false)
    await push(view({ moderator: true, round: round({ voted: 0 }) }))
    expect(w.find('[data-testid="poker-invite-cta"]').exists()).toBe(false)
  })

  it('no oval before the browser supports the trigonometric CSS', async () => {
    ;(globalThis as Loose).__client = true
    const supports = vi.fn(() => false)
    vi.stubGlobal('CSS', { supports })
    const w = await live(view({ moderator: true, seats: [seat('Ann', { me: true })] }))
    expect(supports).toHaveBeenCalled()
    expect(w.find('[data-testid="poker-invite-cta"]').exists()).toBe(true)
    // The table says the round; its button waits in the dock.
    expect(w.findComponent(PokerTable).text()).toContain('poker.round')
    expect(w.findComponent(PokerTable).find('[data-testid="poker-invite-cta"]').exists()).toBe(false)
    expect(w.findComponent(PokerThrows).exists()).toBe(false)
  })

  it('oval when the CSS is supported', async () => {
    ;(globalThis as Loose).__client = true
    vi.stubGlobal('CSS', { supports: () => true })
    const w = await live(view({ moderator: true, seats: [seat('Ann', { me: true })] }))
    expect(w.findComponent(PokerTable).find('[data-testid="poker-invite-cta"]').exists()).toBe(true)
  })

  it('the round without a view has no dock; an observer sees no hand', async () => {
    const w = await live(view({ round: null }))
    expect(w.findComponent(PokerHand).exists()).toBe(false)
    expect(attrs(w, PokerBar).title).toContain('poker.round')
    expect(attrs(w, PokerBar).status).toBe('poker.status.connecting')
    await push(view({ voter: false }))
    expect(w.findComponent(PokerHand).exists()).toBe(false)
    expect(w.find('[data-testid="poker-acts"]').exists()).toBe(false)
  })
})

describe('the card style of the table', () => {
  it('gives every card the look and the deck of the round on the table', async () => {
    await live(view({ round: round({ look: 'neon' as never, deck: ['3', '5'] }) }))
    const style = provided[0]![1]
    expect(style.value).toEqual({ look: 'neon', deck: ['3', '5'] })
    await push(view({ round: null }))
    expect(style.value).toEqual({ look: 'plain', deck: [] })
  })

  it('titles a re-vote', async () => {
    const w = await live(view({ round: round({ n: 3, revote: true }) }))
    expect(attrs(w, PokerBar).title).toBe('poker.round.revote{"n":3}')
  })
})

describe('the story on the table', () => {
  it('links the key to Jira when the room has a site', async () => {
    const w = await live(view({ story: story({ key: 'ABC-1' }), jiraSite: 'https://acme.atlassian.net' }))
    const link = w.get('[data-testid="poker-story-line-link"]')
    expect(link.attributes('href')).toContain('ABC-1')
    expect(link.attributes('href')).toContain('acme.atlassian.net')
    expect(w.get('[data-testid="poker-story-line"]').text()).toContain('Login')
    expect(w.get('[data-testid="poker-story-line-host"]').text()).toBe('(acme.atlassian.net)')
  })

  it('shows the plain key without a site, and only the title without a key', async () => {
    const w = await live(view({ story: story({ key: 'ABC-1' }) }))
    expect(w.find('[data-testid="poker-story-line-link"]').exists()).toBe(false)
    expect(w.get('.key').text()).toBe('ABC-1')
    expect(w.find('[data-testid="poker-story-line-host"]').exists()).toBe(false)
    await push(view({ story: story(), jiraSite: 'https://acme.atlassian.net' }))
    expect(w.find('.key').exists()).toBe(false)
    expect(w.get('[data-testid="poker-story-line"]').text()).toBe('Login')
    await push(view({ story: null }))
    expect(w.find('[data-testid="poker-story-line"]').exists()).toBe(false)
  })
})

describe('after the reveal', () => {
  it('results beside the table, and the moderator steps', async () => {
    const w = await live(revealed({ moderator: true, stories: [story({ current: true }), story({ id: 's2' })] }))
    expect(w.findComponent(PokerResults).exists()).toBe(true)
    expect(w.find('[data-testid="poker-panel"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-hint"]').exists()).toBe(false)
    expect(w.get('[data-testid="poker-next"]').text()).toContain('poker.nextStory')
    expect(w.get('[data-testid="poker-next"]').classes()).toContain('btn-primary')
    w.get('[data-testid="poker-next"]').trigger('click')
    expect(lastClient().nextStory).toHaveBeenCalled()
    w.get('[data-testid="poker-revote"]').trigger('click')
    expect(lastClient().nextRound).toHaveBeenCalledWith(true)
    emit(w, PokerResults, 'use', '3')
    emit(w, PokerResults, 'explain', 'x')
    expect(attrs(w, PokerResults).velocity).toEqual({ pointsPerDay: 1, enabled: true })
    expect(lastClient().decide).toHaveBeenCalledWith('3')
    expect(lastClient().explain).toHaveBeenCalledWith('x')
  })

  it('hands the results no velocity when the deck is not numeric', async () => {
    const w = await live(revealed({ moderator: true, deck: ['S', 'M'] }))
    expect(attrs(w, PokerResults).velocity).toBeUndefined()
  })

  it('goes to the next round without a next story; a split room votes again first', async () => {
    const w = await live(revealed({ moderator: true, verdict: 'split' as never }))
    expect(w.get('[data-testid="poker-next"]').text()).toContain('poker.next')
    expect(w.get('[data-testid="poker-revote"]').classes()).toContain('btn-primary')
    w.get('[data-testid="poker-next"]').trigger('click')
    expect(lastClient().nextRound).toHaveBeenCalledWith()
    // the last story of the list has no next one
    await push(revealed({ moderator: true, stories: [story({ id: 'a' }), story({ id: 'b', current: true })] }))
    expect(w.get('[data-testid="poker-next"]').text()).toContain('poker.next')
    // no current story at all
    await push(revealed({ moderator: true, stories: [story({ id: 'a' })] }))
    expect(w.get('[data-testid="poker-next"]').text()).toContain('poker.next')
  })

  it('a participant waits for the moderator', async () => {
    layout.cls = 'phone'
    const w = await live(revealed())
    expect(w.find('[data-testid="poker-acts"]').exists()).toBe(false)
    expect(w.get('[data-testid="poker-hint"]').text()).toContain('poker.hint.next')
  })

  it('the hand returns with a rise after a reveal', async () => {
    const w = await live(view({ mine: 0 }))
    expect(attrs(w, PokerHand).rise).toBe(false)
    expect(attrs(w, PokerHand).mine).toBe(0)
    await push(revealed())
    await push(view({ round: round({ n: 2 }) }))
    expect(attrs(w, PokerHand).rise).toBe(true)
    emit(w, PokerHand, 'pick', 1)
    expect(lastClient().vote).toHaveBeenCalledWith(1)
  })

  it('throws emoji from the table and lets them fly for a moment', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const w = await live(view())
    emit(w, PokerThrows, 'throw', { to: 'Bob' })
    expect(lastClient().throwEmoji).toHaveBeenCalledWith({ to: 'Bob' })
    const fly = lastClient().opts.onThrow as (t: { name: string; emoji: string }) => void
    for (let i = 0; i < 6; i++) fly({ name: 'Bob', emoji: String(i) })
    await nextTick()
    expect((attrs(w, PokerThrows).flying as unknown[]).length).toBe(5)
    vi.advanceTimersByTime(1_800)
    await nextTick()
    expect((attrs(w, PokerThrows).flying as unknown[]).length).toBe(0)
  })
})

describe('keyboard', () => {
  const key = (k: string, o: KeyboardEventInit = {}, target: EventTarget = document) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })
    target.dispatchEvent(e)
    return e
  }

  it('does nothing before the room is live', async () => {
    await open()
    expect(key('e').defaultPrevented).toBe(false)
    expect(ui.open).not.toHaveBeenCalled()
  })

  it('opens the export, the help, the presenter and the invite', async () => {
    const w = await live(view({ moderator: true }))
    expect(key('e').defaultPrevented).toBe(true)
    expect(ui.open).toHaveBeenCalledWith('export')
    await flushPromises()
    expect(w.find('.export').exists()).toBe(true)
    ui.dialog = null
    key('?', { shiftKey: true })
    expect(ui.open).toHaveBeenCalledWith('help')
    ui.dialog = null
    key('P', { shiftKey: true })
    expect(ui.presenter).toBe(true)
    key('s')
    await flushPromises()
    expect((w.findComponent('.share').vm.$props as Loose).open).toBe(true)
  })

  it('leaves the presenter with Escape unless a dialog is open', async () => {
    await live()
    ui.presenter = true
    ui.dialog = 'help'
    key('Escape')
    expect(ui.presenter).toBe(true)
    ui.dialog = null
    key('Escape')
    expect(ui.presenter).toBe(false)
  })

  it('reveals with r only where the button is', async () => {
    await live(view({ moderator: true, canReveal: true, round: round({ voted: 1 }) }))
    expect(key('r').defaultPrevented).toBe(true)
    expect(lastClient().reveal).toHaveBeenCalledTimes(1)
    await push(view({ moderator: false, canReveal: true, round: round({ voted: 1 }) }))
    expect(key('r').defaultPrevented).toBe(false)
    expect(lastClient().reveal).toHaveBeenCalledTimes(1)
  })

  it('votes again with v and goes on with n after the reveal, for the moderator', async () => {
    await live(revealed({ moderator: true }))
    expect(key('v').defaultPrevented).toBe(true)
    expect(lastClient().nextRound).toHaveBeenCalledWith(true)
    key('n')
    expect(lastClient().nextRound).toHaveBeenCalledWith()
    await push(revealed({ moderator: true, stories: [story({ current: true }), story({ id: 's2' })] }))
    key('n')
    expect(lastClient().nextStory).toHaveBeenCalled()
  })

  it('leaves v and n alone for a participant or before the reveal, and other keys too', async () => {
    await live(revealed({ moderator: false }))
    expect(key('v').defaultPrevented).toBe(false)
    expect(key('n').defaultPrevented).toBe(false)
    await push(view({ moderator: true }))
    expect(key('v').defaultPrevented).toBe(false)
    expect(key('n').defaultPrevented).toBe(false)
    expect(key('z').defaultPrevented).toBe(false)
    expect(lastClient().nextRound).not.toHaveBeenCalled()
  })

  it('keeps the keys on when a card radio has the focus, and off in a text field', async () => {
    await live(view({ moderator: true }))
    const radio = document.createElement('input')
    radio.type = 'radio'
    document.body.append(radio)
    expect(key('e', {}, radio).defaultPrevented).toBe(true)
    const text = document.createElement('input')
    document.body.append(text)
    ui.open.mockClear()
    expect(key('e', {}, text).defaultPrevented).toBe(false)
    expect(ui.open).not.toHaveBeenCalledWith('export')
  })

  it('stops listening when the page goes away', async () => {
    const w = await live(view())
    w.unmount()
    expect(key('?', { shiftKey: true }).defaultPrevented).toBe(false)
  })
})

describe('the bar and its sheets', () => {
  it('opens each sheet from the bar and closes the story sheet on its actions', async () => {
    const w = await live(
      view({
        steerer: true,
        played: 2,
        stories: [story({ key: 'K-1', estimate: '5' }), story({ id: 's2', estimate: '8' }), story({ id: 's3' })],
      }),
    )
    expect(attrs(w, PokerBar).summary).toBe(true)
    expect(attrs(w, PokerBar).roles).toBe(true)
    emit(w, PokerBar, 'summary')
    emit(w, PokerBar, 'roles')
    emit(w, PokerBar, 'deck')
    emit(w, PokerBar, 'stories')
    await nextTick()
    for (const c of [PokerSummary, PokerRoles, PokerDeckSwitch, PokerStories]) expect(attrs(w, c).open).toBe(true)
    emit(w, PokerBar, 'export')
    await nextTick()
    expect(ui.open).toHaveBeenCalledWith('export')
    expect(w.find('.export').exists()).toBe(true)

    emit(w, PokerSummary, 'export')
    await nextTick()
    expect(attrs(w, PokerSummary).open).toBe(false)
    expect(ui.open).toHaveBeenCalledTimes(2)

    // the retro round trip
    expect(attrs(w, PokerToRetro).estimates).toEqual([
      { title: 'K-1 Login', card: '5' },
      { title: 'Login', card: '8' },
    ])
    emit(w, PokerStories, 'to-retro')
    emit(w, PokerStories, 'from-retro')
    await nextTick()
    expect(attrs(w, PokerToRetro).open).toBe(true)
    expect(attrs(w, PokerFromRetro).open).toBe(true)
    emit(w, PokerFromRetro, 'add', ['x', 'y'])
    await nextTick()
    expect(lastClient().importStories).toHaveBeenCalledWith('x\ny')
    expect(attrs(w, PokerStories).open).toBe(true)
  })

  it('follows the sheets when they close themselves', async () => {
    const w = await live(view({ steerer: true }))
    const sheets = [PokerSummary, PokerStories, PokerToRetro, PokerFromRetro, PokerImport, PokerDeckSwitch, PokerRoles]
    for (const c of sheets) emit(w, c, 'update:open', true)
    await nextTick()
    for (const c of sheets) expect(attrs(w, c).open).toBe(true)
    for (const c of sheets) emit(w, c, 'update:open', false)
    await nextTick()
    for (const c of sheets) expect(attrs(w, c).open).toBe(false)
  })

  it('edits the list of stories', async () => {
    const w = await live(view({ steerer: true }))
    const stories = (ev: string, ...a: unknown[]) => emit(w, PokerStories, ev, ...a)
    stories('add', 'T')
    stories('paste', 'A\nB')
    stories('edit', 's1', 'Title', 'K-9')
    stories('remove', 's1')
    stories('move', 's1', 2)
    expect(lastClient().addStory).toHaveBeenCalledWith('T')
    expect(lastClient().importStories).toHaveBeenCalledWith('A\nB')
    expect(lastClient().editStory).toHaveBeenCalledWith('s1', 'Title', 'K-9')
    expect(lastClient().removeStory).toHaveBeenCalledWith('s1')
    expect(lastClient().moveStory).toHaveBeenCalledWith('s1', 2)
    emit(w, PokerStories, 'import-jira')
    await nextTick()
    expect(attrs(w, PokerImport).open).toBe(true)
    expect(attrs(w, PokerStories).open).toBe(false)
    stories('select', 's2')
    expect(lastClient().selectStory).toHaveBeenCalledWith('s2')
  })

  it('imports issues, writing the Jira settings only when the request carries some', async () => {
    const w = await live(view({ steerer: true }))
    expect(attrs(w, PokerImport).fresh).toBe(true)
    emit(w, PokerImport, 'import', { plan: 'p1' })
    expect(lastClient().setJira).not.toHaveBeenCalled()
    await nextTick()
    expect(lastClient().importIssues).toHaveBeenCalledWith('planned:p1:sid')
    expect(attrs(w, PokerStories).open).toBe(true)
    emit(w, PokerImport, 'import', { plan: 'p2', site: 'https://s', field: 'F', deck: ['1'] })
    expect(lastClient().setJira).toHaveBeenCalledWith({ jiraSite: 'https://s', estimateField: 'F', deck: ['1'] })
    emit(w, PokerImport, 'import', { plan: 'p3', site: null })
    expect(lastClient().setJira).toHaveBeenLastCalledWith({ jiraSite: null })
    emit(w, PokerImport, 'import', { plan: 'p4', field: 'G' })
    expect(lastClient().setJira).toHaveBeenLastCalledWith({ estimateField: 'G' })
  })

  it('is not fresh once a card was played or a round passed', async () => {
    const w = await live(view({ round: round({ voted: 1 }) }))
    expect(attrs(w, PokerImport).fresh).toBe(false)
    await push(view({ round: round({ n: 2 }) }))
    expect(attrs(w, PokerImport).fresh).toBe(false)
    await push(view({ round: null }))
    expect(attrs(w, PokerImport).fresh).toBe(true)
  })

  it('switches the deck, with a name only for a team deck', async () => {
    const w = await live(view({ steerer: true }))
    emit(w, PokerDeckSwitch, 'use', { cards: ['1'], look: 'neon', team: true, name: 'Team' }, true)
    expect(lastClient().setDeck).toHaveBeenLastCalledWith(['1'], { look: 'neon', name: 'Team' }, true)
    emit(w, PokerDeckSwitch, 'use', { cards: ['2'], look: 'plain', team: false, name: 'x' }, false)
    expect(lastClient().setDeck).toHaveBeenLastCalledWith(['2'], { look: 'plain' }, false)
  })

  it('gives the velocity to the room and to the team of the room, and hands the results a velocity of a numeric deck only', async () => {
    const w = await live(view({ steerer: true }))
    expect(attrs(w, PokerRoles).numeric).toBe(true)
    const v = { pointsPerDay: 1.7, enabled: true }
    emit(w, PokerRoles, 'velocity', v)
    expect(lastClient().setVelocity).toHaveBeenCalledWith(v)
    expect(team.update).toHaveBeenCalledTimes(1)
    const saved = (team.update.mock.calls[0]![0] as (w: Loose) => Loose)({ teams: [{ id: 't1' }] })
    expect(saved.teams[0].velocity).toEqual(v)
    team.ws = { boards: {} }
    emit(w, PokerRoles, 'velocity', v)
    expect(team.update).toHaveBeenCalledTimes(1)
    await push(view({ steerer: true, deck: ['S', 'M'] }))
    expect(attrs(w, PokerRoles).numeric).toBe(false)
  })

  it('drives the roles sheet', async () => {
    const w = await live(
      view({
        steerer: true,
        seats: [seat('Ann', { me: true }), seat('Bob'), seat('Cy', { voter: false })],
        themeId: 'th',
      }),
    )
    expect((attrs(w, PokerRoles).seats as SeatView[]).map((s) => s.name)).toEqual(['Bob'])
    expect(attrs(w, PokerRoles)['theme-id']).toBe('th')
    await push(view({ steerer: true, themeId: null }))
    expect(attrs(w, PokerRoles)['theme-id']).toBe('classic')
    emit(w, PokerRoles, 'transfer', 'k')
    emit(w, PokerRoles, 'rename', 'k', 'N')
    emit(w, PokerRoles, 'everyone', true)
    emit(w, PokerRoles, 'theme', 't')
    emit(w, PokerRoles, 'rhythm', { quick: true })
    expect(lastClient().transfer).toHaveBeenCalledWith('k')
    expect(lastClient().rename).toHaveBeenCalledWith('k', 'N')
    expect(lastClient().setEveryone).toHaveBeenCalledWith(true)
    expect(lastClient().setTheme).toHaveBeenCalledWith('t')
    expect(lastClient().setRhythm).toHaveBeenCalledWith({ quick: true })
    emit(w, PokerRoles, 'deck')
    await nextTick()
    expect(attrs(w, PokerDeckSwitch).open).toBe(true)
    expect(attrs(w, PokerRoles).open).toBe(false)
    emit(w, PokerRoles, 'close')
    expect(ui.open).toHaveBeenCalledWith('destroy')
  })
})

describe('the export dialog', () => {
  it('builds the session of this device', async () => {
    const w = await live(view({ estimateField: 'Points' }))
    expect(w.find('.export').exists()).toBe(false)
    ui.dialog = 'export'
    await flushPromises()
    const source = (w.findComponent('.export').vm.$props as Loose).poker
    expect(source.field).toBe('Points')
    expect(source.title).toContain('poker.library.title')
    expect(source.build(['v'])).toEqual({ input: 'session-input', o: { voters: ['v'] } })
    expect(lastClient().sessionInput).toHaveBeenCalledWith(expect.any(String), expect.stringMatching(/^\d{4}-/))
  })

  it('defaults the estimate column', async () => {
    const w = await live(view())
    ui.dialog = 'export'
    await flushPromises()
    expect((w.findComponent('.export').vm.$props as Loose).poker.field).toBe('Story Points')
    ui.dialog = null
    await flushPromises()
    expect(w.find('.export').exists()).toBe(true)
  })

  it('opens from the durability helper too', async () => {
    const w = await live(view())
    expect(initialRoomId).toEqual([''])
    const [roomId, revealedFlag, open] = durability[0]!
    expect(roomId.value).toBe('room1')
    expect(revealedFlag.value).toBe(false)
    open()
    await flushPromises()
    expect(ui.open).toHaveBeenCalledWith('export')
    expect(w.find('.export').exists()).toBe(true)
  })
})

describe('the invite sheet', () => {
  it('opens on a knock and gives the focus back to the opener on close', async () => {
    const w = await live(view())
    host.knocks.push({})
    await flushPromises()
    expect((w.findComponent('.share').vm.$props as Loose).open).toBe(true)
    host.knocks.splice(0)
    const btn = document.createElement('button')
    document.body.append(btn)
    emit(w, PokerBar, 'invite', { currentTarget: btn })
    await flushPromises()
    w.findComponent('.share').vm.$emit('update:open', false)
    await flushPromises()
    expect(document.activeElement).toBe(btn)
  })

  it('falls back to the bar invite button, or to nothing', async () => {
    const w = await live(view())
    const bar = document.createElement('button')
    bar.dataset.testid = 'poker-invite'
    document.body.append(bar)
    const gone = document.createElement('button')
    emit(w, PokerBar, 'invite', { currentTarget: gone })
    await flushPromises()
    w.findComponent('.share').vm.$emit('update:open', false)
    await flushPromises()
    expect(document.activeElement).toBe(bar)
    emit(w, PokerTable, 'invite', {})
    await flushPromises()
    bar.remove()
    w.findComponent('.share').vm.$emit('update:open', false)
    await flushPromises()
    expect(document.activeElement).not.toBe(bar)
  })

  it('shows the passcode only to the moderator of a protected room', async () => {
    S.invite = { kind: 'encrypted', ring: ring({ passcode: 'p' }) }
    const w = await live(view({ steerer: true }))
    expect((w.findComponent('.share').vm.$props as Loose).passcode).toBe('code')
    await push(view({ steerer: false }))
    expect((w.findComponent('.share').vm.$props as Loose).passcode).toBeNull()
  })
})

describe('library, tools, theme and announcements', () => {
  it('lists the room once per phase and round, tolerates a failing library', async () => {
    S.entry = { id: 'e' }
    await live(view())
    expect(pokerLibraryEntry).toHaveBeenCalledWith(
      expect.objectContaining({ known: 'known', phase: 'paused', saveJoined: true }),
    )
    expect(library.save).toHaveBeenCalledWith({ id: 'e' })
    await push(view())
    expect(library.save).toHaveBeenCalledTimes(1)
    library.save.mockRejectedValueOnce(new Error('no db'))
    await push(view({ phase: 'finished' }))
    expect(library.save).toHaveBeenCalledTimes(2)
    S.entry = null
    await push(view({ summary: { rounds: 3 } as never }))
    expect(library.save).toHaveBeenCalledTimes(2)
    await push(view({ status: 'offline', summary: { rounds: 4 } as never }))
    expect(pokerLibraryEntry).toHaveBeenCalledTimes(3)
  })

  it('feeds the shared room tools and lets them talk to the client', async () => {
    await live(
      view({
        moderator: true,
        manageRoles: true,
        everyone: true,
        played: 2,
        stories: [story({ estimate: '3' }), story({ id: 'b' })],
      }),
    )
    const t = tools.value
    expect(t).toMatchObject({
      canSteer: true,
      openFacilitation: true,
      canManageRoles: true,
      roomId: 'room1',
      marks: { played: 2, estimates: 1 },
    })
    expect(t.send('cmd')).toBe(true)
    expect(t.sendRole('role.x', 'k')).toBe(true)
    expect(t.sendRename('k', 'n')).toBe(true)
    expect(lastClient().sendCommand).toHaveBeenCalledWith('cmd')
    expect(lastClient().sendRole).toHaveBeenCalledWith('role.x', 'k')
    expect(lastClient().sendRename).toHaveBeenCalledWith('k', 'n')
  })

  it('imposes the theme of the room, else the device theme', async () => {
    await live(view({ themeId: 'th' }))
    expect(theme.use).toHaveBeenLastCalledWith('th', false)
    settings.s.defaultTheme = 'mine'
    await push(view({ themeId: null }))
    expect(theme.use).toHaveBeenLastCalledWith('mine', false)
    settings.s.defaultTheme = null
    await push(view({ themeId: 'x' }))
    await push(view({ themeId: null }))
    expect(theme.use).toHaveBeenCalledTimes(4)
    expect(typeof theme.use.mock.calls[3][0]).toBe('string')
  })

  it('announces the rounds politely, once each', async () => {
    await live(view())
    expect(announcer.polite).not.toHaveBeenCalled()
    await push(view({ round: round({ n: 2 }) }))
    expect(announcer.polite).toHaveBeenCalledWith('poker.announce.round{"n":2}', true)
    await push(view({ round: round({ n: 2 }) }))
    expect(announcer.polite).toHaveBeenCalledTimes(1)
  })

  it('chimes and raises the attention on the reveal, per the sound setting', async () => {
    await live(view({ mine: 0 }))
    await push(revealed())
    expect(chime).not.toHaveBeenCalled()
    expect(raiseAttention).toHaveBeenCalledWith([{ category: 'callback', at: expect.any(Number) }])
    settings.s.sound = true
    await push(view({ round: round({ n: 2 }), mine: 0 }))
    await push(revealed({ round: round({ n: 2, revealed: true }) }))
    expect(chime).toHaveBeenCalledTimes(1)
  })

  it('raises the voting attention only for a voter who has not played in a new round', async () => {
    await live(view({ mine: null }))
    expect(raiseAttention).toHaveBeenCalledWith([{ category: 'voting', at: expect.any(Number) }])
    vi.mocked(raiseAttention).mockClear()
    await push(view({ mine: 1, round: round({ n: 2 }) }))
    await push(view({ voter: false, round: round({ n: 3 }) }))
    await push(view({ round: round({ n: 4, revealed: true }) }))
    await push(view({ round: null }))
    const voting = vi.mocked(raiseAttention).mock.calls.filter((c) => c[0][0]?.category === 'voting')
    expect(voting).toEqual([])
  })

  it('cleans up when the page goes away', async () => {
    ui.presenter = true
    const w = await live(view())
    await flushPromises()
    w.unmount()
    expect(tools.value).toBeNull()
    expect(chat.close).toHaveBeenCalled()
    expect(lastClient().close).toHaveBeenCalled()
    expect(host.stop).toHaveBeenCalled()
    expect(theme.use).toHaveBeenCalled()
    expect(roomBoard.commands.setPresenting).toHaveBeenCalledWith(false)
    expect(ui.presenter).toBe(false)
  })

  it('unmounts cleanly before any client existed', async () => {
    S.invite = null
    const w = await open()
    w.unmount()
    expect(host.stop).toHaveBeenCalled()
    expect(roomBoard.commands.setPresenting).not.toHaveBeenCalled()
  })
})

describe('the countdown', () => {
  it('ticks on this device and stops at the reveal', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const w = await live(view({ round: round({ at: Date.now(), countdown: 30, voted: 0 }), mine: 0 }))
    expect(attrs(w, PokerBar).status).toContain('poker.countdown.left')
    expect(attrs(w, PokerBar).status).toContain('0:30')
    vi.advanceTimersByTime(1_000)
    await nextTick()
    expect(attrs(w, PokerBar).status).toContain('0:29')
    await push(view({ round: round({ at: Date.now(), countdown: 30, revealed: true }), mine: 0 }))
    expect(attrs(w, PokerBar).status).not.toContain('poker.countdown.left')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shows only the countdown when the room has nothing else to say', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const w = await live(view({ status: 'board', round: round({ at: Date.now(), countdown: 30 }) }))
    expect(attrs(w, PokerBar).status ?? '').toBe('')
    w.unmount()
  })
})

describe('presenter and take-over', () => {
  it('wears the presenter tokens, hides the bar on demand and tells the room', async () => {
    roomBoard.ready = true
    const w = await live(view())
    ui.presenter = true
    await flushPromises()
    expect(document.documentElement.dataset.presenter).toBe('')
    expect(roomBoard.commands.setPresenting).toHaveBeenCalledWith(true)
    expect(w.find('.presenter-join').exists()).toBe(true)
    expect(w.findComponent(PokerBar).isVisible()).toBe(true)
    settings.s.presenterHideMenus = true
    await flushPromises()
    expect(w.findComponent(PokerBar).attributes('style')).toContain('display: none')
    ui.presenter = false
    await flushPromises()
    expect(document.documentElement.dataset.presenter).toBeUndefined()
    expect(roomBoard.commands.setPresenting).toHaveBeenLastCalledWith(false)
  })

  it('does not tell a board that is not ready', async () => {
    await live(view())
    ui.presenter = true
    await flushPromises()
    expect(roomBoard.commands.setPresenting).not.toHaveBeenCalled()
  })

  it('asks once before taking the moderator role back, then claims it', async () => {
    S.invite = { kind: 'encrypted', ring: ring({ facilitatorSecret: 's' }) }
    roomBoard.myKey = 'mykey'
    const w = await live(view({ seats: [seat('Ann', { me: true }), seat('Lea', { moderator: true })] }))
    const confirm = w.findComponent('.confirm')
    expect(confirm.vm.$props).toMatchObject({ open: true })
    expect(confirm.attributes('data-msg')).toBe('roles.takeover.msg:Lea')
    confirm.vm.$emit('confirm')
    expect(lastClient().sendRole).toHaveBeenCalledWith('role.claim', 'mykey')
    confirm.vm.$emit('update:open', false)
    await push(view({ seats: [seat('Ann', { me: true }), seat('Lea', { moderator: true })], mine: 1 }))
    expect(w.findComponent('.confirm').vm.$props).toMatchObject({ open: false })
  })

  it('names an anonymous leader and has nothing to claim without a key', async () => {
    S.invite = { kind: 'encrypted', ring: ring({ facilitatorSecret: 's' }) }
    const w = await live(view({ seats: [seat('Ann', { me: true }), seat('', { moderator: true })] }))
    expect(w.find('.confirm').attributes('data-msg')).toBe('roles.takeover.msg:common.anonymous')
    w.findComponent('.confirm').vm.$emit('confirm')
    expect(lastClient().sendRole).not.toHaveBeenCalled()
  })

  it('does not ask without the facilitator link, when I lead, or when nobody does', async () => {
    const w = await live(view({ seats: [seat('Ann', { me: true }), seat('Lea', { moderator: true })] }))
    expect(w.findComponent('.confirm').vm.$props).toMatchObject({ open: false })
    S.invite = { kind: 'encrypted', ring: ring({ facilitatorSecret: 's' }) }
    const w2 = await live(view({ moderator: true, seats: [seat('Ann', { me: true, moderator: true })] }))
    expect(w2.findComponent('.confirm').vm.$props).toMatchObject({ open: false })
    const w3 = await live(view({ seats: [seat('Ann', { me: true })] }))
    expect(w3.findComponent('.confirm').vm.$props).toMatchObject({ open: false })
  })
})
