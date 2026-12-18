import { describe, expect, it } from 'vitest'
import {
  addCard,
  canAdd,
  canRemove,
  type Draft,
  draftCards,
  moveCard,
  problemsOf,
  removeCard,
  setLabel,
  toggleSpecial,
} from '~/poker/deck-draft'
import { problemSentences } from '~/poker/deck-problems'

const d = (scale: string[], specials: string[] = []): Draft => ({ name: '', look: 'plain', scale, specials })

describe('the draft of the deck builder', () => {
  it('adds the proposed card, never a duplicate, never past 24', () => {
    expect(addCard(d(['1', '2', '3'])).scale).toEqual(['1', '2', '3', '4'])
    expect(addCard(d(['S', 'M'])).scale).toEqual(['S', 'M', '1'])
    expect(addCard(d(['1', '1', '1'])).scale.at(-1)).toBe('2')
    const full = d(
      Array.from({ length: 23 }, (_, i) => String(i)),
      ['?'],
    )
    expect(canAdd(full)).toBe(false)
    expect(addCard(full)).toBe(full)
  })
  it('keeps two cards at least', () => {
    expect(canRemove(d(['1', '2']))).toBe(false)
    expect(removeCard(d(['1', '2']), 0).scale).toEqual(['1', '2'])
    expect(removeCard(d(['1', '2', '3']), 1).scale).toEqual(['1', '3'])
  })
  it('moves a card to a place, clamped, and ignores a move that goes nowhere', () => {
    const a = d(['1', '2', '3', '4'])
    expect(moveCard(a, 3, 1).scale).toEqual(['1', '4', '2', '3'])
    expect(moveCard(a, 0, 99).scale).toEqual(['2', '3', '4', '1'])
    expect(moveCard(a, 2, 2)).toBe(a)
    expect(moveCard(a, 9, 0)).toBe(a)
  })
  it('puts the special cards after the scale in the fixed order, counted in the size', () => {
    let a = d(['1', '2'])
    a = toggleSpecial(toggleSpecial(a, '~split'), '?')
    expect(draftCards(a)).toEqual(['1', '2', '?', '~split'])
    expect(draftCards(toggleSpecial(a, '?'))).toEqual(['1', '2', '~split'])
    const full = d(Array.from({ length: 24 }, (_, i) => String(i)))
    expect(toggleSpecial(full, '?')).toBe(full)
  })
  it('says every problem in words with the card it is about', () => {
    const a = setLabel(d(['5', '5', 'extra-large', '', '~split', 'a,b']), 0, '5')
    const kinds = problemsOf(a).map((p) => p.kind)
    expect(kinds).toEqual(expect.arrayContaining(['duplicate', 'too-long', 'empty', 'reserved', 'comma']))
    const text = problemSentences(a.scale, problemsOf(a)).join('|')
    expect(text).toMatch(/5/)
    expect(text).toMatch(/extra-large/)
    expect(text).toMatch(/~split/)
    expect(problemSentences(['1'], problemsOf(d(['1'])))[0]).toMatch(/2/)
  })
})
