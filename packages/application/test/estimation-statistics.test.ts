import { describe, expect, it } from 'vitest'
import type { Round } from '@retroboard/domain'
import {
  cardValue,
  consensusLevel,
  isNumericDeck,
  openRound,
  outliers,
  presetCards,
  roundStatistics,
  specialVerdict,
} from '../src'

const fib = presetCards('fibonacci')
const modified = presetCards('modified')
const tshirt = presetCards('tshirt')
const powers = presetCards('powers')
/** Deck indexes of cards, so a round reads like the cards on the table. */
const pick = (deck: readonly string[], ...cards: string[]) => cards.map((c) => deck.indexOf(c))

describe('card values', () => {
  it('reads numbers and one half, and nothing else', () => {
    expect(cardValue('13')).toBe(13)
    expect(cardValue('0.5')).toBe(0.5)
    expect(cardValue('0.25')).toBe(0.25)
    expect(cardValue('100.125')).toBe(100.125)
    expect(cardValue('007')).toBe(7)
    expect(cardValue('½')).toBe(0.5)
    for (const c of ['?', '☕', 'XL', '', '1,5', '-1', '1e3', 'x1', '1x', '1.', '.5', '1.5.5', '1.5x', 'a1.5'])
      expect(cardValue(c)).toBeNull()
  })

  it('numeric decks are the ones whose plain cards are all numbers', () => {
    expect([fib, modified, powers].map(isNumericDeck)).toEqual([true, true, true])
    expect([tshirt, ['a', 'b'], ['?', '☕'], ['1', 'S']].map(isNumericDeck)).toEqual([false, false, false, false])
  })
})

describe('numeric decks', () => {
  it('Fibonacci: average, median, mode, spread, consensus and the suggestion of 3, 5, 5, 8', () => {
    const s = roundStatistics(fib, pick(fib, '3', '5', '5', '8'))
    expect(s).toMatchObject({
      cast: 4,
      counted: 4,
      ordinal: false,
      average: 5.25,
      median: 5,
      mode: ['5'],
      suggestion: '5',
      consensus: 0.5,
      unanimous: false,
    })
    expect(s.counts).toEqual([
      { card: '3', votes: 1 },
      { card: '5', votes: 2 },
      { card: '8', votes: 1 },
    ])
    expect(s.spread).toEqual({ low: '3', high: '8', steps: 2 })
  })

  it('the median of an even count lies between two cards; the suggestion is the nearest, the higher on a tie', () => {
    const s = roundStatistics(fib, pick(fib, '3', '8'))
    expect(s.median).toBe(5.5)
    expect(s.suggestion).toBe('5')
    const tie = roundStatistics(fib, pick(fib, '2', '5'))
    expect(tie.median).toBe(3.5)
    expect(tie.suggestion).toBe('3')
    const high = roundStatistics(['1', '3'], [0, 1])
    expect(high.median).toBe(2)
    expect(high.suggestion).toBe('3')
  })

  it('the modal cards of a tie are all listed, in deck order, and unanimity is full consensus', () => {
    expect(roundStatistics(fib, pick(fib, '8', '3', '8', '3', '13')).mode).toEqual(['3', '8'])
    expect(roundStatistics(fib, pick(fib, '8', '3', '8', '3', '13')).consensus).toBeCloseTo(0.4)
    const same = roundStatistics(fib, pick(fib, '5', '5', '5'))
    expect(same).toMatchObject({ unanimous: true, consensus: 1, average: 5, median: 5, mode: ['5'], suggestion: '5' })
    expect(same.spread).toEqual({ low: '5', high: '5', steps: 0 })
  })

  it('modified Fibonacci reads one half', () => {
    const s = roundStatistics(modified, pick(modified, '½', '1', '2'))
    expect(s).toMatchObject({ average: 3.5 / 3, median: 1, suggestion: '1', mode: ['½', '1', '2'] })
    expect(roundStatistics(modified, pick(modified, '0', '½')).suggestion).toBe('½')
    expect(roundStatistics(modified, pick(modified, '20', '40', '100')).suggestion).toBe('40')
  })

  it('powers of two', () => {
    const s = roundStatistics(powers, pick(powers, '2', '4', '8', '8', '16'))
    expect(s).toMatchObject({ average: 7.6, median: 8, mode: ['8'], suggestion: '8' })
    expect(s.spread).toEqual({ low: '2', high: '16', steps: 3 })
  })

  it('special cards are counted as cards cast and kept out of the numbers and the spread', () => {
    const s = roundStatistics(fib, pick(fib, '5', '?', '~split', '8'))
    expect(s).toMatchObject({
      cast: 4,
      counted: 2,
      average: 6.5,
      median: 6.5,
      mode: ['5', '8'],
      consensus: 0.25,
      suggestion: '8',
    })
    expect(s.spread).toEqual({ low: '5', high: '8', steps: 1 })
    expect(s.counts.map((c) => c.card)).toEqual(['5', '8', '?', '~split'])
    expect(s.signals).toEqual({ info: 1, pass: 0, split: 1, known: 0 })
  })

  it('a round of special cards only has votes and no numbers', () => {
    const s = roundStatistics(fib, pick(fib, '?', '?', '~split'))
    expect(s).toMatchObject({
      cast: 3,
      counted: 0,
      average: null,
      median: null,
      mode: [],
      spread: null,
      suggestion: null,
      unanimous: false,
    })
    expect(s.consensus).toBeCloseTo(2 / 3)
    expect(roundStatistics(fib, pick(fib, '?', '?'))).toMatchObject({ unanimous: true, consensus: 1, suggestion: null })
  })

  it('the suggestion is the nearest numeric card whatever the order of the deck or the cards before it', () => {
    expect(roundStatistics(['?', '0', '1'], [1]).suggestion).toBe('0')
    expect(roundStatistics(['3', '1'], [0, 1]).suggestion).toBe('3')
    expect(roundStatistics(['1', '10'], [0, 0, 1]).suggestion).toBe('1')
    expect(roundStatistics(['\u00bd', '0.5'], [0]).suggestion).toBe('\u00bd')
    expect(roundStatistics(['1', '2', '3'], [2, 2, 1]).suggestion).toBe('3')
  })

  it('the spread counts the steps of the deck between the low and the high card, special cards left out, in any order of the deck', () => {
    expect(roundStatistics(['1', '?', '3'], [0, 2]).spread).toEqual({ low: '1', high: '3', steps: 1 })
    expect(roundStatistics(['8', '1'], [0, 1]).spread).toEqual({ low: '1', high: '8', steps: 1 })
    expect(roundStatistics(['S', '?', 'L'], [0, 2]).spread).toEqual({ low: 'S', high: 'L', steps: 1 })
  })

  it('an index just past the deck is not a card', () => {
    expect(roundStatistics(fib, [fib.length])).toMatchObject({ cast: 0 })
    expect(roundStatistics(fib, [fib.length, 0]).cast).toBe(1)
  })

  it('an empty round, or indexes outside the deck, give nothing', () => {
    expect(roundStatistics(fib, [])).toMatchObject({
      cast: 0,
      counts: [],
      average: null,
      consensus: 0,
      unanimous: false,
      suggestion: null,
    })
    expect(roundStatistics(fib, [-1, 99, 1.5])).toMatchObject({ cast: 0 })
    expect(roundStatistics(fib, [1, 99]).cast).toBe(1)
  })
})

describe('ordinal decks (T-shirt sizes)', () => {
  it('has a median card and no average; the middle card of an even count is the upper one', () => {
    const odd = roundStatistics(tshirt, pick(tshirt, 'S', 'M', 'XL'))
    expect(odd).toMatchObject({ ordinal: true, average: null, median: null, suggestion: 'M', mode: ['S', 'M', 'XL'] })
    expect(odd.spread).toEqual({ low: 'S', high: 'XL', steps: 3 })
    expect(roundStatistics(tshirt, pick(tshirt, 'S', 'M', 'L', 'XL')).suggestion).toBe('L')
    expect(roundStatistics(tshirt, pick(tshirt, 'M', 'M', 'XXL', 'XS')).suggestion).toBe('M')
  })

  it('counts the question mark and keeps it out of the order', () => {
    const s = roundStatistics(tshirt, pick(tshirt, '?', 'L', 'L', '?', '?'))
    expect(s).toMatchObject({ cast: 5, counted: 2, mode: ['L'], suggestion: 'L', consensus: 0.6 })
    expect(roundStatistics(tshirt, pick(tshirt, '?'))).toMatchObject({ counted: 0, suggestion: null, mode: [] })
  })

  it('a typed deck of words is ordinal by position', () => {
    const deck = ['low', 'mid', 'high']
    expect(roundStatistics(deck, pick(deck, 'high', 'low', 'high'))).toMatchObject({
      ordinal: true,
      suggestion: 'high',
      mode: ['high'],
    })
  })
})

describe('the special cards of a round (change poker-deck-studio, S4)', () => {
  const deck = ['5', '8', '13', '?', '~pass', '~split', '~known']
  const of = (...cards: string[]) => roundStatistics(deck, pick(deck, ...cards))

  it('leaves a pass out of the cards cast and of the consensus, and still shows it', () => {
    const s = of('8', '5', '5', '?', '13', '~pass')
    expect(s).toMatchObject({
      cast: 5,
      counted: 4,
      average: 7.75,
      median: 6.5,
      consensus: 0.4,
      signals: { info: 1, pass: 1, split: 0, known: 0 },
    })
    expect(s.counts.find((c) => c.card === '~pass')).toEqual({ card: '~pass', votes: 1 })
    expect(of('5', '5', '~pass')).toMatchObject({ cast: 2, consensus: 1, unanimous: true })
  })

  it('counts no signal in a round of numbers', () => {
    expect(of('5', '8').signals).toEqual({ info: 0, pass: 0, split: 0, known: 0 })
    expect(roundStatistics(deck, []).signals).toEqual({ info: 0, pass: 0, split: 0, known: 0 })
    expect(of('8', '~split').signals).toEqual({ info: 0, pass: 0, split: 1, known: 0 })
  })

  it('has no consensus when every card is a pass', () => {
    expect(of('~pass', '~pass')).toMatchObject({
      cast: 0,
      consensus: 0,
      unanimous: false,
      suggestion: null,
      signals: { pass: 2 },
    })
    expect(specialVerdict(of('~pass', '~pass'))).toBeNull()
  })

  it('says split or already known at half of the cards cast, and needs more information beyond half', () => {
    expect(specialVerdict(of('~split', '~split', '~split', '~split', '5', '8'))).toBe('split')
    expect(specialVerdict(of('~split', '5'))).toBe('split')
    expect(specialVerdict(of('~known', '~known', '~known', '~known', '5', '8'))).toBe('known')
    expect(specialVerdict(of('~known', '5', '~pass', '~pass'))).toBe('known')
    // A tie of the two says split.
    expect(specialVerdict(of('~split', '~known'))).toBe('split')
    expect(specialVerdict(of('?', '?', '5'))).toBe('info')
    expect(specialVerdict(of('?', '5'))).toBeNull()
    expect(specialVerdict(of('~split', '5', '8'))).toBeNull()
    expect(specialVerdict(of('5', '5'))).toBeNull()
    expect(specialVerdict(of())).toBeNull()
  })
})

describe('opening a revealed round', () => {
  const round = (over: Partial<Round>): Round => ({
    id: 'r1',
    story: null,
    opener: 'o',
    pub: 'p',
    revote: false,
    deck: fib,
    at: 0,
    countdown: 0,
    ballots: { a: 'sa', b: 'sb', c: 'sc' },
    revealKey: 'k',
    decided: null,
    look: 'plain',
    ...over,
  })

  it('opens every ballot with the key of the reveal and lists the ones that do not open', async () => {
    const seen: string[] = []
    const out = await openRound(round({}), async (r, voter, sealed) => {
      seen.push(`${r.id}:${voter}:${sealed}`)
      return voter === 'a' ? 3 : voter === 'b' ? null : 99
    })
    expect(out).toEqual({ round: 'r1', picks: { a: 3 }, unreadable: ['b', 'c'] })
    expect(seen).toEqual(['r1:a:sa', 'r1:b:sb', 'r1:c:sc'])
  })

  it('a ballot that opens to the index just past the deck is unreadable', async () => {
    const out = await openRound(round({ ballots: { a: 'sa' } }), async () => fib.length)
    expect(out).toEqual({ round: 'r1', picks: {}, unreadable: ['a'] })
    expect((await openRound(round({ ballots: { a: 'sa' } }), async () => fib.length - 1)).picks).toEqual({
      a: fib.length - 1,
    })
  })

  it('opens nothing before the reveal', async () => {
    let called = false
    const out = await openRound(round({ revealKey: null }), async () => {
      called = true
      return 1
    })
    expect(out).toEqual({ round: 'r1', picks: {}, unreadable: [] })
    expect(called).toBe(false)
  })
})

describe('the consensus verdict and the outliers (poker-design-v2)', () => {
  const stats = (deck: readonly string[], ...cards: string[]) => roundStatistics(deck, pick(deck, ...cards))
  const verdict = (...cards: string[]) => consensusLevel(stats(fib, ...cards))

  it('says everyone at 100%, strong from 75%, some from 50% and none under', () => {
    expect(verdict('8')).toBe('all')
    expect(verdict('5', '5', '5')).toBe('all')
    expect(verdict('5', '5', '5', '8')).toBe('strong')
    expect(verdict('5', '5', '5', '8', '8', '13', '13', '3')).toBe('none')
    expect(verdict('5', '5', '5', '5', '8', '8', '13', '3')).toBe('some')
    expect(verdict('5', '5', '8', '13')).toBe('some')
    expect(verdict('5', '8', '13')).toBe('none')
    expect(verdict('5', '5', '8', '8', '13')).toBe('none')
    expect(verdict('5', '5', '5', '5', '5', '5', '5', '8', '8', '8', '8', '8')).toBe('some')
    expect(verdict('5', '5', '5', '5', '5', '5', '5', '5', '5', '8', '8', '8')).toBe('strong')
  })

  it('counts the special cards in the share (the question mark is a card cast), and has no verdict without a card', () => {
    expect(verdict('8', '5', '5', '13', '5', '?')).toBe('some')
    expect(verdict('?', '?')).toBe('all')
    expect(verdict('?', '?', '?', '5')).toBe('strong')
    expect(consensusLevel(stats(fib))).toBeNull()
    expect(consensusLevel({ cast: 4, consensus: 0.5 })).toBe('some')
    expect(consensusLevel({ cast: 4, consensus: 0.75 })).toBe('strong')
    expect(consensusLevel({ cast: 4, consensus: 0.4999 })).toBe('none')
    expect(consensusLevel({ cast: 4, consensus: 0.7499 })).toBe('some')
  })

  const played = (...entries: [string, string][]) => entries.map(([voter, card]) => ({ voter, card }))

  it('marks the highest card of 8, 5, 5, 13, 5, ? and not the lowest, which is the most chosen', () => {
    const cards = played(['Malaka', '8'], ['Ann', '5'], ['Bob', '5'], ['Cy', '13'], ['Dee', '5'], ['Eli', '?'])
    const s = stats(fib, ...cards.map((c) => c.card))
    expect(outliers(s, cards)).toEqual({ lowest: null, highest: { card: '13', voters: ['Cy'] } })
  })

  it('marks both ends with every person who played them, in seat order', () => {
    const cards = played(
      ['Ann', '8'],
      ['Bob', '3'],
      ['Cy', '8'],
      ['Dee', '8'],
      ['Eli', '3'],
      ['Fay', '13'],
      ['Gus', '8'],
    )
    expect(outliers(stats(fib, ...cards.map((c) => c.card)), cards)).toEqual({
      lowest: { card: '3', voters: ['Bob', 'Eli'] },
      highest: { card: '13', voters: ['Fay'] },
    })
  })

  it('has none for one voter, a unanimous round, neighbouring cards, only special cards, a tie of the ends and an empty round', () => {
    const none = { lowest: null, highest: null }
    const check = (...cards: [string, string][]) => {
      const c = played(...cards)
      return outliers(stats(fib, ...c.map((x) => x.card)), c)
    }
    expect(check(['Ann', '8'])).toEqual(none)
    expect(check(['Ann', '8'], ['Bob', '8'])).toEqual(none)
    expect(check(['Ann', '5'], ['Bob', '8'], ['Cy', '8'])).toEqual(none)
    expect(check(['Ann', '?'], ['Bob', '?'])).toEqual(none)
    expect(check(['Ann', '3'], ['Bob', '13'])).toEqual(none)
    expect(check(['Ann', '3'], ['Bob', '3'], ['Cy', '13'], ['Dee', '13'])).toEqual(none)
    expect(outliers(stats(fib), [])).toEqual(none)
  })

  it('needs more than one step between the ends: 3 and 8 are two steps apart, 3 and 5 one', () => {
    const cards = played(['Ann', '3'], ['Bob', '5'], ['Cy', '5'], ['Dee', '8'])
    expect(outliers(stats(fib, '3', '5', '5', '8'), cards)).toEqual({
      lowest: { card: '3', voters: ['Ann'] },
      highest: { card: '8', voters: ['Dee'] },
    })
    expect(outliers(stats(fib, '3', '5', '5'), cards.slice(0, 3))).toEqual({ lowest: null, highest: null })
  })

  it('works on an ordinal deck by the place of the cards: S, M, M, L has none, XS, M, M, XL has two', () => {
    const t = (...cs: string[]) => {
      const c = cs.map((card, i) => ({ voter: `v${i}`, card }))
      return outliers(stats(tshirt, ...cs), c)
    }
    expect(t('S', 'M', 'M', 'L')).toEqual({
      lowest: { card: 'S', voters: ['v0'] },
      highest: { card: 'L', voters: ['v3'] },
    })
    expect(t('M', 'M', 'L')).toEqual({ lowest: null, highest: null })
    expect(t('XS', 'M', 'M', 'XL')).toEqual({
      lowest: { card: 'XS', voters: ['v0'] },
      highest: { card: 'XL', voters: ['v3'] },
    })
  })
})
