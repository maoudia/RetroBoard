import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CELEBRATION_IDS,
  CONTROL_CONTRAST,
  STICKY_COLORS,
  STICKY_INK,
  THEMES,
  contrast,
  controlColor,
  derivedPairs,
  getTheme,
  luminance,
  mix,
  ringColors,
  stickyColor,
  themeText,
  tokensFor,
} from '../src'
import { NOTE_COLOR_COUNT } from '@retroboard/domain'

describe.each(THEMES.map((t) => [t.id, t] as const))('theme %s', (_id, t) => {
  it('is complete', () => {
    expect(t.noteColors).toHaveLength(NOTE_COLOR_COUNT)
    for (const [k, v] of Object.entries(t.tokens)) expect(v, k).toMatch(/^#[0-9a-f]{6}$/i)
    for (const c of t.noteColors) expect(c).toMatch(/^#[0-9a-f]{6}$/i)
    expect(t.motion.enterMs).toBeGreaterThan(100)
  })

  it('names a known celebration with a palette made of its own tokens', () => {
    expect(CELEBRATION_IDS).toContain(t.celebration.id)
    expect(t.celebration.palette.length).toBeGreaterThan(0)
    for (const k of t.celebration.palette) expect(Object.keys(t.tokens), k).toContain(k)
  })

  it.each(['light', 'dark'] as const)(
    'keeps the celebration colours at 3:1 on the surface in the %s variant',
    (variant) => {
      const k = tokensFor(t, variant)
      for (const name of t.celebration.palette)
        expect(contrast(k[name], k.surface), `${name} on surface`).toBeGreaterThanOrEqual(3)
    },
  )

  it.each(['light', 'dark'] as const)('has readable text in the %s variant (WCAG AA 4.5:1)', (variant) => {
    const k = tokensFor(t, variant)
    for (const [name, v] of Object.entries(k)) expect(v, name).toMatch(/^#[0-9a-f]{6}$/i)
    expect(contrast(k.text, k.bg), 'text on bg').toBeGreaterThanOrEqual(4.5)
    expect(contrast(k.text, k.surface), 'text on surface').toBeGreaterThanOrEqual(4.5)
    expect(contrast(k.muted, k.bg), 'muted on bg').toBeGreaterThanOrEqual(4.5)
    expect(contrast(k.muted, k.surface), 'muted on surface').toBeGreaterThanOrEqual(4.5)
    expect(contrast(k.accentInk, k.accent), 'ink on accent').toBeGreaterThanOrEqual(4.5)
    expect(contrast(k.accent, k.surface), 'accent on surface').toBeGreaterThanOrEqual(3)
    expect(contrast(k.danger, k.surface), 'danger on surface').toBeGreaterThanOrEqual(3)
  })

  it.each(['light', 'dark'] as const)(
    'keeps every colour pair the shared stylesheet derives readable in the %s variant (pressed buttons, placeholder, ink on danger)',
    (variant) => {
      for (const p of derivedPairs(tokensFor(t, variant)))
        expect(contrast(p.fg, p.bg), p.name).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(['light', 'dark'] as const)(
    'keeps the ink readable on the danger colour in the %s variant (unread badge)',
    (variant) => {
      const k = tokensFor(t, variant)
      expect(contrast(k.accentInk, k.danger), 'ink on danger').toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(['light', 'dark'] as const)(
    'has ring colours at 3:1 on every ground in the %s variant (activity rings)',
    (variant) => {
      const k = tokensFor(t, variant)
      const r = ringColors(k, t.rings)
      for (const [ground, hex] of Object.entries({ bg: k.bg, bg2: k.bg2, surface: k.surface, surface2: k.surface2 })) {
        for (const name of ['ring1', 'ring2', 'ring3', 'over'] as const)
          expect(contrast(r[name], hex), `${name} on ${ground}`).toBeGreaterThanOrEqual(3)
      }
      // The three rings must differ from each other and from the overtime colour.
      expect(new Set([r.ring1, r.ring2, r.ring3, r.over]).size).toBe(4)
    },
  )

  it.each(['light', 'dark'] as const)(
    'keeps every text and control colour readable on every ground in the %s variant (WCAG 2.2 AA)',
    (variant) => {
      const k = tokensFor(t, variant)
      const grounds = { bg: k.bg, bg2: k.bg2, surface: k.surface, surface2: k.surface2 }
      for (const [ground, hex] of Object.entries(grounds)) {
        // Text (4.5:1): body text, muted text, links and the accent used as text, danger and success messages.
        expect(contrast(k.text, hex), `text on ${ground}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(k.muted, hex), `muted on ${ground}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(k.accent, hex), `accent on ${ground}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(k.danger, hex), `danger on ${ground}`).toBeGreaterThanOrEqual(4.5)
        expect(contrast(k.success, hex), `success on ${ground}`).toBeGreaterThanOrEqual(4.5)
        // Non-text (3:1): the secondary accent as a graphical object, the field border.
        expect(contrast(k.accent2, hex), `accent2 on ${ground}`).toBeGreaterThanOrEqual(3)
        expect(contrast(controlColor(k), hex), `control border on ${ground}`).toBeGreaterThanOrEqual(CONTROL_CONTRAST)
      }
    },
  )

  it.each(['light', 'dark'] as const)('has readable sticky notes in the %s variant', (variant) => {
    t.noteColors.forEach((c, i) => {
      expect(contrast(tokensFor(t, variant).noteInk, c), `note ${i}`).toBeGreaterThanOrEqual(4.5)
    })
  })

  it('has a light and a dark variant that differ', () => {
    expect(tokensFor(t, 'light').bg).not.toBe(tokensFor(t, 'dark').bg)
    expect(contrast(tokensFor(t, 'light').bg, '#000000')).toBeGreaterThan(contrast(tokensFor(t, 'dark').bg, '#000000'))
  })
})

describe('advanced palette', () => {
  it.each(['light', 'dark'] as const)(
    'has 24 distinct colours, all readable with the note ink, in the %s variant',
    (variant) => {
      const all = Array.from({ length: 24 }, (_, i) => stickyColor(i, variant))
      expect(new Set(all).size).toBe(24)
      all.forEach((c, i) => expect(contrast(STICKY_INK, c), `colour ${i}`).toBeGreaterThanOrEqual(4.5))
      // Tints are lighter and shades darker than their base colour.
      for (let i = 0; i < 8; i++) {
        expect(contrast('#000000', all[i + 8]!)).toBeGreaterThan(contrast('#000000', all[i]!))
        expect(contrast('#000000', all[i + 16]!)).toBeLessThan(contrast('#000000', all[i]!))
      }
    },
  )
})

describe('registry', () => {
  it('has unique ids and a safe fallback', () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length)
    expect(getTheme('does-not-exist').id).toBeTruthy()
    expect(getTheme(null).id).toBe(getTheme(undefined).id)
  })
})

describe('sticky-note palette', () => {
  it('has one colour per note slot, with distinct light and dark values', () => {
    expect(STICKY_COLORS).toHaveLength(NOTE_COLOR_COUNT)
    expect(new Set(STICKY_COLORS.map((c) => c.id)).size).toBe(NOTE_COLOR_COUNT)
    for (const c of STICKY_COLORS) {
      expect(c.light).toMatch(/^#[0-9a-f]{6}$/i)
      expect(c.dark).toMatch(/^#[0-9a-f]{6}$/i)
      expect(c.light).not.toBe(c.dark)
    }
  })
  it.each(['light', 'dark'] as const)(
    'keeps the ink readable on every colour in the %s variant (WCAG AA 4.5:1)',
    (variant) => {
      STICKY_COLORS.forEach((c, i) => {
        expect(contrast(STICKY_INK, c[variant]), c.id).toBeGreaterThanOrEqual(4.5)
        expect(stickyColor(i, variant)).toBe(c[variant])
      })
    },
  )
  it('keeps the colours of a note apart from each other (not near-identical)', () => {
    for (const variant of ['light', 'dark'] as const) {
      for (let a = 0; a < STICKY_COLORS.length; a++)
        for (let b = a + 1; b < STICKY_COLORS.length; b++) {
          expect(STICKY_COLORS[a]![variant]).not.toBe(STICKY_COLORS[b]![variant])
        }
    }
  })
  it('wraps unknown indexes onto the palette', () => {
    expect(stickyColor(24, 'light')).toBe(stickyColor(0, 'light'))
    expect(stickyColor(-1, 'dark')).toBe(stickyColor(23, 'dark'))
  })
})

describe('control border', () => {
  it('mixes colours in sRGB', () => {
    expect(mix('#000000', '#ffffff', 1)).toBe('#000000')
    expect(mix('#000000', '#ffffff', 0)).toBe('#ffffff')
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
  it('is the faintest mix of the text colour that still reaches 3:1, never lighter than needed', () => {
    const k = { text: '#000000', bg: '#ffffff', bg2: '#f0f0f0', surface: '#ffffff', surface2: '#f5f5f5' }
    const c = controlColor(k)
    expect(contrast(c, k.bg2)).toBeGreaterThanOrEqual(CONTROL_CONTRAST)
    expect(contrast(c, k.bg2)).toBeLessThan(CONTROL_CONTRAST + 0.6)
  })
  it('falls back to the text colour when nothing fainter works', () => {
    expect(
      controlColor({ text: '#777777', bg: '#808080', bg2: '#808080', surface: '#808080', surface2: '#808080' }),
    ).toBe('#777777')
  })
})

describe('theme fonts', () => {
  it.each(THEMES.map((t) => [t.id, t] as const))('loads the fonts of %s', async (_id, t) => {
    await expect(t.loadFonts()).resolves.toBeDefined()
  })
})

describe('theme texts', () => {
  it('serves the english texts when they exist, otherwise the french ones of the theme', () => {
    const studio = getTheme('studio')
    expect(themeText(studio, 'en').hero).not.toBe(studio.copy.hero)
    expect(themeText(studio, 'fr')).toEqual({ tagline: studio.tagline, ...studio.copy })
    const unknown = { ...studio, id: 'no-english-entry' }
    expect(themeText(unknown, 'en')).toEqual({ tagline: studio.tagline, ...studio.copy })
  })
})

describe('hex shorthand', () => {
  it('expands #rgb in luminance and mix', () => {
    expect(luminance('#fff')).toBeCloseTo(1, 5)
    expect(luminance('#000')).toBe(0)
    expect(mix('#fff', '#000', 1)).toBe('#ffffff')
    expect(mix('#000000', '#fff', 0)).toBe('#ffffff')
  })
})

describe('genre themes (change themes-pop-culture)', () => {
  const GENRE_IDS = [
    'galactic',
    'buccaneer',
    'spellbook',
    'nightrace',
    'critters',
    'studiolamp',
    'kingdoms',
    'neoncity',
  ]
  const genre = THEMES.filter((t) => GENRE_IDS.includes(t.id))

  it('registers the genre themes with English texts', () => {
    expect(genre.map((t) => t.id)).toEqual(GENRE_IDS)
    for (const t of genre) {
      expect(themeText(t, 'en').hero, t.id).not.toBe(t.copy.hero)
      expect(themeText(t, 'en').tagline, t.id).not.toBe(t.tagline)
    }
  })

  it('never names a franchise, a character or a place of an existing work', () => {
    const banned =
      /star ?wars|jedi|sith|vader|skywalker|yoda|death star|enterprise|trek|vulcan|klingon|mandalorian|pirates? of the caribbean|jack sparrow|davy jones|black pearl|one piece|luffy|hogwarts|harry potter|gryffindor|slytherin|pok[eé]mon|pikachu|mario|zelda|disney|pixar|marvel|gta|grand theft|fast ?(&|and) ?furious|need for speed|gandalf|dumbledore|voldemort|quidditch|muggle|westeros|mordor|hobbit|ghibli|totoro|dreamworks|toy story|lannister|targaryen|cyberpunk|vice city|los santos|liberty city|rockstar|nintendo/i
    for (const t of genre) {
      const text = JSON.stringify([t.name, t.tagline, t.copy, themeText(t, 'en'), t.fonts])
      expect(text, t.id).not.toMatch(banned)
    }
  })

  it('uses only bundled fonts under the SIL Open Font License', () => {
    const fontsource = join(__dirname, '..', 'node_modules')
    for (const t of genre) {
      const src = readFileSync(join(__dirname, '..', 'src', `${t.id}.ts`), 'utf8')
      const used = [...src.matchAll(/import\('(@fontsource(?:-variable)?\/[^/]+)\//g)].map((m) => m[1]!)
      expect(used.length, t.id).toBeGreaterThan(0)
      for (const pkg of used)
        expect(readFileSync(join(fontsource, pkg, 'package.json'), 'utf8'), pkg).toMatch(/"license":\s*"OFL-1\.1"/)
    }
  })

  it('gives each theme a texture, an ambient effect and rings made of its own tokens', () => {
    for (const t of genre) {
      expect(t.texture, t.id).not.toBe('flat')
      expect(t.motion.ambient, t.id).not.toBe('none')
      expect(new Set(t.rings).size, `${t.id} rings differ`).toBe(3)
      for (const k of t.rings!) expect(Object.keys(t.tokens), k).toContain(k)
    }
  })

  it('gives every genre theme its own ambient effect, texture and celebration', () => {
    expect(new Set(genre.map((t) => t.motion.ambient)).size).toBe(genre.length)
    expect(new Set(genre.map((t) => t.celebration.id)).size).toBe(genre.length)
    for (const t of genre) expect(CELEBRATION_IDS, t.id).toContain(t.celebration.id)
  })

  it('keeps the whole theme group fun, with french and english copy of its own', () => {
    for (const t of genre) {
      expect(t.group, t.id).toBe('fun')
      const fr = themeText(t, 'fr'),
        en = themeText(t, 'en')
      for (const k of ['tagline', 'hero', 'emptyColumn', 'privateHint'] as const) {
        expect(fr[k], `${t.id}.${k} fr`).toBeTruthy()
        expect(en[k], `${t.id}.${k} en`).not.toBe(fr[k])
      }
    }
  })
})

describe('ringColors', () => {
  const k = {
    accent: '#111111',
    accent2: '#222222',
    muted: '#333333',
    danger: '#444444',
    border: '#555555',
    success: '#666666',
  }
  it('defaults to accent, secondary accent and muted', () => {
    expect(ringColors(k)).toEqual({
      ring1: '#111111',
      ring2: '#222222',
      ring3: '#333333',
      over: '#444444',
      track: '#555555',
    })
  })
  it('takes the three ring tokens a theme names', () => {
    expect(ringColors(k, ['success', 'accent', 'accent2'])).toMatchObject({
      ring1: '#666666',
      ring2: '#111111',
      ring3: '#222222',
    })
  })
})
