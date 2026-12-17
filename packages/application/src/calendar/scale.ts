/** Sizing an agenda to an imported meeting (change calendar-agenda-import). */
import { MIN, PHASE_FLOOR_MS, type PhaseInput } from '@retroboard/domain'

/** Meetings outside this range are not sized to: a stand-up slot or an all-day block is not a retro. */
export const MEETING_MINUTES = { min: 15, max: 180 } as const

/** Whole minutes of a meeting, or null when it is not a plausible retro length. */
export function meetingMinutes(durationMs: number | null): number | null {
  const minutes = Math.round((durationMs ?? 0) / MIN)
  return minutes >= MEETING_MINUTES.min && minutes <= MEETING_MINUTES.max ? minutes : null
}

/**
 * The phases scaled in whole minutes to a total, in proportion to their length, none under the phase floor.
 * Phases too short for their share are pinned at the floor and the rest share what remains (largest remainder).
 */
export function scalePhases(
  phases: readonly PhaseInput[],
  totalMs: number,
  floorMs: number = PHASE_FLOOR_MS,
): PhaseInput[] {
  const floor = Math.ceil(floorMs / MIN)
  const total = Math.max(phases.length * floor, Math.round(totalMs / MIN))
  const raw = phases.map((p) => Math.max(p.minutes, 0))
  const weight = raw.some((w) => w > 0) ? raw : raw.map(() => 1)
  const pinned = new Set<number>()
  let sum = 0
  let budget = 0
  for (let again = true; again;) {
    again = false
    budget = total - pinned.size * floor
    sum = weight.reduce((n, w, i) => n + (pinned.has(i) ? 0 : w), 0)
    for (const [i, w] of weight.entries()) {
      // Stryker disable next-line EqualityOperator: a share exactly at the floor gives the same minutes pinned or not
      if (!pinned.has(i) && (budget * w) / sum < floor) {
        pinned.add(i)
        again = true
        break
      }
    }
  }
  const ideal = weight.map((w, i) => (pinned.has(i) ? floor : (budget * w) / sum))
  const minutes = ideal.map(Math.floor)
  const left = total - minutes.reduce((n, m) => n + m, 0)
  // Stryker disable next-line ArithmeticOperator: the sort is stable and the input is in index order, so the index tie-break is only a guard
  const order = ideal.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac || a.i - b.i)
  for (const { i } of order.slice(0, left)) minutes[i]!++
  return phases.map((p, i) => ({ ...p, minutes: minutes[i]! }))
}
