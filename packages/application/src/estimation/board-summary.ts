/**
 * The summary of an estimation phase (change board-estimation-phase, task 5.1): the tickets estimated, parked, to split and still open, the total of
 * the numeric estimates, the rounds taken and the most rounds one ticket needed. Pure: the ticket rows and the item of each revealed round go in.
 */
import type { TicketRow } from './export'
import { cardValue } from './statistics'

export interface PhaseSummary {
  readonly estimated: number
  readonly parked: number
  readonly split: number
  /** Tickets still to estimate. */
  readonly open: number
  /** Sum of the numeric estimates (special cards and words count for nothing). */
  readonly total: number
  readonly rounds: number
  /** The most rounds one ticket took. */
  readonly longest: number
}

/** `played`: the ticket of each revealed round, one entry per round. */
export function phaseSummary(rows: readonly TicketRow[], played: readonly string[]): PhaseSummary {
  const done = rows.flatMap((r) => (r.estimate === null ? [] : [r.estimate]))
  const count = (state: TicketRow['state']) => rows.filter((r) => r.state === state).length
  const perTicket = new Map<string, number>()
  for (const id of played) perTicket.set(id, (perTicket.get(id) ?? 0) + 1)
  return {
    estimated: done.length,
    parked: count('parked'),
    split: count('split'),
    open: count('open'),
    total: done.reduce((sum, card) => sum + (cardValue(card) ?? 0), 0),
    rounds: played.length,
    longest: Math.max(0, ...perTicket.values()),
  }
}

/** What the report and the exports say of the estimation: one line per ticket (no card by person anywhere) and the rounds each estimated ticket took. */
export interface ReportEstimation {
  readonly summary: PhaseSummary
  readonly tickets: readonly {
    readonly id: string
    readonly key: string | null
    readonly title: string
    readonly estimate: string | null
    readonly state: TicketRow['state']
    readonly rounds: number
  }[]
  /** Rounds taken by each estimated ticket, in the order of the board. */
  readonly trend: readonly number[]
}

export function reportEstimation(rows: readonly TicketRow[], played: readonly string[]): ReportEstimation {
  const rounds = (id: string) => played.filter((p) => p === id).length
  return {
    summary: phaseSummary(rows, played),
    tickets: rows.map((r) => ({
      id: r.id,
      key: r.key,
      title: r.title,
      estimate: r.estimate,
      state: r.state,
      rounds: rounds(r.id),
    })),
    trend: rows.filter((r) => r.state === 'estimated').map((r) => rounds(r.id)),
  }
}
