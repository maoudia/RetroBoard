import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

const hide = (page: import('@playwright/test').Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
const iconHrefs = (page: import('@playwright/test').Page) =>
  page.evaluate(() => [...document.querySelectorAll('link[rel="icon"]')].map((l) => l.getAttribute('href') ?? ''))
const attentionIcon = (page: import('@playwright/test').Page) => page.locator('link[rel="icon"][data-attention]')

test('the favicon shows an attention dot while the tab is hidden and goes back on return', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const before = await iconHrefs(page)
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  await expect(attentionIcon(page)).toHaveCount(0)

  await hide(page, true)
  await page.getByTestId('voting-open').click()
  await expect(attentionIcon(page)).toHaveAttribute('href', /^data:image\/png/)

  await hide(page, false)
  await expect(attentionIcon(page)).toHaveCount(0)
  expect(await iconHrefs(page)).toEqual(before)
})

test('nothing is raised while the tab is visible', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await page.getByTestId('close-voting').click()
  await page.getByTestId('voting-open').click()
  await expect(page.getByTestId('close-voting')).toBeVisible()
  await expect(attentionIcon(page)).toHaveCount(0)
})
