/**
 * How the agenda gets to an estimation phase (change board-estimation-phase, task 1.3). Pure: the agenda goes in, the steps to write come out.
 * A board with no agenda (or one that has not started and holds no estimate phase) gets an agenda of one phase; an agenda with an estimate phase
 * still ahead is stepped to it; an agenda past its last estimate phase cannot be entered (null).
 */
import type { AgendaState } from '@retroboard/domain'

export interface EntryPlan {
  /** Replace the agenda by one estimate phase. */
  readonly set: boolean
  /** Start the agenda. */
  readonly start: boolean
  /** `agenda.next` steps once it runs. */
  readonly steps: number
}

/** Phases between the one running (or the first) and the next phase of the kind `estimate`, or null when there is none ahead. */
export function stepsToEstimate(a: AgendaState | null): number | null {
  if (!a || a.current >= a.phases.length) return null
  const from = Math.max(a.current, 0)
  const at = a.phases.findIndex((p, i) => p.kind === 'estimate' && i >= from)
  return at === -1 ? null : at - from
}

export function entryPlan(a: AgendaState | null): EntryPlan | null {
  const steps = stepsToEstimate(a)
  if (steps !== null) return { set: false, start: !a || a.current < 0, steps }
  // Nothing to enter: only an agenda that is missing or not started may be replaced.
  return !a || a.current < 0 ? { set: true, start: true, steps: 0 } : null
}
