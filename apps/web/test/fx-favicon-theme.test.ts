// @vitest-environment happy-dom
import { nextTick } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { THEMES, type CelebrationId } from '@retroboard/themes'
import { type Loose, nuxtEnv } from './nuxt-env'
import { browserFaviconHost } from '../app/utils/favicon'
import { confetti, playCelebration, playCombined, prefersReducedMotion } from '../app/utils/fx'

let fresh: () => void
let frames: (() => void)[] = []
let ctx: Loose | null
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  frames = []
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn))
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  delete document.documentElement.dataset.motion
  document.body.innerHTML = ''
  ctx = {
    scale: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
  }
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never
})
afterEach(() => vi.useRealTimers())

const playOut = () => {
  for (let i = 0; i < 400 && frames.length; i++) frames.shift()!()
}
const look = { colors: ['#111', '#222', '#333', '#444'], label: 'Done' }
const host = () => {
  const h = document.createElement('div')
  document.body.appendChild(h)
  return h
}

describe('prefersReducedMotion', () => {
  it('follows the system and the profile choice', () => {
    expect(prefersReducedMotion()).toBe(false)
    document.documentElement.dataset.motion = 'reduced'
    expect(prefersReducedMotion()).toBe(true)
    delete document.documentElement.dataset.motion
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(prefersReducedMotion()).toBe(true)
  })
})

describe('particles', () => {
  it('draws a confetti burst on its own canvas and removes it when it has faded', () => {
    confetti(10, 20, ['#f00', '#0f0'], 12)
    expect(document.querySelector('canvas[data-celebration="confetti"]')).not.toBeNull()
    playOut()
    expect(document.querySelector('canvas')).toBeNull()
    expect(ctx!.fillRect).toHaveBeenCalled()
  })

  it('does nothing under reduced motion, and cleans up when there is no drawing context', () => {
    document.documentElement.dataset.motion = 'reduced'
    confetti(0, 0, ['#f00'])
    playCombined(['#f00'])
    expect(document.querySelector('canvas')).toBeNull()
    delete document.documentElement.dataset.motion
    ctx = null
    confetti(0, 0, ['#f00'])
    expect(document.querySelector('canvas')).toBeNull()
    ctx = {}
  })

  it('plays the combined burst of what did not fit in the queue', () => {
    playCombined(['#f00'])
    expect(document.querySelector('canvas')).not.toBeNull()
    playOut()
    expect(document.querySelector('canvas')).toBeNull()
  })
})

describe('playCelebration', () => {
  const ids = [...new Set(THEMES.map((t) => t.celebration))] as CelebrationId[]

  it('has an effect for every theme: a canvas for particles, an overlay that goes away otherwise', () => {
    expect(ids.length).toBeGreaterThan(5)
    for (const id of ids) {
      document.body.innerHTML = ''
      const a = host()
      const b = host()
      playCelebration([a, b], id, look)
      const canvases = document.querySelectorAll('canvas').length
      const overlays = document.querySelectorAll('[data-celebration]:not(canvas)').length
      expect(canvases + overlays, id).toBeGreaterThan(0)
      if (['color', 'noel', 'sakura'].includes(id)) expect(canvases, id).toBe(1) // one canvas for the whole screen
      playOut()
      vi.advanceTimersByTime(1300)
      expect(document.querySelectorAll('[data-celebration]').length, id).toBe(0)
      expect([a.style.position, b.style.position], id).toEqual(['', ''])
    }
  })

  it('shows a static check mark for 600 ms under reduced motion, on every host', () => {
    document.documentElement.dataset.motion = 'reduced'
    const a = host()
    const b = host()
    playCelebration([a, b], 'noel', look)
    expect(document.querySelectorAll('[data-celebration="static"]')).toHaveLength(2)
    vi.advanceTimersByTime(700)
    expect(document.querySelectorAll('[data-celebration]')).toHaveLength(0)
  })

  it('falls back to confetti for an unknown id and keeps a positioned host as it is', () => {
    const h = host()
    h.style.position = 'absolute'
    playCelebration([h], 'unknown' as CelebrationId, look)
    expect(document.querySelector('canvas')).not.toBeNull()
    playOut()
    playCelebration([h], 'sticky', look)
    expect(h.style.position).toBe('absolute')
    vi.advanceTimersByTime(1300)
    expect(h.style.position).toBe('absolute')
  })
})

describe('browserFaviconHost', () => {
  const imageStub = (outcome: 'load' | 'error') => {
    class Img {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      width = 0
      height = 0
      set src(_v: string) {
        queueMicrotask(() => (outcome === 'load' ? this.onload?.() : this.onerror?.()))
      }
    }
    vi.stubGlobal('Image', Img)
  }
  const drawing = () => ({
    canvas: { width: 0, height: 0, toDataURL: () => 'data:image/png;base64,xx' },
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
  })

  it('draws a dot with a digit or 9+, once per image, and sets and removes its own link', async () => {
    vi.useRealTimers()
    imageStub('load')
    ctx = drawing()
    const h = browserFaviconHost()
    expect(await h.render('3')).toBe('data:image/png;base64,xx')
    expect(await h.render('9+')).toBe('data:image/png;base64,xx')
    h.setHref('data:x')
    h.setHref('data:y')
    expect(document.querySelectorAll('link[data-attention]')).toHaveLength(1)
    expect((document.querySelector('link[data-attention]') as HTMLLinkElement).href).toContain('data:y')
    h.setHref(null)
    expect(document.querySelector('link[data-attention]')).toBeNull()
    h.setHref(null)
  })

  it('draws nothing when the icon cannot be loaded or there is no canvas', async () => {
    vi.useRealTimers()
    imageStub('error')
    ctx = drawing()
    expect(await browserFaviconHost().render('3')).toBeNull()
    imageStub('load')
    ctx = null
    expect(await browserFaviconHost().render('3')).toBeNull()
  })
})

describe('theme store', () => {
  it('shows the board theme in my light or dark variant, and loads its fonts without blocking', async () => {
    vi.useRealTimers()
    const { useThemeStore } = await import('../app/stores/theme')
    const settings = useSettingsStore()
    const theme = useThemeStore()
    expect(theme.variant).toBe(theme.theme.scheme)
    settings.s.variant = 'dark'
    expect(theme.variant).toBe('dark')
    settings.s.variant = 'light'
    expect(theme.variant).toBe('light')
    settings.s.variant = 'system'
    expect(theme.variant).toBe('light')
    const other = THEMES.find((t) => t.id !== theme.themeId)!
    const loadFonts = vi.spyOn(other, 'loadFonts').mockRejectedValue(new Error('offline'))
    await theme.use(other.id)
    expect([theme.themeId, document.documentElement.dataset.theme]).toEqual([other.id, other.id])
    expect(loadFonts).toHaveBeenCalled()
    settings.s.variant = 'dark'
    await nextTick() // a variant change re-applies the theme on the client only
    await theme.use('no-such-theme')
    expect(theme.themeId).toBe(theme.theme.id)
  })
})
