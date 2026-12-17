/** Decks of a poker room (changes scrum-poker and poker-deck-studio): the families of the gallery, the special cards, and what makes a deck valid. */
import { CARD_MAX, DECK_MAX, DECK_MIN, type DeckLook, isCard, isValidDeck } from '@retroboard/domain'

export { DECK_LOOKS, type DeckLook } from '@retroboard/domain'

/** The retired coffee card: rooms made before poker-deck-studio keep it, nothing offers it again. */
export const CUP_CARD = '\u2615'
export const INFO_CARD = '?'
export const PASS_CARD = '~pass'
export const SPLIT_CARD = '~split'
export const KNOWN_CARD = '~known'

export type SpecialId = 'info' | 'pass' | 'split' | 'known'

/** The special cards in their fixed order, after the scale of a deck: the card on the wire and the id its words are filed under. */
export const SPECIAL_CARDS: readonly { readonly token: string; readonly id: SpecialId }[] = [
  { token: INFO_CARD, id: 'info' },
  { token: PASS_CARD, id: 'pass' },
  { token: SPLIT_CARD, id: 'split' },
  { token: KNOWN_CARD, id: 'known' },
]

/** A card that says something else than how big: never a number. `\u221e` and the coffee card are kept for older rooms. */
export const isSpecialCard = (card: string): boolean =>
  card === CUP_CARD || card === '\u221e' || SPECIAL_CARDS.some((s) => s.token === card)

export type PresetId = 'fibonacci' | 'modified' | 'tshirt' | 'powers' | 'complexity' | 'time' | 'confidence'

export interface DeckDef {
  readonly id: PresetId
  readonly look: DeckLook
  readonly scale: readonly string[]
  /** The special cards the family comes with, in the fixed order. */
  readonly specials: readonly string[]
  /** The whole deck as it travels: the scale, then the special cards. */
  readonly cards: readonly string[]
}

const family = (id: PresetId, look: DeckLook, scale: readonly string[], specials: readonly string[]): DeckDef => ({
  id,
  look,
  scale,
  specials,
  cards: [...scale, ...specials],
})

/** The families, in the order of the gallery; the first is the one chosen before anyone chooses. */
export const PRESETS: readonly DeckDef[] = [
  family('fibonacci', 'spiral', ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89'], [INFO_CARD, SPLIT_CARD]),
  family(
    'modified',
    'cairn',
    ['0', '\u00bd', '1', '2', '3', '5', '8', '13', '20', '40', '100'],
    [INFO_CARD, SPLIT_CARD],
  ),
  family('tshirt', 'tee', ['XS', 'S', 'M', 'L', 'XL', 'XXL'], [INFO_CARD, SPLIT_CARD]),
  family('powers', 'doubles', ['1', '2', '4', '8', '16', '32', '64'], [INFO_CARD, SPLIT_CARD]),
  family('complexity', 'peaks', ['1', '2', '3', '4', '5'], [INFO_CARD, PASS_CARD]),
  family('time', 'hourglass', ['1h', '2h', '4h', '1d', '2d', '3d', '1w', '2w'], [INFO_CARD, SPLIT_CARD]),
  family('confidence', 'focus', ['1', '2', '3', '4', '5'], [PASS_CARD]),
]

export const DEFAULT_PRESET: PresetId = 'fibonacci'

export const presetOfId = (id: PresetId): DeckDef => PRESETS.find((p) => p.id === id)!

export const presetCards = (id: PresetId): readonly string[] => presetOfId(id).cards

/** The scale cards of a deck, in order. */
export const scaleOf = (deck: readonly string[]): string[] => deck.filter((c) => !isSpecialCard(c))

/** The special cards of a deck: those of the fixed list in their order, then the retired ones. */
export const specialsOf = (deck: readonly string[]): string[] => [
  ...SPECIAL_CARDS.map((s) => s.token).filter((t) => deck.includes(t)),
  ...deck.filter((c) => isSpecialCard(c) && !SPECIAL_CARDS.some((s) => s.token === c)),
]

const numberOf = (card: string): number | null =>
  card === '\u00bd' ? 0.5 : /^\d+(\.\d+)?$/.test(card) ? Number(card) : null

/**
 * The card the plus tile of the builder proposes after these: the next of an arithmetic, a geometric or a Fibonacci run of the numbers, one more
 * than a single number; null for words. A proposal the deck already holds is passed over for the next one.
 */
export function suggestNext(cards: readonly string[]): string | null {
  const values = cards.map(numberOf).filter((v): v is number => v !== null)
  const c = values[values.length - 1]
  // Stryker disable next-line ConditionalExpression: equivalent, with no number c is undefined and every step gives NaN, which proposes nothing
  if (c === undefined) return null
  const b = values[values.length - 2]
  const a = values[values.length - 3]
  type Step = (prev: number, last: number) => number
  const stepOf = (): Step => {
    if (b === undefined) return (_, last) => last + 1
    // Stryker disable next-line ConditionalExpression,LogicalOperator: equivalent, the guard on a narrows the type and an undefined a gives NaN, the same answer
    if (a !== undefined && c - b === b - a) return (prev, last) => last + (last - prev)
    // Stryker disable next-line ConditionalExpression,LogicalOperator: equivalent, a zero or a missing term gives Infinity or NaN, never an equal ratio
    if (a !== undefined && a !== 0 && b !== 0 && c / b === b / a) return (prev, last) => last * (last / prev)
    // Stryker disable next-line ConditionalExpression: equivalent, an undefined a gives NaN
    if (a !== undefined && a + b === c) return (prev, last) => prev + last
    return (prev, last) => last + (last - prev)
  }
  const step = stepOf()
  let [prev, last] = [b ?? c, c]
  // Stryker disable next-line EqualityOperator: equivalent, one try more or less gives up the same on every deck a person can build
  for (let tries = 0; tries <= DECK_MAX; tries++) {
    const next = step(prev, last)
    const label = String(Math.round(next * 100) / 100)
    // A run that does not grow proposes nothing, and neither does a number too long for a card.
    // Stryker disable next-line EqualityOperator: equivalent for the run that stands still, it only repeats a card the deck holds
    if (!(next > last) || label.length > CARD_MAX) return null
    if (!cards.includes(label)) return label
    ;[prev, last] = [last, next]
  }
  return null
}

export type DeckProblemKind = 'too-few' | 'too-many' | 'empty' | 'too-long' | 'comma' | 'reserved' | 'duplicate'

/** One thing wrong with a deck: which, and the places of the cards it is about in the list that was judged. */
export interface DeckProblem {
  readonly kind: DeckProblemKind
  readonly cards: readonly number[]
}

/**
 * Every problem of a deck being made, in the order they are said: `scale` as typed (a card is read without the spaces around it), `specials`
 * the special cards switched on, which count in the size of the deck. A deck with none is one the domain accepts.
 */
export function validateDeck(scale: readonly string[], specials: readonly string[] = []): DeckProblem[] {
  const out: DeckProblem[] = []
  const cards = scale.map((c) => c.trim())
  const size = cards.length + specials.length
  if (size < DECK_MIN) out.push({ kind: 'too-few', cards: [] })
  if (size > DECK_MAX)
    out.push({ kind: 'too-many', cards: cards.map((_, i) => i).slice(Math.max(0, DECK_MAX - specials.length)) })
  const places = new Map<string, number[]>()
  cards.forEach((card, i) => {
    if (card === '') out.push({ kind: 'empty', cards: [i] })
    else if (isSpecialCard(card) || card.startsWith('~')) out.push({ kind: 'reserved', cards: [i] })
    // eslint-disable-next-line no-control-regex -- a card must hold no control character
    else if (/[,\u0000-\u001f\u007f]/.test(card)) out.push({ kind: 'comma', cards: [i] })
    else if (!isCard(card)) out.push({ kind: 'too-long', cards: [i] })
    if (card !== '') places.set(card, [...(places.get(card) ?? []), i])
  })
  for (const at of places.values()) if (at.length > 1) out.push({ kind: 'duplicate', cards: at })
  return out
}

export type CardList =
  { readonly ok: true; readonly cards: readonly string[] } | { readonly ok: false; readonly found: number }

/**
 * The cards of a pasted list: split on new lines, tabs and semicolons; on commas only when it has none of those, so that a French `0,5` on its own
 * line stays one card. More cards than a deck holds refuse the whole list, with how many there were.
 */
export function parseCardList(text: string): CardList {
  const strong = /[\n\r\t;]/
  const cards = text
    .split(strong.test(text) ? strong : ',')
    .map((c) => c.trim())
    .filter((c) => c !== '')
  return cards.length > DECK_MAX ? { ok: false, found: cards.length } : { ok: true, cards }
}

/** Why a typed deck is refused: the screen turns each into a sentence. */
export type DeckError = 'too-few' | 'too-many' | 'too-long' | 'duplicate'

export type CustomDeck =
  { readonly ok: true; readonly cards: readonly string[] } | { readonly ok: false; readonly error: DeckError }

/** The cards of a comma separated list: spaces around a card go, empty entries go. */
export const splitCards = (text: string): string[] =>
  text
    .split(',')
    .map((c) => c.trim())
    .filter((c) => c !== '')

/** A typed deck: `1, 2, 4, 8, ?` is five cards. Between 2 and 24 different cards of at most 6 characters. */
export function parseCustomDeck(text: string): CustomDeck {
  const cards = splitCards(text)
  if (cards.length < DECK_MIN) return { ok: false, error: 'too-few' }
  if (cards.length > DECK_MAX) return { ok: false, error: 'too-many' }
  if (new Set(cards).size !== cards.length) return { ok: false, error: 'duplicate' }
  // The domain is the judge of what a deck is: a card of more than 6 characters or with a control character is "too long" for the screen.
  return isValidDeck(cards) ? { ok: true, cards } : { ok: false, error: 'too-long' }
}

/** The preset a deck is, or null for a typed one. */
export const presetOf = (cards: readonly string[]): PresetId | null =>
  PRESETS.find((p) => p.cards.length === cards.length && p.cards.every((c, i) => c === cards[i]))?.id ?? null

export type DeckProposal = { readonly kind: PresetId | 'custom'; readonly cards: readonly string[] }

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL']

/**
 * The deck that fits the estimates a backlog already holds (change jira-estimation-import): the smallest preset that has every value,
 * else a custom deck of the values in order plus `?`, else null when there is nothing to go on (the room keeps its deck).
 * Values are cards as `normalizeEstimate` of the importer writes them; a value that is no valid card is ignored.
 */
export function proposeDeck(estimates: readonly (string | null)[]): DeckProposal | null {
  const values = [...new Set(estimates.filter((e): e is string => e !== null && e !== ''))]
  if (!values.length) return null
  // Complexity and confidence are scales of one to five, not estimates a tracker holds: an import never proposes them.
  const fit = PRESETS.filter(
    (p) => p.id !== 'complexity' && p.id !== 'confidence' && values.every((v) => p.cards.includes(v)),
  ).sort((a, b) => a.cards.length - b.cards.length)[0]
  if (fit) return { kind: fit.id, cards: fit.cards }
  const sizes = values.every((v) => SIZE_ORDER.includes(v))
  const numeric = values.every((v) => v === '½' || !Number.isNaN(Number(v)))
  const num = (v: string): number => (v === '½' ? 0.5 : Number(v))
  const ordered = sizes
    ? values.sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b))
    : numeric
      ? values.sort((a, b) => num(a) - num(b))
      : values.sort()
  const cards = [...ordered, '?']
  return isValidDeck(cards) ? { kind: 'custom', cards } : null
}
