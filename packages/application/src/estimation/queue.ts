/**
 * The queue of an estimation phase (change board-estimation-phase, task 1.3): which notes of which columns, in which order. Pure: it reads the
 * snapshot's columns and notes, never the ledger. A cluster hides its notes (the cluster is the idea), a hidden column or a note awaiting
 * approval is not on the board for everyone, so none of them is queued.
 */
import { MAX_QUEUE, type Column, type SnapshotNote } from '@retroboard/domain'

export interface QueueInput {
  readonly columns: readonly Pick<Column, 'id' | 'hidden'>[]
  readonly notes: readonly Pick<SnapshotNote, 'id' | 'columnId' | 'groupId' | 'pinned' | 'pending' | 'createdAt'>[]
}

export interface QueueOptions {
  /** The columns to read, in the order of the board's columns. */
  readonly sources: readonly string[]
  /** Keep the notes that already hold an estimate (default: they are left out). */
  readonly withEstimated?: boolean
  /** The notes that hold an estimate now. */
  readonly estimated?: ReadonlySet<string>
}

/** The notes a column offers: not clustered, not awaiting approval, in a column that is shown; pinned first (by pin time), then by creation. */
export function columnQueue(input: QueueInput, column: string): string[] {
  const shown = input.columns.find((c) => c.id === column && !c.hidden)
  if (!shown) return []
  return input.notes
    .filter((n) => n.columnId === column && n.groupId === null && !n.pending)
    .sort((a, b) => (a.pinned ?? Infinity) - (b.pinned ?? Infinity) || a.createdAt - b.createdAt)
    .map((n) => n.id)
}

/** How many notes each column offers, and how many of them already hold an estimate (for the dialog's counts). */
export function queueCounts(
  input: QueueInput,
  estimated: ReadonlySet<string>,
): Record<string, { notes: number; estimated: number }> {
  return Object.fromEntries(
    input.columns.map((c) => {
      const ids = columnQueue(input, c.id)
      return [c.id, { notes: ids.length, estimated: ids.filter((id) => estimated.has(id)).length }]
    }),
  )
}

/** The queue: the chosen columns in board order, each in its own order, cut at the queue's cap (`cut` says how many were left out). */
export function buildQueue(
  input: QueueInput,
  options: QueueOptions,
): { items: string[]; sources: string[]; cut: number } {
  const sources = input.columns.map((c) => c.id).filter((id) => options.sources.includes(id))
  const all = sources
    .flatMap((id) => columnQueue(input, id))
    .filter((id) => options.withEstimated || !options.estimated?.has(id))
  return { items: all.slice(0, MAX_QUEUE), sources, cut: Math.max(0, all.length - MAX_QUEUE) }
}
