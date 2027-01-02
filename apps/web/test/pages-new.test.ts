// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { computed, defineComponent, onBeforeUnmount, onMounted, reactive, ref, watch, h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLONE_KEY } from '../app/utils/clone'
import { NUDGE_KEY } from '../app/utils/sync-nudge'

enableAutoUnmount(afterEach)

vi.mock('../app/components/BrandSky.vue', () => ({ default: { template: '<i class="brand-sky" />' } }))
vi.mock('../app/components/poker/PokerStart.vue', () => ({ default: { template: '<i data-testid="poker-start" />' } }))

const st = vi.hoisted(() => ({ solo: [] as string[] }))
vi.mock('../app/utils/solo', () => ({ markSolo: (id: string) => st.solo.push(id) }))

const stub = (name: string, extra: Record<string, unknown> = {}) =>
  defineComponent({ name, inheritAttrs: true, ...extra, render: () => h('i', { class: name }) })

const toggle = defineComponent({
  name: 'ToggleSwitch',
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit }) =>
    () =>
      h('button', { class: 'toggle', onClick: () => emit('update:modelValue', !p.modelValue) }, String(p.label)),
})
const quick = vi.fn()
const setupForm = defineComponent({
  name: 'BoardSetupForm',
  props: ['step', 'cloneTitle', 'withPasscode', 'themeId', 'prefill', 'series', 'submitLabel'],
  emits: ['update:themeId', 'update:minutes', 'update:format', 'meeting', 'next', 'submit'],
  setup(_, { expose, slots }) {
    expose({ quick })
    return () => h('div', { class: 'form' }, slots['after-format']?.())
  },
})
const editor = defineComponent({
  name: 'AgendaEditor',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  render: () => h('i'),
})
const picker = defineComponent({
  name: 'CarryOverPicker',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  render: () => h('i'),
})
const stubs = {
  Icon: true,
  NuxtLink: { template: '<a><slot /></a>' },
  AmbientLayer: true,
  BrandMark: true,
  ProfileButton: true,
  KindSwitch: true,
  RecentBoards: stub('RecentBoards'),
  ModeEscape: true,
  LegalLinks: true,
  ToggleSwitch: toggle,
  BoardSetupForm: setupForm,
  AgendaEditor: editor,
  CarryOverPicker: picker,
}

const seen = { head: [] as string[], share: [] as string[] }
const ui = {
  settings: reactive<{ s: Record<string, unknown>; patch: ReturnType<typeof vi.fn> }>({ s: {}, patch: vi.fn() }),
  theme: { themeId: 'classic', theme: {}, use: vi.fn() },
  recents: reactive<{ items: unknown[]; touch: ReturnType<typeof vi.fn> }>({ items: [], touch: vi.fn() }),
  route: reactive<{ query: Record<string, string> }>({ query: {} }),
  router: { push: vi.fn() },
  vaultSet: vi.fn(),
  team: {} as Record<string, unknown>,
}
const mkTeam = () => ({
  current: undefined as { id: string } | undefined,
  teams: [] as { id: string; name: string; emoji: string }[],
  carry: [] as unknown[],
  defs: {} as Record<string, unknown>,
  carryActions(): unknown[] {
    return this.carry
  },
  defaultsOf(id: string) {
    return this.defs[id]
  },
  suggestTitle: () => 'Next',
  seriesOf: () => [],
  projects: () => ['p1'],
  create: vi.fn((name: string) => ({ id: 'new-' + name, name })),
  ensureTeam: vi.fn(() => ({ id: 'ensured' })),
  assign: vi.fn(),
  remember: vi.fn(),
})
let team: ReturnType<typeof mkTeam>

const globals: Record<string, unknown> = {
  computed,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
  defineAsyncComponent: ({ loader: f }: { loader: () => Promise<{ default: unknown }> }) =>
    defineComponent({
      setup() {
        void f()
        return () => h('i', { 'data-testid': 'poker-start' })
      },
    }),
  useT: () => ({ t: (k: string, p?: { n?: number; team?: string }) => (p ? `${k}:${p.n ?? p.team}` : k) }),
  useThemeStore: () => ui.theme,
  useSetupAgentTools: () => {},
  useSettingsStore: () => ui.settings,
  useRouter: () => ui.router,
  useRoute: () => ui.route,
  useRecentsStore: () => ui.recents,
  useTeamStore: () => team,
  useHead: (h: { title: { value: string } }) => seen.head.push(h.title.value),
  useShareText: (f: () => string) => seen.share.push(f()),
  useNuxtApp: () => ({ $ports: { vault: { set: ui.vaultSet } } }),
  themeText: () => ({ hero: 'HERO' }),
}

const mountPage = async (): Promise<VueWrapper> => {
  const page = (await import('../app/pages/new.vue')).default
  const w = mount(page, { global: { stubs, config: { globalProperties: { themeText: () => ({ hero: 'HERO' }) } } } })
  await flushPromises()
  return w
}
const form = (w: VueWrapper) => w.findComponent({ name: 'BoardSetupForm' })
const agendaOf = (w: VueWrapper) =>
  w.findComponent({ name: 'AgendaEditor' }).props('modelValue') as {
    phases: { kind: string }[]
    enabled: boolean
  }
const initKey = () => Object.keys(sessionStorage).find((k) => k.startsWith('retroboard:init:'))!

beforeEach(() => {
  team = mkTeam()
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
  ui.settings.s = { uiMode: 'advanced' }
  ui.route.query = {}
  ui.recents.items = []
  st.solo.length = 0
  seen.head.length = 0
  seen.share.length = 0
  sessionStorage.clear()
  vi.clearAllMocks()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('mount and clone prefill', () => {
  it('renders the simple form with the default theme', async () => {
    ui.settings.s = { uiMode: 'simple', defaultTheme: 'ocean' }
    const w = await mountPage()
    expect(ui.theme.use).toHaveBeenCalledWith('ocean', false)
    expect(w.find('[data-testid="new-simple-note"]').text()).toBe('new.simple.note')
    expect(w.find('[data-testid="new-steps"]').exists()).toBe(false)
    expect(w.find('.lede').text()).toBe('HERO')
    expect(form(w).props('step')).toBeNull()
    expect(seen.head).toEqual(['new.pageTitle'])
    expect(seen.share).toEqual(['new.pageTitle'])
  })

  it('falls back to a date-suggested theme', async () => {
    ui.settings.s = { uiMode: 'simple' }
    await mountPage()
    expect(ui.theme.use).toHaveBeenCalledWith(expect.any(String), false)
  })

  it('shows the poker start for ?kind=poker and follows the query', async () => {
    ui.route.query = { kind: 'poker' }
    const w = await mountPage()
    expect(w.find('[data-testid="poker-start"]').exists()).toBe(true)
    ui.route.query = {}
    await flushPromises()
    expect(w.find('[data-testid="new-title"]').exists()).toBe(true)
    ui.route.query = { kind: 'poker' }
    await flushPromises()
    expect(w.find('[data-testid="new-title"]').exists()).toBe(false)
  })

  it('applies a clone with actions and agenda', async () => {
    ui.route.query = { clone: '1' }
    sessionStorage.setItem(
      CLONE_KEY,
      JSON.stringify({
        kind: 'actions',
        title: 'T',
        themeId: 'forest',
        actions: [{ text: 'a' }],
        columns: [{ id: 'c' }],
        agenda: { phases: [{ kind: 'write', ms: 1 }], rules: false, autoPublish: false, chain: false },
      }),
    )
    const w = await mountPage()
    expect(ui.theme.use).toHaveBeenCalledWith('forest', false)
    expect(w.find('[data-testid="clone-banner"]').text()).toContain('clone.banner.actions')
    expect(form(w).props('cloneTitle')).toBe('T')
    expect(sessionStorage.getItem(CLONE_KEY)).toBeNull()
    expect(agendaOf(w).phases).toEqual([{ kind: 'write', ms: 1 }])
    form(w).vm.$emit('submit', { title: 'x', themeId: 'forest', templateId: 'retro' })
    await flushPromises()
    const init = JSON.parse(sessionStorage.getItem(initKey())!)
    expect(init.importActions).toEqual([{ text: 'a' }])
    expect(init.columns).toEqual([{ id: 'c' }])
    expect(init.agenda.phases).toEqual([{ kind: 'write', ms: 1 }])
  })

  it('shows the structure banner for a plain clone without actions or agenda', async () => {
    ui.route.query = { clone: '1' }
    sessionStorage.setItem(CLONE_KEY, JSON.stringify({ kind: 'structure', title: 'S', actions: [] }))
    const w = await mountPage()
    expect(w.find('[data-testid="clone-banner"]').text()).toContain('clone.banner')
    expect(w.find('[data-testid="clone-banner"]').text()).not.toContain('actions')
    expect(ui.theme.use).toHaveBeenCalledWith(expect.any(String), false)
  })

  it('ignores a stored clone without ?clone, and survives bad JSON', async () => {
    sessionStorage.setItem(CLONE_KEY, '{"title":"X"}')
    let w = await mountPage()
    expect(w.find('[data-testid="clone-banner"]').exists()).toBe(false)
    ui.route.query = { clone: '1' }
    sessionStorage.setItem(CLONE_KEY, '{bad')
    w = await mountPage()
    expect(w.find('[data-testid="clone-banner"]').exists()).toBe(false)
  })
})

describe('team defaults', () => {
  it('applies the team theme and agenda and reacts to a team change', async () => {
    team.teams = [
      { id: 'a', name: 'A', emoji: '🙂' },
      { id: 'b', name: 'B', emoji: '🙃' },
    ]
    team.current = { id: 'a' }
    team.defs = {
      a: {
        themeId: 'mint',
        templateId: 'start-stop-continue',
        agenda: { phases: [{ kind: 'write', ms: 5 }], rules: true },
      },
      b: { agenda: undefined },
    }
    const w = await mountPage()
    expect(ui.theme.use).toHaveBeenCalledWith('mint', false)
    expect(agendaOf(w).phases).toEqual([{ kind: 'write', ms: 5 }])
    expect(form(w).props('prefill')).toMatchObject({ key: 'a', templateId: 'start-stop-continue', title: 'Next' })
    expect(w.find('[data-testid="new-quick"]').text()).toContain('new.quick.hint:A')
    await w.find('[data-testid="quick-start"]').trigger('click')
    expect(quick).toHaveBeenCalledTimes(1)
    ui.theme.use.mockClear()
    await w.find('[data-testid="team-select"]').setValue('b')
    expect(ui.theme.use).not.toHaveBeenCalled()
  })

  it('keeps the carried actions when the team changes in advanced mode', async () => {
    team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
    team.carry = [{ text: 'old' }]
    const w = await mountPage()
    await w.find('[data-testid="team-select"]').setValue('a')
    w.findComponent({ name: 'CarryOverPicker' }).vm.$emit('update:modelValue', [{ text: 'picked' }])
    await w.find('[data-testid="team-select"]').setValue('__new')
    form(w).vm.$emit('submit', { title: 't', themeId: 'x', templateId: 'retro' })
    await flushPromises()
    expect(JSON.parse(sessionStorage.getItem(initKey())!).importActions).toEqual([{ text: 'picked' }])
  })

  it('does nothing for a team without a profile and hides quick start', async () => {
    team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
    team.current = { id: 'a' }
    const w = await mountPage()
    expect(w.find('[data-testid="new-quick"]').exists()).toBe(false)
    expect(form(w).props('prefill')).toEqual({ key: 'a', title: 'Next' })
  })

  it('does not re-apply team defaults over a clone', async () => {
    ui.route.query = { clone: '1' }
    sessionStorage.setItem(CLONE_KEY, JSON.stringify({ kind: 'structure', title: 'S' }))
    team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
    team.defs = { a: { themeId: 'mint' } }
    const w = await mountPage()
    ui.theme.use.mockClear()
    await w.find('[data-testid="team-select"]').setValue('a')
    expect(ui.theme.use).not.toHaveBeenCalled()
  })

  it('a linked format wins over the team default', async () => {
    ui.route.query = { format: 'start-stop-continue' }
    team.defs = { __new: { templateId: 'other' } }
    const w = await mountPage()
    expect(form(w).props('prefill')).toMatchObject({ templateId: 'start-stop-continue', linked: true })
    ui.route.query = { format: 'nope' }
    await flushPromises()
    expect(form(w).props('prefill').linked).toBeUndefined()
    expect(form(w).props('prefill').templateId).toBe('other')
  })
})

describe('simple mode extras', () => {
  beforeEach(() => {
    ui.settings.s = { uiMode: 'simple' }
  })

  it('brings the open actions of the team on demand', async () => {
    team.carry = [{ text: 'old' }]
    const w = await mountPage()
    const offer = w.find('[data-testid="carry-offer"]')
    expect(offer.text()).toBe('carry.offer:1')
    await offer.trigger('click')
    await offer.trigger('click')
    await offer.trigger('click')
    form(w).vm.$emit('submit', { title: 't', themeId: 'x', templateId: 'retro' })
    await flushPromises()
    expect(JSON.parse(sessionStorage.getItem(initKey())!).importActions).toEqual([{ text: 'old' }])
  })

  it('offers nothing when cloned', async () => {
    ui.route.query = { clone: '1' }
    sessionStorage.setItem(CLONE_KEY, JSON.stringify({ kind: 'structure', title: 'S' }))
    team.carry = [{ text: 'old' }]
    const w = await mountPage()
    expect(w.find('[data-testid="carry-offer"]').exists()).toBe(false)
  })

  it('toggles the agenda and its progress bar', async () => {
    const w = await mountPage()
    expect(w.find('[data-testid="agenda-progress-bar"]').exists()).toBe(true)
    await w.find('[data-testid="agenda-progress-bar"]').trigger('click')
    form(w).vm.$emit('submit', { title: 't', themeId: 'x', templateId: 'retro' })
    await flushPromises()
    expect(JSON.parse(sessionStorage.getItem(initKey())!).agenda.progressBar).toBe(false)
    await w.find('[data-testid="agenda-enabled"]').trigger('click')
    expect(w.find('[data-testid="agenda-progress-bar"]').exists()).toBe(false)
  })

  it('shows the solo switch only when solo and the foot link enables it', async () => {
    const w = await mountPage()
    expect(w.find('[data-testid="new-solo-switch"]').exists()).toBe(false)
    await w.find('[data-testid="solo-new"]').trigger('click')
    expect(w.find('[data-testid="new-solo-switch"]').exists()).toBe(true)
    expect(form(w).props('withPasscode')).toBe(false)
    await w.find('[data-testid="new-solo-switch"]').trigger('click')
    expect(form(w).props('withPasscode')).toBe(true)
  })

  it('resets bring when switching to advanced', async () => {
    team.carry = [{ text: 'old' }]
    const w = await mountPage()
    await w.find('[data-testid="carry-offer"]').trigger('click')
    ui.settings.s = { uiMode: 'advanced' }
    await flushPromises()
    expect(w.find('[data-testid="new-advanced-note"]').exists()).toBe(true)
    ui.settings.s = { uiMode: 'simple' }
    await flushPromises()
    expect(w.findComponent('[data-testid="carry-offer"]').props('modelValue')).toBe(false)
  })
})

describe('advanced stepper', () => {
  it('walks the steps and shows resume + team card', async () => {
    ui.recents.items = [{ id: 'r' }]
    const w = await mountPage()
    expect(w.find('[data-testid="new-resume"]').exists()).toBe(true)
    expect(form(w).props('step')).toBe('team')
    expect(w.find('[data-testid="step-back"]').attributes('disabled')).toBeDefined()
    await w.find('[data-testid="step-next"]').trigger('click')
    expect(form(w).props('step')).toBe('format')
    await w.find('[data-testid="step-back"]').trigger('click')
    expect(form(w).props('step')).toBe('team')
    await w.find('[data-testid="step-back"]').trigger('click')
    expect(form(w).props('step')).toBe('team')
    await w.find('[data-testid="step-review"]').trigger('click')
    expect(w.find('[data-testid="step-next"]').exists()).toBe(false)
    form(w).vm.$emit('next')
    expect(form(w).props('step')).toBe('review')
    await w.find('[data-testid="step-access"]').trigger('click')
    expect(w.find('[data-testid="step-access"]').attributes('aria-current')).toBe('step')
    expect(w.find('[data-testid="step-team"]').attributes('aria-current')).toBeUndefined()
  })

  it('edits the new team name, project and presenter menu', async () => {
    const w = await mountPage()
    expect(w.find('[data-testid="team-name"]').exists()).toBe(true)
    await w.find('[data-testid="team-project"]').setValue(' Apollo ')
    await w.find('[data-testid="new-presenter-switch"]').trigger('click')
    expect(ui.settings.patch).toHaveBeenCalledWith({ presenterHideMenus: true })
    team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
    team.current = undefined
  })

  it('treats a stale current team as no team', async () => {
    team.current = { id: 'gone' }
    const w = await mountPage()
    expect(w.find('[data-testid="new-quick"]').exists()).toBe(false)
  })

  it('shows the existing team without a name field', async () => {
    team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
    team.current = { id: 'a' }
    const w = await mountPage()
    expect(w.find('[data-testid="team-name"]').exists()).toBe(false)
  })

  it('takes agenda, actions and theme updates from the children', async () => {
    const w = await mountPage()
    w.findComponent({ name: 'AgendaEditor' }).vm.$emit('update:modelValue', {
      enabled: false,
      phases: [],
      rules: true,
      autoPublish: true,
    })
    w.findComponent({ name: 'CarryOverPicker' }).vm.$emit('update:modelValue', [{ text: 'z' }])
    form(w).vm.$emit('update:themeId', 'sky')
    await flushPromises()
    expect(ui.theme.use).toHaveBeenCalledWith('sky', false)
    form(w).vm.$emit('submit', { title: 't', themeId: 'x', templateId: 'retro' })
    await flushPromises()
    const init = JSON.parse(sessionStorage.getItem(initKey())!)
    expect(init.agenda).toBeUndefined()
    expect(init.importActions).toEqual([{ text: 'z' }])
  })
})

describe('format, minutes and meeting', () => {
  it('sizes the agenda from the minutes until edited', async () => {
    const w = await mountPage()
    const len = () => agendaOf(w).phases.length
    form(w).vm.$emit('update:minutes', 20)
    await flushPromises()
    const short = len()
    form(w).vm.$emit('update:minutes', 500)
    await flushPromises()
    expect(len()).toBeGreaterThanOrEqual(short)
    w.findComponent({ name: 'AgendaEditor' }).vm.$emit('update:modelValue', {
      ...agendaOf(w),
      phases: [{ kind: 'write' }],
    })
    form(w).vm.$emit('update:minutes', 30)
    form(w).vm.$emit('update:format', 'start-stop-continue')
    await flushPromises()
    expect(agendaOf(w).phases).toEqual([{ kind: 'write' }])
  })

  it('a format with its own agenda brings it and leaving restores the preset', async () => {
    const { getTemplate } = await import('@retroboard/domain')
    const withAgenda = ['backlog-refinement', 'refinement', 'backlog'].find((id) => getTemplate(id)?.agenda)
    const w = await mountPage()
    const base = agendaOf(w).phases
    form(w).vm.$emit('update:format', 'start-stop-continue')
    await flushPromises()
    expect(agendaOf(w).phases).toEqual(base)
    if (withAgenda) {
      form(w).vm.$emit('update:format', withAgenda)
      await flushPromises()
      expect(agendaOf(w).phases).toEqual(getTemplate(withAgenda)!.agenda)
      form(w).vm.$emit('update:minutes', 30)
      form(w).vm.$emit('update:format', 'start-stop-continue')
      await flushPromises()
      expect(agendaOf(w).phases).toEqual(base)
    }
  })

  it('an imported meeting sizes the agenda and arms a reminder', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'))
    const w = await mountPage()
    const before = agendaOf(w).phases.length
    form(w).vm.$emit('meeting', { durationMs: 30 * 60_000, start: Date.now() + 3_600_000 })
    await flushPromises()
    expect(w.find('[data-testid="calendar-sized"]').text()).toContain('calendar.sized:30')
    expect(agendaOf(w).phases.length).toBeGreaterThan(0)
    expect(before).toBeGreaterThan(0)
    expect(w.find('[data-testid="calendar-reminder"]').exists()).toBe(false)
    await vi.runAllTimersAsync()
    expect(w.find('[data-testid="calendar-reminder"]').exists()).toBe(true)
    form(w).vm.$emit('meeting', { durationMs: null, start: null })
    await flushPromises()
    expect(w.find('[data-testid="calendar-sized"]').text()).toContain('calendar.notSized')
    expect(w.find('[data-testid="calendar-reminder"]').exists()).toBe(false)
  })

  it('does not arm a reminder for a meeting already started', async () => {
    vi.useFakeTimers()
    const w = await mountPage()
    form(w).vm.$emit('meeting', { durationMs: 60_000, start: 0 })
    await vi.runAllTimersAsync()
    expect(w.find('[data-testid="calendar-reminder"]').exists()).toBe(false)
  })
})

describe('create', () => {
  const submit = async (w: VueWrapper, over: Record<string, unknown> = {}) => {
    form(w).vm.$emit('submit', { title: 'Sprint', themeId: 'classic', templateId: 'retro', ...over })
    await flushPromises()
  }

  it('creates a new team, stores the vault passcode and opens the board', async () => {
    const w = await mountPage()
    await w.find('[data-testid="team-name"]').setValue('Crew')
    await w.find('[data-testid="team-project"]').setValue('Apollo')
    await submit(w, { passcode: 'pw', maxParticipants: 5, votingEnabled: false })
    expect(team.create).toHaveBeenCalledWith('Crew')
    expect(team.assign).toHaveBeenCalledWith(expect.any(String), 'new-Crew', 'Apollo')
    expect(team.remember).toHaveBeenCalledWith(
      'new-Crew',
      expect.objectContaining({ title: 'Sprint', agenda: expect.any(Object) }),
    )
    const agenda = JSON.parse(sessionStorage.getItem(initKey())!).agenda
    expect(agenda.phases.some((p: { kind: string }) => p.kind === 'vote' || p.kind === 'rank')).toBe(false)
    expect(agenda.autoStart).toBe(true)
    expect(ui.vaultSet).toHaveBeenCalledWith(expect.any(String), 'pw')
    const roomId = initKey().replace('retroboard:init:', '')
    expect(sessionStorage.getItem(`${NUDGE_KEY}:${roomId}`)).toBe('1')
    expect(ui.recents.touch).toHaveBeenCalledWith(roomId, 'Sprint', 'classic', expect.any(String))
    expect(ui.router.push).toHaveBeenCalledWith({
      path: '/boards',
      hash: expect.stringContaining('#') || expect.any(String),
    })
  })

  it('uses the chosen team, ensures one when missing, and tolerates a vault failure', async () => {
    ui.vaultSet.mockRejectedValueOnce(new Error('no'))
    team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
    const w = await mountPage()
    await w.find('[data-testid="team-select"]').setValue('a')
    await submit(w, { passcode: 'pw' })
    expect(team.assign).toHaveBeenLastCalledWith(expect.any(String), 'a', null)
    expect(ui.router.push).toHaveBeenCalledTimes(1)
    team.teams = []
    await submit(w)
    expect(team.assign).toHaveBeenLastCalledWith(expect.any(String), 'ensured', null)
    await w.find('[data-testid="team-select"]').setValue('__new')
    await submit(w)
    expect(team.ensureTeam).toHaveBeenCalledTimes(2)
  })

  it('solo mode skips passcode and participant cap and marks the room', async () => {
    ui.route.query = { solo: '1' }
    const w = await mountPage()
    await submit(w, { passcode: 'pw', maxParticipants: 3 })
    expect(st.solo).toHaveLength(1)
    expect(ui.vaultSet).not.toHaveBeenCalled()
    const hash = (ui.router.push.mock.calls[0]![0] as { hash: string }).hash
    expect(hash).toBeTruthy()
  })

  it('respects agenda flags and survives a failing sessionStorage', async () => {
    const w = await mountPage()
    w.findComponent({ name: 'AgendaEditor' }).vm.$emit('update:modelValue', {
      enabled: true,
      phases: [{ kind: 'write', ms: 1 }],
      rules: false,
      autoPublish: false,
      autoStart: false,
      chain: false,
      progressBar: false,
    })
    await flushPromises()
    await submit(w)
    const agenda = JSON.parse(sessionStorage.getItem(initKey())!).agenda
    expect(agenda).toEqual({
      phases: [{ kind: 'write', ms: 1 }],
      rules: false,
      autoPublish: false,
      chain: false,
      progressBar: false,
    })
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    await submit(w)
    spy.mockRestore()
    expect(ui.router.push).toHaveBeenCalledTimes(2)
  })
})
