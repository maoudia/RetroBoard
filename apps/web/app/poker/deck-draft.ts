/** The copy of a deck that the builder edits (change poker-deck-studio, S7): pure functions from a draft to a draft, so the dialog stays thin. */
import { SPECIAL_CARDS, type DeckLook, suggestNext, validateDeck } from '@retroboard/application'
import { DECK_MAX, DECK_MIN } from '@retroboard/domain'

export interface Draft {
  readonly name: string
  readonly look: DeckLook
  /** The scale as typed, in order; a label may be empty or wrong while it is being edited. */
  readonly scale: readonly string[]
  /** The special cards switched on, in the fixed order. */
  readonly specials: readonly string[]
}

/** The whole deck as the room reads it: the scale, then the special cards. */
export const draftCards = (d: Draft): string[] => [...d.scale.map((c) => c.trim()), ...d.specials]

/** The scale holds what is left of the deck after the special cards, so the limits count both. */
export const canAdd = (d: Draft) => d.scale.length + d.specials.length < DECK_MAX
export const canRemove = (d: Draft) => d.scale.length + d.specials.length > DECK_MIN

/** The label the plus tile proposes, or the first free number when the run proposes nothing. */
export function proposal(d: Draft): string | null {
  return suggestNext(d.scale.map((c) => c.trim()))
}

/** A card added at the end: the proposal, else the first number the scale does not hold (never empty, never a duplicate). */
export function addCard(d: Draft): Draft {
  if (!canAdd(d)) return d
  const held = new Set(d.scale.map((c) => c.trim()))
  let label = proposal(d)
  for (let n = 1; label === null || held.has(label); n++) label = String(n)
  return { ...d, scale: [...d.scale, label] }
}

export const setLabel = (d: Draft, at: number, label: string): Draft => ({
  ...d,
  scale: d.scale.map((c, i) => (i === at ? label : c)),
})

export function removeCard(d: Draft, at: number): Draft {
  return canRemove(d) ? { ...d, scale: d.scale.filter((_, i) => i !== at) } : d
}

/** The card at `from` moved to the place `to` (clamped); the same draft when nothing moves. */
export function moveCard(d: Draft, from: number, to: number): Draft {
  const end = Math.max(0, Math.min(d.scale.length - 1, to))
  if (from === end || from < 0 || from >= d.scale.length) return d
  const scale = [...d.scale]
  scale.splice(end, 0, ...scale.splice(from, 1))
  return { ...d, scale }
}

/** A special card switched on or off: they always follow the scale in the fixed order, and count in the size of the deck. */
export function toggleSpecial(d: Draft, token: string): Draft {
  const on = d.specials.includes(token)
  if (!on && !canAdd(d)) return d
  const next = SPECIAL_CARDS.map((s) => s.token).filter((t) => (t === token ? !on : d.specials.includes(t)))
  return { ...d, specials: next }
}

/** Every problem of the draft, from the domain's judge. */
export const problemsOf = (d: Draft) => validateDeck(d.scale, d.specials)
