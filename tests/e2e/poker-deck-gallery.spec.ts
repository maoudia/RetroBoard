import { expect, type Page, test } from '@playwright/test'
import { axe, settle } from './helpers'

/**
 * The deck gallery of the start page and the deck sheet (change poker-deck-studio, group 4): a hero fan of the chosen deck, one tile a deck in a radio
 * group, the plus tile, the special cards as toggles, "See all cards". One press on Create makes the room with the chosen deck.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const deckCards = (page: Page) => page.getByTestId('poker-deck-cards').locator('li')
const art = '[data-testid="poker-card-art"]'

const noViolation = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await settle(page)
    const found = await axe(page).withTags(wcag).analyze()
    expect(
      found.violations.map(
        (v) => `${where} ${colorScheme} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
      ),
    ).toEqual([])
  }
}

test('the hero fan shows five cards of the chosen deck and a tile three; tapping a tile re-deals and names the deck', async ({
  page,
}) => {
  await page.goto('/new?kind=poker')
  await expect(page.getByTestId('poker-deck-name')).toHaveText('Fibonacci')
  await expect(page.getByTestId('poker-deck-fibonacci')).toBeChecked()
  const fans = page.getByTestId('poker-fan')
  await expect(fans.first().locator(art)).toHaveCount(5)
  await expect(fans.nth(1).locator(art)).toHaveCount(3)
  // The accessible name of a tile: the name, the count, the range and the special cards.
  await expect(page.getByTestId('poker-deck-tshirt')).toHaveAccessibleName(
    /T-shirt, 8 cartes, de XS à XXL, avec Besoin d’infos, À découper/,
  )
  await page.getByTestId('poker-deck-tshirt').check({ force: true })
  await expect(page.getByTestId('poker-deck-name')).toHaveText('T-shirt')
  await expect(deckCards(page)).toHaveText(['XS', 'S', 'M', 'L', 'XL', 'XXL', '?', '~split'])
})

test('the tiles are a radio group: arrows move and choose, Tab leaves it', async ({ page }) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-deck-fibonacci').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('poker-deck-modified')).toBeChecked()
  await expect(page.getByTestId('poker-deck-name')).toHaveText('Fibonacci modifié')
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('poker-deck-make')).toBeFocused()
})

test('the special cards are toggles: Pass added, Split it removed; the deck becomes a deck of its own', async ({
  page,
}) => {
  await page.goto('/new?kind=poker')
  await page.getByText('Cartes spéciales', { exact: true }).click()
  await page.getByTestId('poker-gallery-special-pass').click()
  await page.getByTestId('poker-gallery-special-split').click()
  await expect(deckCards(page)).toHaveText(['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '~pass'])
  await expect(page.getByTestId('poker-deck-built')).toBeChecked()
})

test('See all cards opens the deck sheet: every card, what the special ones mean, a deck chosen there, and the focus comes back', async ({
  page,
}) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-deck-all').click()
  const sheet = page.getByTestId('poker-deck-sheet')
  await expect(sheet).toBeVisible()
  await expect(page.getByTestId('poker-sheet-cards').locator('li')).toHaveCount(11)
  await expect(page.getByTestId('poker-sheet-specials')).toContainText(/Je ne peux pas encore estimer/)
  await expect(page.getByTestId('poker-sheet-specials')).toContainText(/trop gros/)
  await sheet.locator('label.tile', { hasText: 'Puissances de 2' }).click()
  await expect(page.getByTestId('poker-sheet-cards').locator('li')).toHaveCount(7)
  await page.getByTestId('poker-sheet-use').click()
  await expect(page.getByTestId('poker-deck-name')).toHaveText('Puissances de 2')
  // Closed again: Escape returns the focus to where it was.
  await page.getByTestId('poker-deck-all').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('poker-deck-all')).toBeFocused()
})

test('one press creates a room with the chosen deck: T-shirt tapped first makes a T-shirt room', async ({ page }) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-deck-tshirt').check({ force: true })
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await expect(page.getByTestId('poker-hand').locator('.pick')).toHaveCount(8)
})

test('the gallery and the deck sheet pass axe in light and dark', async ({ page }) => {
  await page.goto('/new?kind=poker')
  await noViolation(page, 'gallery')
  await page.getByTestId('poker-deck-all').click()
  await noViolation(page, 'sheet')
})

for (const [deck, cards] of [
  ['linear', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '?', '~split']],
  ['time', ['1h', '2h', '4h', '1d', '2d', '3d', '4d', '5d', '1w', '2w', '?', '~split']],
] as const) {
  test(`the ${deck} deck chosen from the gallery deals its cards on a phone: every card 44x44 or more, no page scroll`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/new?kind=poker')
    await page.getByTestId(`poker-deck-${deck}`).check({ force: true })
    await expect(deckCards(page)).toHaveText(cards)
    await page.getByTestId('poker-start-action').click()
    await page.getByTestId('name-input').fill('Ann')
    await page.getByTestId('name-save').click()
    await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
    const picks = page.getByTestId('poker-hand').locator('.pick')
    await expect(picks).toHaveCount(cards.length)
    for (const box of await Promise.all((await picks.all()).map((p) => p.boundingBox()))) {
      expect(box!.width).toBeGreaterThanOrEqual(44)
      expect(box!.height).toBeGreaterThanOrEqual(44)
    }
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
  })
}
