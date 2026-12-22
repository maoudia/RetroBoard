/** The velocity of a team (change poker-team-velocity): points per workday, and the conversion of a card into workdays. Pure. */

export interface Velocity {
  readonly pointsPerDay: number
  readonly enabled: boolean
}

export const VELOCITY_MIN = 0.1
export const VELOCITY_MAX = 50
export const DEFAULT_VELOCITY: Velocity = { pointsPerDay: 1, enabled: true }

const oneDecimal = (n: number): number => Math.round(n * 10) / 10

/** A velocity a person may set: 0.1 to 50 points per workday with at most one decimal. */
export const isPointsPerDay = (n: unknown): n is number =>
  typeof n === 'number' && n >= VELOCITY_MIN && n <= VELOCITY_MAX && oneDecimal(n) === n
