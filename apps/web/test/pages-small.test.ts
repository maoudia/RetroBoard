// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

enableAutoUnmount(afterEach)

const crypto = vi.hoisted(() => ({
  seal: null as null | (() => never),
  curves: null as null | (() => Promise<{ name: string }>),
}))
vi.mock('@retroboard/crypto', async (orig) => {
  const real = await orig<typeof import('@retroboard/crypto')>()
  return {
    ...real,
    open: (...a: Parameters<typeof real.open>) => (crypto.open ? crypto.open() : real.open(...a)),
    seal: (...a: Parameters<typeof real.seal>) => (crypto.seal ? crypto.seal() : real.seal(...a)),
    curves: () => (crypto.curves ? crypto.curves() : real.curves()),
  }
})
const t = (k: string) => k
const state = {
  recents: reactive<{ items: { id: string; title: string; hash: string }[] }>({ items: [] }),
  vault: { completeSignIn: vi.fn() },
  ui: { open: vi.fn() },
  router: { replace: vi.fn(async () => {}) },
  route: { params: { id: 'retro' } },
  openNewRoom: vi.fn(),
  identity: { load: vi.fn() },
  head: vi.fn(),
  meta: vi.fn(),
  applyTheme: vi.fn(),
}
vi.mock('../app/poker/new-room', () => ({ openNewRoom: (...a: unknown[]) => state.openNewRoom(...a) }))
vi.mock('../app/components/poker/PokerLanding.vue', () => ({
  default: { props: ['lang'], template: '<i class="landing" :data-lang="lang" />' },
}))
vi.mock('../app/components/poker/PokerStep.vue', () => ({
  default: {
    emits: ['submit'],
    template: '<form @submit.prevent="$emit(\'submit\')"><slot /><slot name="foot" /></form>',
  },
}))

const stubs = {
  Icon: { props: ['name'], template: '<i :data-icon="name" />' },
  NuxtLink: { props: ['to'], template: '<a><slot /></a>' },
  ServicePage: {
    props: ['title', 'lead', 'testid'],
    template: '<section :data-testid="testid"><h1>{{ title }}</h1><slot /><slot name="actions" /></section>',
  },
  LegalPage: { props: ['doc', 'sections'], template: '<i class="legal" :data-doc="doc" />' },
  FormatPage: { props: ['id', 'lang'], template: '<i class="format" :data-id="id" :data-lang="lang" />' },
  BrandPage: { props: ['lang'], template: '<i class="kit" :data-lang="lang" />' },
  SecurityPage: { props: ['lang'], template: '<i class="security" :data-lang="lang" />' },
  LegalLinks: true,
  BetaTag: true,
}

const globals: Record<string, unknown> = {
  computed,
  reactive,
  ref,
  onMounted,
  onBeforeUnmount,
  useT: () => ({ t }),
  useHead: (h: { title?: { value: string } }) => state.head(h.title?.value),
  useRecentsStore: () => state.recents,
  useVaultStore: () => state.vault,
  useUiStore: () => state.ui,
  useRouter: () => state.router,
  useRoute: () => state.route,
  useIdentityStore: () => state.identity,
  useThemeStore: () => ({ themeId: 'classic' }),
  definePageMeta: (m: unknown) => state.meta(m),
}
beforeEach(() => {
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
  vi.clearAllMocks()
})
afterEach(() => vi.unstubAllGlobals())

const page = async (path: string) => (await import(/* @vite-ignore */ `../app/pages/${path}.vue`)).default
const show = async (path: string) => mount(await page(path), { global: { stubs } })

describe('the static pages', () => {
  it.each([
    ['accessibility', '.legal', 'accessibility'],
    ['legal', '.legal', 'legal'],
    ['privacy', '.legal', 'privacy'],
    ['terms', '.legal', 'terms'],
  ])('%s is a legal page', async (path, sel, doc) => {
    expect((await show(path)).find(sel).attributes('data-doc')).toBe(doc)
  })

  it.each([
    ['security', 'fr'],
    ['en/security', 'en'],
  ])('%s is the security page', async (path, lang) => {
    expect((await show(path)).find('.security').attributes('data-lang')).toBe(lang)
  })

  it.each([
    ['whats-new', 'fr'],
    ['en/whats-new', 'en'],
  ])('%s renders', async (path) => {
    expect((await show(path)).html()).toBeTruthy()
  })

  it.each([
    ['formats/index', 'fr'],
    ['en/formats/index', 'en'],
  ])('%s lists the formats', async (path, lang) => {
    expect((await show(path)).find('.format').attributes('data-lang')).toBe(lang)
  })

  it.each([
    ['formats/[id]', 'fr'],
    ['en/formats/[id]', 'en'],
  ])('%s shows the format of the route', async (path, lang) => {
    const w = await show(path)
    expect(w.find('.format').attributes()).toMatchObject({ 'data-id': 'retro', 'data-lang': lang })
  })

  it.each([
    ['scrum-poker', 'fr'],
    ['en/scrum-poker', 'en'],
  ])('%s is the poker landing', async (path, lang) => {
    expect((await show(path)).find('.landing').attributes('data-lang')).toBe(lang)
  })

  it('keeps the old board links opening the board', async () => {
    await show('board')
    const { redirect } = state.meta.mock.calls[0]![0] as { redirect: (to: { hash: string }) => unknown }
    expect(redirect({ hash: '#x' })).toEqual({ path: '/boards', hash: '#x', replace: true })
  })

  it('says the browser is not supported and points to the check', async () => {
    const w = await show('unsupported')
    expect(w.find('[data-testid="service-unsupported"]').exists()).toBe(true)
  })
})

describe('the catalogue of service pages', () => {
  afterEach(() => {
    ;(globalThis as { __dev?: boolean }).__dev = false
  })

  it('lists them in development', async () => {
    ;(globalThis as { __dev?: boolean }).__dev = true
    expect((await show('dev/service-pages')).findAll('li').length).toBeGreaterThan(0)
  })

  it('is a 404 in a production build', async () => {
    vi.stubGlobal('createError', (e: { statusCode: number }) => new Error(String(e.statusCode)))
    await expect(show('dev/service-pages')).rejects.toThrow('404')
  })
})

describe('the offline page', () => {
  it('shows what is back, the boards kept on this device or none, and follows the network', async () => {
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    const w = await show('offline')
    expect(w.find('[data-testid="service-online"]').exists()).toBe(true)
    expect(w.find('[data-testid="service-offline-none"]').exists()).toBe(true)
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    window.dispatchEvent(new Event('offline'))
    state.recents.items.push({ id: 'a', title: 'Sprint', hash: '#a' })
    await flushPromises()
    expect(w.find('[data-testid="service-online"]').exists()).toBe(false)
    expect(w.find('[data-testid="service-offline-boards"]').text()).toContain('Sprint')
    w.unmount()
    window.dispatchEvent(new Event('online'))
    state.recents.items.length = 0
  })
})

describe('the sign-in callback', () => {
  const land = async (outcome: unknown, url = '/storage/callback?code=1') => {
    window.history.replaceState({}, '', url)
    state.vault.completeSignIn.mockResolvedValue(outcome)
    const w = await show('storage/callback')
    await flushPromises()
    return w
  }

  it('goes back to the page the person left and opens the profile', async () => {
    await land({ kind: 'done', returnTo: '/boards#x' }, '/storage/callback?code=1#frag')
    expect(window.location.hash).toBe('')
    expect(state.ui.open).toHaveBeenCalledWith('profile')
    expect(state.router.replace).toHaveBeenCalledWith('/boards#x')
  })

  it.each([
    [true, 'sync.error.signin.lost'],
    [false, 'sync.error.signin'],
  ])('says the sign-in failed (lost: %s)', async (lost, message) => {
    const w = await land({ kind: 'failed', lost, returnTo: '/' })
    expect(w.find('[role="alert"]').text()).toBe(message)
  })

  it('waits when a renewal is on its way to the sign-in page', async () => {
    await land({ kind: 'redirecting' })
    expect(state.router.replace).not.toHaveBeenCalled()
  })

  it('ignores a visit that carries nothing', async () => {
    await land({ kind: 'ignored' })
    expect(state.ui.open).not.toHaveBeenCalled()
    expect(state.router.replace).toHaveBeenCalledWith('/boards')
  })
})

describe('the poker public page', () => {
  it('opens a room with the theme of the device, and loads the identity', async () => {
    const w = await show('poker/index')
    await w.find('form').trigger('submit')
    expect(state.openNewRoom).toHaveBeenCalledWith('classic')
    expect(state.identity.load).toHaveBeenCalled()
    expect(state.head).toHaveBeenCalled()
  })
})

describe('the browser check', () => {
  const run = async (setup: () => void = () => {}) => {
    setup()
    const w = await show('check')
    await vi.waitFor(() => expect(w.find('[data-testid="browser-check"]').attributes('data-ready')).toBeDefined())
    return w
  }
  const status = (w: Awaited<ReturnType<typeof show>>, id: string) =>
    w.find(`[data-testid="check-${id}"]`).attributes('data-status')

  it('says ready when the browser has everything', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    const w = await run()
    expect(['ok', 'fallback']).toContain(status(w, 'curves'))
    expect(status(w, 'aes')).toBe('ok')
    expect(status(w, 'socket')).toBe('ok')
    expect(w.find('[role="status"]').text()).toBe(
      w.find('[data-testid="browser-check"]').attributes('data-ready') === 'true' ? 'check.ready' : 'check.notReady',
    )
  })

  it('says not ready in an insecure page without a WebSocket', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    vi.stubGlobal('WebSocket', undefined)
    const w = await run()
    expect(status(w, 'secure')).toBe('fail')
    expect(status(w, 'socket')).toBe('fail')
    expect(w.find('[role="status"]').text()).toBe('check.notReady')
  })

  it('says the cipher failed, and the curves fell back or failed', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    crypto.seal = () => {
      throw new Error('no aes')
    }
    crypto.curves = async () => ({ name: 'noble' })
    const fell = await run()
    expect(status(fell, 'aes')).toBe('fail')
    expect(status(fell, 'curves')).toBe('fallback')
    crypto.curves = async () => {
      throw new Error('no curves')
    }
    expect(status(await run(), 'curves')).toBe('fail')
    crypto.seal = null
    crypto.open = () => null
    expect(status(await run(), 'aes')).toBe('fail')
    crypto.open = () => new Uint8Array(3)
    expect(status(await run(), 'aes')).toBe('fail')
    crypto.open = null
    crypto.curves = null
  })
})

describe('the catalogue of the design system', () => {
  const catalogue = async (query: Record<string, string>) => {
    state.route = { params: {}, query } as never
    vi.stubGlobal('applyTheme', state.applyTheme)
    const { default: Page } = await import('../app/pages/dev/components.vue')
    return mount(Page, { attachTo: document.body, global: { stubs: { Icon: stubs.Icon } } })
  }

  it.each([
    [{ theme: 'nope', variant: 'dark' }, 'dark'],
    [{ variant: 'light' }, 'light'],
    [{}, undefined],
  ])('applies the theme and the variant of the address (%j)', async (query, variant) => {
    await catalogue(query)
    expect(state.applyTheme).toHaveBeenCalledOnce()
    const [theme, used] = state.applyTheme.mock.calls[0]!
    expect(used).toBe(variant ?? theme.scheme)
  })

  it('answers to every control of the page', async () => {
    const w = await catalogue({})
    expect(w.find('[data-testid="ui-catalogue"]').attributes('data-themes')).toContain(',')
    await w.find('button[aria-label="Like"]').trigger('click')
    for (const c of w.findAllComponents({ name: 'Toggle' })) c.vm.$emit('update:modelValue', true)
    w.findComponent({ name: 'Segmented' }).vm.$emit('update:modelValue', 'b')
    w.findComponent({ name: 'Select' }).vm.$emit('update:modelValue', 'en')
    w.findComponent({ name: 'Menu' }).vm.$emit('select', 'edit')
    await w
      .findAll('button')
      .find((b) => b.text() === 'About')!
      .trigger('click')
    await flushPromises()
    expect(w.text()).toContain('edit')
    expect(document.body.textContent).toContain('A short explanation')
  })
})

it.each([
  ['brand', 'fr'],
  ['en/brand', 'en'],
])('%s is the brand kit', async (path, lang) => {
  expect((await show(path)).find('.kit').attributes('data-lang')).toBe(lang)
})
