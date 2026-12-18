/**
 * The estimates a Jira import carried (change board-estimation-phase, S4): they wait on this device, by Jira key, until the facilitator starts the
 * estimation, which writes them into the board as imported estimates. They are board content, so they never leave the tab: sessionStorage only.
 */
const keyOf = (roomId: string) => `retroboard:ticket-estimates:${roomId}`

type Estimates = Record<string, string>

function read(roomId: string): Estimates {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(keyOf(roomId)) ?? '{}')
    return typeof parsed === 'object' && parsed !== null ? (parsed as Estimates) : {}
  } catch {
    return {}
  }
}

/** Remembers the estimates of an import (a later import of the same key replaces the card). */
export function stashEstimates(roomId: string, estimates: Estimates): void {
  if (Object.keys(estimates).length === 0) return
  try {
    sessionStorage.setItem(keyOf(roomId), JSON.stringify({ ...read(roomId), ...estimates }))
  } catch {
    /* the estimates are an extra: the import went through without them */
  }
}

/** What is waiting, and forget it. */
export function takeEstimates(roomId: string): Estimates {
  const found = read(roomId)
  try {
    sessionStorage.removeItem(keyOf(roomId))
  } catch {
    /* nothing to forget */
  }
  return found
}

/** The `estimate.set` commands an import's estimates make for the queued notes: the card waiting for the Jira key a note starts with. */
export function importedEstimates(
  notes: readonly { id: string; text: string }[],
  items: readonly string[],
  waiting: Estimates,
  keyOfText: (text: string) => string | null,
): { item: string; card: string }[] {
  return notes.flatMap((n) => {
    const card = items.includes(n.id) ? waiting[keyOfText(n.text) ?? ''] : undefined
    return card ? [{ item: n.id, card }] : []
  })
}
