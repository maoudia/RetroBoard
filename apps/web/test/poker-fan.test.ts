import { describe, expect, it } from 'vitest'
import { fanCards, fanIndexes } from '~/poker/fan'

describe('the cards of a fan', () => {
  it('shows five cards at a quarter of the way each, three at the first, middle and last', () => {
    expect(fanIndexes(11, 5)).toEqual([0, 3, 5, 8, 10])
    expect(fanIndexes(11, 3)).toEqual([0, 5, 10])
    expect(fanIndexes(24, 5)).toEqual([0, 6, 12, 17, 23])
    expect(fanIndexes(24, 3)).toEqual([0, 12, 23])
  })
  it('shows each card once on a short deck', () => {
    expect(fanIndexes(2, 5)).toEqual([0, 1])
    expect(fanIndexes(2, 3)).toEqual([0, 1])
    expect(fanIndexes(5, 5)).toEqual([0, 1, 2, 3, 4])
    expect(fanIndexes(1, 3)).toEqual([0])
    expect(fanIndexes(0, 3)).toEqual([])
  })
  it('reads the cards of the scale', () => {
    expect(fanCards(['XS', 'S', 'M', 'L', 'XL', 'XXL'], 3)).toEqual(['XS', 'L', 'XXL'])
  })
})
