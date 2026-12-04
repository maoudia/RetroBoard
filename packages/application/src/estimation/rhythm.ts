/**
 * The rhythm of a poker round (change scrum-poker, task 3.3): the countdown, the moment the opener reveals, and the quick-estimate decision.
 * Pure: the device passes the time in, so a test needs no timer.
 */
import type { Statistics } from './statistics'

/** The countdowns the settings offer, in seconds; 0 is none. The ledger accepts any whole number up to its ceiling. */
export const COUNTDOWN_CHOICES: readonly number[] = [0, 15, 30, 60, 120]

/** Seconds left of a round (rounded up), or null when the round has no countdown. Never below 0. */
export function secondsLeft(openedAt: number, countdown: number, now: number): number | null {
  if (countdown <= 0) return null
  return Math.max(0, Math.ceil((openedAt + countdown * 1000 - now) / 1000))
}

export interface RoundClock {
  readonly revealed: boolean
  /** Voters who have a card in, and voters in all (observers are not waited for). */
  readonly voted: number
  readonly voters: number
  readonly cards: number
  readonly autoReveal: boolean
  readonly countdown: number
  readonly openedAt: number
}

/**
 * Whether the device that opened the round should reveal it now: every voter has voted while auto-reveal is on, or the countdown is over.
 * A round with no card at all is never revealed (the ledger refuses it too).
 */
export function dueReveal(r: RoundClock, now: number): boolean {
  if (r.revealed || r.cards === 0) return false
  if (r.autoReveal && r.voters > 0 && r.voted >= r.voters) return true
  return secondsLeft(r.openedAt, r.countdown, now) === 0
}

/**
 * The card a quick-estimate round keeps by itself: the one every card cast is, when no card is special or missing. Anything else needs a
 * discussion, so the room stops there (null).
 */
export function quickDecision(stats: Pick<Statistics, 'cast' | 'counted' | 'unanimous' | 'mode'>): string | null {
  // A unanimous round is one card; when that card counts, it is the mode. A round nobody played in is not unanimous.
  if (!stats.unanimous || stats.counted !== stats.cast) return null
  return stats.mode[0] ?? null
}
