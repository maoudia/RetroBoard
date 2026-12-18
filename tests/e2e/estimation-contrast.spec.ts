import { expect, test } from '@playwright/test'
import { THEMES } from '../../packages/themes/src/index'
import { axe, createBoard, join, lowContrast, settle } from './helpers'

/**
 * The look of the board around the estimation phase (change board-estimation-phase, task 4.3): the phase view keeps its contrast in every theme, light and
 * dark, with the cards in play and with the results; and it stays usable in forced colours.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function phase(
  page: import('@playwright/test').Page,
  browser: import('@playwright/test').Browser,
  theme: string,
) {
  await createBoard(page, { theme, template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page.getByTestId('tickets-paste').fill('PROJ-1 One\nPROJ-2 Two')
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
  const bob = await join(browser, link, 'Bob')
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-estimate').click()
  await page.getByTestId('estimate-go').click()
  await expect(page.getByTestId('estimate-phase')).toBeVisible()
  return bob
}

for (const variant of ['light', 'dark'] as const) {
  for (const { id: theme } of THEMES) {
    test(`the phase view, ${theme}, ${variant}: contrast with the cards in play and with the results`, async ({
      page,
      browser,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: variant })
      await page.addInitScript((v) => {
        try {
          localStorage.setItem('retroboard:settings', JSON.stringify({ variant: v }))
        } catch {
          /* ignore */
        }
      }, variant)
      const bob = await phase(page, browser, theme)
      try {
        await bob.page.getByTestId('poker-card-4').check({ force: true })
        await expect(page.getByTestId('poker-reveal')).toBeVisible()
        await settle(page)
        expect(await lowContrast(page), 'cards in play').toEqual([])
        await page.getByTestId('poker-reveal').click()
        await expect(page.getByTestId('poker-results')).toBeVisible()
        await settle(page)
        expect(await lowContrast(page), 'results').toEqual([])
      } finally {
        await bob.ctx.close()
      }
    })
  }
}

test('forced colours: the phase view is still readable, with its controls and its cards', async ({ page, browser }) => {
  test.slow()
  await page.emulateMedia({ forcedColors: 'active' })
  const bob = await phase(page, browser, 'studio')
  try {
    await bob.page.emulateMedia({ forcedColors: 'active' })
    await bob.page.getByTestId('poker-card-4').check({ force: true })
    await expect(page.getByTestId('poker-reveal')).toBeVisible()
    // A card of the hand keeps an edge the system colours draw: a border, not a background alone.
    const edge = await bob.page
      .getByTestId('poker-card-4')
      .locator('xpath=following-sibling::*[contains(@class,"pcard")]')
      .evaluate((el) => getComputedStyle(el).borderTopStyle)
    expect(edge).not.toBe('none')
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
  } finally {
    await bob.ctx.close()
  }
})
