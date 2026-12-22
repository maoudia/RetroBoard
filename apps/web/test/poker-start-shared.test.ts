import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pokerEn, pokerFr } from '~/poker/strings'

const source = (f: string) => readFileSync(new URL(`../app/components/poker/${f}`, import.meta.url), 'utf8')
const styleOf = (f: string) => /<style[^>]*>([\s\S]*)<\/style>/.exec(source(f))?.[1] ?? ''

describe('the start page and the gallery use the shared parts (change poker-deck-studio, 4.4)', () => {
  it.each(['PokerStart.vue', 'DeckGallery.vue', 'DeckTile.vue', 'DeckSheet.vue', 'DeckBuilder.vue'])(
    '%s has no rule of its own for a button, a chip or a panel that base.css already provides',
    (file) => {
      const selectors = [...styleOf(file).matchAll(/(^|\})\s*([^{}]+)\{/g)].map((m) => m[2]!)
      expect(
        selectors.filter(
          (s) => /(^|[\s.,>])(\.btn|\.chip|\.panel|\.card|\.seg|button)(?![\w-])/.test(s) && !/:deep|\.plus/.test(s),
        ),
      ).toEqual([])
    },
  )
  it('the deck section sits in the shared card surface and the toggles are ToggleSwitch', () => {
    const start = source('PokerStart.vue')
    expect(start).toMatch(/class="card deck-panel"/)
    expect(start).toMatch(/<ToggleSwitch[^>]*poker-plain/)
  })
  it("the theme section is the board's: the shared picker shown inline, with the ambient choice in advanced mode (change poker-theme-live-apply)", () => {
    const start = source('PokerStart.vue')
    expect(start).toMatch(/<ThemePicker :model-value="theme.themeId"/)
    expect(start).not.toMatch(/poker-theme-toggle|themeOpen/)
    expect(start).toMatch(/uiMode === 'advanced'"\s+plain\s+:label="t\('setup.ambient'\)/)
  })
})

describe('no field is typed with commas (change poker-deck-studio, 3.5)', () => {
  it('only the import dialog mentions commas, and no key of the old typed list is left', () => {
    for (const dict of [pokerFr, pokerEn]) {
      const mentions = Object.entries(dict)
        .filter(([, v]) => /virgule|comma/i.test(v))
        .map(([k]) => k)
      expect(mentions).toEqual(['poker.builder.problem.comma', 'poker.builder.import.label'])
      for (const old of ['poker.deck.typed', 'poker.deck.placeholder', 'poker.deck.error.too-few'])
        expect(dict).not.toHaveProperty(old)
    }
  })
})
