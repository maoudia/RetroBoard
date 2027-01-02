// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mount } from '@vue/test-utils'
import { stickyColor } from '../../../packages/themes/src/sticky'
import { studio } from '../../../packages/themes/src/studio'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { onMounted } from 'vue'

vi.mock('@fontsource-variable/mona-sans/index.css', () => ({}))
afterEach(() => vi.unstubAllGlobals())

const app = join(__dirname, '..', 'app')
const read = (f: string) => readFileSync(join(app, f), 'utf8')

describe('the material of the brand (change maoudia-brand-family)', () => {
  it('BrandSky pins the brand theme when its page mounts, and marks the page for the shared CSS', async () => {
    const useLandingTheme = vi.fn()
    vi.stubGlobal('onMounted', onMounted)
    vi.stubGlobal('useLandingTheme', useLandingTheme)
    const { default: BrandSky } = await import('../app/components/BrandSky.vue')
    const w = mount(BrandSky)
    expect(useLandingTheme).toHaveBeenCalledOnce()
    expect(w.classes()).toContain('brand-sky')
    expect(w.attributes()).toHaveProperty('hidden')
  })

  it.each([
    'components/SecurityPage.vue',
    'components/LegalPage.vue',
    'components/ServicePage.vue',
    'components/FormatPage.vue',
    'components/WhatsNewPage.vue',
    'components/poker/PokerLanding.vue',
    'pages/check.vue',
  ])('%s wears the brand, not the theme of a board', (f) => expect(read(f)).toContain('<BrandSky />'))

  it('the first paint stands in for Studio with its own values', () => {
    const css = readFileSync(join(__dirname, '../../../packages/ui/src/material.css'), 'utf8')
    const [light, dark] = css.split('html:not([data-theme]) {').slice(1)
    const rgb = (h: string) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ')})`
    const keys = {
      bg: 'bg',
      bg2: 'bg2',
      surface: 'surface',
      text: 'text',
      muted: 'muted',
      accent: 'accent',
      'accent-ink': 'accentInk',
      accent2: 'accent2',
    } as const
    for (const [name, key] of Object.entries(keys)) {
      expect(light, name).toContain(`--${name}: ${rgb(studio.tokens[key]!)};`)
      expect(dark, name).toContain(`--${name}: ${rgb(studio.alt[key]!)};`)
    }
    // The notes of the landing demo and the corners: without them a slow connection shows a demo with no colour.
    for (const i of [0, 1, 2, 3, 5]) {
      expect(light, `note ${i}`).toContain(`--note-${i}: ${rgb(stickyColor(i, 'light'))};`)
      expect(dark, `note ${i}`).toContain(`--note-${i}: ${rgb(stickyColor(i, 'dark'))};`)
    }
    expect(light).toContain(`--r-card: ${studio.radius.card}px;`)
    expect(light).toContain(`--r-control: ${studio.radius.control}px;`)
  })
})

describe('LandingFeatureArt', () => {
  it.each(['live', 'private', 'podium', 'export'])(
    'draws %s in the two colours of the brand, hidden from assistive technology',
    async (kind) => {
      const { default: Art } = await import('../app/components/LandingFeatureArt.vue')
      const w = mount(Art, { props: { kind } })
      expect(w.attributes('aria-hidden')).toBe('true')
      expect(w.html()).toContain('var(--person)')
      expect(w.html()).toContain('var(--agent)')
      expect(w.html()).not.toContain('style=')
    },
  )
})
