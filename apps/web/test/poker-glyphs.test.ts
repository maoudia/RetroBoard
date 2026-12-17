import { DECK_LOOKS, type DeckLook, PRESETS, SPECIAL_CARDS } from '@retroboard/application'
import { describe, expect, it } from 'vitest'
import { glyph, type GlyphPart, placeOf, specialGlyph } from '../app/poker/glyphs'

/** The drawing grammars of the cards (change poker-deck-studio, S2 to S4). */
const drawn = (look: DeckLook, deck: readonly string[], card: string) => glyph(look, card, placeOf(deck, card))
const scaleOfPreset = (id: string) => PRESETS.find((p) => p.id === id)!.scale
const moves = (d: string) => d.split('M').length - 1
/** Every point a path passes through, following the commands the grammars use. */
function points(d: string): [number, number][] {
  const out: [number, number][] = []
  let x = 0,
    y = 0,
    start: [number, number] = [0, 0]
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const a = (rest!.match(/-?\d*\.?\d+/g) ?? []).map(Number)
    const rel = cmd === cmd!.toLowerCase()
    const op = cmd!.toLowerCase()
    if (op === 'z') {
      ;[x, y] = start
      continue
    }
    const size = { m: 2, l: 2, h: 1, v: 1, a: 7, q: 4, c: 6, s: 4 }[op]!
    for (let i = 0; i < a.length; i += size) {
      const g = a.slice(i, i + size)
      if (op === 'h') x = rel ? x + g[0]! : g[0]!
      else if (op === 'v') y = rel ? y + g[0]! : g[0]!
      else {
        const [px, py] = [g[g.length - 2]!, g[g.length - 1]!]
        x = rel ? x + px : px
        y = rel ? y + py : py
      }
      if (op === 'm' && i === 0) start = [x, y]
      out.push([x, y])
    }
  }
  return out
}

const LONG = Array.from({ length: 24 }, (_, i) => `c${i}`)

describe('the place of a card on its scale', () => {
  it('is its rank among the scale cards; a card that is not on it stands first', () => {
    expect(placeOf(['1', '2', '?', '3'], '3')).toEqual({ rank: 2, count: 3 })
    expect(placeOf(['1', '2'], '9')).toEqual({ rank: 0, count: 2 })
    expect(placeOf(['?'], '?')).toEqual({ rank: 0, count: 1 })
  })
})

describe('every look', () => {
  const decks = [...PRESETS.map((p) => p.scale), LONG, ['7'], ['0', '½', '1/2', 'XL']]
  it('draws the same card the same way, inside its box, with class names and no colour', () => {
    for (const look of DECK_LOOKS)
      for (const deck of decks)
        for (const card of deck) {
          const parts = drawn(look, deck, card)
          expect(parts, `${look} ${card}`).toEqual(drawn(look, deck, card))
          if (look !== 'plain') expect(parts.length, `${look} ${card}`).toBeGreaterThan(0)
          for (const part of parts) {
            expect(part.cls, part.cls).toMatch(/^[a-z ]+$/)
            expect(part.d).not.toMatch(/NaN|Infinity|#|rgb/)
            for (const [x, y] of points(part.d)) {
              expect(
                x >= -0.5 && x <= 100.5 && y >= -0.5 && y <= 100.5,
                `${look} ${card}: ${x},${y} in ${part.d}`,
              ).toBe(true)
            }
          }
        }
  })

  it('draws nothing in the plain look', () => expect(drawn('plain', ['1', '2'], '2')).toEqual([]))
})

describe('bigger looks bigger', () => {
  const each = (look: DeckLook, id: string, measure: (parts: GlyphPart[]) => number) =>
    scaleOfPreset(id).map((card) => measure(drawn(look, scaleOfPreset(id), card)))
  const rising = (values: number[]) => values.every((v, i) => i === 0 || v >= values[i - 1]!)

  it('lays more squares of the spiral, and draws a dot for zero', () => {
    const arcs = each('spiral', 'fibonacci', (p) => p.find((x) => x.cls === 'accent')?.d.split('A').length ?? 0)
    expect(rising(arcs)).toBe(true)
    expect(arcs.at(-1)).toBe(12)
    expect(drawn('spiral', ['0', '1'], '0')).toEqual([{ d: expect.any(String), cls: 'fill' }])
  })

  it('uses the term of a Fibonacci value, and the rank of any other', () => {
    expect(drawn('spiral', ['8'], '8')).toEqual(drawn('spiral', ['a', 'b', 'c', 'd', 'e', 'f'], 'f'))
    expect(drawn('spiral', ['x', '4'], '4')).toEqual(drawn('spiral', ['x', 'y'], 'y'))
    // A long deck stops adding squares that nobody could see.
    expect(drawn('spiral', LONG, 'c23')).toEqual(drawn('spiral', LONG, 'c13'))
  })

  it('piles 1 to 7 stones by rank, half a stone for a half and none for zero', () => {
    const stones = (card: string, deck: readonly string[]) =>
      drawn('cairn', deck, card).filter((x) => x.d.includes('a') && !x.d.includes('a26 26')).length
    const custom = ['1', '2', '4', '5', '20']
    expect(custom.map((c) => stones(c, custom))).toEqual([1, 2, 4, 5, 7])
    expect(drawn('cairn', ['0', '1'], '0')).toHaveLength(1)
    for (const half of ['½', '1/2']) expect(drawn('cairn', [half, '1'], half)[0]!.d).toContain('a26 26')
  })

  it('fills as many cells as the value: 16 has twice the cells of 8', () => {
    const filled = (card: string, deck: readonly string[]) =>
      moves(drawn('doubles', deck, card).find((x) => x.cls === 'fill')?.d ?? '')
    const powers = scaleOfPreset('powers')
    expect(powers.map((c) => filled(c, powers))).toEqual([1, 2, 4, 8, 16, 32, 64])
    expect(drawn('doubles', powers, '64').some((x) => x.cls === 'empty detail')).toBe(false)
    // Not a power of two: by rank. Zero fills nothing, and a long deck stops at a full grid.
    expect(['3', '5', '128'].map((c) => filled(c, ['3', '5', '128']))).toEqual([1, 2, 4])
    expect(filled('0', ['0', '1'])).toBe(0)
    expect(filled('c23', LONG)).toBe(64)
  })

  it('grows the shirt, the skyline and the sand, and sharpens the target', () => {
    const width = (parts: GlyphPart[]) => {
      const xs = points(parts[0]!.d).map(([x]) => x)
      return Math.max(...xs) - Math.min(...xs)
    }
    expect(rising(each('tee', 'tshirt', width))).toBe(true)
    const height = (parts: GlyphPart[]) => 90 - Math.min(...points(parts[0]!.d).map(([, y]) => y))
    expect(rising(each('peaks', 'complexity', height))).toBe(true)
    expect(drawn('peaks', ['1', '2'], '1')[0]!.d).toContain('Q')
    expect(each('peaks', 'complexity', (p) => p.filter((x) => x.cls === 'accent detail').length)).toEqual([
      0, 0, 1, 1, 1,
    ])
    const sand = (parts: GlyphPart[]) => 90 - Math.min(...points(parts[0]!.d).map(([, y]) => y))
    expect(rising(each('hourglass', 'time', sand))).toBe(true)
    const last = scaleOfPreset('time').at(-1)!
    expect(drawn('hourglass', scaleOfPreset('time'), last).some((x) => x.cls === 'accent detail')).toBe(false)
    expect(each('focus', 'confidence', (p) => p.filter((x) => x.cls.includes('dashed')).length)).toEqual([
      3, 3, 0, 0, 0,
    ])
    expect(each('focus', 'confidence', (p) => p.length)).toEqual([3, 3, 3, 3, 4])
  })
})

describe('the special cards', () => {
  it('each have a picture of their own, the retired cup included, and a scale card has none', () => {
    const all = [...SPECIAL_CARDS.map((s) => s.token), '☕'].map((t) => JSON.stringify(specialGlyph(t)))
    expect(new Set(all).size).toBe(5)
    expect(all).not.toContain('null')
    expect(specialGlyph('5')).toBeNull()
  })
})
