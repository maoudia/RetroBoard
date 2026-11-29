/** Decks of a poker room (change scrum-poker, task 1.3): the presets of the start page and the typed list, validated by the domain's rules. */
import { DECK_MAX, DECK_MIN, DEFAULT_DECK, isValidDeck } from '@retroboard/domain'

const COFFEE = '☕'

export type PresetId = 'fibonacci' | 'modified' | 'tshirt' | 'powers'

export interface Preset { readonly id: PresetId; readonly cards: readonly string[] }

/** The presets, in the order of the chips on the start page. `?` (no idea) and the coffee card (a break) are cards of the deck but never a number. */
export const PRESETS: readonly Preset[] = [
  { id: 'fibonacci', cards: DEFAULT_DECK },
  { id: 'modified', cards: ['0', '½', '1', '2', '3', '5', '8', '13', '20', '40', '100', '?', COFFEE] },
  { id: 'tshirt', cards: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '?'] },
  { id: 'powers', cards: ['1', '2', '4', '8', '16', '32', '64', '?'] },
]

export const DEFAULT_PRESET: PresetId = 'fibonacci'

export const presetCards = (id: PresetId): readonly string[] => PRESETS.find((p) => p.id === id)!.cards

/** Why a typed deck is refused: the screen turns each into a sentence. */
export type DeckError = 'too-few' | 'too-many' | 'too-long' | 'duplicate'

export type CustomDeck = { readonly ok: true; readonly cards: readonly string[] } | { readonly ok: false; readonly error: DeckError }

/** The cards of a comma separated list: spaces around a card go, empty entries go. */
export const splitCards = (text: string): string[] => text.split(',').map((c) => c.trim()).filter((c) => c !== '')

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
export const presetOf = (cards: readonly string[]): PresetId | null => PRESETS.find((p) => p.cards.length === cards.length && p.cards.every((c, i) => c === cards[i]))?.id ?? null

export const isSpecialCard = (card: string): boolean => card === '?' || card === COFFEE || card === '∞'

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
  const fit = PRESETS.filter((p) => values.every((v) => p.cards.includes(v))).sort((a, b) => a.cards.length - b.cards.length)[0]
  if (fit) return { kind: fit.id, cards: fit.cards }
  const sizes = values.every((v) => SIZE_ORDER.includes(v))
  const numeric = values.every((v) => v === '½' || !Number.isNaN(Number(v)))
  const num = (v: string): number => (v === '½' ? 0.5 : Number(v))
  const ordered = sizes ? values.sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b)) : numeric ? values.sort((a, b) => num(a) - num(b)) : values.sort()
  const cards = [...ordered, '?']
  return isValidDeck(cards) ? { kind: 'custom', cards } : null
}
