/** The rows of the queue panel (change board-estimation-phase, task 2.1): pure, so the order rules are unit tested. */
import { TICKET_KEY_RE } from '@retroboard/application'
import type { EstimationState } from '@retroboard/domain'

export interface QueueRow {
  readonly id: string
  readonly key: string | null
  readonly title: string
  readonly state: 'queued' | 'parked' | 'split'
  readonly current: boolean
}

interface NoteLike {
  readonly id: string
  readonly text: string
  readonly pending?: boolean
  readonly groupId?: string | null
}

/** The queue in its order, then the tickets taken out of it (parked, to split). A deleted note has no row. */
export function queueRows(state: EstimationState, notes: readonly NoteLike[]): QueueRow[] {
  const by = new Map(notes.map((n) => [n.id, n]))
  const row = (id: string, flag: QueueRow['state']): QueueRow[] => {
    const text = by.get(id)?.text.trim()
    if (text === undefined) return []
    const key = TICKET_KEY_RE.exec(text)?.[0] ?? null
    return [
      { id, key, title: (key ? text.slice(key.length) : text).trim(), state: flag, current: id === state.current },
    ]
  }
  return [
    ...state.queue.flatMap((id) => row(id, 'queued')),
    ...Object.entries(state.flags).flatMap(([id, f]) => row(id, f)),
  ]
}

/** The notes that could join the queue: not queued, not taken out, no estimate, not awaiting approval, not in a cluster. */
export function addable(state: EstimationState, notes: readonly NoteLike[]): NoteLike[] {
  return notes.filter(
    (n) =>
      !state.queue.includes(n.id) &&
      !(n.id in state.flags) &&
      !(n.id in state.estimates) &&
      !n.pending &&
      !n.groupId &&
      n.text.trim() !== '',
  )
}

/** Where a key moves the ticket at `index` of `length`: Alt+Arrow one place, Alt+Home / Alt+End to the ends; null for any other key. */
export function moveTarget(index: number, key: string, length: number): number | null {
  const to =
    key === 'ArrowUp' || key === 'ArrowLeft'
      ? index - 1
      : key === 'ArrowDown' || key === 'ArrowRight'
        ? index + 1
        : key === 'Home'
          ? 0
          : key === 'End'
            ? length - 1
            : null
  return to === null || to < 0 || to >= length || to === index ? null : to
}
