import { describe, expect, it } from 'vitest'
import { SPLIT_CARD } from '@retroboard/application'
import { type EstimationInput, estimationView } from '../app/estimation/view'

const DECK = ['1', '2', '3', '5', '8', SPLIT_CARD]
const round = (o: Record<string, unknown> = {}) => ({
  id: 'r1',
  story: null,
  opener: 'sig',
  pub: 'p',
  revote: false,
  deck: DECK,
  at: 1,
  countdown: 0,
  ballots: {},
  revealKey: null,
  decided: null,
  look: 'plain',
  ...o,
})
const input = (rounds: unknown[], o: Partial<EstimationInput> = {}, ledger: Record<string, unknown> = {}) =>
  ({
    ledger: {
      selfNames: { a: 'Ann' },
      names: {},
      estimation: {
        poker: {
          seats: [
            { key: 'a', name: 'a', voter: true },
            { key: 'b', name: 'Bob', voter: true },
            { key: 'c', name: 'Cat', voter: true },
            { key: 'w', name: 'Watcher', voter: true },
            { key: 'd', name: 'Dan', voter: true },
          ],
          rounds,
          deck: DECK,
          look: 'plain',
          deckName: 'Mine',
          ...ledger,
        },
        items: { r1: 'n1' },
        current: 'n1',
        queue: ['n1', 'n2'],
      },
    },
    snapshot: { peers: [{ key: 'a', hue: 10 }], agenda: null },
    opened: new Map(),
    me: 'a',
    facilitator: true,
    signer: 'sig',
    keyed: true,
    mine: null,
    ...o,
  }) as unknown as EstimationInput

describe('the view of an estimation phase', () => {
  it('shows an empty table before any round opens', () => {
    const v = estimationView(
      input([], { me: 'zz', facilitator: false, keyed: false }, { autoReveal: true, countdown: 30 }),
    )
    expect(v.round).toBeNull()
    expect(v.onTable).toBe(false)
    expect(v.item).toBe('n1')
    expect(v.left).toBe(2)
    expect(v.canReveal).toBe(false)
    expect(v.autoReveal).toBe(true)
    expect(v.countdown).toBe(30)
    expect(v.voter).toBe(false)
    expect(v.seats.find((s) => s.key === 'b')!.presence).toBe('reconnecting')
  })

  it('shows an open round: who voted, my card, the reveal for the device that opened it', () => {
    const v = estimationView(input([round({ ballots: { b: 'x' } })], { mine: { round: 'r1', index: 2 } }))
    expect(v.round).toMatchObject({ n: 1, revealed: false, voted: 1, voters: 5 })
    expect(v.seats.find((s) => s.key === 'b')!.voted).toBe(true)
    expect(v.seats.find((s) => s.key === 'a')).toMatchObject({ me: true, name: 'Ann', presence: 'relay' })
    expect(v.mine).toBe(2)
    expect(v.canReveal).toBe(true)
    expect(v.onTable).toBe(true)
    expect(v.item).toBe('n1')
    expect(v.voter).toBe(true)
    expect(v.unreadable).toBe(0)
    expect(estimationView(input([round()], { mine: { round: 'other', index: 2 } })).mine).toBeNull()
    expect(estimationView(input([round()], { signer: 'else' })).canReveal).toBe(false)
  })

  it('shows the results of a revealed round: outliers, special cards, verdicts', () => {
    const cards = { round: 'r1', picks: { a: 0, b: 2, c: 2, w: 4, d: 5 }, unreadable: ['d'] }
    const v = estimationView(
      input([round({ revealKey: 'k', ballots: { a: 'x', b: 'x', c: 'x', w: 'x', d: 'x' } })], {
        opened: new Map([['r1', { key: 'k', cards }]]),
      }),
    )
    expect(v.round!.revealed).toBe(true)
    expect(v.stats).not.toBeNull()
    expect(v.verdict).not.toBeNull()
    expect(v.outliers?.lowest?.card).toBe('1')
    expect(v.seats.find((s) => s.key === 'a')!.outlier).toBe('lowest')
    expect(v.seats.find((s) => s.key === 'w')!.outlier).toBe('highest')
    expect(v.seats.find((s) => s.key === 'c')!.outlier).toBeNull()
    expect(v.seats.find((s) => s.key === 'b')!.outlier).toBeNull()
    expect(v.signals).toEqual([{ id: 'split', names: ['Dan'] }])
    expect(v.unreadable).toBe(1)
    expect(v.played).toBe(1)
    expect(v.canReveal).toBe(false)
    expect(v.onTable).toBe(true)
  })

  it('shows a revealed round without opened ballots and lets a decided one leave the table', () => {
    const revealed = round({ revealKey: 'k' })
    const v = estimationView(input([revealed]))
    expect(v.stats).toBeNull()
    expect(v.signals).toEqual([])
    expect(v.special).toBeNull()
    expect(estimationView(input([round({ revealKey: 'k', decided: '3' })])).onTable).toBe(false)
    expect(estimationView(input([round({ revealKey: 'k', decided: '3' })])).item).toBe('n1')
  })

  it('copes with a card index out of the deck, a voter who did not play and a round without a ticket', () => {
    const cards = { round: 'r1', picks: { a: 0, b: 99 }, unreadable: [] }
    const v = estimationView(input([round({ revealKey: 'k' })], { opened: new Map([['r1', { key: 'k', cards }]]) }))
    expect(v.seats.find((s) => s.key === 'b')!.card).toBeNull()
    const loose = input([round()])
    Object.assign(loose.ledger.estimation!, { items: {}, current: undefined })
    expect(estimationView(loose).item).toBeNull()
  })
})
