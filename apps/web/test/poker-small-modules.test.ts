// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DECK_MAX } from '@retroboard/domain'
import { nuxtEnv } from './nuxt-env'

const { fresh } = await nuxtEnv()
const navigateTo = vi.fn()
vi.stubGlobal('navigateTo', navigateTo)
vi.stubGlobal('Symbol', Symbol)
const { CARD_STYLE } = await import('../app/poker/card-style')
const { presetChoices, specialNames, factsOf, tileLabel } = await import('../app/poker/gallery')
const { problemSentences } = await import('../app/poker/deck-problems')
const { openNewRoom } = await import('../app/poker/new-room')
const { saveDeckToTeam } = await import('../app/poker/save-deck')
const { readPokerInit } = await import('../app/poker/init')
const { hasEstimates } = await import('../app/poker/to-retro')

beforeEach(() => {
  fresh()
  sessionStorage.clear()
  navigateTo.mockClear()
})

describe('the gallery of decks', () => {
  it('lists the families with their names and cards', () => {
    const choices = presetChoices()
    expect(choices.length).toBeGreaterThan(3)
    expect(choices[0]!.name).toBeTruthy()
    expect(CARD_STYLE.description).toBe('poker-card-style')
  })

  it('says the facts and the tile of a deck with and without special cards', () => {
    const plain = ['1', '2', '3']
    const special = [...plain, '?']
    expect(specialNames(plain)).toBe('')
    expect(factsOf(plain)).not.toBe(factsOf(special))
    const choice = { id: 'x', name: 'Mine', purpose: '', cards: plain, look: 'plain' as never }
    expect(tileLabel(choice)).toContain('Mine')
    expect(tileLabel({ ...choice, cards: special })).not.toBe(tileLabel(choice))
    expect(tileLabel({ ...choice, cards: [] })).toContain('Mine')
  })
})

describe('the sentences of the deck problems', () => {
  it('names the card, or counts the cards to remove, and copes with a missing index', () => {
    const cards = ['1', ' 2 ']
    const out = problemSentences(cards, [
      { kind: 'too-many', cards: [] },
      { kind: 'too-long', cards: [1] },
    ] as never)
    expect(out).toHaveLength(2)
    expect(out[0]).toContain(String(cards.length - DECK_MAX))
    expect(out[1]).toContain('2')
    expect(problemSentences([], [{ kind: 'too-long', cards: [5] }] as never, 0)).toHaveLength(1)
  })
})

describe('a new room', () => {
  it('stores the hand-off and goes to the room, with or without stories', () => {
    openNewRoom('classic', ['a', 'b'])
    openNewRoom('classic')
    expect(navigateTo).toHaveBeenCalledTimes(2)
    const inits = Object.keys(sessionStorage as unknown as object)
    expect(inits.length).toBe(2)
    expect(navigateTo.mock.calls[0]![0].hash).toMatch(/^#/)
    const withStories = inits.map((k) => JSON.parse(sessionStorage.getItem(k)!)).find((i) => i.stories)
    expect(withStories.stories).toEqual(['a', 'b'])
  })

  it('still opens the room when the browser keeps nothing', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    openNewRoom('classic')
    spy.mockRestore()
    expect(navigateTo).toHaveBeenCalledOnce()
  })
})

describe('saving a deck to the team', () => {
  it('writes it into the team space and says so', () => {
    const { toasts } = useToasts()
    saveDeckToTeam({ cards: ['1', '2'], look: 'plain' as never, name: '' })
    saveDeckToTeam({ cards: ['1', '2'], look: 'plain' as never, name: 'Named' })
    saveDeckToTeam({ cards: [], look: 'plain' as never, name: 'Invalid' })
    expect(toasts.value.length).toBeGreaterThan(0)
  })
})

describe('the hand-off read by the room page', () => {
  const put = (v: unknown) => ({ getItem: () => JSON.stringify(v) })
  it('rejects what is not a poker hand-off', () => {
    expect(readPokerInit(undefined, 'r')).toBeNull()
    expect(readPokerInit(put(null), 'r')).toBeNull()
    expect(readPokerInit(put({ kind: 'retro' }), 'r')).toBeNull()
    expect(readPokerInit({ getItem: () => '{x' }, 'r')).toBeNull()
  })
  it('keeps the valid options and drops the rest', () => {
    const base = { kind: 'poker', deck: ['1'], themeId: 't' }
    expect(readPokerInit(put(base), 'r')).toEqual(base)
    const full = readPokerInit(
      put({ ...base, everyone: true, look: 'nope', stories: ['a', 1], deckName: 'x'.repeat(40) }),
      'r',
    )!
    expect(readPokerInit(put({ ...base, look: 'spiral' }), 'r')!.look).toBe('spiral')
    expect(full.everyone).toBe(true)
    expect(full.look).toBeUndefined()
    expect(full.stories).toEqual(['a'])
    expect(full.deckName).toHaveLength(24)
    expect(readPokerInit(put({ ...base, deckName: '' }), 'r')!.deckName).toBeUndefined()
  })
})

describe('the hand-off to a board', () => {
  it('knows whether valid estimates wait, without taking them', async () => {
    const data = new Map<string, unknown>()
    const sealed = { read: async (k: string, d: unknown) => data.get(k) ?? d, write: async () => {}, remove: () => {} }
    expect(await hasEstimates(sealed as never, 'b')).toBe(false)
    data.set('retroboard:estimates-back:b', 'junk')
    expect(await hasEstimates(sealed as never, 'b')).toBe(false)
    data.set('retroboard:estimates-back:b', [{ title: 1 }, { title: 't', card: '5' }, null])
    expect(await hasEstimates(sealed as never, 'b')).toBe(true)
  })
})
