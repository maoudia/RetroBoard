/** The estimation of the board as the report and the exports tell it (change board-estimation-phase, task 5.2): the rows of its tickets and the rounds played. */
import {
  type EstimateMark,
  reportEstimation,
  ticketKey,
  ticketRows,
  type ReportEstimation,
} from '@retroboard/application'
import type { EstimationState, Peer, Snapshot } from '@retroboard/domain'

/** Null when the board never estimated: no ticket was queued, flagged or estimated, so the writers add nothing. */
export function boardEstimation(e: EstimationState | null, s: Snapshot | null): ReportEstimation | null {
  if (!e || !s) return null
  const rows = ticketRows({
    columns: s.columns,
    notes: s.notes,
    estimates: e.estimates,
    flags: e.flags,
    queue: e.queue,
  })
  if (!rows.length) return null
  const revealed = new Set(e.poker.rounds.filter((r) => r.revealKey !== null).map((r) => r.id))
  const played = Object.entries(e.items).flatMap(([round, item]) => (revealed.has(round) ? [item] : []))
  return reportEstimation(rows, played)
}

/**
 * The estimates of the board as the activity feed names them (task 5.3): the card, who set it and how the ticket is called. A facilitator signs
 * with the board's facilitator key, not a seat: the name of the lead stands for it.
 */
export function estimateMarks(
  e: EstimationState,
  s: Snapshot,
  peers: readonly Peer[],
  facilitatorKey: string | null,
): Record<string, EstimateMark> {
  return Object.fromEntries(
    Object.entries(e.estimates).map(([id, est]) => {
      const text = s.notes.find((n) => n.id === id)?.text.trim() ?? ''
      const who =
        peers.find((p) => p.key === est.by)?.name ??
        (est.by === facilitatorKey ? peers.find((p) => p.role === 'facilitator')?.name : null) ??
        null
      return [id, { card: est.card, who, ticket: ticketKey(text) ?? text.slice(0, 40) }]
    }),
  )
}
