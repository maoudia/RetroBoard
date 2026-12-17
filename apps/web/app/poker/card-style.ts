/** What the cards of a page are drawn as, given by whoever holds the deck (a room, the builder) to every card below it (change poker-deck-studio). */
import type { DeckLook } from '@retroboard/application'

export interface CardStyle {
  readonly look: DeckLook
  readonly deck: readonly string[]
}

export const CARD_STYLE: InjectionKey<Ref<CardStyle> | ComputedRef<CardStyle>> = Symbol('poker-card-style')
