import { expect, test } from '@playwright/test'
import { THEMES } from '../../packages/themes/src/index'
import { axe, lowContrast, settle } from './helpers'

/**
 * The deck surfaces on every theme (change poker-deck-studio, task 6.1): the start page gallery with its special toggles, the builder with a problem on a
 * card, the deck sheet, the hand with its special cards and a revealed round with a special line, in each theme, light and dark. Every text keeps 4.5:1
 * (3:1 when large), the edge of every card 3:1, and axe finds nothing; nothing is told by colour alone (the problem has an icon and words).
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

for (const variant of ['light', 'dark'] as const) {
  for (const { id: theme } of THEMES) {
    test(`deck surfaces, ${theme}, ${variant} (change poker-deck-studio)`, async ({ browser }) => {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        colorScheme: variant,
        reducedMotion: 'reduce',
        locale: 'en-US',
      })
      await ctx.addInitScript(
        ([id, v]) => {
          try {
            localStorage.setItem(
              'retroboard:settings',
              JSON.stringify({ uiMode: 'advanced', defaultTheme: id, variant: v }),
            )
          } catch {
            /* ignore */
          }
        },
        [theme, variant],
      )
      const page = await ctx.newPage()
      const check = async (where: string) => {
        await settle(page)
        expect(await lowContrast(page, '.pcard'), `${theme} ${variant}: ${where}`).toEqual([])
        const found = await axe(page).withTags(wcag).analyze()
        expect(
          found.violations.map(
            (v) => `${theme} ${variant} ${where} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
          ),
        ).toEqual([])
      }

      await page.goto('/new?kind=poker')
      await page.getByText('Special cards', { exact: true }).click()
      await check('start page (hero, tiles, toggles)')
      await page.getByTestId('poker-deck-all').click()
      await check('deck sheet')
      await page.keyboard.press('Escape')
      await page.getByTestId('poker-deck-make').click()
      // A duplicate: both cards outlined with an alert icon, the sentence in words.
      await page.getByTestId('poker-builder-add').click()
      await page.getByTestId('poker-builder-label').fill('5')
      await page.getByTestId('poker-builder-use').click()
      await expect(page.getByTestId('poker-builder-problems')).toBeVisible()
      await check('builder with a problem')
      await page.getByTestId('poker-builder-look-spiral').check({ force: true })
      await page.getByTestId('poker-builder-label').fill('144')
      await check('builder, looks')
      await page.getByTestId('poker-builder-use').click()

      // The room: the hand with its special cards, then a revealed round with a special line.
      await page.getByTestId('poker-start-action').click()
      await page.getByTestId('name-input').fill('Ann')
      await page.getByTestId('name-save').click()
      await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
      await check('hand with special cards')
      // The scale holds the twelve cards of the builder (the 144 added), so the card after them is `?`.
      await page.getByTestId('poker-card-12').check({ force: true })
      await page.getByTestId('poker-reveal').click()
      await expect(page.getByTestId('poker-results')).toBeVisible()
      await check('revealed round with a special line')
      await ctx.close()
    })
  }
}
