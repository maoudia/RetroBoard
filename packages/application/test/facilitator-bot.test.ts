import { type AgendaState, MIN } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { OVERTIME_NUDGE_MS, overtimeNudge, retroClosed, type TimerSample, wrapUpChecklist } from '../src'

const s = (remainingMs: number, over: Partial<TimerSample> = {}): TimerSample => ({
  key: 'k',
  remainingMs,
  paused: false,
  totalMs: 5 * MIN,
  ...over,
})
const agenda = (current: number): AgendaState => ({
  phases: [
    { id: 'a', kind: 'write', plannedMs: MIN },
    { id: 'b', kind: 'close', plannedMs: MIN },
  ],
  current,
  startedAt: 0,
  pausedAt: null,
  rules: true,
  autoPublish: true,
})

describe('overtimeNudge', () => {
  it('stays quiet before the first step and without a previous sample', () => {
    expect(overtimeNudge(s(-1000), s(-2000))).toBeNull()
    expect(overtimeNudge(null, s(-3 * OVERTIME_NUDGE_MS))).toBeNull()
    expect(overtimeNudge(s(1000), null)).toBeNull()
  })
  it('nudges once per step with the minutes over', () => {
    expect(overtimeNudge(s(-OVERTIME_NUDGE_MS + 1), s(-OVERTIME_NUDGE_MS))).toBe(2)
    expect(overtimeNudge(s(-OVERTIME_NUDGE_MS), s(-OVERTIME_NUDGE_MS - 1000))).toBeNull()
    expect(overtimeNudge(s(-OVERTIME_NUDGE_MS - 1), s(-2 * OVERTIME_NUDGE_MS))).toBe(4)
  })
  it('reports one nudge for a jump over several steps', () => {
    expect(overtimeNudge(s(30_000), s(-5 * OVERTIME_NUDGE_MS))).toBe(10)
  })
  it('ignores pauses, other runs and time added back', () => {
    expect(overtimeNudge(s(-1), s(-OVERTIME_NUDGE_MS, { paused: true }))).toBeNull()
    expect(overtimeNudge(s(-1), s(-OVERTIME_NUDGE_MS, { key: 'other' }))).toBeNull()
    expect(overtimeNudge(s(-OVERTIME_NUDGE_MS), s(30_000))).toBeNull()
  })
})

describe('retroClosed', () => {
  it('is true only on the transition from running to ended', () => {
    expect(retroClosed(agenda(1), agenda(2))).toBe(true)
    expect(retroClosed(agenda(2), agenda(2))).toBe(false)
    expect(retroClosed(agenda(0), agenda(1))).toBe(false)
  })
  it('fires when the first phase is the last one', () => {
    const one = (current: number): AgendaState => ({
      ...agenda(current),
      phases: [{ id: 'a', kind: 'write', plannedMs: MIN }],
    })
    expect(retroClosed(one(0), one(1))).toBe(true)
  })
  it('does not fire on a first sample, an agenda that was never started or a removed agenda', () => {
    expect(retroClosed(null, agenda(2))).toBe(false)
    expect(retroClosed(agenda(-1), agenda(2))).toBe(false)
    expect(retroClosed(agenda(1), null)).toBe(false)
  })
})

describe('wrapUpChecklist', () => {
  const action = (over: Record<string, unknown>) =>
    ({
      id: 'x',
      text: 't',
      owner: 'Ann',
      done: false,
      status: 'todo',
      history: [],
      due: '2026-12-31',
      carriedFrom: null,
      createdAt: 0,
      ...over,
    }) as never
  const done = (list: ReturnType<typeof wrapUpChecklist>) => list.filter((i) => i.done).map((i) => i.id)
  it('has nothing done on an empty board', () => {
    expect(done(wrapUpChecklist({ actions: [] }))).toEqual([])
  })
  it('ticks actions, owners, dates and the ROTI as they are settled', () => {
    expect(
      done(
        wrapUpChecklist({ actions: [action({})], roti: { counts: [0, 0, 0, 1, 0], total: 1, average: 4, mine: null } }),
      ),
    ).toEqual(['actions', 'owners', 'dates', 'roti'])
    expect(done(wrapUpChecklist({ actions: [action({ owner: ' ' }), action({ due: null })] }))).toEqual(['actions'])
  })
  it('ignores closed actions for owners and dates', () => {
    expect(done(wrapUpChecklist({ actions: [action({ owner: '', due: null, status: 'done' })] }))).toEqual([
      'actions',
      'owners',
      'dates',
    ])
  })
})
