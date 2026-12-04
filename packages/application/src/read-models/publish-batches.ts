import type { Snapshot } from '@retroboard/domain'

/** Publishes of the same person into the same column inside this window are one line (change publish-announcements). */
export const PUBLISH_WINDOW_MS = 3000
/** More authors than this inside one window give a single summary ("6 people published 23 ideas"). */
export const PUBLISH_SUMMARY_ABOVE = 3

/** Ideas one author put into one column between two snapshots. `author` is null when the author shows no name. */
export interface Published { author: string | null; columnId: string; count: number }

export type PublishAnnouncement =
  | { kind: 'single'; author: string | null; columnId: string; count: number }
  | { kind: 'summary'; people: number; count: number }

/**
 * The ideas that appeared between two snapshots: derived from the events a device already receives, nothing is sent.
 * A null `prev` is the baseline (joining late or replaying a log announces nothing). Only the display name leaves the
 * snapshot, never an id and never the text.
 */
export function publishedBetween(prev: Snapshot | null, next: Snapshot): Published[] {
  if (!prev) return []
  const known = new Set(prev.notes.map((n) => n.id))
  const out: Published[] = []
  for (const n of next.notes) {
    if (known.has(n.id)) continue
    const hit = out.find((p) => p.author === n.author && p.columnId === n.columnId)
    if (hit) hit.count += 1
    else out.push({ author: n.author, columnId: n.columnId, count: 1 })
  }
  return out
}

/** Folds one closed window into lines: one per author and column, or one summary beyond three authors. */
export function announcePublished(items: readonly Published[]): PublishAnnouncement[] {
  if (!items.length) return []
  const merged: Published[] = []
  for (const p of items) {
    const hit = merged.find((m) => m.author === p.author && m.columnId === p.columnId)
    if (hit) hit.count += p.count
    else merged.push({ ...p })
  }
  const people = new Set(merged.map((m) => m.author)).size
  if (people > PUBLISH_SUMMARY_ABOVE) return [{ kind: 'summary', people, count: merged.reduce((n, m) => n + m.count, 0) }]
  return merged.map((m) => ({ kind: 'single' as const, author: m.author, columnId: m.columnId, count: m.count }))
}

export interface PublishBatcher {
  /** Adds publishes seen at `at` (ms). A window that already ran out is closed first and its lines are returned. */
  add(items: readonly Published[], at: number): PublishAnnouncement[]
  /** Closes the window when it has run out at `at` (the caller's timer), else returns nothing. */
  flush(at: number): PublishAnnouncement[]
  /** When the open window runs out, or null when none is open. */
  dueAt(): number | null
  /** Drops what is pending (the board changed). */
  reset(): void
}

/** A fixed window that opens on the first publish, so a burst never delays the line past `windowMs`. */
export function createPublishBatcher(windowMs: number = PUBLISH_WINDOW_MS): PublishBatcher {
  let since: number | null = null
  let pending: Published[] = []
  const close = (): PublishAnnouncement[] => {
    const lines = announcePublished(pending)
    pending = []
    since = null
    return lines
  }
  return {
    add(items, at) {
      if (!items.length) return []
      const late = since !== null && at - since >= windowMs ? close() : []
      if (since === null) since = at
      pending.push(...items)
      return late
    },
    flush(at) {
      return since !== null && at - since >= windowMs ? close() : []
    },
    dueAt: () => (since === null ? null : since + windowMs),
    reset() { pending = []; since = null },
  }
}
