import { describe, expect, it } from 'vitest'
import { isValidDeck } from '@retroboard/domain'
import { presetCards, proposeDeck } from '../src'

describe('proposeDeck', () => {
  it('proposes nothing when there is nothing to go on', () => {
    expect(proposeDeck([])).toBeNull()
    expect(proposeDeck([null, '', null])).toBeNull()
  })

  it('proposes the smallest preset that holds every value', () => {
    expect(proposeDeck(['1', '2', '3', '5', '8'])).toEqual({ kind: 'fibonacci', cards: presetCards('fibonacci') })
    expect(proposeDeck(['1', '2', '4', '8', '16'])).toEqual({ kind: 'powers', cards: presetCards('powers') })
    expect(proposeDeck(['½', '1', '20'])).toEqual({ kind: 'modified', cards: presetCards('modified') })
    expect(proposeDeck(['S', 'M', 'XL'])).toEqual({ kind: 'tshirt', cards: presetCards('tshirt') })
    expect(proposeDeck(['13', '13', null, '5'])).toEqual({ kind: 'fibonacci', cards: presetCards('fibonacci') })
  })

  it('never proposes the linear deck, small values stay Fibonacci', () => {
    expect(proposeDeck(['1', '2', '3'])?.kind).toBe('fibonacci')
    expect(proposeDeck(['6', '7'])?.kind).toBe('custom')
  })

  it('ignores empty values and prefers the smallest of several presets', () => {
    expect(proposeDeck(['', '3'])).toEqual({ kind: 'fibonacci', cards: presetCards('fibonacci') })
    expect(proposeDeck(['1', '2'])).toEqual({ kind: 'powers', cards: presetCards('powers') })
    expect(proposeDeck([''])).toBeNull()
  })

  it('does not take a mixed deck for a size deck, and orders halves with numbers', () => {
    expect(proposeDeck(['M', 'L', '3', '2'])?.cards).toEqual(['2', '3', 'L', 'M', '?'])
    expect(proposeDeck(['4', '½', '0.75', '1.5'])?.cards).toEqual(['½', '0.75', '1.5', '4', '?'])
  })

  it('proposes a custom deck, in order, with a question mark, for values that fit no preset', () => {
    expect(proposeDeck(['3', '7', '1', '10'])).toEqual({ kind: 'custom', cards: ['1', '3', '7', '10', '?'] })
    expect(proposeDeck(['½', '0.75', '4'])).toEqual({ kind: 'custom', cards: ['½', '0.75', '4', '?'] })
    expect(proposeDeck(['M', 'XL', 'S', 'XXS'])).toEqual({ kind: 'custom', cards: ['XXS', 'S', 'M', 'XL', '?'] })
    expect(proposeDeck(['M', '3', '4'])).toEqual({ kind: 'custom', cards: ['3', '4', 'M', '?'] })
  })

  it('sorts a size deck by size and numbers by value, not as text', () => {
    expect(proposeDeck(['XS', 'XXL', 'S', 'L', 'M', 'XL', 'XXS'])?.cards).toEqual([
      'XXS',
      'XS',
      'S',
      'M',
      'L',
      'XL',
      'XXL',
      '?',
    ])
    expect(proposeDeck(['100', '9', '30'])?.cards).toEqual(['9', '30', '100', '?'])
  })

  it('always proposes a deck the room accepts, or none', () => {
    const many = Array.from({ length: 30 }, (_, i) => String(i + 100))
    expect(proposeDeck(many)).toBeNull()
    for (const sample of [
      ['3', '7'],
      ['S', 'M'],
      ['0.5', '3.5'],
    ])
      expect(isValidDeck(proposeDeck(sample)!.cards)).toBe(true)
    expect(proposeDeck(['1234567'])).toBeNull()
  })
})
