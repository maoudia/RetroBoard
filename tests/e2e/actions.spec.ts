import { expect, type Page, test } from '@playwright/test'
import { closeShare, createBoard, join, saveFile, setMode, goStep } from './helpers'

const openActions = (page: Page) => page.getByTestId('btn-actions').click()
async function addAction(page: Page, text: string, owner?: string, due?: string) {
  await page.getByTestId('action-text').fill(text)
  // Tab closes the suggestion list first: a click on Add while it is open can be swallowed.
  if (owner !== undefined) {
    await page.getByTestId('owner-input').fill(owner)
    await page.getByTestId('owner-input').press('Tab')
  }
  if (due) await page.getByTestId('action-due').fill(due)
  await page.getByTestId('action-add').click()
}
const shareLink = async (page: Page) => {
  await page.getByTestId('btn-share').click()
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return link
}

test.describe('actions v2', () => {
  test('workflow statuses, due date and owner suggestions, shared live', async ({ page, browser }) => {
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    const bob = await join(browser, await shareLink(page), 'Bob')
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-action-workflow').click()
    await page.keyboard.press('Escape')

    await openActions(page)
    await page.getByTestId('action-text').fill('Fix flaky tests')
    await page.getByTestId('owner-input').fill('')
    await page.getByTestId('owner-input').fill('bo')
    // Connected people are a fixed section at the top (Bob is in it); the typed text comes last.
    await expect(page.getByTestId('owner-section-present')).toHaveText('Connectés maintenant')
    await expect(
      page.getByTestId('owner-options').locator('[data-testid="owner-option-present"]').filter({ hasText: 'Bob' }),
    ).toBeVisible()
    await expect(page.getByTestId('owner-options').locator('[role="option"]').last()).toContainText('bo')
    await page
      .getByTestId('owner-options')
      .locator('[data-testid="owner-option-present"]')
      .filter({ hasText: 'Bob' })
      .click()
    await expect(page.getByTestId('owner-input')).toHaveValue('Bob')
    await page.getByTestId('action-due').fill('2026-11-07')
    await page.getByTestId('action-add').click()

    const row = page.getByTestId('actions').locator('li').first()
    await expect(row).toContainText('Bob')
    await expect(row).toContainText('2026-11-07')
    await row.getByTestId('action-status').selectOption('blocked')
    await openActions(bob.page)
    await expect(bob.page.getByTestId('actions').locator('li').first()).toHaveAttribute('data-status', 'blocked')
    await bob.ctx.close()
  })

  test('a custom owner can be typed when nobody matches', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await openActions(page)
    await page.getByTestId('owner-input').fill('Carla')
    await expect(page.getByTestId('owner-option-custom')).toContainText('Carla')
    await page.getByTestId('owner-option-custom').click()
    await addAction(page, 'Write the runbook')
    await expect(page.getByTestId('actions').locator('li').first()).toContainText('Carla')
  })

  test('save for next time, then the next board carries open actions over with a review', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: 'Sprint 42' })
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-action-workflow').click()
    await page.keyboard.press('Escape')
    await openActions(page)
    await addAction(page, 'Cache dependencies', 'Ana')
    await addAction(page, 'Already done', 'Bob')
    await page
      .getByTestId('actions')
      .locator('li', { hasText: 'Already done' })
      .getByTestId('action-status')
      .selectOption('done')
    await page.getByTestId('actions-save-team').click()
    await expect(page.getByText(/1 action\(s\) ouverte\(s\)/)).toBeVisible()
    await page.keyboard.press('Escape')

    // Next retro: the open action is offered and preselected; the done one is not.
    await page.goto('/new')
    await goStep(page, 'actions')
    await expect(page.getByTestId('carry-list').locator('li')).toHaveCount(1)
    await expect(page.getByTestId('carry-list')).toContainText('Cache dependencies')
    await goStep(page, 'team')
    await page.getByTestId('setup-title').fill('Sprint 43')
    await goStep(page, 'review')
    await page.getByTestId('setup-submit').click()
    // Same browser: the name is remembered, no prompt this time.

    // Review at the start of the retro, with quick statuses.
    const review = page.getByTestId('review-list')
    await expect(review.locator('li')).toHaveCount(1)
    await expect(review).toContainText('Ana')
    await review.getByTestId('review-done').click()
    await expect(review.locator('li').first()).toHaveAttribute('data-status', 'done')
    await page.getByTestId('review-close').click()
    await closeShare(page)
    await openActions(page)
    await expect(page.getByTestId('actions-carried')).toContainText('Sprint 42')
  })

  test('carry over from a Jira CSV file at creation', async ({ page }) => {
    await page.goto('/new')
    await goStep(page, 'actions')
    await page.getByTestId('carry-file').setInputFiles({
      name: 'jira.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'Issue key,Summary,Assignee,Status\nRB-1,Upgrade Node,Ana,In Progress\nRB-2,Closed one,Bob,Done\n',
      ),
    })
    await expect(page.getByTestId('carry-list').locator('li')).toHaveCount(1)
    await goStep(page, 'review')
    await page.getByTestId('setup-submit').click()
    await page.getByTestId('name-input').fill('Alice')
    await page.getByTestId('name-save').click()
    await expect(page.getByTestId('review-list')).toContainText('Upgrade Node')
    await expect(page.getByTestId('review-list').locator('li').first()).toHaveAttribute('data-status', 'doing')
  })

  test('actions-only CSV export uses Jira columns', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await openActions(page)
    await addAction(page, 'Pin versions', 'Ana', '2026-12-01')
    await page.keyboard.press('Escape')
    await page.getByTestId('btn-export').click()
    await page.getByTestId('export-dest-jira').click()
    const [download] = await Promise.all([page.waitForEvent('download'), saveFile(page, 'export-actions')])
    const csv = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8')
    expect(csv.split('\n')[0]).toBe('"Summary","Assignee","Status","Due Date","Description","Labels"')
    expect(csv).toContain('"Pin versions","Ana","To Do","2026-12-01"')
  })

  test('carry over from a live previous board link', async ({ page }) => {
    // Create first board with actions
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: 'Sprint 42' })
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-action-workflow').click()
    await page.keyboard.press('Escape')
    await openActions(page)
    await addAction(page, 'Refactor auth', 'Bob')
    await addAction(page, 'Fix deployment', 'Carol')
    await page
      .getByTestId('actions')
      .locator('li', { hasText: 'Fix deployment' })
      .getByTestId('action-status')
      .selectOption('blocked')
    await page.keyboard.press('Escape')
    const boardLink = await shareLink(page)

    // Create second board and import from the first board's link
    await page.goto('/new')
    // The live board source input should be visible in advanced mode
    await setMode(page, 'advanced')
    await goStep(page, 'actions')
    await expect(page.getByTestId('carry-live-url')).toBeVisible()

    // Enter the first board's link
    await page.getByTestId('carry-live-url').fill(boardLink)

    // Fetch actions from the live board
    await page.getByTestId('carry-live-fetch').click()

    // Wait for actions to be fetched and appear in the carry-over list
    await expect(page.getByTestId('carry-list')).toContainText('Refactor auth', { timeout: 10000 })
    await expect(page.getByTestId('carry-list')).toContainText('Fix deployment')

    // Verify the actions are selected by default
    await expect(page.getByTestId('carry-item-0')).toBeChecked()
    await expect(page.getByTestId('carry-item-1')).toBeChecked()

    // Complete the board creation
    await goStep(page, 'team')
    await page.getByTestId('setup-title').fill('Sprint 43')
    await goStep(page, 'review')
    await page.getByTestId('setup-submit').click()
    // Same browser: the name is remembered, no prompt this time.

    // Verify the actions are in the review panel
    await expect(page.getByTestId('review-list')).toContainText('Refactor auth')
    await expect(page.getByTestId('review-list')).toContainText('Fix deployment')

    // Verify the status is preserved (blocked)
    await expect(page.getByTestId('review-list').locator('li').nth(1)).toHaveAttribute('data-status', 'blocked')
  })
})
