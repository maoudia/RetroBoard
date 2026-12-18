/**
 * How the agenda gets to an estimation phase (change board-estimation-phase, task 1.3). Pure: the agenda goes in, the steps to write come out.
 * A board with no agenda (or one that has not started and holds no estimate phase) gets an agenda of one phase; an agenda with an estimate phase
 * still ahead is stepped to it; a running agenda with none gets one after the current phase; an agenda past its estimate phase cannot be entered (null).
 */
import type { AgendaState, PhaseInput } from '@retroboard/domain'

export interface EntryPlan {
  /** Replace the agenda by one estimate phase. */
  readonly set: boolean
  /** Start the agenda. */
  readonly start: boolean
  /** `agenda.next` steps once it runs. */
  readonly steps: number
  /** Put an estimate phase right after the running one first (the agenda runs and holds none). */
  readonly insert?: boolean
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
  if (!a || a.current < 0) return { set: true, start: true, steps: 0 }
  // A running agenda that never held an estimate phase gets one after the current phase; any other agenda cannot be entered.
  return a.current < a.phases.length && !a.phases.some((p) => p.kind === 'estimate')
    ? { set: false, start: false, steps: 1, insert: true }
    : null
}

/** The phases of a running agenda with an estimate phase of 40 minutes after the current one: the list `agenda.set` accepts on a running agenda. */
export const withEstimate = (a: AgendaState): PhaseInput[] => {
  const list = a.phases.map((p) => ({
    kind: p.kind,
    minutes: p.plannedMs / 60_000,
    ...(p.policy ? { policy: p.policy } : {}),
  }))
  list.splice(a.current + 1, 0, { kind: 'estimate', minutes: 40 })
  return list
}
