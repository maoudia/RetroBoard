import { describe, expect, it } from 'vitest'
import { PERSONA_ICONS, faceOf, hueBg, nameHue, parsePersona, peerHue, personaOf } from '../app/utils/avatar'

describe('peer avatar colour', () => {
  it('uses the hue the participant chose, whatever the name', () => {
    expect(peerHue({ name: 'Bob', hue: 175 })).toBe(175)
    expect(peerHue({ name: null, hue: 0 })).toBe(0)
  })
  it('falls back to a stable name-derived hue until the profile has arrived', () => {
    expect(peerHue({ name: 'Bob' })).toBe(nameHue('Bob'))
    expect(nameHue('Bob')).toBe(nameHue('Bob'))
    expect(nameHue('Bob')).toBeGreaterThanOrEqual(0)
    expect(nameHue('Bob')).toBeLessThan(360)
  })
  it('paints the same swatch as the profile picker', () => {
    expect(hueBg(175)).toEqual({ background: 'hsl(175 75% 78%)' })
  })
})

/** The eight swatches of the profile picker (stores/settings.ts AVATAR_HUES). */
const AVATAR_HUES = [8, 32, 52, 140, 175, 210, 260, 320] as const

describe('avatar face (change profile-avatars-and-team-space, 3.2)', () => {
  it('shows the initial of a name, upper-cased, trimmed, whole characters', () => {
    expect(faceOf('moncef', 210)).toEqual({ kind: 'initial', text: 'M' })
    expect(faceOf('  ana ', 210)).toEqual({ kind: 'initial', text: 'A' })
    expect(faceOf('\u00e9lodie', 0)).toEqual({ kind: 'initial', text: '\u00c9' })
    expect(faceOf('\u{1F600} fun', 0)).toEqual({ kind: 'initial', text: '\u{1F600}' })
  })
  it('never shows a question mark: a persona icon stands in for a missing name', () => {
    for (const n of [null, undefined, '', '   ']) {
      const f = faceOf(n, 175)
      expect(f.kind).toBe('icon')
      expect(JSON.stringify(f)).not.toContain('?')
    }
  })
  it('gives each of the eight swatches its own persona, the same one every time', () => {
    const icons = AVATAR_HUES.map(personaOf)
    expect(new Set(icons).size).toBe(AVATAR_HUES.length)
    expect(personaOf(32)).toBe(personaOf(32))
    for (let h = 0; h < 360; h++) expect(PERSONA_ICONS.map((i) => `lucide:${i}`)).toContain(personaOf(h))
  })
  it('offers at least 24 personas, and a chosen one wins over the initial', () => {
    expect(new Set(PERSONA_ICONS).size).toBe(PERSONA_ICONS.length)
    expect(PERSONA_ICONS.length).toBeGreaterThanOrEqual(24)
    expect(faceOf('Ana', 8, 'rocket')).toEqual({ kind: 'icon', icon: 'lucide:rocket' })
    expect(faceOf('Ana', 8, '')).toEqual({ kind: 'initial', text: 'A' })
    expect(faceOf('Ana', 8, 'unknown-from-a-newer-client')).toEqual({ kind: 'initial', text: 'A' })
    expect(parsePersona('rocket')).toBe('rocket')
    expect(parsePersona(7)).toBe('')
  })
  it('never moves the default of the eight swatches when personas are added', () => {
    for (let h = 0; h < 360; h++) expect(PERSONA_ICONS.slice(0, 16).map((i) => `lucide:${i}`)).toContain(personaOf(h))
  })
  it('keeps the dark ink readable on every swatch (WCAG AA, 4.5:1)', () => {
    const lum = (h: number, s: number, l: number) => {
      const k = (n: number) => (n + h / 30) % 12
      const a = s * Math.min(l, 1 - l)
      const ch = [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))
      const lin = ch.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!
    }
    const ink = lum(0, 0, 0.11)
    for (const h of AVATAR_HUES) {
      const bg = lum(h, 0.75, 0.78)
      expect((bg + 0.05) / (ink + 0.05), `hue ${h}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
