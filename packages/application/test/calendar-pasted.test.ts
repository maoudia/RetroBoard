import { describe, expect, it } from 'vitest'
import { MAX_ICS_CHARS, parsePastedInvitation } from '../src'

const NOW = Date.parse('2026-10-20T08:00:00Z')
const ok = (text: string, now = NOW) => {
  const r = parsePastedInvitation(text, now)
  if (!r.ok) throw new Error(r.error)
  return r
}
const utc = (s: string) => Date.parse(s)

// Anonymised samples of the invitations each product sends.
const GOOGLE_EN = `Invitation: Sprint 42 retro @ Tue Nov 3, 2026 2pm - 2:45pm (CET) (ana@example.org)

Sprint 42 retro
When
Tue Nov 3, 2026 2pm – 2:45pm (Central European Time - Paris)
Joining info
Join with Google Meet: https://meet.example.org/abc
Organizer
Ana Martin`

const GOOGLE_FR = `Invitation : Rétro sprint 42 @ mar. 3 nov. 2026 14:00 - 14:45 (CET) (ana@example.org)

Rétro sprint 42
Date
mar. 3 nov. 2026 14:00 – 14:45 (heure normale d'Europe centrale - Paris)
Toutes les 2 semaines`

const OUTLOOK_EN = `Subject: Team retrospective
Location: Microsoft Teams Meeting
When: Tuesday, November 3, 2026 2:00 PM-3:00 PM
(UTC+01:00) Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna
Occurs every other week`

const OUTLOOK_FR = `Objet : Rétrospective équipe
Quand : mardi 3 novembre 2026 14:00-15:00
(UTC+01:00) Amsterdam, Berlin, Berne, Rome, Stockholm, Vienne
Se répète toutes les 2 semaines`

describe('parsePastedInvitation: real invitations', () => {
  it('reads a Google Calendar mail in English', () => {
    const r = ok(GOOGLE_EN)
    expect(r.meeting).toEqual({
      title: 'Sprint 42 retro',
      start: utc('2026-11-03T13:00:00Z'),
      durationMs: 45 * 60_000,
      timeZone: null,
      organizer: null,
      attendees: 0,
      recurrence: null,
    })
    expect(r.confidence).toEqual({ title: 'high', start: 'high', duration: 'high', timeZone: 'medium' })
  })

  it('reads a Google Calendar mail in French with its recurrence', () => {
    const r = ok(GOOGLE_FR)
    expect(r.meeting.title).toBe('Rétro sprint 42')
    expect(r.meeting.start).toBe(utc('2026-11-03T13:00:00Z'))
    expect(r.meeting.durationMs).toBe(45 * 60_000)
    expect(r.meeting.recurrence).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r.confidence.recurrence).toBe('medium')
  })

  it('reads an Outlook mail in English: 12-hour clock, UTC offset, every other week', () => {
    const r = ok(OUTLOOK_EN)
    expect(r.meeting).toEqual({
      title: 'Team retrospective',
      start: utc('2026-11-03T13:00:00Z'),
      durationMs: 3_600_000,
      timeZone: null,
      organizer: null,
      attendees: 0,
      recurrence: { freq: 'WEEKLY', interval: 2 },
    })
    expect(r.confidence).toEqual({
      title: 'high',
      start: 'high',
      duration: 'high',
      timeZone: 'medium',
      recurrence: 'medium',
    })
  })

  it('reads an Outlook mail in French', () => {
    const r = ok(OUTLOOK_FR)
    expect(r.meeting.title).toBe('Rétrospective équipe')
    expect(r.meeting.start).toBe(utc('2026-11-03T13:00:00Z'))
    expect(r.meeting.durationMs).toBe(3_600_000)
    expect(r.meeting.recurrence).toEqual({ freq: 'WEEKLY', interval: 2 })
  })
})

describe('parsePastedInvitation: fields', () => {
  it('a named IANA zone wins and is reported', () => {
    const r = ok('Retro\n3 Nov 2026 14:00 - 15:00\nTime zone: Europe/Paris')
    expect(r.meeting.start).toBe(utc('2026-11-03T13:00:00Z'))
    expect(r.meeting.timeZone).toBe('Europe/Paris')
    expect(r.confidence.timeZone).toBe('high')
    expect(r.confidence.start).toBe('high')
  })

  it('an unknown IANA-looking name is not a zone', () => {
    const r = ok('Retro\n3 Nov 2026 14:00 - 15:00\nSee Foo/Bar')
    expect(r.meeting.timeZone).toBeNull()
    expect(r.confidence.timeZone).toBeUndefined()
    expect(r.meeting.start).toBe(new Date(2026, 10, 3, 14).getTime())
    expect(r.confidence.start).toBe('medium')
  })

  it('reads offsets with or without minutes and colon, and abbreviations', () => {
    const at = (zone: string) => ok(`Retro\n3 Nov 2026 14:00 - 15:00 ${zone}`).meeting.start
    expect(at('(UTC+01:00)')).toBe(utc('2026-11-03T13:00:00Z'))
    expect(at('GMT-5')).toBe(utc('2026-11-03T19:00:00Z'))
    expect(at('UTC+0530')).toBe(utc('2026-11-03T08:30:00Z'))
    expect(at('GMT+5:30')).toBe(utc('2026-11-03T08:30:00Z'))
    expect(at('UTC')).toBe(utc('2026-11-03T14:00:00Z'))
    expect(at('GMT')).toBe(utc('2026-11-03T14:00:00Z'))
    expect(at('BST')).toBe(utc('2026-11-03T13:00:00Z'))
    expect(at('CET')).toBe(utc('2026-11-03T13:00:00Z'))
    expect(at('CEST')).toBe(utc('2026-11-03T12:00:00Z'))
    expect(at('EST')).toBe(utc('2026-11-03T19:00:00Z'))
    expect(at('EDT')).toBe(utc('2026-11-03T18:00:00Z'))
    expect(at('CST')).toBe(utc('2026-11-03T20:00:00Z'))
    expect(at('CDT')).toBe(utc('2026-11-03T19:00:00Z'))
    expect(at('PST')).toBe(utc('2026-11-03T22:00:00Z'))
    expect(at('PDT')).toBe(utc('2026-11-03T21:00:00Z'))
  })

  it('reads day-first and month-first dates, ordinals, accents and French abbreviations', () => {
    const day = (d: string) => ok(`Retro\n${d} 10:00 - 11:00 UTC`).meeting.start
    expect(day('3 Nov 2026')).toBe(utc('2026-11-03T10:00:00Z'))
    expect(day('3rd November 2026')).toBe(utc('2026-11-03T10:00:00Z'))
    expect(day('1er décembre 2026')).toBe(utc('2026-12-01T10:00:00Z'))
    expect(day('mar. 3 nov. 2026')).toBe(utc('2026-11-03T10:00:00Z'))
    expect(day('Tuesday, November 3, 2026')).toBe(utc('2026-11-03T10:00:00Z'))
    expect(day('Nov 3rd 2026')).toBe(utc('2026-11-03T10:00:00Z'))
    expect(day('Nov 3')).toBe(utc('2026-11-03T10:00:00Z'))
    const months: [string, number][] = [
      ['janv.', 1],
      ['Feb', 2],
      ['février', 2],
      ['mars', 3],
      ['avril', 4],
      ['May', 5],
      ['mai', 5],
      ['juin', 6],
      ['June', 6],
      ['juil.', 7],
      ['July', 7],
      ['août', 8],
      ['Aug', 8],
      ['sept.', 9],
      ['Oct', 10],
      ['déc.', 12],
      ['Dec', 12],
    ]
    for (const [name, mo] of months) expect(day(`15 ${name} 2026`)).toBe(Date.UTC(2026, mo - 1, 15, 10))
    expect(day('15 Jun 2026')).toBe(Date.UTC(2026, 5, 15, 10))
    expect(day('15 Jul 2026')).toBe(Date.UTC(2026, 6, 15, 10))
  })

  it('a date without a year is the next one: this year, or next year when it is long past', () => {
    expect(ok('Retro\n3 Nov 10:00 - 11:00 UTC').meeting.start).toBe(utc('2026-11-03T10:00:00Z'))
    expect(ok('Retro\n3 Nov 10:00 - 11:00 UTC').confidence.start).toBe('medium')
    expect(ok('Retro\n5 Jan 10:00 - 11:00 UTC').meeting.start).toBe(utc('2027-01-05T10:00:00Z'))
    // within the last 30 days it stays in this year (a retro just started)
    expect(ok('Retro\n10 Oct 10:00 - 11:00', Date.parse('2026-10-20T08:00:00Z')).meeting.start).toBe(
      new Date(2026, 9, 10, 10).getTime(),
    )
    expect(ok('Retro\n9 Oct 10:00 - 11:00', new Date(2026, 10, 20, 8).getTime()).meeting.start).toBe(
      new Date(2027, 9, 9, 10).getTime(),
    )
    // exactly 30 days past is still not long past
    expect(ok('Retro\n9 Oct 10:00 - 11:00', new Date(2026, 9, 9, 10).getTime() + 30 * 86_400_000).meeting.start).toBe(
      new Date(2026, 9, 9, 10).getTime(),
    )
    expect(ok('Retro\n21 Oct 10:00 - 11:00', new Date(2026, 10, 20, 8).getTime()).meeting.start).toBe(
      new Date(2026, 9, 21, 10).getTime(),
    )
  })

  it('without a clock to compare to, the real now is used', () => {
    const y = new Date().getFullYear()
    const start = ok('Retro\n31 Dec 23:00 - 23:30', undefined as unknown as number).meeting.start
    expect(start).not.toBeNull()
    // On 1 January the nearest 31 December is the day before.
    expect([y - 1, y, y + 1]).toContain(new Date(start!).getFullYear())
  })

  it('reads clock ranges in every notation', () => {
    const dur = (r: string) => ok(`Retro 3 Nov 2026 ${r}`).meeting
    expect(dur('14:00 - 14:45').durationMs).toBe(45 * 60_000)
    expect(dur('14h – 14h45').durationMs).toBe(45 * 60_000)
    expect(dur('14h-15h').durationMs).toBe(3_600_000)
    expect(dur('14: - 15:').durationMs).toBe(3_600_000)
    expect(dur('14:00 to 15:30').durationMs).toBe(90 * 60_000)
    expect(dur('14:00 à 15:00').durationMs).toBe(3_600_000)
    expect(dur('14:00—15:00').durationMs).toBe(3_600_000)
    expect(dur('2pm - 2:45pm').durationMs).toBe(45 * 60_000)
    expect(dur('11 - 12:30pm').durationMs).toBe(90 * 60_000)
    expect(dur('11am - 12pm').durationMs).toBe(3_600_000)
    expect(dur('10:30 am - 12:00 pm').durationMs).toBe(90 * 60_000)
    expect(dur('11pm - 12:30am').durationMs).toBe(90 * 60_000)
    expect(dur('9:00 PM-10:00 PM').durationMs).toBe(3_600_000)
    expect(dur('22:00 - 01:00').durationMs).toBe(3 * 3_600_000)
    expect(dur('12:00 am - 1:00 am').durationMs).toBe(3_600_000)
    expect(dur('12:30pm - 1:30pm').durationMs).toBe(3_600_000)
  })

  it('the clock of the start follows the meridiem', () => {
    const at = (r: string) => ok(`Retro 3 Nov 2026 ${r} UTC`).meeting.start
    expect(at('2pm - 3pm')).toBe(utc('2026-11-03T14:00:00Z'))
    expect(at('11 - 12:30pm')).toBe(utc('2026-11-03T11:00:00Z'))
    expect(at('1 - 2:30pm')).toBe(utc('2026-11-03T13:00:00Z'))
    expect(at('12am - 1am')).toBe(utc('2026-11-03T00:00:00Z'))
    expect(at('12:15pm - 1pm')).toBe(utc('2026-11-03T12:15:00Z'))
    expect(at('23:15 - 23:45')).toBe(utc('2026-11-03T23:15:00Z'))
  })

  it('a bare day range or an impossible clock is not a time range', () => {
    expect(ok('Retro 3 - 4 Nov 2026').meeting.durationMs).toBeNull()
    expect(ok('Retro 25:00 - 26:00').meeting.durationMs).toBeNull()
    expect(ok('Retro 14:75 - 15:00').meeting.durationMs).toBeNull()
    expect(ok('Retro 14:00 - 15:99').meeting.durationMs).toBeNull()
    expect(ok('Retro 14:00 - 14:00').meeting.durationMs).toBeNull()
    expect(ok('Retro 3 Nov 2026 14:00 - 14:00').confidence.duration).toBeUndefined()
    expect(ok('Retro 3 Nov 2026 4 - 5:30pm').meeting.durationMs).toBe(90 * 60_000)
  })

  it('no date or no time gives no start; unusable months are skipped', () => {
    expect(ok('Retro\n14:00 - 15:00').meeting.start).toBeNull()
    expect(ok('Retro\n3 Nov 2026').meeting.start).toBeNull()
    expect(ok('Retro\n3 Nov 2026').confidence.start).toBeUndefined()
    expect(ok('Retro\n3 pm 14:00 - 15:00 5 Nov 2026').meeting.start).toBe(new Date(2026, 10, 5, 14).getTime())
    expect(ok('Retro\n3 xyz 2026 14:00 - 15:00').meeting.start).toBeNull()
    expect(ok('Retro\nxyz 3 2026 14:00 - 15:00').meeting.start).toBeNull()
    expect(ok('Retro\nmar. 3 nov. 2026 14:00 - 15:00').meeting.start).toBe(new Date(2026, 10, 3, 14).getTime())
  })

  it('reads the recurrence phrases', () => {
    const r = (t: string) => ok(`Retro\n${t}`).meeting.recurrence
    expect(r('Every 2 weeks')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('every week')).toEqual({ freq: 'WEEKLY', interval: 1 })
    expect(r('Every other week')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('every three weeks')).toEqual({ freq: 'WEEKLY', interval: 3 })
    expect(r('every two weeks')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('toutes les 3 semaines')).toEqual({ freq: 'WEEKLY', interval: 3 })
    expect(r('toutes les deux semaines')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('toutes les trois semaines')).toEqual({ freq: 'WEEKLY', interval: 3 })
    expect(r('tous les 2 semaines')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('Weekly on Tuesday')).toEqual({ freq: 'WEEKLY', interval: 1 })
    expect(r('hebdomadaire')).toEqual({ freq: 'WEEKLY', interval: 1 })
    expect(r('chaque semaine')).toEqual({ freq: 'WEEKLY', interval: 1 })
    expect(r('once')).toBeNull()
    expect(r('biweekly')).toBeNull()
  })
})

describe('parsePastedInvitation: title', () => {
  it('prefers a labelled subject, strips the invitation prefix and the date suffix', () => {
    const title = (t: string) => ok(t).meeting.title
    expect(title('Subject: Sprint retro\nWhen: 3 Nov 2026 14:00-15:00')).toBe('Sprint retro')
    expect(title('Objet : Rétro\nQuand : 3 nov 2026 14:00-15:00')).toBe('Rétro')
    expect(title('Titre: Rétro équipe')).toBe('Rétro équipe')
    expect(title('Event: Retro')).toBe('Retro')
    expect(title('Événement : Rétro')).toBe('Rétro')
    expect(title('Invitation: Retro @ Tue Nov 3, 2026 2pm - 3pm (CET)')).toBe('Retro')
    expect(title('Updated invitation: Retro @ Tue Nov 3 2pm - 3pm')).toBe('Retro')
    expect(title('Invitation mise à jour : Rétro @ mar. 3 nov. 14:00 - 15:00')).toBe('Rétro')
    expect(title('invitation:    Retro   ')).toBe('Retro')
    expect(title('INVITATION: Retro @ Tue Nov 3 2pm - 3pm')).toBe('Retro')
    expect(title('Fwd: Invitation: Retro @ Tue Nov 3 2pm - 3pm')).toBeNull()
    expect(title('Invitation: Retro @ Tue Nov 3 2pm - 3pm\nInvitation: Other @ x')).toBe('Retro')
  })

  it('without a label the first plain line is a medium guess; date and boilerplate lines are not titles', () => {
    const r = ok('Invitation from Google Calendar\n\nWhen\nTue Nov 3, 2026 2pm - 3pm\nSprint retro\nDate 3 Nov')
    expect(r.meeting.title).toBe('Sprint retro')
    expect(r.confidence.title).toBe('medium')
    expect(ok('Quand : 3 nov 14:00 - 15:00\nDate: x\nRétro').meeting.title).toBe('Rétro')
    expect(ok('Invitation from X\nRetro').meeting.title).toBe('Retro')
    expect(ok('Retro 14:00 - 15:00\nSecond').meeting.title).toBe('Second')
    expect(ok(`${'a'.repeat(121)}\nShort`).meeting.title).toBe('Short')
    expect(ok(`${'a'.repeat(120)}\nShort`).meeting.title).toHaveLength(60)
  })

  it('caps the title at the board title limit', () => {
    expect(ok(`Subject: ${'b'.repeat(200)}`).meeting.title).toHaveLength(60)
  })
})

describe('parsePastedInvitation: notation details', () => {
  const at = (text: string) => ok(text).meeting.start
  const dur = (text: string) => ok(text).meeting.durationMs

  it('French month names written in full', () => {
    expect(at('Retro\n15 juillet 2026 10:00 - 11:00 UTC')).toBe(Date.UTC(2026, 6, 15, 10))
    expect(at('Retro\n15 juin 2026 10:00 - 11:00 UTC')).toBe(Date.UTC(2026, 5, 15, 10))
    expect(at('Retro\n15 juil. 2026 10:00 - 11:00 UTC')).toBe(Date.UTC(2026, 6, 15, 10))
    expect(at('Retro\n15 juinx 2026 10:00 - 11:00 UTC')).toBeNull()
  })

  it('runs of spaces between the parts of a date', () => {
    expect(at('Retro\n3  Nov  2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 3, 10))
    expect(at('Retro\n3 Nov  2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 3, 10))
    expect(at('Retro\n3 Nov,  2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 3, 10))
    expect(at('Retro\nNov  3, 2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 3, 10))
    expect(at('Retro\nNov 3  2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 3, 10))
    expect(at('Retro\nNov 3 2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 3, 10))
    expect(at('Retro\nNov 15, 2027 10:00 - 11:00 UTC')).toBe(Date.UTC(2027, 10, 15, 10))
  })

  it('a range needs only one explicit marker, from any side', () => {
    expect(dur('Retro 14:00 - 15')).toBe(3_600_000)
    expect(dur('Retro 9am - 11')).toBe(2 * 3_600_000)
    expect(dur('Retro 9 - 10:30')).toBe(90 * 60_000)
    expect(dur('Retro 9 - 10pm')).toBe(3_600_000)
    expect(dur('Retro 9 - 10')).toBeNull()
  })

  it('a start equal to the end under a meridiem is the morning', () => {
    expect(dur('Retro 12 - 12pm')).toBe(12 * 3_600_000)
    expect(dur('Retro 11 - 11:30pm')).toBe(30 * 60_000)
  })

  it('each side of a range must be a valid clock', () => {
    expect(dur('Retro 24:00 - 10:00')).toBeNull()
    expect(dur('Retro 10:00 - 24:00')).toBeNull()
    expect(dur('Retro 10:60 - 11:00')).toBeNull()
    expect(dur('Retro 10:00 - 11:60')).toBeNull()
    expect(dur('Retro 22:59 - 23:59')).toBe(3_600_000)
    expect(dur('Retro 23:00 - 23:30')).toBe(30 * 60_000)
    expect(dur('Retro 23:30 - 23:40 24:00 - 25:00')).toBe(10 * 60_000)
  })

  it('three-part zone names and a space before the offset', () => {
    const r = ok('Retro\n3 Nov 2026 10:00 - 11:00 America/Argentina/Buenos_Aires')
    expect(r.meeting.timeZone).toBe('America/Argentina/Buenos_Aires')
    expect(r.meeting.start).toBe(Date.UTC(2026, 10, 3, 13))
    expect(at('Retro\n3 Nov 2026 10:00 - 11:00 UTC +01:00')).toBe(Date.UTC(2026, 10, 3, 9))
    expect(at('Retro\n3 Nov 2026 10:00 - 11:00 GMT  -2')).toBe(Date.UTC(2026, 10, 3, 12))
    expect(at('Retro\n3 Nov 2026 10:00 - 11:00 Europe/Paris/x')).toBe(new Date(2026, 10, 3, 10).getTime())
  })

  it('recurrence phrases with several digits, spaces and singular nouns', () => {
    const r = (t: string) => ok(`Retro\n${t}`).meeting.recurrence
    expect(r('every 10 weeks')).toEqual({ freq: 'WEEKLY', interval: 10 })
    expect(r('every  2  weeks')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('every 1 week')).toEqual({ freq: 'WEEKLY', interval: 1 })
    expect(r('toutes les semaine')).toEqual({ freq: 'WEEKLY', interval: 1 })
    expect(r('toutes les 2 semaine')).toEqual({ freq: 'WEEKLY', interval: 2 })
    expect(r('every 2weeks')).toEqual({ freq: 'WEEKLY', interval: 2 })
  })

  it('labels, with or without spaces, and only at the start of a line', () => {
    const title = (t: string) => ok(t).meeting
    expect(title('Subject:Retro').title).toBe('Retro')
    expect(title('Subject :   Retro').title).toBe('Retro')
    expect(title('Titre:Rétro').title).toBe('Rétro')
    expect(ok('See Subject: Retro').confidence.title).toBe('medium')
    expect(title('Hello. Subject: Retro').title).toBe('Hello. Subject: Retro')
    expect(ok('Subject: Retro').confidence.title).toBe('high')
    expect(title('Subject: Retro @ home').title).toBe('Retro @ home')
  })

  it('the invitation subject: prefix, optional words, and the date after the @', () => {
    const m = (t: string) => ok(t)
    expect(m('Invitation: Retro @ Tue Nov 3, 2026').meeting.title).toBe('Retro')
    expect(m('Invitation:Retro @ Tue Nov 3').meeting.title).toBe('Retro')
    expect(m('Invitation : Retro').meeting.title).toBe('Retro')
    expect(m('Invitation: Retro  @  Tue Nov 3, 2026 2pm').meeting.title).toBe('Retro')
    expect(m('Invitation: Retro @Tue Nov 3').meeting.title).toBe('Retro @Tue Nov 3')
    expect(m('Invitation: Retro@Tue').meeting.title).toBe('Retro@Tue')
    expect(m('Invitation: Retro @ x').confidence.title).toBe('high')
    expect(m('Invitation mise à jour: Retro @ x').meeting.title).toBe('Retro')
    expect(m('Updated invitation: Retro').meeting.title).toBe('Retro')
    expect(m('Invitation mise à jour : A @ B @ C').meeting.title).toBe('A')
    expect(m('See invitation: foo').meeting.title).toBe('See invitation: foo')
    expect(m('See invitation: foo').confidence.title).toBe('medium')
    expect(m('Updatedinvitation: foo').meeting.title).toBe('Updatedinvitation: foo')
  })

  it('boilerplate lines are skipped only at their start and as whole words', () => {
    expect(ok('Whenever we meet').meeting.title).toBe('Whenever we meet')
    expect(ok('Retro when needed').meeting.title).toBe('Retro when needed')
    expect(ok('Dates of the retro').meeting.title).toBe('Dates of the retro')
    expect(ok('When\nQuand\nDate\nInvitation from X\nReal title').meeting.title).toBe('Real title')
    expect(ok('Invitation from Google\nWhen 14:00 - 15:00').meeting.title).toBeNull()
  })
})

describe('parsePastedInvitation: refusals', () => {
  it('nothing recognisable is an error, oversized text too', () => {
    expect(parsePastedInvitation('', NOW)).toEqual({ ok: false, error: 'no-event' })
    expect(parsePastedInvitation('  \n \n', NOW)).toEqual({ ok: false, error: 'no-event' })
    expect(parsePastedInvitation('x'.repeat(MAX_ICS_CHARS + 1), NOW)).toEqual({ ok: false, error: 'too-large' })
    expect(parsePastedInvitation(`Retro\n${'x'.repeat(MAX_ICS_CHARS - 6)}`, NOW).ok).toBe(true)
  })

  it('a single field is enough to offer a proposal to confirm', () => {
    expect(ok('3 Nov 2026').meeting.title).toBe('3 Nov 2026')
    expect(ok('14:00 - 15:00').meeting.durationMs).toBe(3_600_000)
  })

  it('input made to make a regex slow stays fast', () => {
    const t0 = Date.now()
    parsePastedInvitation(`${'1 '.repeat(20_000)}${'a-'.repeat(20_000)}${'1 a '.repeat(20_000)}`, NOW)
    expect(Date.now() - t0).toBeLessThan(2000)
  })

  it('minutes of 60 or more are not a time', () => {
    expect(ok('Retro\n10:60 - 11:30').meeting.durationMs).toBeNull()
    expect(ok('Retro\n10:00 - 11:60').meeting.durationMs).toBeNull()
  })
})
