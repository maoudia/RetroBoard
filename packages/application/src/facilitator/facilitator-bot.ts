/**
 * Facilitator bot (change local-ai-companion): a pure policy over the agenda, no AI model. The warning
 * and the end of a phase live in timer-events; this adds the overtime nudge, the wrap-up checklist and the
 * moment the report is offered. Like timerEvents it reacts to transitions only, so a reconnect or a re-render
 * never repeats a nudge.
 */
import { type AgendaState, isOpenAction, type Snapshot } from '@retroboard/domain'
import type { TimerSample } from '../timer/timer-events'

/** A running phase over its plan is nudged again every two minutes. */
export const OVERTIME_NUDGE_MS = 120_000

/**
 * Minutes over the plan when a nudge is due between two samples, else null. The first nudge comes one step
 * after the end (the end itself is announced by `ended`); a jump over several steps (sleeping tab) yields one.
 */
export function overtimeNudge(prev: TimerSample | null, next: TimerSample | null): number | null {
  if (!prev || !next || prev.key !== next.key || prev.paused || next.paused) return null
  const steps = (s: TimerSample) => Math.floor(Math.max(0, -s.remainingMs) / OVERTIME_NUDGE_MS)
  const now = steps(next)
  return now > steps(prev) ? (now * OVERTIME_NUDGE_MS) / 60_000 : null
}

const finished = (a: AgendaState) => a.current >= a.phases.length

/** True once, when the agenda goes from running to ended: the facilitator is offered the wrap-up and the report. */
export function retroClosed(prev: AgendaState | null, next: AgendaState | null): boolean {
  return !!prev && !!next && prev.current >= 0 && !finished(prev) && finished(next)
}

export type WrapUpId = 'actions' | 'owners' | 'dates' | 'roti'
export interface WrapUpItem {
  id: WrapUpId
  done: boolean
}

/** What is left to settle before everyone leaves: derived from the board, so ticking happens by doing, not by clicking. */
export function wrapUpChecklist(s: Pick<Snapshot, 'actions' | 'roti'>): WrapUpItem[] {
  const open = s.actions.filter(isOpenAction)
  return [
    { id: 'actions', done: s.actions.length > 0 },
    { id: 'owners', done: s.actions.length > 0 && open.every((a) => a.owner.trim() !== '') },
    { id: 'dates', done: s.actions.length > 0 && open.every((a) => a.due !== null) },
    { id: 'roti', done: (s.roti?.total ?? 0) > 0 },
  ]
}
