import { describe, expect, it } from 'vitest'
import { DECK_LOOKS, DECK_MAX, isValidDeck } from '@retroboard/domain'
import {
  cardKey,
  CUP_CARD,
  DEFAULT_PRESET,
  isSpecialCard,
  matchTyped,
  parseCardList,
  proposeDeck,
  PRESETS,
  presetCards,
  presetOf,
  presetOfId,
  scaleOf,
  specialsOf,
  suggestNext,
  validateDeck,
} from '../src'

describe('preset decks', () => {
  it('are the eight families of the gallery, in order, each a valid deck with its look', () => {
    expect(PRESETS.map((p) => [p.id, p.look])).toEqual([
      ['fibonacci', 'spiral'],
      ['modified', 'cairn'],
      ['tshirt', 'tee'],
      ['powers', 'doubles'],
      ['linear', 'peaks'],
      ['complexity', 'peaks'],
      ['time', 'hourglass'],
      ['confidence', 'focus'],
    ])
    for (const p of PRESETS) {
      expect(isValidDeck(p.cards), p.id).toBe(true)
      expect(DECK_LOOKS).toContain(p.look)
      expect(p.cards).toEqual([...p.scale, ...p.specials])
      expect(scaleOf(p.cards)).toEqual(p.scale)
      expect(specialsOf(p.cards)).toEqual(p.specials)
    }
    expect(DEFAULT_PRESET).toBe('fibonacci')
    expect(presetOfId('time').scale).toEqual(['1h', '2h', '4h', '1d', '2d', '3d', '4d', '5d', '1w', '2w'])
  })

  it('hold the expected cards, and no coffee card', () => {
    expect(presetCards('fibonacci')).toEqual([
      '0',
      '1',
      '2',
      '3',
      '5',
      '8',
      '13',
      '21',
      '34',
      '55',
      '89',
      '?',
      '~split',
    ])
    expect(presetCards('modified')).toEqual(['0', '½', '1', '2', '3', '5', '8', '13', '20', '40', '100', '?', '~split'])
    expect(presetCards('tshirt')).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL', '?', '~split'])
    expect(presetCards('powers')).toEqual(['1', '2', '4', '8', '16', '32', '64', '?', '~split'])
    expect(presetCards('linear')).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '?', '~split'])
    expect(presetCards('complexity')).toEqual(['1', '2', '3', '4', '5', '?', '~pass'])
    expect(presetCards('confidence')).toEqual(['1', '2', '3', '4', '5', '~pass'])
    for (const p of PRESETS) expect(p.cards).not.toContain(CUP_CARD)
  })

  it('are recognised by their cards, and a typed deck is none', () => {
    expect(presetOf(presetCards('tshirt'))).toBe('tshirt')
    expect(presetOf(['1', '2', '3'])).toBeNull()
    expect(presetOf(['XS', 'S', 'M', 'L', 'XL', 'XXL', 'X'])).toBeNull()
    expect(presetOf([...presetCards('tshirt'), 'XXXL'])).toBeNull()
    expect(presetOf(presetCards('tshirt').slice(0, 6))).toBeNull()
  })

  it('know the special cards', () => {
    expect(['?', '~pass', '~split', '~known', '☕', '∞'].every(isSpecialCard)).toBe(true)
    expect(['5', '~', '~spli', 'S'].some(isSpecialCard)).toBe(false)
    // The special cards come out in their fixed order, the retired ones after them.
    expect(specialsOf(['☕', '~known', '1', '~pass', '?', '∞'])).toEqual(['?', '~pass', '~known', '☕', '∞'])
  })
})

describe('the card the plus tile proposes', () => {
  it.each([
    [['1', '2', '3'], '4'],
    [['1', '2', '4', '8'], '16'],
    [['1', '2', '3', '5', '8'], '13'],
    [['5', '10', '15'], '20'],
    [['13', '21', '34'], '55'],
    [['0', '½', '1'], '1.5'],
    [['7'], '8'],
    [['1', '2'], '3'],
    [['1', '2', '4', '9'], '14'],
    [['XS', '3'], '4'],
    [['1', '2', '3', '4', '?'], '5'],
    // A proposal the deck already holds is passed over.
    [['4', '1', '2', '3'], '5'],
  ])('after %j is %s', (cards, next) => expect(suggestNext(cards)).toBe(next))

  it.each([
    [[]],
    [['S', 'M', 'L']],
    [['3', '2']],
    [['5', '5']],
    [['999999']],
    [['500000', '999999']],
    [['0', '0', '0']],
  ])('is nothing for %j', (cards) => expect(suggestNext(cards)).toBeNull())

  it('reads only plain numbers, whole or decimal, and keeps the specials of every family', () => {
    expect(suggestNext(['1a', '2'])).toBe('3')
    expect(suggestNext(['1x5', '2'])).toBe('3')
    expect(suggestNext(['1.25', '1.5'])).toBe('1.75')
    expect(presetOf([...presetCards('fibonacci').slice(0, -1), 'X'])).toBeNull()
    expect(suggestNext(['100000', '200000'])).toBe('300000')
    expect(proposeDeck(['1', '2', '8'])?.kind).toBe('powers')
    expect(suggestNext(['a1', '2'])).toBe('3')
    expect(suggestNext(['1.5', '2.5'])).toBe('3.5')
    expect(suggestNext(['10', '20'])).toBe('30')
    expect(suggestNext(['0', '2', '6'])).toBe('10')
    expect(suggestNext(['2', '2', '4'])).toBe('6')
    expect(PRESETS.map((p) => [p.id, p.specials])).toEqual([
      ['fibonacci', ['?', '~split']],
      ['modified', ['?', '~split']],
      ['tshirt', ['?', '~split']],
      ['powers', ['?', '~split']],
      ['linear', ['?', '~split']],
      ['complexity', ['?', '~pass']],
      ['time', ['?', '~split']],
      ['confidence', ['~pass']],
    ])
  })

  it('gives up rather than loop on a deck that already holds every step', () => {
    expect(suggestNext([...Array.from({ length: 30 }, (_, i) => String(i + 4)), '1', '2', '3'])).toBeNull()
  })
})

describe('the problems of a deck being made', () => {
  it('has none for a deck the domain accepts, read without the spaces around a card', () => {
    expect(validateDeck(['1', ' 2 '], ['?'])).toEqual([])
    expect(validateDeck(['1'], ['?'])).toEqual([])
    expect(
      validateDeck(
        Array.from({ length: DECK_MAX - 1 }, (_, i) => `c${i}`),
        ['?'],
      ),
    ).toEqual([])
  })

  it('names each problem and its cards', () => {
    expect(validateDeck([])).toEqual([{ kind: 'too-few', cards: [] }])
    expect(validateDeck(['1'])).toEqual([{ kind: 'too-few', cards: [] }])
    expect(validateDeck(['1', ' ', '3'])).toEqual([{ kind: 'empty', cards: [1] }])
    expect(validateDeck(['1', 'extra-large'])).toEqual([{ kind: 'too-long', cards: [1] }])
    expect(validateDeck(['0,5', '2'])).toEqual([{ kind: 'comma', cards: [0] }])
    expect(validateDeck(['1', 'a\u0007'])).toEqual([{ kind: 'comma', cards: [1] }])
    expect(validateDeck(['~split', '?', '~x', '2'])).toEqual([
      { kind: 'reserved', cards: [0] },
      { kind: 'reserved', cards: [1] },
      { kind: 'reserved', cards: [2] },
    ])
    expect(validateDeck(['5', '8', '5'])).toEqual([{ kind: 'duplicate', cards: [0, 2] }])
    expect(validateDeck(['', ''])).toEqual([
      { kind: 'empty', cards: [0] },
      { kind: 'empty', cards: [1] },
    ])
  })

  it('marks the scale cards over the limit, the special cards counted', () => {
    const many = Array.from({ length: DECK_MAX }, (_, i) => `c${i}`)
    expect(validateDeck(many, ['?', '~pass'])).toEqual([{ kind: 'too-many', cards: [22, 23] }])
    expect(validateDeck([...many, 'z'])).toEqual([{ kind: 'too-many', cards: [24] }])
  })

  it('is not fooled by a hostile card', () => {
    expect(validateDeck(['x'.repeat(10_000), '2'])).toEqual([{ kind: 'too-long', cards: [0] }])
  })
})

describe('a pasted list', () => {
  it('splits on new lines, tabs and semicolons, and keeps a comma inside a card then', () => {
    expect(parseCardList('1\n0,5\r\n2\n')).toEqual({ ok: true, cards: ['1', '0,5', '2'] })
    expect(parseCardList('S\tM; L')).toEqual({ ok: true, cards: ['S', 'M', 'L'] })
  })

  it('splits on commas only when there is nothing stronger', () => {
    expect(parseCardList('1, 2, 4, 8')).toEqual({ ok: true, cards: ['1', '2', '4', '8'] })
    expect(parseCardList('  ')).toEqual({ ok: true, cards: [] })
  })

  it('refuses more than a deck holds, whole, with the count', () => {
    expect(parseCardList(Array.from({ length: 30 }, (_, i) => i).join('\n'))).toEqual({ ok: false, found: 30 })
    expect(parseCardList(Array.from({ length: DECK_MAX }, (_, i) => i).join('\n'))).toMatchObject({ ok: true })
    expect(parseCardList('a\n'.repeat(10_000))).toEqual({ ok: false, found: 10_000 })
  })
})

describe('keys of the hand', () => {
  const fib = presetCards('fibonacci')
  const shirts = presetCards('tshirt')

  it('match the label of a card, whatever the case', () => {
    expect(matchTyped(fib, '5')).toEqual({ exact: fib.indexOf('5'), more: true })
    expect(matchTyped(fib, '8')).toEqual({ exact: fib.indexOf('8'), more: true })
    expect(matchTyped(fib, '3')).toEqual({ exact: fib.indexOf('3'), more: true })
    expect(matchTyped(fib, '13')).toEqual({ exact: fib.indexOf('13'), more: false })
    expect(matchTyped(fib, '?')).toEqual({ exact: fib.indexOf('?'), more: false })
    expect(matchTyped(shirts, 'm')).toEqual({ exact: 2, more: false })
    expect(matchTyped(shirts, 'xl')).toEqual({ exact: 4, more: false })
    expect(matchTyped(shirts, 'XXL')).toEqual({ exact: 5, more: false })
  })

  it('wait when the key starts a longer label, and say so when nothing matches', () => {
    expect(matchTyped(shirts, 'x')).toEqual({ exact: null, more: true })
    expect(matchTyped(fib, '9')).toEqual({ exact: null, more: false })
    expect(matchTyped(fib, '')).toEqual({ exact: null, more: false })
    expect(matchTyped(fib, '1').more).toBe(true)
  })

  it('take a printable character with no modifier as a card key', () => {
    expect(cardKey({ key: '5' })).toBe('5')
    expect(cardKey({ key: '?' })).toBe('?')
    for (const e of [
      { key: 'Tab' },
      { key: ' ' },
      { key: 'ArrowLeft' },
      { key: 'c', ctrlKey: true },
      { key: 'c', metaKey: true },
      { key: 'c', altKey: true },
    ])
      expect(cardKey(e)).toBeNull()
  })
})
