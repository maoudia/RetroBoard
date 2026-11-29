import { describe, expect, it } from 'vitest'
import { digestOf, itemHistory, roundStatistics } from '../src'

describe('item history', () => {
  it('is empty for a first round, an unknown position and a negative one', () => {
    expect(itemHistory([false, true, false], 0)).toEqual([])
    expect(itemHistory([false, true, false], 2)).toEqual([])
    expect(itemHistory([false], 1)).toEqual([])
    expect(itemHistory([false], -1)).toEqual([])
    expect(itemHistory([], 0)).toEqual([])
  })

  it('lists the rounds before a re-vote, oldest first, and stops at the first round of the item', () => {
    const revotes = [false, true, true, false, true]
    expect(itemHistory(revotes, 2)).toEqual([0, 1])
    expect(itemHistory(revotes, 1)).toEqual([0])
    expect(itemHistory(revotes, 4)).toEqual([3])
  })

  it('a first round marked as a re-vote has nothing before it', () => {
    expect(itemHistory([true], 0)).toEqual([])
  })
})

describe('round digest', () => {
  const deck = ['1', '2', '3', '5', '8', '?']
  it('keeps the figures, the verdict and the decision of a numeric round', () => {
    const d = digestOf(2, roundStatistics(deck, [3, 3, 3, 3]), '5')
    expect(d).toEqual({ n: 2, average: 5, median: 5, verdict: 'all', decided: '5' })
  })
  it('a round of question marks has no figure', () => {
    const d = digestOf(1, roundStatistics(deck, [5, 5]), null)
    expect(d.average).toBeNull()
    expect(d.median).toBeNull()
    expect(d.decided).toBeNull()
  })
  it('an ordinal deck gives its suggested card as the median', () => {
    const d = digestOf(1, roundStatistics(['S', 'M', 'L'], [0, 1, 2]), null)
    expect(d.average).toBeNull()
    expect(d.median).toBe('M')
  })
})
