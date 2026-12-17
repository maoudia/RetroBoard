/**
 * The pictures of the poker cards (change poker-deck-studio, S2 to S4): seven drawing grammars and the special glyphs, as pure functions from the
 * place of a card on its scale to a few SVG paths in a 100 by 100 box. A part carries class names only, never a colour: `PokerGlyph.vue` paints
 * them with theme tokens. A part marked `detail` is drawn on a card of 56 px and over, `compact` only under it (the small-size rules of S3).
 */
import { cardValue, type DeckLook, isSpecialCard, PASS_CARD, SPLIT_CARD, KNOWN_CARD } from '@retroboard/application'

export interface GlyphPart {
  readonly d: string
  readonly cls: string
}

/** The place of a card on the scale of its deck: its index among the scale cards and how many there are. */
export interface Place {
  readonly rank: number
  readonly count: number
}

/** The place of `card` in `deck`; a card that is not on the scale stands first. */
export function placeOf(deck: readonly string[], card: string): Place {
  const scale = deck.filter((c) => !isSpecialCard(c))
  return { rank: Math.max(0, scale.indexOf(card)), count: Math.max(1, scale.length) }
}

const share = ({ rank, count }: Place): number => (count > 1 ? rank / (count - 1) : 0)

/** Two decimals are more than a card can show, and keep the paths short. */
const n = (v: number): string => String(Math.round(v * 100) / 100)
const rect = (x: number, y: number, w: number, h: number): string => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`
const circle = (x: number, y: number, r: number): string =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`
const ellipse = (x: number, y: number, rx: number, ry: number): string =>
  `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`

/** The squares of the golden tiling: 1, 1, 2, 3, 5... each laid on a side of what is there, turning clockwise (above, right, below, left). */
function squares(count: number): { x: number; y: number; s: number }[] {
  const out = [{ x: 0, y: 0, s: 1 }]
  let [x0, y0, x1, y1] = [0, 0, 1, 1]
  for (let i = 1; i < count; i++) {
    const side = i % 4
    if (side === 1) {
      const s = y1 - y0
      out.push({ x: x1, y: y0, s })
      x1 += s
    } else if (side === 2) {
      const s = x1 - x0
      out.push({ x: x0, y: y1, s })
      y1 += s
    } else if (side === 3) {
      const s = y1 - y0
      out.push({ x: x0 - s, y: y0, s })
      x0 -= s
    } else {
      const s = x1 - x0
      out.push({ x: x0, y: y0 - s, s })
      y0 -= s
    }
  }
  return out
}

/** Which Fibonacci term a card is (1 is the first), or null when its value is none. */
function fibonacciTerm(value: number): number | null {
  let [a, b, term] = [1, 1, 1]
  while (a < value) {
    ;[a, b] = [b, a + b]
    term++
  }
  return a === value ? term : null
}

/** The most squares a tiling draws: beyond it the earlier ones are far under a pixel. */
const SQUARES_MAX = 14

function spiral(value: number | null, place: Place): GlyphPart[] {
  if (value === 0) return [{ d: circle(50, 50, 6), cls: 'fill' }]
  const term = Math.min(SQUARES_MAX, (value === null ? null : fibonacciTerm(value)) ?? place.rank + 1)
  const list = squares(term)
  const minX = Math.min(...list.map((q) => q.x)),
    minY = Math.min(...list.map((q) => q.y))
  const w = Math.max(...list.map((q) => q.x + q.s)) - minX,
    h = Math.max(...list.map((q) => q.y + q.s)) - minY
  const scale = 92 / Math.max(w, h)
  const left = (100 - w * scale) / 2,
    top = (100 - h * scale) / 2
  const parts: GlyphPart[] = []
  let arc = ''
  list.forEach((q, i) => {
    const x = left + (q.x - minX) * scale,
      y = top + (q.y - minY) * scale,
      s = q.s * scale
    // The quarter circle of a square goes from one corner to the opposite one, so that the next square starts where this one ends.
    const [from, to] = [
      [
        [x, y + s],
        [x + s, y],
      ],
      [
        [x, y],
        [x + s, y + s],
      ],
      [
        [x + s, y],
        [x, y + s],
      ],
      [
        [x + s, y + s],
        [x, y],
      ],
    ][i % 4]!
    arc += `${i === 0 ? `M${n(from![0]!)} ${n(from![1]!)}` : ''}A${n(s)} ${n(s)} 0 0 1 ${n(to![0]!)} ${n(to![1]!)}`
    if (s < 3) return
    const last = i === list.length - 1
    // On a small card only the last three squares are drawn; the earlier ones merge into the frame.
    parts.push({ d: rect(x, y, s, s), cls: last ? 'line soft' : i >= list.length - 3 ? 'line' : 'line detail' })
  })
  return [...parts, { d: arc, cls: 'accent' }]
}

/** The half of one: a half stone. */
const HALVES = new Set(['½', '1/2'])

function cairn(card: string, place: Place): GlyphPart[] {
  const ground: GlyphPart = { d: 'M6 94H94', cls: 'line' }
  if (card === '0') return [ground]
  if (HALVES.has(card)) return [{ d: 'M24 93a26 26 0 0 1 52 0z', cls: 'line soft' }, ground]
  const stones = 1 + Math.floor(6 * share(place))
  const parts: GlyphPart[] = [ground]
  let rx = 40
  for (let i = 0; i < stones; i++) {
    parts.push({ d: ellipse(50, 87 - i * 12.4, rx, 6), cls: i === stones - 1 ? 'line tint' : 'line paper' })
    rx *= 0.86
  }
  return parts
}

const isPowerOfTwo = (v: number): boolean => Number.isInteger(Math.log2(v))

function doubles(value: number | null, place: Place): GlyphPart[] {
  const filled =
    value === 0 ? 0 : value !== null && value <= 64 && isPowerOfTwo(value) ? value : 2 ** Math.min(6, place.rank)
  let full = '',
    empty = ''
  for (let i = 0; i < 64; i++) {
    // From the bottom left, row by row.
    const d = rect(6 + (i % 8) * 11.2, 84.4 - Math.floor(i / 8) * 11.2, 9.2, 9.2)
    if (i < filled) full += d
    else empty += d
  }
  const frame: GlyphPart = { d: rect(5, 5, 90, 90), cls: 'empty compact' }
  return [frame, ...(empty ? [{ d: empty, cls: 'empty detail' }] : []), ...(full ? [{ d: full, cls: 'fill' }] : [])]
}

function tee(place: Place): GlyphPart[] {
  const t = share(place)
  const s = 0.42 + 0.58 * t
  const sleeve = 20 * s * (0.6 + 0.8 * t)
  const top = 50 - 35 * s
  const at = (x: number, y: number): string => `${n(50 + x * s)} ${n(top + y * s)}`
  const end = (x: number, side: 1 | -1, y: number): string => `${n(50 + side * (x * s + sleeve))} ${n(top + y * s)}`
  const body = `M${at(-8, 0)}L${at(-22, 6)}L${end(22, -1, 24)}L${end(16, -1, 35)}L${at(-17, 27)}L${at(-18, 70)}L${at(18, 70)}L${at(17, 27)}L${end(16, 1, 35)}L${end(22, 1, 24)}L${at(22, 6)}L${at(8, 0)}Q${at(0, 8)} ${at(-8, 0)}z`
  return [
    { d: body, cls: 'line soft' },
    { d: `M${at(-10, 3)}Q${at(0, 14)} ${at(10, 3)}`, cls: 'line detail' },
  ]
}

/** Fixed places and heights of one, two and three peaks, so that the same card is the same picture everywhere. */
const RIDGES: readonly (readonly (readonly [number, number])[])[] = [
  [[50, 1]],
  [
    [35, 1],
    [68, 0.68],
  ],
  [
    [24, 0.66],
    [50, 1],
    [77, 0.74],
  ],
]

function peaks(place: Place): GlyphPart[] {
  const t = share(place)
  const height = 82 * (0.25 + 0.75 * t)
  const ground: GlyphPart = { d: 'M3 90H97', cls: 'empty' }
  // The easiest card is a rounded hill.
  if (t === 0) return [{ d: `M6 90Q50 ${n(90 - 2 * height)} 94 90z`, cls: 'line soft' }, ground]
  const ridge = RIDGES[Math.floor(2 * t)]!
  let d = 'M4 90'
  ridge.forEach(([x, h], i) => {
    const prev = ridge[i - 1]
    if (prev) d += `L${n((prev[0] + x) / 2)} ${n(90 - height * Math.min(prev[1], h) * 0.35)}`
    d += `L${n(x)} ${n(90 - height * h)}`
  })
  const parts: GlyphPart[] = [{ d: `${d}L96 90z`, cls: 'line soft' }, ground]
  if (t >= 0.5) {
    const [x] = ridge.find(([, h]) => h === 1)!
    const y = 90 - height
    parts.push({
      d: `M${n(x - 7)} ${n(y + 14)}L${n(x - 2.5)} ${n(y + 11)}L${n(x + 1)} ${n(y + 15)}L${n(x + 7)} ${n(y + 12)}`,
      cls: 'accent detail',
    })
  }
  return parts
}

function hourglass(place: Place): GlyphPart[] {
  const down = (place.rank + 1) / place.count
  // The half width of a bulb at a height: the neck is at 50, the plates at 10 and 90.
  const half = (y: number): number => (28 * Math.abs(y - 50)) / 40
  const lower = 90 - 40 * down,
    upper = 50 - 40 * (1 - down)
  const parts: GlyphPart[] = [
    { d: `M22 90H78L${n(50 + half(lower))} ${n(lower)}H${n(50 - half(lower))}z`, cls: 'tint' },
  ]
  if (down < 1)
    parts.push(
      { d: `M50 50L${n(50 + half(upper))} ${n(upper)}H${n(50 - half(upper))}z`, cls: 'tint' },
      { d: `M50 50V${n(lower)}`, cls: 'accent detail' },
    )
  return [...parts, { d: 'M22 10H78L50 50L78 90H22L50 50z', cls: 'line' }, { d: 'M16 10H84M16 90H84', cls: 'line' }]
}

/** The directions the three rings drift in when the target is out of focus. */
const DRIFT = [
  [-0.94, 0.34],
  [0.34, -0.94],
  [0.77, 0.64],
] as const

function focus(place: Place): GlyphPart[] {
  const t = share(place)
  const drift = 0.35 * (1 - t) * 50
  const dashed = t < 0.34 ? ' dashed' : ''
  const parts: GlyphPart[] = [30, 20, 10].map((r, i) => ({
    d: circle(50 + DRIFT[i]![0] * drift, 50 + DRIFT[i]![1] * drift, r),
    cls: `${i === 2 ? 'accent' : 'line'}${i === 1 ? ' detail' : ''}${dashed}`,
  }))
  return t === 1 ? [...parts, { d: circle(50, 50, 4), cls: 'fill' }] : parts
}

/** The picture of a scale card in a look. The plain look draws nothing: the label alone. */
export function glyph(look: DeckLook, card: string, place: Place): GlyphPart[] {
  switch (look) {
    case 'spiral':
      return spiral(cardValue(card), place)
    case 'cairn':
      return cairn(card, place)
    case 'doubles':
      return doubles(cardValue(card), place)
    case 'tee':
      return tee(place)
    case 'peaks':
      return peaks(place)
    case 'hourglass':
      return hourglass(place)
    case 'focus':
      return focus(place)
    case 'plain':
      return []
  }
}

const SPECIAL: Record<string, readonly GlyphPart[]> = {
  '?': [
    { d: 'M34 34c0-10 7-17 17-17s16 6 16 15c0 8-5 11-10 15s-7 7-7 15', cls: 'line bold' },
    { d: circle(50, 80, 7), cls: 'fill' },
  ],
  // A card sliding out of a dashed frame, with a short arrow.
  [PASS_CARD]: [
    { d: rect(16, 18, 40, 60), cls: 'empty dashed' },
    { d: rect(38, 26, 38, 56), cls: 'line paper' },
    { d: 'M60 54H92M82 44l10 10l-10 10', cls: 'accent bold' },
  ],
  // A block cut in two by a zigzag crack, the halves a little apart.
  [SPLIT_CARD]: [
    { d: 'M44 22H14V78H44L36 62L46 48L36 36z', cls: 'line soft' },
    { d: 'M62 22H86V78H62L54 62L64 48L54 36z', cls: 'line soft' },
  ],
  // A check mark inside a stamp ring.
  [KNOWN_CARD]: [
    { d: circle(50, 50, 38), cls: 'line' },
    { d: circle(50, 50, 30), cls: 'line dashed detail' },
    { d: 'M33 51l12 12l23-25', cls: 'accent bold' },
  ],
  // The retired coffee card of a room made before this change.
  '☕': [
    { d: 'M24 40H66V62a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16z', cls: 'line soft' },
    { d: 'M66 46h4a9 9 0 0 1 0 18h-5', cls: 'line' },
    { d: 'M36 16v14M50 16v14', cls: 'accent' },
  ],
}

/** The glyph of a special card, or null for a card of the scale. */
export const specialGlyph = (card: string): readonly GlyphPart[] | null => SPECIAL[card] ?? null
