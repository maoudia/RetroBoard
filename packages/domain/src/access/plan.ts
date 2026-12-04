/**
 * Participant cap of a board (change board-creation-v2). The facilitator picks a maximum at creation; the plan the
 * facilitator holds (its entitlement) bounds it, and the relay's own hard limit (LIMITS.maxConnections) bounds every plan.
 * Pure: no I/O. The entitlement itself is read by the web app (a signed token once licensing exists, the free plan until then).
 */
import { LIMITS } from '../shared/limits'

/** A board of one is not a retro: the smallest cap a facilitator can set. */
export const MIN_PARTICIPANTS = 2

/** What a plan lets a facilitator do (the part the board creation needs). */
export interface Entitlement { readonly maxParticipants: number }

/** The free plan: up to 15 participants (docs/business-plan.md). It applies whenever no entitlement is held. */
export const FREE_ENTITLEMENT: Entitlement = { maxParticipants: 15 }

/** A cap that can travel in a link or a genesis: a whole number from the smallest board up to the relay's hard limit. */
export const isParticipantCap = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= MIN_PARTICIPANTS && n <= LIMITS.maxConnections

/** The most a plan allows: its own maximum, never above the relay's limit and never below the smallest board. */
export const planCap = (entitlement: Entitlement = FREE_ENTITLEMENT): number =>
  Math.max(MIN_PARTICIPANTS, Math.min(LIMITS.maxConnections, Math.floor(entitlement.maxParticipants)))

/** The cap to use for a request: whole, at least the smallest board, at most the plan's cap. No request means the plan's cap. */
export function capParticipants(requested: number | null | undefined, entitlement: Entitlement = FREE_ENTITLEMENT): number {
  const max = planCap(entitlement)
  if (requested === null || requested === undefined || !Number.isFinite(requested)) return max
  return Math.max(MIN_PARTICIPANTS, Math.min(max, Math.round(requested)))
}
