import { THEMES } from '@retroboard/themes'
import { describe, expect, it } from 'vitest'
import { CARD_SKINS, DEFAULT_SKIN, skinOf } from '../app/poker/skins'

/** Every theme has a card of its own (change poker-deck-studio, S5). */
describe('card skins', () => {
  it('exist for every theme of the themes package, and for no other', () => {
    const missing = THEMES.map((t) => t.id).filter((id) => !(id in CARD_SKINS))
    expect(missing, 'give each of these themes a card skin in app/poker/skins.ts').toEqual([])
    expect(Object.keys(CARD_SKINS).filter((id) => !THEMES.some((t) => t.id === id))).toEqual([])
  })

  it('never repeat a back, corner and edge', () => {
    const looks = Object.values(CARD_SKINS).map((s) => `${s.back} ${s.corner} ${s.edge}`)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('keep their tint low, and an unknown theme takes the default skin', () => {
    for (const s of Object.values(CARD_SKINS)) expect(s.tint >= 0 && s.tint <= 12).toBe(true)
    expect(skinOf('nope')).toBe(DEFAULT_SKIN)
    expect(skinOf('noel')).toBe(CARD_SKINS.noel)
  })
})
