import { expect, test } from '@playwright/test'
import { axe, createBoard, settle } from './helpers'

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

for (const scheme of ['light', 'dark'] as const)
  test(`the digest lists what waited, is a polite status, and marks all read (axe, ${scheme})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
    await page.addInitScript((variant) => {
      try {
        localStorage.setItem('retroboard:settings', JSON.stringify({ variant }))
      } catch {
        /* ignore */
      }
    }, scheme)
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
    await expect(page.getByTestId('attention-digest')).toHaveCount(0)
    await raiseOne(page)
    await hide(page, false)
    const digest = page.getByTestId('attention-digest')
    await expect(digest).toBeVisible()
    await expect(digest).toHaveAttribute('role', 'status')
    await expect(digest).toHaveAttribute('aria-live', 'polite')
    await expect(page.getByTestId('digest-voting')).toContainText('1')
    const violations = await (async () => {
      await settle(page)
      return (
        await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      ).violations.map((v) => v.id)
    })()
    expect(violations).toEqual([])
    await page.getByTestId('digest-read').click()
    await expect(digest).toHaveCount(0)
  })

test('the digest goes away by itself after a few seconds', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await raiseOne(page)
  await hide(page, false)
  await expect(page.getByTestId('attention-digest')).toBeVisible()
  await page.mouse.move(1, 1)
  await expect(page.getByTestId('attention-digest')).toHaveCount(0, { timeout: 14_000 })
})

test('nothing is listed when nothing happened while hidden', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await hide(page, true)
  await hide(page, false)
  await expect(page.getByTestId('attention-digest')).toHaveCount(0)
})
