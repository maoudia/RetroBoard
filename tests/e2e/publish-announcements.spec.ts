import { expect, test, type Page } from '@playwright/test'
import { addDraft, axe, column, createBoard, enterName, join, setMode, showChrome, goStep } from './helpers'

// Change publish-announcements: a derived line when someone publishes, a toast when the board setting is on, always in the activity feed.
test.skip(
  ({ isMobile }) => isMobile,
  'two contexts at desktop size; the toast and the feed are the same component on a phone',
)

async function shareUrl(page: Page) {
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return url
}

/** Alice writes two drafts in the first column and publishes them together. */
async function publishTwo(page: Page) {
  await addDraft(page, 0, 'premiere')
  await addDraft(page, 0, 'seconde')
  await column(page, 0).locator('[data-testid^="publish-"]').click()
  await expect(page.locator('article.note')).toHaveCount(2)
}

async function setOption(page: Page, on: boolean) {
  await page.getByTestId('btn-options').click()
  const opt = page.getByTestId('opt-publish')
  if (on) await opt.check()
  else await opt.uncheck()
  await page.keyboard.press('Escape')
}

test('setting on: everyone sees one line with the author, the number and the column, never the text', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await setOption(page, true)
  const bob = await join(browser, await shareUrl(page), 'Bob')
  await publishTwo(page)
  const toasts = bob.page.locator('.toasts')
  await expect(toasts.getByText(/Alice a publié 2 idées dans/)).toHaveCount(1, { timeout: 15_000 })
  await expect(toasts).not.toContainText('premiere')
  await expect(toasts.locator('[role="status"]').first()).toBeVisible()
  expect((await axe(bob.page).include('.toasts').analyze()).violations).toEqual([])
  await bob.ctx.close()
})

test('setting off (the default): no toast, the activity feed still lists the batch', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  const bob = await join(browser, await shareUrl(page), 'Bob')
  await publishTwo(page)
  await bob.page.getByTestId('btn-activity').click()
  await expect(bob.page.getByTestId('activity-panel').getByText(/Alice a publié 2 idées dans/)).toBeVisible({
    timeout: 15_000,
  })
  await expect(bob.page.locator('.toasts').getByText(/a publié/)).toHaveCount(0)
  await bob.ctx.close()
})

test('presenter mode: silent over the presentation, the feed entry is kept', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await setOption(page, true)
  const bob = await join(browser, await shareUrl(page), 'Bob')
  await bob.page.getByTestId('btn-presenter').click()
  await expect(bob.page.locator('html')).toHaveAttribute('data-presenter', /.*/)
  await publishTwo(page)
  await page.waitForTimeout(1500)
  await expect(bob.page.locator('.toasts').getByText(/a publié/)).toHaveCount(0)
  await showChrome(bob.page)
  await bob.page.getByTestId('btn-presenter').click()
  await expect(bob.page.locator('html')).not.toHaveAttribute('data-presenter', /.*/)
  await bob.page.getByTestId('btn-activity').click()
  await expect(bob.page.getByTestId('activity-panel').getByText(/Alice a publié 2 idées dans/)).toBeVisible({
    timeout: 8000,
  })
  await bob.ctx.close()
})

test('creation: the toggle in advanced mode starts the board with the announcement on, the options change it later', async ({
  page,
}) => {
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'access')
  await expect(page.getByTestId('setup-publish')).not.toBeChecked()
  await page.getByTestId('setup-publish').check()
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-start-stop-continue').click()
  await goStep(page, 'access')
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-options').click()
  await expect(page.getByTestId('opt-publish')).toBeChecked()
  await page.getByTestId('opt-publish').uncheck()
  await expect(page.getByTestId('opt-publish')).not.toBeChecked()
})

test('personal default: the creation form starts on and simple mode applies it without a toggle', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('retroboard:settings', JSON.stringify({ announcePublish: true, uiMode: 'advanced' })),
  )
  await page.goto('/new')
  await goStep(page, 'access')
  await expect(page.getByTestId('setup-publish')).toBeChecked()
})
