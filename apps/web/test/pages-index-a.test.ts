// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

enableAutoUnmount(afterEach)

const pqFlag = vi.hoisted(() => ({ on: true }))
vi.mock('@retroboard/crypto', () => ({
  get POST_QUANTUM_SHIPPED() {
    return pqFlag.on
  },
}))
vi.mock('../app/utils/invite', () => ({ inviteFromHash: (h: string) => (h === '#ok' ? { kind: 'x' } : null) }))
vi.mock('@fontsource-variable/inter/index.css', () => ({}))

const state = {
  locale: ref('en'),
  router: { push: vi.fn() },
  route: reactive({ hash: '' }),
  recents: reactive<{ items: unknown[] }>({ items: [] }),
  identity: { name: 'Ada', load: vi.fn() },
  byCode: { state: ref('idle'), number: ref('42'), join: vi.fn(), cancel: vi.fn() },
  cursors: true,
}

const stubs = {
  Icon: true,
  NuxtLink: { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' },
  BrandMark: true,
  LocaleSwitch: true,
  ProfileButton: true,
  LazyTeamJoin: { template: '<i class="team-join" />' },
  BetaTag: { template: '<i class="beta" />' },
  JoinScanner: { emits: ['found'], template: '<i class="scanner" @click="$emit(\'found\', \'#scan\')" />' },
  TeamSwitcher: true,
  RecentBoards: true,
  LandingHeroMock: true,
  LandingThemeCard: { props: ['theme'], template: '<i class="theme-card" :data-group="theme.group" />' },
  LazyLandingWalkthrough: true,
  FeedbackLinks: true,
  LegalLinks: true,
}

const globals: Record<string, unknown> = {
  computed,
  reactive,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
  useT: () => ({ t: (k: string) => k, locale: state.locale }),
  useHead: vi.fn(),
  useShareText: vi.fn(),
  useRouter: () => state.router,
  useRoute: () => state.route,
  useRecentsStore: () => state.recents,
  useSetupAgentTools: vi.fn(),
  useJoinByCode: () => state.byCode,
  useIdentityStore: () => state.identity,
  cursorsEnabled: () => state.cursors,
}

async function load() {
  return (await import('../app/pages/index.vue')).default
}
const mountPage = async () => mount(await load(), { global: { stubs, mocks: { cursorsEnabled: () => state.cursors } } })

beforeEach(() => {
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
  vi.clearAllMocks()
  state.locale.value = 'en'
  state.route.hash = ''
  state.recents.items = []
  state.byCode.state.value = 'idle'
  state.cursors = true
  pqFlag.on = true
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

describe('landing head', () => {
  it('sets the title and the share text from the dictionary', async () => {
    await mountPage()
    const head = vi.mocked(globals.useHead as (h: unknown) => void).mock.calls[0]?.[0] as { title: { value: string } }
    expect(head.title.value).toBe('landing.title')
    const share = vi.mocked(globals.useShareText as (g: () => string) => void).mock.calls[0]?.[0] as () => string
    expect(share()).toBe('landing.title')
  })
})

describe('landing join', () => {
  it('rejects a link without a valid invite', async () => {
    const w = await mountPage()
    await w.get('[data-testid=join-input]').setValue('nonsense')
    await w.get('[data-testid=join-form]').trigger('submit')
    expect(w.find('[data-testid=join-error]').exists()).toBe(true)
    expect(state.router.push).not.toHaveBeenCalled()
    await w.get('[data-testid=join-input]').trigger('input')
    expect(w.find('[data-testid=join-error]').exists()).toBe(false)
  })

  it('rejects a hash that is not an invite', async () => {
    const w = await mountPage()
    await w.get('[data-testid=join-input]').setValue('x#bad')
    await w.get('[data-testid=join-form]').trigger('submit')
    expect(w.find('[data-testid=join-error]').exists()).toBe(true)
  })

  it('opens a board link and a poker room link', async () => {
    const w = await mountPage()
    await w.get('[data-testid=join-input]').setValue(' https://x/boards#ok ')
    await w.get('[data-testid=join-form]').trigger('submit')
    expect(state.router.push).toHaveBeenLastCalledWith({ path: '/boards', hash: '#ok' })
    await w.get('[data-testid=join-input]').setValue('https://x/poker/room#ok')
    await w.get('[data-testid=join-form]').trigger('submit')
    expect(state.router.push).toHaveBeenLastCalledWith({ path: '/poker/room', hash: '#ok' })
  })

  it('knocks with a short code and routes to the returned link', async () => {
    state.byCode.join.mockResolvedValueOnce('/boards#abc')
    const w = await mountPage()
    await w.get('[data-testid=join-input]').setValue('rb-7kq2m9')
    await w.get('[data-testid=join-form]').trigger('submit')
    await flushPromises()
    expect(state.identity.load).toHaveBeenCalled()
    expect(state.byCode.join).toHaveBeenCalledWith('rb-7kq2m9', 'Ada')
    expect(state.router.push).toHaveBeenCalledWith({ path: '/boards', hash: '#abc' })
  })

  it('routes a short code to a poker room and stays put without a link', async () => {
    state.byCode.join.mockResolvedValueOnce('/poker/room#p').mockResolvedValueOnce(null)
    const w = await mountPage()
    await w.get('[data-testid=join-input]').setValue('RB-7KQ2M9')
    await w.get('[data-testid=join-form]').trigger('submit')
    await flushPromises()
    expect(state.router.push).toHaveBeenCalledWith({ path: '/poker/room', hash: '#p' })
    state.router.push.mockClear()
    await w.get('[data-testid=join-form]').trigger('submit')
    await flushPromises()
    expect(state.router.push).not.toHaveBeenCalled()
  })

  it('shows the by-code state, the number and cancels', async () => {
    state.byCode.state.value = 'waiting'
    const w = await mountPage()
    expect(w.get('[data-testid=join-number]').text()).toBe('42')
    await w.get('[data-testid=join-cancel]').trigger('click')
    expect(state.byCode.cancel).toHaveBeenCalled()
    state.byCode.state.value = 'connecting'
    await flushPromises()
    expect(w.find('[data-testid=join-cancel]').exists()).toBe(true)
    state.byCode.state.value = 'denied'
    await flushPromises()
    expect(w.get('[data-testid=join-code-state]').text()).toContain('landing.join.denied')
  })

  it('opens a scanned QR code', async () => {
    const w = await mountPage()
    await w.get('.scanner').trigger('click')
    expect(state.router.push).toHaveBeenCalledWith({ path: '/boards', hash: '#scan' })
  })
})

describe('landing hero', () => {
  it('opens the solo flow', async () => {
    const w = await mountPage()
    await w.get('[data-testid=solo]').trigger('click')
    expect(state.router.push).toHaveBeenCalledWith({ path: '/new', query: { solo: '1' } })
  })

  it('switches kind, persists it and hides solo for poker', async () => {
    const w = await mountPage()
    expect(w.find('.beta').exists()).toBe(false)
    await w.get('[data-testid=kind-poker]').trigger('click')
    expect(localStorage.getItem('retroboard:landing:kind')).toBe('poker')
    expect(w.find('[data-testid=solo]').exists()).toBe(false)
    expect(w.find('.beta').exists()).toBe(true)
    expect(w.get('[data-testid=hero-create]').attributes('data-to')).toContain('poker')
    await w.get('[data-testid=kind-retro]').trigger('click')
    expect(w.get('[data-testid=hero-create]').attributes('data-to')).toBe('"/new"')
  })

  it('survives a storage that throws when picking', async () => {
    const w = await mountPage()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('private')
    })
    await w.get('[data-testid=kind-poker]').trigger('click')
    expect(w.find('[data-testid=solo]').exists()).toBe(false)
    spy.mockRestore()
  })

  it('restores the stored poker kind once mounted', async () => {
    localStorage.setItem('retroboard:landing:kind', 'poker')
    const w = await mountPage()
    expect(w.find('[data-testid=solo]').exists()).toBe(false)
  })

  it('falls back to retro when storage cannot be read', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('private')
    })
    const w = await mountPage()
    expect(w.find('[data-testid=solo]').exists()).toBe(true)
    spy.mockRestore()
  })

  it('tilts the stage with the pointer and resets on leave', async () => {
    const w = await mountPage()
    const stage = w.get('.stage')
    vi.spyOn(stage.element, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 100,
      height: 100,
    } as DOMRect)
    expect(w.get('.tilt').attributes('style')).toBeUndefined()
    await stage.trigger('pointermove', { clientX: 100, clientY: 100 })
    expect(w.get('.tilt').attributes('style')).toContain('rotateX(-2.5deg) rotateY(3.5deg)')
    await stage.trigger('pointerleave')
    expect(w.get('.tilt').attributes('style')).toBeUndefined()
  })
})

describe('landing sections', () => {
  it('opens the team join dialog for a #team= hash, also when it arrives later', async () => {
    state.route.hash = '#team=abc'
    const w = await mountPage()
    expect(w.find('.team-join').exists()).toBe(true)
    const w2 = await mountPage()
    expect(w2.exists()).toBe(true)
  })

  it('opens the dialog when the hash changes after mount, ignores other hashes', async () => {
    const w = await mountPage()
    state.route.hash = '#other'
    await flushPromises()
    expect(w.find('.team-join').exists()).toBe(false)
    state.route.hash = '#team=x'
    await flushPromises()
    expect(w.find('.team-join').exists()).toBe(true)
  })

  it('localises links by locale', async () => {
    const en = await mountPage()
    expect(en.get('[data-testid=link-security]').attributes('href')).toBe('/en/security')
    expect(en.get('[data-testid=link-poker-about]').attributes('href')).toBe('/en/scrum-poker')
    expect(en.get('[data-testid=link-whats-new]').attributes('href')).toBe('/en/whats-new')
    expect(en.get('[data-testid=link-guide]').attributes('href')).toBe('/guide/en/')
    state.locale.value = 'fr'
    const fr = await mountPage()
    expect(fr.get('[data-testid=link-security]').attributes('href')).toBe('/security')
    expect(fr.get('[data-testid=link-poker-about]').attributes('href')).toBe('/scrum-poker')
    expect(fr.get('[data-testid=link-whats-new]').attributes('href')).toBe('/whats-new')
  })

  it('shows recents only when there are some', async () => {
    const w = await mountPage()
    expect(w.find('[data-testid=landing-recents]').exists()).toBe(false)
    state.recents.items = [{ id: 'a' }]
    await flushPromises()
    expect(w.find('[data-testid=landing-recents]').exists()).toBe(true)
  })

  it('renders the cursors card only when enabled', async () => {
    const on = await mountPage()
    expect(on.html()).toContain('landing.f.cursors.h')
    state.cursors = false
    const off = await mountPage()
    expect(off.html()).not.toContain('landing.f.cursors.h')
  })

  it('renders the post-quantum blocks only when the build ships them', async () => {
    const on = await mountPage()
    expect(on.find('[data-testid=landing-pq]').exists()).toBe(true)
    expect(on.find('[data-testid=hero-pq-badge]').exists()).toBe(true)
    pqFlag.on = false
    const off = await mountPage()
    expect(off.find('[data-testid=landing-pq]').exists()).toBe(false)
    expect(off.find('[data-testid=hero-pq-badge]').exists()).toBe(false)
  })

  it('filters theme cards by tab', async () => {
    const w = await mountPage()
    const pro = w.findAll('.theme-card')
    expect(pro.length).toBeGreaterThan(0)
    expect(pro.every((c) => c.attributes('data-group') === 'pro')).toBe(true)
    await w.get('[data-testid=lp-tab-fun]').trigger('click')
    await flushPromises()
    const fun = w.findAll('.theme-card')
    expect(fun.length).toBeGreaterThan(0)
    expect(fun.every((c) => c.attributes('data-group') === 'fun')).toBe(true)
    await w.get('[data-testid=lp-tab-pro]').trigger('click')
    expect(w.get('[data-testid=lp-tab-pro]').attributes('aria-selected')).toBe('true')
  })
})
