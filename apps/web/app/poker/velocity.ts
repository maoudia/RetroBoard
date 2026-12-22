/** The velocity of a room and of a team (change poker-team-velocity): points per workday as cards and workdays. Pure; only the poker pages load it. */
import { DEFAULT_VELOCITY, isPointsPerDay, type Velocity } from '@retroboard/domain'
import type { Workspace } from '@retroboard/application'

/** A velocity read from a record that came through a file, a sync or an event: the default for anything that is not one. */
export const readVelocity = (v: unknown): Velocity => {
  const { pointsPerDay, enabled } = (v ?? {}) as Partial<Velocity>
  return isPointsPerDay(pointsPerDay) && typeof enabled === 'boolean' ? { pointsPerDay, enabled } : DEFAULT_VELOCITY
}

/** The points a card stands for, or null for a word, a special card or anything else that is not a number. */
export const cardPoints = (card: string): number | null =>
  card === '\u00bd' ? 0.5 : /^\d+(\.\d+)?$/.test(card) ? Number(card) : null

const isSpecial = (card: string): boolean =>
  card === '?' || card === '\u2615' || card === '\u221e' || card.startsWith('~')

/** A deck whose scale cards are all numbers: Fibonacci, powers of two, linear, or a custom deck of numbers. */
export const isNumericDeck = (cards: readonly string[]): boolean => {
  const scale = cards.filter((c) => !isSpecial(c))
  return scale.length > 0 && scale.every((c) => cardPoints(c) !== null)
}

/** Workdays for points, rounded to one decimal; undefined when the velocity is off or the card is not a number. */
export function pointsToDays(points: string | number, velocity: Velocity): number | undefined {
  const n = typeof points === 'number' ? points : cardPoints(points)
  return !velocity.enabled || n === null ? undefined : Math.round((n / velocity.pointsPerDay) * 10) / 10
}

/** The velocity of a team: what it saved, else the default (on at 1 point per workday). */
export const velocityOf = (ws: Workspace, teamId: string): Velocity =>
  readVelocity(ws.teams.find((t) => t.id === teamId)?.velocity)

/** Remembers the velocity of a team; a number out of range changes nothing. */
export function setVelocity(ws: Workspace, teamId: string, velocity: Velocity): Workspace {
  if (!isPointsPerDay(velocity.pointsPerDay) || typeof velocity.enabled !== 'boolean') return ws
  const { pointsPerDay, enabled } = velocity
  return { ...ws, teams: ws.teams.map((t) => (t.id === teamId ? { ...t, velocity: { pointsPerDay, enabled } } : t)) }
}
