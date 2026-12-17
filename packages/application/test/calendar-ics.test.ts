import { describe, expect, it } from 'vitest'
import { MAX_ICS_CHARS, parseIcs, parseRrule, type MeetingInfo } from '../src'
import { knownZone } from '../src/calendar/zone'

const ics = (...lines: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
const meeting = (text: string): MeetingInfo => {
  const r = parseIcs(text)
  if (!r.ok) throw new Error(r.error)
  return r.meeting
}
const utc = (s: string) => Date.parse(s)

// Anonymised exports of the three calendars (folded lines, escaped text, quoted parameters as each writes them).
const GOOGLE = [
  'BEGIN:VCALENDAR',
  'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
  'VERSION:2.0',
  'CALSCALE:GREGORIAN',
  'METHOD:REQUEST',
  'BEGIN:VEVENT',
  'DTSTART:20261103T130000Z',
  'DTEND:20261103T134500Z',
  'RRULE:FREQ=WEEKLY;WKST=MO;INTERVAL=2;BYDAY=TU',
  'ORGANIZER;CN=Ana Martin:mailto:ana@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=Ana Martin;X-NUM-GUESTS=0:mailto:ana@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;CN=b@example.org;X-NUM-GUESTS=0:mailto:b@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=NEEDS-ACTION;CN=c@example.org:mailto:c@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=NEEDS-ACTION;CN=d@example.org:mailto:d@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=NEEDS-ACTION;CN=e@example.org:mailto:e@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=NEEDS-ACTION;CN=f@example.org:mailto:f@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=NEEDS-ACTION;CN=g@example.org:mailto:g@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=NEEDS-ACTION;CN=h@example.org:mailto:h@example.org',
  'ATTENDEE;CUTYPE=RESOURCE;PARTSTAT=ACCEPTED;CN=Room Paris 4:mailto:room4@resource.example.org',
  'SUMMARY:Sprint 42 retro',
  'DESCRIPTION:Join: https://meet.example.org/abc\\nNotes\\, agenda\\; links',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

const OUTLOOK = [
  'BEGIN:VCALENDAR',
  'METHOD:REQUEST',
  'PRODID:Microsoft Exchange Server 2010',
  'VERSION:2.0',
  'BEGIN:VTIMEZONE',
  'TZID:W. Europe Standard Time',
  'BEGIN:STANDARD',
  'DTSTART:16010101T030000',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'END:STANDARD',
  'END:VTIMEZONE',
  'BEGIN:VEVENT',
  'ORGANIZER;CN="Martin, Ana":MAILTO:ana@example.org',
  'ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN="Bo":MAILTO:bo@example.org',
  'ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN="Cy":MAILTO:cy@example.org',
  'DESCRIPTION;LANGUAGE=en-US:Long description that Outlook folds over several lines so the parser must unf',
  ' old them first',
  'SUMMARY;LANGUAGE=en-US:Team retrospective',
  'DTSTART;TZID=W. Europe Standard Time:20261103T140000',
  'DTEND;TZID=W. Europe Standard Time:20261103T150000',
  'BEGIN:VALARM',
  'TRIGGER:-PT15M',
  'ACTION:DISPLAY',
  'DESCRIPTION:Reminder',
  'END:VALARM',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

const APPLE = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Apple Inc.//macOS 15.0//EN',
  'BEGIN:VEVENT',
  'CREATED:20261020T090000Z',
  'DTSTART;TZID=Europe/Paris:20261103T140000',
  'DURATION:PT1H30M',
  'SEQUENCE:0',
  'SUMMARY:Rétro\\, équipe Plateforme',
  'ORGANIZER;CN=Zoé:mailto:zoe@example.org',
  'RRULE:FREQ=WEEKLY',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\n')

describe('parseIcs: calendar exports', () => {
  it('reads a Google Calendar invitation', () => {
    const m = meeting(GOOGLE)
    expect(m).toEqual({
      title: 'Sprint 42 retro',
      start: utc('2026-11-03T13:00:00Z'),
      durationMs: 45 * 60_000,
      timeZone: null,
      organizer: 'Ana Martin',
      attendees: 8,
      recurrence: { freq: 'WEEKLY', interval: 2 },
    })
  })

  it('reads an Outlook invitation: Windows zone, quoted display name, nested alarm ignored', () => {
    const m = meeting(OUTLOOK)
    expect(m).toEqual({
      title: 'Team retrospective',
      start: utc('2026-11-03T13:00:00Z'),
      durationMs: 3_600_000,
      timeZone: 'Europe/Berlin',
      organizer: 'Martin, Ana',
      attendees: 2,
      recurrence: null,
    })
  })

  it('reads an Apple Calendar event: IANA zone, DURATION, escaped accents, bare LF line ends', () => {
    const m = meeting(APPLE)
    expect(m).toEqual({
      title: 'Rétro, équipe Plateforme',
      start: utc('2026-11-03T13:00:00Z'),
      durationMs: 90 * 60_000,
      timeZone: 'Europe/Paris',
      organizer: 'Zoé',
      attendees: 0,
      recurrence: { freq: 'WEEKLY', interval: 1 },
    })
  })

  it('follows daylight saving time in the zone of the event', () => {
    expect(
      meeting(ics('DTSTART;TZID=Europe/Paris:20260715T140000', 'DTEND;TZID=Europe/Paris:20260715T150000')).start,
    ).toBe(utc('2026-07-15T12:00:00Z'))
    expect(meeting(ics('DTSTART;TZID=America/New_York:20261103T140000', 'DURATION:PT1H')).start).toBe(
      utc('2026-11-03T19:00:00Z'),
    )
  })

  it('never keeps an address: only the count', () => {
    expect(JSON.stringify(meeting(GOOGLE))).not.toContain('example.org')
  })
})

describe('parseIcs: structure', () => {
  it('unfolds lines continued with a space or a tab', () => {
    expect(meeting(ics('SUMMARY:Sprint ', ' 42 ret', '\tro')).title).toBe('Sprint 42 retro')
  })

  it('unescapes text and collapses whitespace', () => {
    expect(meeting(ics('SUMMARY:  a\\, b\\; c \\\\ d\\nline\\Nnext  ')).title).toBe('a, b; c \\ d line next')
  })

  it('keeps colons and semicolons inside quoted parameters', () => {
    const m = meeting(
      ics(
        'ORGANIZER;CN="Ana; Dr: Martin":mailto:a@example.org',
        'DTSTART;TZID="Europe/Paris":20261103T140000',
        'DURATION:PT1H',
      ),
    )
    expect(m.organizer).toBe('Ana; Dr: Martin')
    expect(m.timeZone).toBe('Europe/Paris')
  })

  it('ignores lines without a name or a colon and parameters without a value', () => {
    const m = meeting(ics('garbage', ':novalue', 'SUMMARY;X-EMPTY;=;X-ODD=1:Title'))
    expect(m.title).toBe('Title')
  })

  it('takes the first event, skipping an override of a recurrence unless it is the only one', () => {
    const two = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'RECURRENCE-ID:20261110T130000Z',
      'SUMMARY:Moved',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:Master',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:Third',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    expect(meeting(two).title).toBe('Master')
    const only = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'RECURRENCE-ID:20261110T130000Z',
      'SUMMARY:Moved',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    expect(meeting(only).title).toBe('Moved')
  })

  it('reads nothing from outside an event or after its end', () => {
    const t = [
      'SUMMARY:Outside',
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'SUMMARY:In',
      'END:VEVENT',
      'SUMMARY:After',
      'END:VCALENDAR',
    ].join('\r\n')
    expect(meeting(t).title).toBe('In')
  })

  it('does not close the event on the end of a nested component', () => {
    const t = ics('BEGIN:VALARM', 'SUMMARY:Alarm', 'END:VALARM', 'SUMMARY:Real')
    expect(meeting(t).title).toBe('Real')
  })

  it('rejects text that is not a calendar and oversized files', () => {
    expect(parseIcs('hello')).toEqual({ ok: false, error: 'no-event' })
    expect(parseIcs('')).toEqual({ ok: false, error: 'no-event' })
    expect(parseIcs('BEGIN:VCALENDAR\r\nEND:VCALENDAR')).toEqual({ ok: false, error: 'no-event' })
    expect(parseIcs('x'.repeat(MAX_ICS_CHARS + 1))).toEqual({ ok: false, error: 'too-large' })
    expect(parseIcs(`${ics('SUMMARY:ok')}${' '.repeat(MAX_ICS_CHARS - ics('SUMMARY:ok').length)}`).ok).toBe(true)
  })

  it('an event with nothing readable still imports with empty fields', () => {
    expect(meeting(ics('UID:1'))).toEqual({
      title: null,
      start: null,
      durationMs: null,
      timeZone: null,
      organizer: null,
      attendees: 0,
      recurrence: null,
    })
    expect(meeting(ics('SUMMARY:   ', 'ORGANIZER;CN=  :mailto:a@b.c')).title).toBeNull()
    expect(meeting(ics('ORGANIZER;CN=  :mailto:a@b.c')).organizer).toBeNull()
  })

  it('caps the title at the board title limit', () => {
    expect(meeting(ics(`SUMMARY:${'a'.repeat(200)}`)).title).toHaveLength(60)
  })

  it('counts attendees but not rooms or resources', () => {
    const m = meeting(
      ics(
        'ATTENDEE;CUTYPE=ROOM:mailto:r',
        'ATTENDEE;CUTYPE=resource:mailto:s',
        'ATTENDEE;CUTYPE=INDIVIDUAL:mailto:a',
        'ATTENDEE:mailto:b',
        'ATTENDEE;CUTYPE=GROUP:mailto:c',
      ),
    )
    expect(m.attendees).toBe(3)
  })
})

describe('parseIcs: times', () => {
  it('floating times are on the device, dates alone are all-day events of 24 hours', () => {
    const m = meeting(ics('DTSTART:20261103T140000', 'DTEND:20261103T144500'))
    expect(m.start).toBe(new Date(2026, 10, 3, 14, 0, 0).getTime())
    expect(m.durationMs).toBe(45 * 60_000)
    const day = meeting(ics('DTSTART;VALUE=DATE:20261103'))
    expect(day.start).toBe(new Date(2026, 10, 3).getTime())
    expect(day.durationMs).toBe(86_400_000)
    expect(meeting(ics('DTSTART;VALUE=DATE:20261103', 'DTEND;VALUE=DATE:20261105')).durationMs).toBe(2 * 86_400_000)
  })

  it('an unknown zone name falls back to the device time and is not reported', () => {
    const m = meeting(ics('DTSTART;TZID=Mars/Olympus:20261103T140000', 'DURATION:PT1H'))
    expect(m.timeZone).toBeNull()
    expect(m.start).toBe(new Date(2026, 10, 3, 14).getTime())
  })

  it('accepts a time without seconds', () => {
    expect(meeting(ics('DTSTART:20261103T1400Z', 'DURATION:PT1H')).start).toBe(utc('2026-11-03T14:00:00Z'))
  })

  it('rejects impossible dates', () => {
    for (const v of [
      '20261303T140000Z',
      '20261100T140000Z',
      '20261132T140000Z',
      '20261103T240000Z',
      '20261103T146000Z',
      '20261103T140061Z',
      'tomorrow',
      '2026-11-03',
    ]) {
      expect(meeting(ics(`DTSTART:${v}`, 'SUMMARY:x')).start).toBeNull()
    }
    for (const v of ['20260101T000000Z', '20261001T000000Z', '20261031T235959Z', '20261201T000060Z']) {
      expect(meeting(ics(`DTSTART:${v}`)).start).not.toBeNull()
    }
    expect(meeting(ics('DTSTART:20260101T000000Z')).start).toBe(utc('2026-01-01T00:00:00Z'))
    expect(meeting(ics('DTSTART:20261231T235959Z')).start).toBe(utc('2026-12-31T23:59:59Z'))
  })

  it('reads durations in weeks, days, hours, minutes and seconds', () => {
    const d = (v: string) => meeting(ics('DTSTART:20261103T140000Z', `DURATION:${v}`)).durationMs
    expect(d('PT45M')).toBe(45 * 60_000)
    expect(d('PT1H30M')).toBe(90 * 60_000)
    expect(d('PT90S')).toBe(90_000)
    expect(d('P1DT2H')).toBe(26 * 3_600_000)
    expect(d('P1W')).toBe(7 * 86_400_000)
    expect(d('p2d')).toBe(2 * 86_400_000)
    expect(d('PT0S')).toBeNull()
    expect(d('-PT1H')).toBeNull()
    expect(d('1 hour')).toBeNull()
    expect(d('XPT1H')).toBeNull()
    expect(d('PT1HX')).toBeNull()
    expect(d('P1WX')).toBeNull()
  })

  it('an end before the start gives no duration, the end wins over DURATION', () => {
    expect(meeting(ics('DTSTART:20261103T140000Z', 'DTEND:20261103T130000Z')).durationMs).toBeNull()
    expect(meeting(ics('DTSTART:20261103T140000Z', 'DTEND:20261103T140000Z')).durationMs).toBeNull()
    expect(meeting(ics('DTSTART:20261103T140000Z', 'DTEND:20261103T143000Z', 'DURATION:PT1H')).durationMs).toBe(
      30 * 60_000,
    )
    expect(meeting(ics('DTEND:20261103T143000Z')).durationMs).toBeNull()
  })
})

describe('parseIcs: details', () => {
  it('unfolds lines on bare LF too, and collapses runs of whitespace in a title', () => {
    expect(parseIcs(['BEGIN:VEVENT', 'SUMMARY:Sprint', ' 42', 'END:VEVENT'].join('\n'))).toMatchObject({
      ok: true,
      meeting: { title: 'Sprint42' },
    })
    expect(meeting(ics('SUMMARY:a   b \\n  \\n c')).title).toBe('a b c')
  })

  it('a line without a colon is not a property, however close its name', () => {
    expect(meeting(ics('SUMMARYX', 'SUMMARY:Real')).title).toBe('Real')
    expect(meeting(ics('SUMMARY')).title).toBeNull()
    expect(
      meeting(['BEGIN:VEVENT', 'SUMMARY:x', 'END:VEVENT', 'BEGIN:VEVENT', 'ENDX', 'END:VEVENT'].join('\r\n')).title,
    ).toBe('x')
  })

  it('quotes are removed only when they wrap the whole parameter value', () => {
    expect(meeting(ics('ORGANIZER;CN="Ana"x:mailto:a@b.c')).organizer).toBe('"Ana"x')
    expect(meeting(ics('ORGANIZER;CN=a"b":mailto:a@b.c')).organizer).toBe('a"b"')
    expect(meeting(ics('ORGANIZER;CN="Ana":mailto:a@b.c')).organizer).toBe('Ana')
    expect(meeting(ics('ORGANIZER;CN=Ana=Bo:mailto:a@b.c')).organizer).toBe('Ana=Bo')
  })

  it('parameter names are case-insensitive, a parameter without a value is empty', () => {
    expect(meeting(ics('organizer;cn=Ana:mailto:a@b.c')).organizer).toBe('Ana')
    expect(meeting(ics('ATTENDEE;cutype=room:mailto:a@b.c', 'ATTENDEE;ROLE:mailto:x')).attendees).toBe(1)
  })

  it('property and component names are case-insensitive and tolerate spaces around the value', () => {
    const t = ['begin:vevent ', 'summary:x', ' end:vevent'].join('\r\n')
    expect(parseIcs(t)).toMatchObject({ ok: false })
    expect(parseIcs(['begin: vevent ', 'summary:x', 'end:vevent'].join('\r\n'))).toMatchObject({
      ok: true,
      meeting: { title: 'x' },
    })
    expect(meeting(ics('DTSTART: 20261103T140000Z ', 'DURATION: PT1H ')).start).toBe(utc('2026-11-03T14:00:00Z'))
    expect(meeting(ics('DTSTART:20261103T140000Z', 'DURATION: PT1H ')).durationMs).toBe(3_600_000)
  })

  it('a stamp must be exactly a date or a date-time', () => {
    for (const v of [
      'x20261103T140000Z',
      '20261103T140000Zjunk',
      '20261103T140000Z ok',
      '20260003T140000Z',
      '2026110T140000Z',
    ]) {
      expect(meeting(ics(`DTSTART:${v}`)).start, v).toBeNull()
    }
  })

  it('durations of several digits', () => {
    const d = (v: string) => meeting(ics('DTSTART:20261103T140000Z', `DURATION:${v}`)).durationMs
    expect(d('P10W')).toBe(70 * 86_400_000)
    expect(d('P10D')).toBe(10 * 86_400_000)
    expect(d('PT10H')).toBe(10 * 3_600_000)
    expect(d('PT10M')).toBe(10 * 60_000)
    expect(d('PT10S')).toBe(10_000)
  })

  it('the wall clock of a zone across the daylight-saving changes', () => {
    const at = (tz: string, v: string) => meeting(ics(`DTSTART;TZID=${tz}:${v}`)).start
    expect(at('Europe/Paris', '20260329T003000')).toBe(utc('2026-03-28T23:30:00Z'))
    expect(at('Europe/Paris', '20260329T033000')).toBe(utc('2026-03-29T01:30:00Z'))
    expect(at('Europe/Paris', '20261025T013000')).toBe(utc('2026-10-24T23:30:00Z'))
    expect(at('Europe/Paris', '20261025T033000')).toBe(utc('2026-10-25T02:30:00Z'))
    expect(at('America/New_York', '20261101T013000')).toBe(utc('2026-11-01T05:30:00Z'))
    expect(at('Asia/Kolkata', '20261103T140000')).toBe(utc('2026-11-03T08:30:00Z'))
  })

  it('Windows zone names map to the zone with the same rules', () => {
    const zones: Record<string, string> = {
      'W. Europe Standard Time': 'Europe/Berlin',
      'Romance Standard Time': 'Europe/Paris',
      'Central Europe Standard Time': 'Europe/Budapest',
      'GMT Standard Time': 'Europe/London',
      'Eastern Standard Time': 'America/New_York',
      'Central Standard Time': 'America/Chicago',
      'Pacific Standard Time': 'America/Los_Angeles',
      UTC: 'UTC',
    }
    for (const [windows, iana] of Object.entries(zones)) {
      expect(knownZone(windows), windows).toBe(iana)
      expect(knownZone(iana), iana).toBe(iana)
    }
    expect(knownZone('')).toBeNull()
    expect(knownZone('Not/AZone')).toBeNull()
    expect(meeting(ics('DTSTART;TZID=GMT Standard Time:20261103T140000')).start).toBe(utc('2026-11-03T14:00:00Z'))
    expect(meeting(ics('DTSTART;TZID=Pacific Standard Time:20261103T140000')).start).toBe(utc('2026-11-03T22:00:00Z'))
  })

  it('the attendee count ignores the case of the calendar user type', () => {
    expect(meeting(ics('ATTENDEE;CUTYPE=Room:mailto:a', 'ATTENDEE;CUTYPE=individual:mailto:b')).attendees).toBe(1)
  })
})

describe('parseRrule', () => {
  it('keeps the frequency and the interval only', () => {
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(parseRrule('freq=daily')).toEqual({ freq: 'DAILY', interval: 1 })
    expect(parseRrule('FREQ=MONTHLY')).toEqual({ freq: 'MONTHLY', interval: 1 })
    expect(parseRrule('FREQ=YEARLY;INTERVAL=3')).toEqual({ freq: 'YEARLY', interval: 3 })
  })

  it('refuses what it does not read and repairs a bad interval', () => {
    expect(parseRrule('FREQ=HOURLY')).toBeNull()
    expect(parseRrule('INTERVAL=2')).toBeNull()
    expect(parseRrule('')).toBeNull()
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=0')?.interval).toBe(1)
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=-3')?.interval).toBe(1)
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=x')?.interval).toBe(1)
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=2.9')?.interval).toBe(2)
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=1')?.interval).toBe(1)
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=12')?.interval).toBe(12)
    expect(parseRrule('FREQ=WEEKLY;INTERVAL=')?.interval).toBe(1)
    expect(parseRrule('FREQ=weekly ')).toBeNull()
  })

  it('a line without a colon is ignored, even a bare END, and a value keeps its colons', () => {
    const m = meeting(ics('SUMMARY:Retro: planning', 'END', 'DTSTART:20261103T130000Z', 'DTEND:20261103T134500Z'))
    expect(m.title).toBe('Retro: planning')
    expect(m.durationMs).toBe(45 * 60_000)
  })
})
