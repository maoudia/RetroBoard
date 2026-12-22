import { describe, expect, it } from 'vitest'
import { readPokerInit } from '~/poker/init'

const store = (value: string | null) => ({ getItem: () => value })

describe('the hand-off of a poker room', () => {
  it('reads a poker init, keeps the moderation switch only when on', () => {
    expect(
      readPokerInit(store(JSON.stringify({ kind: 'poker', deck: ['1', '2'], themeId: 'noel', everyone: true })), 'r'),
    ).toEqual({ kind: 'poker', deck: ['1', '2'], themeId: 'noel', everyone: true })
    expect(
      readPokerInit(store(JSON.stringify({ kind: 'poker', deck: ['1', '2'], themeId: 'noel', everyone: false })), 'r'),
    ).toEqual({ kind: 'poker', deck: ['1', '2'], themeId: 'noel' })
  })
  it('reads the velocity of the team, and falls back to the default for one that is no velocity', () => {
    const base = { kind: 'poker', deck: ['1', '2'], themeId: 'noel' }
    const read = (velocity: unknown) => readPokerInit(store(JSON.stringify({ ...base, velocity })), 'r')?.velocity
    expect(read({ pointsPerDay: 1.7, enabled: false })).toEqual({ pointsPerDay: 1.7, enabled: false })
    expect(read({ pointsPerDay: 99, enabled: true })).toEqual({ pointsPerDay: 1, enabled: true })
    expect(readPokerInit(store(JSON.stringify(base)), 'r')?.velocity).toBeUndefined()
  })
  it('ignores a board hand-off, a missing one and garbage', () => {
    expect(readPokerInit(store(JSON.stringify({ templateId: 'x', themeId: 'noel' })), 'r')).toBeNull()
    expect(readPokerInit(store(null), 'r')).toBeNull()
    expect(readPokerInit(store('{'), 'r')).toBeNull()
    expect(readPokerInit(undefined, 'r')).toBeNull()
  })
})

describe('stories carried from a board (task 7.2)', () => {
  it('keeps the strings only, at most twenty', () => {
    const raw = {
      kind: 'poker',
      deck: ['1'],
      themeId: 't',
      stories: ['a', 3, ...Array.from({ length: 30 }, () => 'b')],
    }
    const got = readPokerInit({ getItem: () => JSON.stringify(raw) }, 'r')
    expect(got?.stories).toHaveLength(20)
    expect(got?.stories?.[0]).toBe('a')
  })
})
