import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, join, settle } from './helpers'

/**
 * The entry points of estimation from an idea (change poker-in-retroboard, task 7.2): "Estimate" starts the phase of the board for that idea, "Estimate in a
 * room instead" opens a room seeded with its text, and a person who may not start the phase is not offered the first.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function importTickets(page: Page) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page.getByTestId('tickets-paste').fill('PROJ-1 Ticket 1\nPROJ-2 Ticket 2')
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
}

test('an idea of the board is estimated by the phase, or in a room seeded with it; a participant only sees the room', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await importTickets(page)
  const bob = await join(browser, link, 'Bob')
  try {
    await expect(bob.page.locator('article.note')).toHaveCount(2)
    await bob.page.locator('[data-testid^="note-menu-"]').first().click()
    await expect(bob.page.locator('[data-testid^="estimate-room-"]').first()).toBeVisible()
    await expect(bob.page.locator('[data-testid^="estimate-"]:not([data-testid^="estimate-room-"])')).toHaveCount(0)
    await settle(bob.page)
    expect((await axe(bob.page).withTags(wcag).analyze()).violations).toEqual([])
    await bob.page.keyboard.press('Escape')

    await page.locator('[data-testid^="note-menu-"]').first().click()
    await settle(page)
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    await page.locator('[data-testid^="estimate-room-"]').first().click()
    await expect(page).toHaveURL(/\/poker\/room/)
    await page.getByTestId('poker-stories-open').click({ timeout: 20_000 })
    await expect(page.getByTestId('poker-stories')).toContainText('PROJ-')
  } finally {
    await bob.ctx.close()
  }
})

test('"Estimate" in the menu of an idea starts the phase for that idea alone', async ({ page }) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true })
  await importTickets(page)
  await page.locator('[data-testid^="note-menu-"]').first().click()
  await page.locator('[data-testid^="estimate-"]:not([data-testid^="estimate-room-"])').first().click()
  await expect(page.getByTestId('estimation')).toBeVisible()
})
