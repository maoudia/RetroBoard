// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { isRef, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEMPLATES } from '@retroboard/domain'
import { THEMES } from '@retroboard/themes'
import { Icon, stubVue } from './components-cov-root-5-env'
import AmbientLayer from '../app/components/AmbientLayer.vue'
import FormatPage from '../app/components/FormatPage.vue'
import LandingThemeCard from '../app/components/LandingThemeCard.vue'

enableAutoUnmount(afterEach)
const NuxtLink = { props: ['to'], template: '<a :data-to="JSON.stringify(to)"><slot /></a>' }

beforeEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  stubVue()
})

describe('FormatPage', () => {
  const head = vi.fn()
  const resolve = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(resolve)
      : isRef(v)
        ? v.value
        : v && typeof v === 'object'
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)]))
          : v
  beforeEach(() => {
    head.mockReset()
    head.mockImplementation((o) => resolve(o))
    vi.stubGlobal('useHead', head)
    vi.stubGlobal('createError', (o: unknown) => Object.assign(new Error('nf'), o))
  })

  it('renders one format with columns, goals and the other language', () => {
    const id = TEMPLATES[0]!.id
    const w = mount(FormatPage, { props: { lang: 'en', id }, global: { stubs: { Icon, NuxtLink } } })
    expect(w.get('[data-testid="format-name"]').text()).not.toBe('')
    expect(w.findAll('[data-testid="format-column"]').length).toBeGreaterThan(0)
    expect(w.findAll('[data-testid="format-link"]')).toHaveLength(TEMPLATES.length - 1)
    expect(w.get('[data-testid="format-lang"]').attributes('hreflang')).toBe('fr')
    const arg = head.mock.results[0]!.value as { title: string; meta: { name?: string; content: string }[] }
    expect(arg.title).not.toBe('')
    expect(arg.meta.find((m) => m.name === 'description')?.content).toContain(',')
  })

  it('renders the index in french, and the head carries both languages', () => {
    const w = mount(FormatPage, { props: { lang: 'fr' }, global: { stubs: { Icon, NuxtLink } } })
    expect(w.find('[data-testid="formats-index"]').exists()).toBe(true)
    expect(w.findAll('[data-testid="format-link"]')).toHaveLength(TEMPLATES.length)
    const arg = head.mock.results.at(-1)!.value as {
      meta: { property?: string; content: string }[]
      link: { hreflang?: string; href: string }[]
    }
    expect(arg.meta.find((m) => m.property === 'og:locale')?.content).toBe('fr_FR')
    expect(arg.link.map((l) => l.hreflang)).toEqual([undefined, 'fr', 'en', 'x-default'])
  })

  it('answers 404 for an unknown format', () => {
    expect(() =>
      mount(FormatPage, { props: { lang: 'en', id: 'nope' }, global: { stubs: { Icon, NuxtLink } } }),
    ).toThrow('nf')
  })
})

describe('LandingThemeCard', () => {
  const theme = THEMES[0]!
  const mountCard = () =>
    mount(LandingThemeCard, { props: { theme }, global: { mocks: { themeText: () => ({ tagline: 'tag' }) } } })

  beforeEach(() => {
    document.head.innerHTML = ''
  })

  it('adds the swatch rules at runtime when the prerendered tag is missing', () => {
    const useHead = vi.fn()
    vi.stubGlobal('useHead', useHead)
    const w = mountCard()
    expect(useHead).toHaveBeenCalledOnce()
    expect(useHead.mock.calls[0]![0].style[0].innerHTML).toContain(`[data-theme="${theme.id}"]`)
    expect(w.text()).toContain(theme.name)
    expect(w.text()).toContain('tag')
  })

  it('leaves the prerendered tag alone in the browser', () => {
    const useHead = vi.fn()
    vi.stubGlobal('useHead', useHead)
    document.head.insertAdjacentHTML('beforeend', '<style data-hid="landing-swatches"></style>')
    mountCard()
    expect(useHead).not.toHaveBeenCalled()
  })

  it('always adds it while prerendering', () => {
    const useHead = vi.fn()
    vi.stubGlobal('useHead', useHead)
    vi.stubGlobal('__server', true)
    document.head.insertAdjacentHTML('beforeend', '<style data-hid="landing-swatches"></style>')
    mountCard()
    expect(useHead).toHaveBeenCalledOnce()
  })
})

describe('AmbientLayer', () => {
  type Ctx = Record<string, ReturnType<typeof vi.fn>>
  let ctx: Ctx
  let frames: ((t: number) => void)[]
  const theme = reactive({ themeId: 'a', theme: { motion: { ambient: 'snow' } } as { motion: { ambient: string } } })
  const settings = reactive({ s: { ambient: true, motion: 'full' } })

  beforeEach(() => {
    ctx = Object.fromEntries(
      ['setTransform', 'clearRect', 'save', 'translate', 'rotate', 'fillText', 'restore'].map((k) => [k, vi.fn()]),
    )
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as never
    frames = []
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('useThemeStore', () => theme)
    vi.stubGlobal('useSettingsStore', () => settings)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    theme.theme.motion.ambient = 'snow'
    settings.s.ambient = true
    document.documentElement.removeAttribute('data-motion')
  })

  /** Frames 40 ms apart, so every particle falls off the screen and is respawned. */
  function runFrames(n: number) {
    for (let i = 0; i < n; i++) frames.pop()?.(1000 + i * 40)
  }

  it('draws particles per frame, skips hidden or too-early frames and recycles escaped ones', async () => {
    const w = mount(AmbientLayer)
    await flushPromises()
    expect(frames).toHaveLength(1)
    frames.pop()!(100)
    expect(ctx.fillText!.mock.calls.length).toBeGreaterThan(0)
    const drawn = ctx.fillText!.mock.calls.length
    frames.pop()!(110)
    expect(ctx.fillText!.mock.calls.length).toBe(drawn)
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    frames.pop()!(500)
    expect(ctx.fillText!.mock.calls.length).toBe(drawn)
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    runFrames(1500)
    expect(ctx.fillText!.mock.calls.length).toBeGreaterThan(drawn)
    window.dispatchEvent(new Event('resize'))
    expect(ctx.setTransform!.mock.calls.length).toBeGreaterThan(1)
    w.unmount()
    expect(cancelAnimationFrame).toHaveBeenCalled()
  })

  it.each(['bats', 'twinkle-all'])('covers every effect (%s)', async (kind) => {
    const { AMBIENT } = await import('../app/utils/ambient')
    const kinds = kind === 'bats' ? ['bats'] : Object.keys(AMBIENT).filter((k) => k !== 'bats')
    for (const k of kinds) {
      theme.theme.motion.ambient = k
      const w = mount(AmbientLayer)
      await flushPromises()
      runFrames(1500)
      w.unmount()
      frames.length = 0
    }
    expect(ctx.fillText!.mock.calls.length).toBeGreaterThan(0)
  })

  it('falls back to a pixel ratio of 1', async () => {
    vi.stubGlobal('devicePixelRatio', 0)
    mount(AmbientLayer)
    await flushPromises()
    expect(ctx.setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0)
  })

  it('restarts when the theme changes and clears when ambient is off', async () => {
    mount(AmbientLayer)
    await flushPromises()
    settings.s.ambient = false
    await flushPromises()
    expect(ctx.clearRect).toHaveBeenCalled()
    settings.s.ambient = true
    theme.themeId = 'b'
    await flushPromises()
    expect(frames.length).toBeGreaterThan(1)
  })

  it('draws nothing for reduced motion, and has no canvas context to clear before mount', async () => {
    document.documentElement.dataset.motion = 'reduced'
    mount(AmbientLayer)
    await flushPromises()
    expect(frames).toHaveLength(0)
    expect(ctx.clearRect).toHaveBeenCalled()
  })

  it('copes with a canvas without 2d context when idle', async () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as never
    theme.theme.motion.ambient = 'none'
    mount(AmbientLayer)
    await flushPromises()
    expect(frames).toHaveLength(0)
  })

  it('uses the accent colour of a tinted effect', async () => {
    document.documentElement.style.setProperty('--accent', '#123456')
    const { AMBIENT } = await import('../app/utils/ambient')
    const tinted = Object.entries(AMBIENT).find(([, s]) => s.tinted)?.[0]
    expect(tinted).toBeDefined()
    theme.theme.motion.ambient = tinted!
    mount(AmbientLayer)
    await flushPromises()
    frames.pop()!(1000)
    expect(ctx.fillText).toHaveBeenCalled()
  })
})
