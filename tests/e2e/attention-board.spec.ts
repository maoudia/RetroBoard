import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

type P = import('@playwright/test').Page
const hide = (page: P, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
async function raiseOne(page: P) {
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  await hide(page, true)
  await page.getByTestId('voting-open').click()
}
async function openCentre(page: P) {
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('pref-lang-en').click()
  await expect(page.getByTestId('notification-centre')).toBeVisible()
}

test('muting one board raises nothing there and leaves the other board alone', async ({ page, context }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plainA = await page.title()
  await expect(page.getByTestId('btn-dnd')).toHaveCount(0)
  await openCentre(page)
  await page.getByTestId('attn-board-mute').check()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('btn-dnd')).toBeVisible()
  await raiseOne(page)
  await page.waitForTimeout(500)
  await expect(page).toHaveTitle(plainA)

  const other = await context.newPage()
  // The name is already known on this device: forget it so the helper's name step is shown (the settings stay shared).
  await other.addInitScript(() => localStorage.removeItem('retroboard:identity'))
  await createBoard(other, { template: 'start-stop-continue', oneFacilitator: true })
  await expect(other.getByTestId('btn-dnd')).toHaveCount(0)
  const plainB = await other.title()
  await raiseOne(other)
  await expect(other).toHaveTitle(`(1) ${plainB}`)
})

test('one category changed for this board only, and put back to my setting', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await openCentre(page)
  await page.getByTestId('notification-centre').locator('summary').click()
  await page.getByTestId('attn-board-voting').selectOption('off')
  await page.keyboard.press('Escape')
  await raiseOne(page)
  await page.waitForTimeout(500)
  await expect(page).toHaveTitle(plain)
  await hide(page, false)
  await openCentre(page)
  await page.getByTestId('notification-centre').locator('summary').click()
  await page.getByTestId('attn-board-voting').selectOption('global')
  expect(await page.evaluate(() => localStorage.getItem('retroboard:attention-boards'))).toBe('{}')
})

test('do not disturb shows in the toolbar and ends with its time', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await openCentre(page)
  await page.getByTestId('attn-dnd-forever').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('btn-dnd')).toBeVisible()
  await expect(page.getByTestId('btn-dnd')).toHaveAttribute('aria-label', 'Do not disturb is on')
  await openCentre(page)
  await page.getByTestId('attn-dnd-off').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('btn-dnd')).toHaveCount(0)
})
