import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** One "New", no separate poker entry in the menus (change poker-in-retroboard, D7): a link to `/poker` lives only on the poker pages themselves. */
describe('the entries of Scrum Poker', () => {
  for (const file of [
    'components/BoardsMenu.vue',
    'components/LibraryPage.vue',
    'pages/index.vue',
    'components/AppBar.vue',
  ]) {
    it(`${file} has no button that goes to /poker`, () => {
      const source = readFileSync(new URL(`../app/${file}`, import.meta.url), 'utf8')
      expect(source).not.toMatch(/to="\/poker"|data-testid="(boards|library|nav|hero)-poker"/)
    })
  }
})
