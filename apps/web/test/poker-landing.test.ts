import { describe, expect, it } from 'vitest'
import { FAQ, LANDING } from '../app/poker/landing'

describe('the public Scrum Poker page', () => {
  it('has the same keys in French and English, and every question has its answer', () => {
    expect(Object.keys(LANDING.en).sort()).toEqual(Object.keys(LANDING.fr).sort())
    for (const lang of ['fr', 'en'] as const)
      for (const n of FAQ) {
        expect(LANDING[lang][`q.${n}` as 'q.1'].endsWith('?') || lang === 'fr').toBe(true)
        expect(LANDING[lang][`a.${n}` as 'a.1'].length).toBeGreaterThan(10)
      }
  })
  it('keeps a title and a description of a size a search engine shows', () => {
    for (const lang of ['fr', 'en'] as const) {
      expect(LANDING[lang].title.length).toBeLessThanOrEqual(70)
      expect(LANDING[lang].desc.length).toBeLessThanOrEqual(200)
    }
  })
})
