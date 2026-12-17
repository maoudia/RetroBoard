/**
 * iCalendar (RFC 5545) subset read on the device (change calendar-agenda-import): the first VEVENT with its title,
 * start, duration, zone, recurrence (FREQ, INTERVAL), organiser display name and attendee count. Untrusted text:
 * size capped, nothing rendered as HTML, attendee addresses are counted and dropped.
 */
import { LIMITS } from '@retroboard/domain'
import { knownZone, localEpoch, offsetEpoch, zonedEpoch, type Wall } from './zone'

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
export interface Recurrence {
  freq: Frequency
  interval: number
}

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
const FREQUENCIES: readonly Frequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']

interface Prop {
  name: string
  params: Map<string, string>
  value: string
}

/** Splits at every `ch` outside double quotes (a quoted parameter may hold colons and semicolons). */
function splitOutside(s: string, ch: string): string[] {
  const parts: string[] = []
  let quoted = false
  let from = 0
  // Stryker disable next-line EqualityOperator: charAt(s.length) is empty, neither a quote nor `ch`
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i)
    if (c === '"') quoted = !quoted
    else if (c === ch && !quoted) {
      parts.push(s.slice(from, i))
      from = i + 1
    }
  }
  parts.push(s.slice(from))
  return parts
}

const unquote = (s: string) => (s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s)

function parseLine(line: string): Prop | null {
  const [head, ...rest] = splitOutside(line, ':') as [string, ...string[]]
  if (!rest.length) return null
  const [name, ...pairs] = splitOutside(head, ';') as [string, ...string[]]
  const params = new Map<string, string>()
  for (const pair of pairs) {
    const [key, ...value] = pair.split('=') as [string, ...string[]]
    params.set(key.toUpperCase(), unquote(value.join('=')))
  }
  return { name: name.toUpperCase(), params, value: rest.join(':') }
}

/** Text value: `\n` `\,` `\;` `\\` undone, whitespace collapsed (a title is one line). */
const unescapeText = (v: string) =>
  v
    .replace(/\\([nN,;\\])/g, (_m, c: string) => (c === 'n' || c === 'N' ? ' ' : c))
    .replace(/\s+/g, ' ')
    .trim()

/** The properties of the first VEVENT that is not an override of a recurrence (nested components such as alarms skipped). */
function eventProps(text: string): Prop[] | null {
  const events: Prop[][] = []
  // Stryker disable next-line ArrayDeclaration: the initial array is replaced at the first VEVENT and never read before
  let current = new Array<Prop>()
  /** Components open: 1 inside the event, more inside a nested one. */
  let depth = 0
  for (const raw of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const p = parseLine(raw)
    if (!p) continue
    if (p.name === 'BEGIN') {
      if (depth > 0) depth++
      else if (p.value.trim().toUpperCase() === 'VEVENT') {
        // Stryker disable next-line ArrayDeclaration: a stray element has no name and matches nothing
        current = new Array<Prop>()
        depth = 1
      }
    } else if (p.name === 'END') {
      if (depth > 1) depth--
      else if (depth === 1) {
        depth = 0
        events.push(current)
      }
    } else if (depth === 1) current.push(p)
  }
  return events.find((e) => !e.some((x) => x.name === 'RECURRENCE-ID')) ?? events[0] ?? null
}

const DATE_TIME = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/

interface Stamp {
  epoch: number
  zone: string | null
  dateOnly: boolean
}

function parseStamp(p: Prop): Stamp | null {
  const m = DATE_TIME.exec(p.value.trim())
  if (!m) return null
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0', m[6] ?? '0'].map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 60) return null
  const wall: Wall = { y, mo, d, h, mi, s }
  const dateOnly = m[4] === undefined
  // Stryker disable next-line ConditionalExpression: without the Z flag a zoneless stamp is read on this device, which is UTC on the mutation runner, so only the true branch can be told apart
  if (m[7]) return { epoch: offsetEpoch(wall, 0), zone: null, dateOnly }
  // Stryker disable next-line StringLiteral: a missing and an empty zone name are both unknown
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
  const rule = new Map(
    value
      .toUpperCase()
      .split(';')
      .map((kv) => kv.split('=') as [string, string | undefined]),
  )
  const freq = FREQUENCIES.find((f) => f === rule.get('FREQ'))
  if (!freq) return null
  return { freq, interval: Math.max(1, Math.floor(Number(rule.get('INTERVAL') ?? 1)) || 1) }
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
  const span = stamp && end ? end.epoch - stamp.epoch : (dur ?? (stamp?.dateOnly ? DAY : 0))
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
      attendees: props.filter(
        (p) => p.name === 'ATTENDEE' && !['RESOURCE', 'ROOM'].includes(String(p.params.get('CUTYPE')).toUpperCase()),
      ).length,
      recurrence: rule ? parseRrule(rule.value) : null,
    },
  }
}
