/**
 * iCalendar (RFC 5545) subset read on the device (change calendar-agenda-import): the first VEVENT with its title,
 * start, duration, zone, recurrence (FREQ, INTERVAL), organiser display name and attendee count. Untrusted text:
 * size capped, nothing rendered as HTML, attendee addresses are counted and dropped.
 */
import { LIMITS } from '@retroboard/domain'
import { knownZone, localEpoch, offsetEpoch, zonedEpoch, type Wall } from './zone'

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
export interface Recurrence { freq: Frequency; interval: number }

export interface MeetingInfo {
  title: string | null
  /** Epoch ms of the start; null when the invitation has none. */
  start: number | null
  durationMs: number | null
  /** Zone the invitation names (IANA), null for a floating or UTC time. */
  timeZone: string | null
  organizer: string | null
  /** People invited, never their addresses. */
  attendees: number
  recurrence: Recurrence | null
}

export type CalendarError = 'too-large' | 'no-event'
export type IcsResult = { ok: true; meeting: MeetingInfo } | { ok: false; error: CalendarError }

export const MAX_ICS_CHARS = 256 * 1024
const FREQUENCIES: readonly string[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']

interface Prop { name: string; params: Map<string, string>; value: string }

/** Index of the first `ch` outside double quotes, or -1. */
function outsideQuotes(s: string, ch: string, from = 0): number {
  let quoted = false
  for (let i = from; i < s.length; i++) {
    const c = s.charAt(i)
    if (c === '"') quoted = !quoted
    else if (c === ch && !quoted) return i
  }
  return -1
}

const unquote = (s: string) => (s.startsWith('"') && s.endsWith('"') && s.length > 1 ? s.slice(1, -1) : s)

function parseLine(line: string): Prop | null {
  const colon = outsideQuotes(line, ':')
  if (colon < 1) return null
  const head = line.slice(0, colon)
  const params = new Map<string, string>()
  let semi = outsideQuotes(head, ';')
  const name = (semi < 0 ? head : head.slice(0, semi)).toUpperCase()
  while (semi >= 0) {
    const next = outsideQuotes(head, ';', semi + 1)
    const part = head.slice(semi + 1, next < 0 ? undefined : next)
    const eq = part.indexOf('=')
    if (eq > 0) params.set(part.slice(0, eq).toUpperCase(), unquote(part.slice(eq + 1)))
    semi = next
  }
  return { name, params, value: line.slice(colon + 1) }
}

/** Text value: `\n` `\,` `\;` `\\` undone, whitespace collapsed (a title is one line). */
const unescapeText = (v: string) => v.replace(/\\([nN,;\\])/g, (_m, c: string) => (c === 'n' || c === 'N' ? ' ' : c)).replace(/\s+/g, ' ').trim()

/** The properties of the first VEVENT that is not an override of a recurrence (nested components such as alarms skipped). */
function eventProps(text: string): Prop[] | null {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  let found: Prop[] | null = null
  let current: Prop[] | null = null
  let depth = 0
  for (const raw of lines) {
    const p = parseLine(raw)
    if (!p) continue
    const v = p.value.trim().toUpperCase()
    if (p.name === 'BEGIN' && current) depth++
    else if (p.name === 'BEGIN' && v === 'VEVENT') current = []
    else if (p.name === 'END' && current && depth > 0) depth--
    else if (p.name === 'END' && current && v === 'VEVENT') {
      if (!current.some((x) => x.name === 'RECURRENCE-ID')) return current
      found ??= current
      current = null
    } else if (current && depth === 0) current.push(p)
  }
  return found
}

const DATE_TIME = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/

interface Stamp { epoch: number; zone: string | null; dateOnly: boolean }

function parseStamp(p: Prop): Stamp | null {
  const m = DATE_TIME.exec(p.value.trim())
  if (!m) return null
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0', m[6] ?? '0'].map(Number) as [number, number, number, number, number, number]
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 60) return null
  const wall: Wall = { y, mo, d, h, mi, s }
  const dateOnly = m[4] === undefined
  if (m[7]) return { epoch: offsetEpoch(wall, 0), zone: null, dateOnly }
  const zone = knownZone(p.params.get('TZID') ?? '')
  return { epoch: zone ? zonedEpoch(wall, zone) : localEpoch(wall), zone, dateOnly }
}

const DAY = 86_400_000
const DURATION = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

function parseDuration(value: string): number | null {
  const m = DURATION.exec(value.trim().toUpperCase())
  if (!m) return null
  const [w, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0)) as [number, number, number, number, number]
  return ((w * 7 + d) * 24 * 60 * 60 + h * 3600 + mi * 60 + s) * 1000
}

export function parseRrule(value: string): Recurrence | null {
  const rule = new Map(value.toUpperCase().split(';').map((kv) => kv.split('=') as [string, string | undefined]))
  const freq = rule.get('FREQ') ?? ''
  if (!FREQUENCIES.includes(freq)) return null
  const interval = Math.floor(Number(rule.get('INTERVAL') ?? 1))
  return { freq: freq as Frequency, interval: interval >= 1 ? interval : 1 }
}

export function parseIcs(text: string): IcsResult {
  if (text.length > MAX_ICS_CHARS) return { ok: false, error: 'too-large' }
  const props = eventProps(text)
  if (!props) return { ok: false, error: 'no-event' }
  const find = (name: string) => props.find((p) => p.name === name)
  const start = find('DTSTART')
  const stamp = start && parseStamp(start)
  const endProp = find('DTEND')
  const end = endProp && parseStamp(endProp)
  const durProp = find('DURATION')
  const dur = durProp ? parseDuration(durProp.value) : null
  const span = stamp && end ? end.epoch - stamp.epoch : dur ?? (stamp?.dateOnly ? DAY : 0)
  const summary = find('SUMMARY')
  const organizer = find('ORGANIZER')?.params.get('CN')
  const rule = find('RRULE')
  return {
    ok: true,
    meeting: {
      title: summary ? unescapeText(summary.value).slice(0, LIMITS.boardTitle) || null : null,
      start: stamp ? stamp.epoch : null,
      durationMs: span > 0 ? span : null,
      timeZone: stamp ? stamp.zone : null,
      organizer: organizer ? unescapeText(organizer) || null : null,
      attendees: props.filter((p) => p.name === 'ATTENDEE' && !['RESOURCE', 'ROOM'].includes(p.params.get('CUTYPE')?.toUpperCase() ?? '')).length,
      recurrence: rule ? parseRrule(rule.value) : null,
    },
  }
}
