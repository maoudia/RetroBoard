/**
 * Tickets onto a board (change board-estimation-phase, S4): a ticket is a note whose text is `KEY Title`. This plans what a list of imported tickets
 * does to a board, pure: which notes to add, which to update in place (idempotent by the Jira key), how many do not fit the 300 notes of a board, and the
 * batches the fold accepts. Imported text is content: nothing here logs it, evaluates it or sends it anywhere.
 */
import { LIMITS } from '@retroboard/domain'

/** The key a ticket note starts with. */
export const TICKET_KEY_RE = /^[A-Z][A-Z0-9_]+-\d+\b/
/** The column the tickets land in, the same in both languages. */
export const TICKETS_COLUMN = 'Tickets'

/** The part of an imported story (the parsers of `jira-estimation-import`) that a ticket note keeps. */
export interface TicketInput {
  readonly key: string | null
  readonly title: string
  /** The estimate the issue already holds, as a card, or null. */
  readonly estimate?: string | null
}

export interface TicketNote {
  readonly id: string
  readonly text: string
}

/** The Jira key a ticket note starts with, or null. */
export const ticketKey = (text: string): string | null => TICKET_KEY_RE.exec(text.trim())?.[0] ?? null

const ELLIPSIS = '…'
// eslint-disable-next-line no-control-regex -- control characters are exactly what an imported title must not hold
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g

/** `KEY Title` on one line, with no control character and one space between words. */
function ticketLine(ticket: TicketInput): string {
  const title = ticket.title.replace(CONTROL, '').replace(/\s+/g, ' ').trim()
  return ticket.key && !title.startsWith(ticket.key) ? `${ticket.key} ${title}`.trim() : title || (ticket.key ?? '')
}

/** The line cut to what the board's notes may hold (`max`, the board's own limit) with an ellipsis. */
export function ticketText(ticket: TicketInput, max: number): string {
  const line = ticketLine(ticket)
  const cap = Math.min(max, LIMITS.noteText)
  return line.length <= cap ? line : `${line.slice(0, Math.max(0, cap - 1)).trimEnd()}${ELLIPSIS}`
}

export interface TicketPlan {
  /** Texts of the notes to publish, in the order of the list. */
  readonly add: readonly string[]
  /** Notes whose text is replaced: a ticket that is on the board already with another title. */
  readonly edit: readonly TicketNote[]
  /** Tickets already on the board with the same text. */
  readonly same: number
  /** Tickets that do not fit the board's notes: none of them is added. */
  readonly over: number
  /** Tickets whose text was cut to the board's note length. */
  readonly cut: number
  /** The estimates the tickets hold, by key: they become the imported estimates once the phase starts. */
  readonly estimates: Readonly<Record<string, string>>
}

/**
 * Plans the import of `tickets` onto a board that holds `notes` (published notes with their text) and `count` notes in all.
 * A ticket whose key an existing note starts with updates that note, never a second one; a ticket with no key matches a note of the same text.
 * The same key twice in one list is one ticket (the last title wins). What does not fit under `LIMITS.maxNotes` is counted and left out.
 */
export function planTickets(
  tickets: readonly TicketInput[],
  notes: readonly TicketNote[],
  count: number,
  noteMax: number,
): TicketPlan {
  const there = indexNotes(notes)
  const wanted = new Map<string, TicketInput>()
  for (const t of tickets) wanted.set(t.key ?? `\u0000${t.title}`, t)
  const add: string[] = []
  const edit: TicketNote[] = []
  const estimates: Record<string, string> = {}
  let same = 0
  let cut = 0
  let over = 0
  let room = Math.max(0, LIMITS.maxNotes - count)
  for (const t of wanted.values()) {
    const text = ticketText(t, noteMax)
    if (!text) continue
    if (t.key && t.estimate) estimates[t.key] = t.estimate
    const known = t.key ? there.byKey.get(t.key) : undefined
    if (known ? known.text === text : there.byText.has(text)) same++
    else if (known) edit.push({ id: known.id, text })
    else if (room > 0) {
      add.push(text)
      room--
    } else {
      over++
      continue
    }
    cut += Number(text.length < ticketLine(t).length)
  }
  return { add, edit, same, over, cut, estimates }
}

/** The notes of a board by the key they start with (the first one holds it) and by their text. */
function indexNotes(notes: readonly TicketNote[]): { byKey: Map<string, TicketNote>; byText: Set<string> } {
  const byKey = new Map<string, TicketNote>()
  const byText = new Set<string>()
  for (const n of notes) {
    const key = ticketKey(n.text)
    if (key && !byKey.has(key)) byKey.set(key, n)
    byText.add(n.text)
  }
  return { byKey, byText }
}

/** Cuts a list into the batches of notes a board accepts in one event (`LIMITS.maxBatch`). */
export function noteBatches<T>(items: readonly T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += LIMITS.maxBatch) out.push(items.slice(i, i + LIMITS.maxBatch))
  return out
}
