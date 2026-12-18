/**
 * The estimates of a board as rows (change board-estimation-phase, task 1.4): one per ticket that was queued, flagged or estimated, in the order of
 * the board (columns, then pinned, then creation). Pure: the snapshot's notes and the estimation state go in; the writers of the exporters take the rows.
 */
import type { Estimate, EstimateFlag, SnapshotNote } from '@retroboard/domain'
import { TICKET_KEY_RE } from './tickets'

export type TicketState = 'estimated' | EstimateFlag | 'open'

export interface TicketRow {
  readonly id: string
  readonly key: string | null
  readonly title: string
  readonly estimate: string | null
  readonly state: TicketState
}

export interface EstimateSource {
  readonly columns: readonly { readonly id: string }[]
  readonly notes: readonly Pick<SnapshotNote, 'id' | 'columnId' | 'text' | 'pinned' | 'createdAt'>[]
  readonly estimates: Readonly<Record<string, Pick<Estimate, 'card'>>>
  readonly flags: Readonly<Record<string, EstimateFlag>>
  readonly queue: readonly string[]
}

const stateOf = (s: EstimateSource, id: string): TicketState =>
  id in s.estimates ? 'estimated' : (s.flags[id] ?? 'open')

/** The tickets in board order. A note that is none of queued, flagged or estimated is not a ticket. */
export function ticketRows(s: EstimateSource): TicketRow[] {
  const order = new Map(s.columns.map((c, i) => [c.id, i]))
  return s.notes
    .filter((n) => n.id in s.estimates || n.id in s.flags || s.queue.includes(n.id))
    .sort(
      (a, b) =>
        (order.get(a.columnId) ?? 0) - (order.get(b.columnId) ?? 0) ||
        (a.pinned ?? Infinity) - (b.pinned ?? Infinity) ||
        a.createdAt - b.createdAt,
    )
    .map((n) => {
      const key = TICKET_KEY_RE.exec(n.text.trim())?.[0] ?? null
      const title = (key ? n.text.trim().slice(key.length) : n.text).trim()
      return { id: n.id, key, title, estimate: s.estimates[n.id]?.card ?? null, state: stateOf(s, n.id) }
    })
}

/** A number Jira's estimate field accepts: digits with an optional decimal part. */
const NUMBER_RE = /^\d+(?:[.,]\d+)?$/

/** What goes to Jira: the estimated tickets with a key, how many estimated ones have no key, and the cards a numeric field would refuse. */
export function jiraRows(rows: readonly TicketRow[]): {
  stories: { key: string; title: string; estimate: string }[]
  withoutKey: number
  nonNumeric: string[]
} {
  const done = rows.filter((r) => r.estimate !== null)
  return {
    stories: done.flatMap((r) => (r.key ? [{ key: r.key, title: r.title, estimate: r.estimate! }] : [])),
    withoutKey: done.filter((r) => !r.key).length,
    nonNumeric: [...new Set(done.map((r) => r.estimate!).filter((c) => !NUMBER_RE.test(c)))],
  }
}
