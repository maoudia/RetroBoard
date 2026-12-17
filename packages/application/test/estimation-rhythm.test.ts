import { describe, expect, it } from 'vitest'
import { COUNTDOWN_CHOICES, dueReveal, quickDecision, type RoundClock, roundStatistics, secondsLeft } from '../src'

describe('countdown', () => {
  it('has no time left to count when the round has no countdown', () => {
    expect(secondsLeft(1_000, 0, 5_000)).toBeNull()
    expect(secondsLeft(1_000, -5, 5_000)).toBeNull()
  })
  it('rounds the time left up, to the second, and stops at 0', () => {
    expect(secondsLeft(0, 30, 0)).toBe(30)
    expect(secondsLeft(0, 30, 1)).toBe(30)
    expect(secondsLeft(0, 30, 999)).toBe(30)
    expect(secondsLeft(0, 30, 1_000)).toBe(29)
    expect(secondsLeft(0, 30, 29_001)).toBe(1)
    expect(secondsLeft(0, 30, 30_000)).toBe(0)
    expect(secondsLeft(0, 30, 90_000)).toBe(0)
    expect(secondsLeft(10_000, 15, 10_000)).toBe(15)
  })
  it('offers none first and then growing times', () => {
    expect(COUNTDOWN_CHOICES[0]).toBe(0)
    expect([...COUNTDOWN_CHOICES]).toEqual([...COUNTDOWN_CHOICES].sort((a, b) => a - b))
  })
})

describe('when the opener reveals', () => {
  const round = (o: Partial<RoundClock> = {}): RoundClock => ({
    revealed: false,
    voted: 0,
    voters: 3,
    cards: 0,
    autoReveal: false,
    countdown: 0,
    openedAt: 0,
    ...o,
  })

  it('never without a card, and never twice', () => {
    expect(dueReveal(round({ autoReveal: true, voted: 3, cards: 0 }), 0)).toBe(false)
    expect(dueReveal(round({ countdown: 10, cards: 0 }), 99_000)).toBe(false)
    expect(dueReveal(round({ autoReveal: true, voted: 3, cards: 3, revealed: true }), 0)).toBe(false)
    expect(dueReveal(round({ countdown: 10, cards: 1, revealed: true }), 99_000)).toBe(false)
  })
  it('when every voter has voted and auto-reveal is on', () => {
    expect(dueReveal(round({ autoReveal: true, voted: 2, cards: 2 }), 0)).toBe(false)
    expect(dueReveal(round({ autoReveal: true, voted: 3, cards: 3 }), 0)).toBe(true)
    expect(dueReveal(round({ autoReveal: false, voted: 3, cards: 3 }), 0)).toBe(false)
  })
  it('a room without voters is not "everyone voted"', () => {
    expect(dueReveal(round({ autoReveal: true, voters: 0, voted: 0, cards: 1 }), 0)).toBe(false)
  })
  it('when the countdown is over, with the cards that are in', () => {
    const r = round({ countdown: 30, cards: 1, voted: 1, openedAt: 1_000 })
    expect(dueReveal(r, 30_999)).toBe(false)
    expect(dueReveal(r, 31_000)).toBe(true)
    expect(dueReveal({ ...r, countdown: 0 }, 99_000)).toBe(false)
  })
})

describe('quick estimate', () => {
  const deck = ['1', '2', '3', '5', '?']
  const at = (...cards: string[]) =>
    roundStatistics(
      deck,
      cards.map((c) => deck.indexOf(c)),
    )

  it('keeps the card everybody played', () => {
    expect(quickDecision(at('3', '3', '3'))).toBe('3')
    expect(quickDecision(at('5'))).toBe('5')
  })
  it('stops when the cards differ, when a question mark is among them and when nobody played', () => {
    expect(quickDecision(at('3', '3', '5'))).toBeNull()
    expect(quickDecision(at('?', '?'))).toBeNull()
    expect(quickDecision(at('3', '3', '?'))).toBeNull()
    expect(quickDecision(at())).toBeNull()
  })
  it('judges each field of the statistics on its own', () => {
    const base = { cast: 3, counted: 3, unanimous: true, mode: ['3'] }
    expect(quickDecision(base)).toBe('3')
    expect(quickDecision({ ...base, unanimous: false })).toBeNull()
    expect(quickDecision({ ...base, counted: 2 })).toBeNull()
    expect(quickDecision({ ...base, mode: [] })).toBeNull()
  })
  it('works for a deck of sizes', () => {
    const sizes = ['S', 'M', 'L']
    expect(quickDecision(roundStatistics(sizes, [1, 1]))).toBe('M')
    expect(quickDecision(roundStatistics(sizes, [1, 2]))).toBeNull()
  })
})
