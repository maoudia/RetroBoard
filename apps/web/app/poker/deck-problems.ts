/** The problems of a deck in words (change poker-deck-studio, S7): one sentence per problem that names the card and says what to do. */
import type { DeckProblem } from '@retroboard/application'
import { DECK_MAX } from '@retroboard/domain'
import { pt } from '~/poker/strings'

/** `cards` are the labels as typed, `size` the whole deck with its special cards (for "remove n"). */
export function problemSentences(
  cards: readonly string[],
  problems: readonly DeckProblem[],
  size = cards.length,
): string[] {
  return problems.map((p) => {
    const at = p.cards[0] ?? 0
    const card = (cards[at] ?? '').trim()
    return pt(`poker.builder.problem.${p.kind}` as const, {
      n: p.kind === 'too-many' ? size - DECK_MAX : at + 1,
      card,
      len: [...card].length,
    })
  })
}
