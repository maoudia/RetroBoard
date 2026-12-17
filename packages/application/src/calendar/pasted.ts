/**
 * Heuristics for a pasted invitation (Google Calendar and Outlook mails, French and English): title, date, time range, zone
 * and recurrence, each with a confidence. The facilitator confirms every field, so a guess may be wrong but never silent.
 */
import { LIMITS } from '@retroboard/domain'
import { MAX_ICS_CHARS, type CalendarError, type MeetingInfo, type Recurrence } from './ics'
import { knownZone, localEpoch, offsetEpoch, zonedEpoch, type Wall } from './zone'

export type Confidence = 'high' | 'medium' | 'low'
export type PastedField = 'title' | 'start' | 'duration' | 'timeZone' | 'recurrence'
export type PastedResult =
  | { ok: true; meeting: MeetingInfo; confidence: Partial<Record<PastedField, Confidence>> }
  | { ok: false; error: CalendarError }

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  fev: 2,
  mar: 3,
  apr: 4,
  avr: 4,
  may: 5,
  mai: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  aou: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}

/** Month number of an English or French month name or abbreviation ("Nov", "novembre", "janv.", "juin"), or null. */
function monthOf(word: string): number | null {
  const w = word.normalize('NFD').replace(/[̀-ͯ.]/g, '').toLowerCase()
  return MONTHS[w === 'juin' ? 'jun' : w.startsWith('juil') ? 'jul' : w.slice(0, 3)] ?? null
}

interface Day {
  y: number | null
  mo: number
  d: number
}

/** "3 Nov 2026", "mar. 3 nov. 2026", "Tuesday, November 3, 2026" - day first wins over month first. */
function findDay(text: string): Day | null {
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})(?:st|nd|rd|th|er)?\s+([A-Za-zÀ-ÿ]{3,9})\.?(?:,?\s+(\d{4}))?/g)) {
    const mo = monthOf(m[2]!)
    if (mo) return { y: m[3] ? Number(m[3]) : null, mo, d: Number(m[1]) }
  }
  for (const m of text.matchAll(/([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?!\d)/g)) {
    const mo = monthOf(m[1]!)
    if (mo) return { y: m[3] ? Number(m[3]) : null, mo, d: Number(m[2]) }
  }
  return null
}

interface Clock {
  h: number
  mi: number
}

/** One side of a range: "14:00", "2pm", "2:45 pm", "14h", "14h45". `fallback` is the meridiem the other side said, for "11 - 12:30pm". */
function clock(h: string, sep: string | undefined, ap: string | undefined, fallback: string | undefined): Clock {
  const hour = Number(h)
  const suffix = (ap ?? fallback)?.toLowerCase()
  return {
    h: suffix === 'pm' && hour < 12 ? hour + 12 : suffix === 'am' && hour === 12 ? 0 : hour,
    mi: Number(sep?.slice(1) || 0),
  }
}

const minutesOf = (c: Clock) => c.h * 60 + c.mi

/** "14:00 - 14:45", "2pm - 2:45pm", "14h - 14h45", "11 - 12:30pm". Needs a colon, an h or am/pm on a side: "3 - 4 Nov" is a date. */
function findRange(text: string): { start: Clock; end: Clock } | null {
  const re =
    /(?<![\d:])(\d{1,2})([:h]\d{0,2})?\s*(am|pm)?\s*(?:-|–|—|to|à)\s*(\d{1,2})([:h]\d{0,2})?\s*(am|pm)?(?![\d:])/gi
  for (const m of text.matchAll(re)) {
    if (!m[2] && !m[3] && !m[5] && !m[6]) continue
    const end = clock(m[4]!, m[5], m[6], m[3])
    let start = clock(m[1]!, m[2], m[3], m[6])
    if (!m[3] && m[6] && minutesOf(start) >= minutesOf(end)) start = clock(m[1]!, m[2], 'am', undefined)
    if (start.h < 24 && end.h < 24 && start.mi < 60 && end.mi < 60) return { start, end }
  }
  return null
}

type Zone = { name: string } | { offset: number }

const ABBREVIATIONS: Record<string, number> = {
  UTC: 0,
  GMT: 0,
  BST: 60,
  CET: 60,
  CEST: 120,
  EST: -300,
  EDT: -240,
  CST: -360,
  CDT: -300,
  PST: -480,
  PDT: -420,
}

/** "Europe/Paris", "(UTC+01:00) Amsterdam", "(GMT+1)", "(CET)". */
function findZone(text: string): Zone | null {
  const iana = /\b([A-Z][A-Za-z]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?)\b/.exec(text)?.[1]
  const named = iana && knownZone(iana)
  if (named) return { name: named }
  const off = /\b(?:UTC|GMT)\s*([+-])(\d{1,2})(?::?(\d{2}))?\b/.exec(text)
  if (off) return { offset: (off[1] === '-' ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3] ?? 0)) }
  const abbr = /\b(UTC|GMT|BST|CEST|CET|EST|EDT|CST|CDT|PST|PDT)\b/.exec(text)?.[1]
  return abbr ? { offset: ABBREVIATIONS[abbr]! } : null
}

const WORD_NUMBERS: Record<string, number> = { other: 2, deux: 2, two: 2, trois: 3, three: 3 }

/** "Every 2 weeks", "every other week", "weekly", "toutes les 2 semaines", "chaque semaine". */
function findRecurrence(text: string): Recurrence | null {
  const m = /(?:every|toutes les|tous les|all)\s+(\d{1,2}|other|two|three|deux|trois)?\s*(?:weeks?|semaines?)/i.exec(
    text,
  )
  if (m) return { freq: 'WEEKLY', interval: m[1] ? (WORD_NUMBERS[m[1].toLowerCase()] ?? Number(m[1])) : 1 }
  return /\b(?:weekly|hebdomadaire|chaque semaine)\b/i.test(text) ? { freq: 'WEEKLY', interval: 1 } : null
}

const SUBJECT = /^(?:subject|objet|title|titre|event|événement|evenement)\s*:\s*(.+)/i
/** The subject line of a calendar mail: "Invitation: Retro @ Tue Nov 3, 2026 2pm - 3pm (CET)" keeps the part before the @. */
// Stryker disable next-line Regex: the surviving variants (the end anchor, the run of spaces before the @) change nothing once the title is trimmed
const INVITATION = /^(?:updated )?invitation(?: mise à jour)?\s*:\s*(.+?)(?:\s+@\s.*)?$/i

function findTitle(lines: string[]): { value: string; confidence: Confidence } | null {
  for (const line of lines) {
    const hit = SUBJECT.exec(line) ?? INVITATION.exec(line)
    // Stryker disable next-line MethodExpression: the lines are trimmed already, so the capture has no outer spaces
    if (hit) return { value: hit[1]!.trim(), confidence: 'high' }
  }
  const first = lines.find(
    (l) => l.length <= 120 && !findRange(l) && !/^(?:invitation from|when|quand|date)\b/i.test(l),
  )
  return first ? { value: first, confidence: 'medium' } : null
}

const MONTH_MS = 30 * 86_400_000

/** Epoch of the first start, in the pasted zone when there is one, else on this device. A date without a year that is already well past means next year. */
function startOf(day: Day, at: Clock, zone: Zone | null, now: number): number {
  const wall: Wall = { y: day.y ?? new Date(now).getFullYear(), mo: day.mo, d: day.d, h: at.h, mi: at.mi, s: 0 }
  if (day.y === null && localEpoch(wall) < now - MONTH_MS) wall.y++
  if (!zone) return localEpoch(wall)
  return 'name' in zone ? zonedEpoch(wall, zone.name) : offsetEpoch(wall, zone.offset)
}

export function parsePastedInvitation(text: string, now: number = Date.now()): PastedResult {
  if (text.length > MAX_ICS_CHARS) return { ok: false, error: 'too-large' }
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const title = findTitle(lines)
  const day = findDay(text)
  const range = findRange(text)
  const zone = findZone(text)
  const recurrence = findRecurrence(text)
  if (!day && !range && !title) return { ok: false, error: 'no-event' }
  const confidence: Partial<Record<PastedField, Confidence>> = {}
  if (title) confidence.title = title.confidence
  const start = day && range ? startOf(day, range.start, zone, now) : null
  if (start !== null) confidence.start = day!.y !== null && zone ? 'high' : 'medium'
  const span = range ? (minutesOf(range.end) - minutesOf(range.start) + 1440) % 1440 : 0
  if (span > 0) confidence.duration = 'high'
  if (zone) confidence.timeZone = 'name' in zone ? 'high' : 'medium'
  if (recurrence) confidence.recurrence = 'medium'
  return {
    ok: true,
    meeting: {
      title: title?.value.slice(0, LIMITS.boardTitle) ?? null,
      start,
      durationMs: span > 0 ? span * 60_000 : null,
      timeZone: zone && 'name' in zone ? zone.name : null,
      organizer: null,
      attendees: 0,
      recurrence,
    },
    confidence,
  }
}
