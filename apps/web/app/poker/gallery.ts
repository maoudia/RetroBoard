/** What the gallery of decks shows (change poker-deck-studio, S6): a choice is a family, a deck of the team or the deck made in the builder. */
import { type DeckLook, PRESETS, scaleOf, specialsOf } from '@retroboard/application'
import { cardLabel, pt } from '~/poker/strings'

export interface DeckChoice {
  readonly id: string
  readonly name: string
  readonly purpose: string
  readonly cards: readonly string[]
  readonly look: DeckLook
  /** A deck saved for the team, drawn with the team badge. */
  readonly team?: boolean
}

/** The seven families, in the order of the gallery. */
export const presetChoices = (): DeckChoice[] =>
  PRESETS.map((p) => ({
    id: p.id,
    name: pt(`poker.deck.${p.id}`),
    purpose: pt(`poker.deck.purpose.${p.id}`),
    cards: p.cards,
    look: p.look,
  }))

/** The names of the special cards of a deck, as the gallery says them. */
export const specialNames = (cards: readonly string[]): string => specialsOf(cards).map(cardLabel).join(', ')

/** "11 cards, Need more information, Split it" */
export function factsOf(cards: readonly string[]): string {
  const specials = specialNames(cards)
  return specials
    ? pt('poker.gallery.factsWith', { n: cards.length, specials })
    : pt('poker.gallery.cards', { n: cards.length })
}

/** The accessible name of a tile: "Fibonacci, 11 cards, 0 to 89, plus Need more information and Split it". */
export function tileLabel(choice: DeckChoice): string {
  const scale = scaleOf(choice.cards)
  const params = {
    name: choice.name,
    n: choice.cards.length,
    first: scale[0] ?? '',
    last: scale[scale.length - 1] ?? '',
  }
  const specials = specialNames(choice.cards)
  return specials ? pt('poker.gallery.tileWith', { ...params, specials }) : pt('poker.gallery.tile', params)
}
