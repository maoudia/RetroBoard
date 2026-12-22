import { addTeam, EMPTY_WORKSPACE, type Workspace } from '@retroboard/application'
import { DEFAULT_VELOCITY, type Velocity } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { cardPoints, isNumericDeck, pointsToDays, readVelocity, setVelocity, velocityOf } from '~/poker/velocity'

const v = (pointsPerDay: number, enabled = true): Velocity => ({ pointsPerDay, enabled })
const base = (): Workspace => addTeam(addTeam(EMPTY_WORKSPACE, 'A', 'a').ws, 'B', 'b').ws

describe('velocity (change poker-team-velocity)', () => {
  it('converts points to workdays rounded to one decimal', () => {
    expect(pointsToDays(5, DEFAULT_VELOCITY)).toBe(5)
    expect(pointsToDays('8', v(1.7))).toBe(4.7)
    expect(pointsToDays('\u00bd', v(1))).toBe(0.5)
    expect(pointsToDays(0, v(2))).toBe(0)
  })

  it('gives nothing when off or when the card is no number', () => {
    expect(pointsToDays(8, v(1.7, false))).toBeUndefined()
    for (const c of ['XL', '?', '~split', '1d', '']) expect(pointsToDays(c, v(1)), c).toBeUndefined()
  })

  it('reads the card of a number and of a half', () => {
    expect(cardPoints('13')).toBe(13)
    expect(cardPoints('1.5')).toBe(1.5)
    expect(cardPoints('\u00bd')).toBe(0.5)
    expect(cardPoints('1a')).toBeNull()
  })

  it('knows a numeric deck: the scale cards are numbers, the special cards do not count', () => {
    expect(isNumericDeck(['0', '1', '2', '?', '~split', '~pass'])).toBe(true)
    expect(isNumericDeck(['\u00bd', '1', '\u2615', '\u221e'])).toBe(true)
    expect(isNumericDeck(['XS', 'S', '?'])).toBe(false)
    expect(isNumericDeck(['1h', '2h'])).toBe(false)
    expect(isNumericDeck(['1', 'x'])).toBe(false)
    expect(isNumericDeck(['?', '~pass'])).toBe(false)
  })

  it('reads an unreadable record as the default', () => {
    expect(readVelocity({ pointsPerDay: 1.7, enabled: false })).toEqual(v(1.7, false))
    for (const x of [undefined, null, {}, { pointsPerDay: 99, enabled: true }, { pointsPerDay: 2, enabled: 'y' }])
      expect(readVelocity(x)).toEqual(DEFAULT_VELOCITY)
  })
})

describe('team velocity', () => {
  it('is on at 1 point per workday for a team that never set it, and for an unknown team', () => {
    expect(velocityOf(base(), 'a')).toEqual(DEFAULT_VELOCITY)
    expect(velocityOf(base(), 'nobody')).toEqual(DEFAULT_VELOCITY)
  })

  it('is remembered by the team that set it and by no other', () => {
    const ws = setVelocity(base(), 'a', v(1.7, false))
    expect(velocityOf(ws, 'a')).toEqual(v(1.7, false))
    expect(velocityOf(ws, 'b')).toEqual(DEFAULT_VELOCITY)
  })

  it('refuses a number out of range or a switch that is no boolean, and reads a damaged record as the default', () => {
    const ws = base()
    expect(setVelocity(ws, 'a', v(0))).toBe(ws)
    expect(setVelocity(ws, 'a', { pointsPerDay: 2, enabled: 'y' as unknown as boolean })).toBe(ws)
    const damaged = { ...ws, teams: ws.teams.map((t) => ({ ...t, velocity: { pointsPerDay: 99 } as never })) }
    expect(velocityOf(damaged, 'a')).toEqual(DEFAULT_VELOCITY)
  })
})
