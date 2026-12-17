import { describe, expect, it } from 'vitest'
import { AGENDA_PRESETS, LIMITS, PHASE_FLOOR_MS, presetPhases, type PhaseInput } from '@retroboard/domain'
import {
  addTeam,
  bumpNumber,
  EMPTY_WORKSPACE,
  lastSeries,
  meetingMinutes,
  meetingTitle,
  reminderDelayMs,
  REMINDER_HORIZON_MS,
  REMINDER_LEAD_MS,
  saveRetro,
  scalePhases,
  setDefaults,
  type MeetingInfo,
} from '../src'

const MIN = 60_000
const sum = (p: PhaseInput[]) => p.reduce((n, x) => n + x.minutes, 0)

describe('scalePhases', () => {
  it('scales the 60-minute preset to 45 minutes, in whole minutes, none under the floor', () => {
    const out = scalePhases(presetPhases(60), 45 * MIN)
    expect(sum(out)).toBe(45)
    expect(out.map((p) => p.kind)).toEqual(presetPhases(60).map((p) => p.kind))
    expect(Math.min(...out.map((p) => p.minutes))).toBeGreaterThanOrEqual(PHASE_FLOOR_MS / MIN)
    expect(out.every((p) => Number.isInteger(p.minutes))).toBe(true)
  })

  it('matches the 45-minute preset when scaling its neighbour exactly', () => {
    expect(scalePhases(presetPhases(45), 45 * MIN).map((p) => p.minutes)).toEqual(Object.values(AGENDA_PRESETS[45]))
  })

  it('keeps proportions: bigger phases stay bigger', () => {
    const out = scalePhases(presetPhases(60), 120 * MIN)
    expect(sum(out)).toBe(120)
    expect(out.map((p) => p.minutes)).toEqual([10, 10, 20, 16, 10, 10, 30, 14])
  })

  it('distributes the remainder to the largest fractions, earlier phases first on a tie', () => {
    const three = (m: [number, number, number]): PhaseInput[] => [
      { kind: 'checkin', minutes: m[0] },
      { kind: 'write', minutes: m[1] },
      { kind: 'close', minutes: m[2] },
    ]
    expect(scalePhases(three([1, 1, 1]), 10 * MIN).map((p) => p.minutes)).toEqual([4, 3, 3])
    expect(scalePhases(three([3, 3, 4]), 11 * MIN).map((p) => p.minutes)).toEqual([3, 3, 5])
    expect(scalePhases(three([5, 3, 2]), 7 * MIN).map((p) => p.minutes)).toEqual([4, 2, 1])
  })

  it('pins a short phase at the floor and shares what is left among the others', () => {
    const phases: PhaseInput[] = [
      { kind: 'checkin', minutes: 1 },
      { kind: 'write', minutes: 20 },
      { kind: 'close', minutes: 20 },
    ]
    expect(scalePhases(phases, 10 * MIN).map((p) => p.minutes)).toEqual([1, 5, 4])
    expect(scalePhases(phases, 3 * MIN).map((p) => p.minutes)).toEqual([1, 1, 1])
  })

  it('a total below one floor per phase gives every phase the floor', () => {
    const out = scalePhases(presetPhases(60), 2 * MIN)
    expect(out.map((p) => p.minutes)).toEqual(Array(8).fill(1))
    expect(scalePhases(presetPhases(60), 0).map((p) => p.minutes)).toEqual(Array(8).fill(1))
  })

  it('the floor is a parameter: phases never go under it', () => {
    expect(scalePhases(presetPhases(60), 10 * MIN, 2 * MIN).map((p) => p.minutes)).toEqual(Array(8).fill(2))
    expect(sum(scalePhases(presetPhases(60), 30 * MIN, 2 * MIN))).toBe(30)
    expect(Math.min(...scalePhases(presetPhases(60), 30 * MIN, 2 * MIN).map((p) => p.minutes))).toBeGreaterThanOrEqual(
      2,
    )
    expect(sum(scalePhases(presetPhases(60), 3 * MIN, 2 * MIN))).toBe(16)
  })

  it('gives the extra minutes to the largest fractions, not the largest phases', () => {
    const two = (a: number, b: number): PhaseInput[] => [
      { kind: 'write', minutes: a },
      { kind: 'close', minutes: b },
    ]
    expect(scalePhases(two(19, 31), 5 * MIN).map((p) => p.minutes)).toEqual([2, 3])
    const four = Array.from({ length: 4 }, (): PhaseInput => ({ kind: 'write', minutes: 1 }))
    expect(scalePhases(four, 6 * MIN).map((p) => p.minutes)).toEqual([2, 2, 1, 1])
    expect(scalePhases(four, 5 * MIN).map((p) => p.minutes)).toEqual([2, 1, 1, 1])
  })

  it('rounds the total to whole minutes', () => {
    expect(sum(scalePhases(presetPhases(60), 44.6 * MIN))).toBe(45)
    expect(sum(scalePhases(presetPhases(60), 44.4 * MIN))).toBe(44)
  })

  it('keeps the other fields of a phase and spreads empty or zero phases evenly', () => {
    const policy = { write: false }
    const out = scalePhases(
      [
        { kind: 'write', minutes: 10, policy },
        { kind: 'close', minutes: 10 },
      ],
      30 * MIN,
    )
    expect(out).toEqual([
      { kind: 'write', minutes: 15, policy },
      { kind: 'close', minutes: 15 },
    ])
    expect(scalePhases([], 10 * MIN)).toEqual([])
    expect(
      scalePhases(
        [
          { kind: 'write', minutes: 0 },
          { kind: 'close', minutes: 0 },
        ],
        10 * MIN,
      ).map((p) => p.minutes),
    ).toEqual([5, 5])
    expect(
      scalePhases(
        [
          { kind: 'write', minutes: -4 },
          { kind: 'close', minutes: 8 },
        ],
        10 * MIN,
      ).map((p) => p.minutes),
    ).toEqual([1, 9])
  })

  it('a phase never exceeds the editor limit for a plausible meeting', () => {
    const out = scalePhases(presetPhases(60), 180 * MIN)
    expect(Math.max(...out.map((p) => p.minutes))).toBeLessThanOrEqual(LIMITS.maxPhaseMinutes)
  })
})

describe('meetingMinutes', () => {
  it('whole minutes between 15 minutes and 3 hours', () => {
    expect(meetingMinutes(45 * MIN)).toBe(45)
    expect(meetingMinutes(14.6 * MIN)).toBe(15)
    expect(meetingMinutes(14.4 * MIN)).toBeNull()
    expect(meetingMinutes(180 * MIN)).toBe(180)
    expect(meetingMinutes(180.4 * MIN)).toBe(180)
    expect(meetingMinutes(180.6 * MIN)).toBeNull()
    expect(meetingMinutes(24 * 60 * MIN)).toBeNull()
    expect(meetingMinutes(null)).toBeNull()
    expect(meetingMinutes(0)).toBeNull()
  })
})

describe('reminderDelayMs', () => {
  const now = 1_000_000_000
  it('waits until five minutes before the start', () => {
    expect(REMINDER_LEAD_MS).toBe(5 * MIN)
    expect(reminderDelayMs(now + 30 * MIN, now)).toBe(25 * MIN)
    expect(reminderDelayMs(now + 30 * MIN, now, 10 * MIN)).toBe(20 * MIN)
  })

  it('is due now inside the window, and nothing once started', () => {
    expect(reminderDelayMs(now + 5 * MIN, now)).toBe(0)
    expect(reminderDelayMs(now + 3 * MIN, now)).toBe(0)
    expect(reminderDelayMs(now + 1, now)).toBe(0)
    expect(reminderDelayMs(now, now)).toBeNull()
    expect(reminderDelayMs(now - MIN, now)).toBeNull()
  })

  it('is not armed beyond a day', () => {
    expect(reminderDelayMs(now + REMINDER_HORIZON_MS, now)).toBe(REMINDER_HORIZON_MS - REMINDER_LEAD_MS)
    expect(reminderDelayMs(now + REMINDER_HORIZON_MS + 1, now)).toBeNull()
  })
})

const WEEK = 7 * 24 * 60 * MIN
const meeting = (over: Partial<MeetingInfo>): MeetingInfo => ({
  title: 'Team retro',
  start: 100 * WEEK,
  durationMs: 45 * MIN,
  timeZone: null,
  organizer: null,
  attendees: 0,
  recurrence: { freq: 'WEEKLY', interval: 2 },
  ...over,
})
const last = { title: 'Sprint 41', at: 98 * WEEK }

describe('meetingTitle', () => {
  it('every two weeks after sprint 41 is sprint 42', () => {
    expect(meetingTitle(meeting({}), last)).toBe('Sprint 42')
  })

  it('counts the sprints that went by when a retro was skipped', () => {
    expect(meetingTitle(meeting({ start: 102 * WEEK }), last)).toBe('Sprint 43')
    expect(meetingTitle(meeting({ start: 100 * WEEK, recurrence: { freq: 'WEEKLY', interval: 1 } }), last)).toBe(
      'Sprint 43',
    )
    expect(meetingTitle(meeting({ start: 98 * WEEK + 3 * WEEK }), last)).toBe('Sprint 43')
    expect(meetingTitle(meeting({ start: 98 * WEEK + 2.9 * WEEK }), last)).toBe('Sprint 42')
  })

  it('moves on by one at least, even when the start is before the last retro or unknown', () => {
    expect(meetingTitle(meeting({ start: 90 * WEEK }), last)).toBe('Sprint 42')
    expect(meetingTitle(meeting({ start: null }), last)).toBe('Sprint 42')
    expect(meetingTitle(meeting({ start: 98 * WEEK }), last)).toBe('Sprint 42')
  })

  it('keeps the title of the invitation when it has a number, no weekly rule or no previous retro', () => {
    expect(meetingTitle(meeting({ title: 'Sprint 7 retro' }), last)).toBe('Sprint 7 retro')
    expect(meetingTitle(meeting({ recurrence: null }), last)).toBe('Team retro')
    expect(meetingTitle(meeting({ recurrence: { freq: 'MONTHLY', interval: 1 } }), last)).toBe('Team retro')
    expect(meetingTitle(meeting({}), null)).toBe('Team retro')
  })

  it('has a title for a nameless invitation too, or none', () => {
    expect(meetingTitle(meeting({ title: null }), last)).toBe('Sprint 42')
    expect(meetingTitle(meeting({ title: null }), null)).toBeNull()
    expect(meetingTitle(meeting({ title: '' }), last)).toBe('Sprint 42')
  })

  it('falls back to the invitation when the last title has no number', () => {
    expect(meetingTitle(meeting({}), { title: 'Retro', at: 0 })).toBe('Team retro')
    expect(meetingTitle(meeting({}), { title: '  Sprint 41  ', at: 98 * WEEK })).toBe('Sprint 42')
  })
})

describe('series of a team', () => {
  const retro = (title: string, at: number) => ({
    boardId: `b${at}`,
    teamId: 't1',
    project: null,
    title,
    at,
    actions: [],
  })
  const team = addTeam(EMPTY_WORKSPACE, 'Payments', 't1').ws

  it('is the latest saved retro, or the defaults the team last created with', () => {
    expect(lastSeries(team, 't1')).toBeNull()
    const saved = saveRetro(saveRetro(team, retro('Sprint 40', 5)), retro('Sprint 41', 9))
    expect(lastSeries(saved, 't1')).toEqual({ title: 'Sprint 41', at: 9 })
    expect(lastSeries(saved, 't2')).toBeNull()
    expect(lastSeries(setDefaults(saved, 't1', { title: 'Sprint 42', at: 20 } as never), 't1')).toEqual({
      title: 'Sprint 42',
      at: 20,
    })
    expect(lastSeries(setDefaults(saved, 't1', { title: 'Sprint 42', at: 9 } as never), 't1')).toEqual({
      title: 'Sprint 42',
      at: 9,
    })
    expect(lastSeries(setDefaults(saved, 't1', { title: 'Sprint 42', at: 8 } as never), 't1')).toEqual({
      title: 'Sprint 41',
      at: 9,
    })
    expect(lastSeries(setDefaults(team, 't1', { title: 'Sprint 3' } as never), 't1')).toEqual({
      title: 'Sprint 3',
      at: 0,
    })
    expect(lastSeries(setDefaults(saved, 't1', { title: '', at: 99 } as never), 't1')).toEqual({
      title: 'Sprint 41',
      at: 9,
    })
    expect(lastSeries(saveRetro(team, retro('', 4)), 't1')).toBeNull()
  })

  it('bumpNumber adds the step it is given', () => {
    expect(bumpNumber('Sprint 41')).toBe('Sprint 42')
    expect(bumpNumber('Sprint 41', 3)).toBe('Sprint 44')
    expect(bumpNumber('Retro S9 - A', 2)).toBe('Retro S11 - A')
    expect(bumpNumber('Retro')).toBeNull()
  })
})

describe('scalePhases ties', () => {
  it('hands the leftover minutes to the earliest phases', () => {
    const three = presetPhases(60).slice(0, 3)
    expect(
      scalePhases(
        three.map((p) => ({ ...p, minutes: 10 })),
        10 * MIN,
      ).map((p) => p.minutes),
    ).toEqual([4, 3, 3])
  })
  it('keeps the earliest phases first among equal remainders', () => {
    const five = presetPhases(60).slice(0, 5)
    expect(
      scalePhases(
        five.map((p) => ({ ...p, minutes: 10 })),
        12 * MIN,
      ).map((p) => p.minutes),
    ).toEqual([3, 3, 2, 2, 2])
    expect(
      scalePhases(
        five.map((p) => ({ ...p, minutes: 10 })),
        13 * MIN,
      ).map((p) => p.minutes),
    ).toEqual([3, 3, 3, 2, 2])
  })
})
