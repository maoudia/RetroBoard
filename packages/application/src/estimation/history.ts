/**
 * The history of an item (change scrum-poker, task 3.2): the rounds that came before the current one on the same item, so that the room
 * shows the movement towards consensus. An item is a first round and the re-votes that follow it, as in the session summary. Pure.
 */
import { type ConsensusLevel, consensusLevel, type Statistics } from './statistics'

/** Positions (0-based, oldest first) of the rounds before `at` that belong to the same item as the round at `at`. */
export function itemHistory(revotes: readonly boolean[], at: number): number[] {
  if (at < 0 || at >= revotes.length) return []
  const found: number[] = []
  for (let i = at; i > 0 && revotes[i]; i--) found.unshift(i - 1)
  return found
}

/** One line of the history: the round number, its figures and its verdict. */
export interface RoundDigest {
  readonly n: number
  readonly average: number | null
  /** The median, or for an ordinal deck the suggested card; null with no numbered card. */
  readonly median: number | string | null
  readonly verdict: ConsensusLevel | null
  readonly decided: string | null
}

export function digestOf(n: number, stats: Statistics, decided: string | null): RoundDigest {
  return { n, average: stats.average, median: stats.median ?? (stats.ordinal ? stats.suggestion : null), verdict: consensusLevel(stats), decided }
}
