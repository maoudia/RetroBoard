import { expect, test } from '@playwright/test'
import { axe, closeShare, column, createBoard, enterName, join, noteByText, publishNote, goStep } from './helpers'

test.skip(({ isMobile }) => isMobile, 'column settings are covered on desktop')

test('Start and Stop take votes, Continue does not; the facilitator can switch a column on', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await publishNote(page, 0, 'Try pairing')
  await publishNote(page, 2, 'Keep the demo')
  await expect(noteByText(page, 'Try pairing').locator('[data-testid^="vote-"]').first()).toBeVisible()
  await expect(noteByText(page, 'Keep the demo').locator('[data-testid^="vote-"]')).toHaveCount(0)

  const bob = await join(browser, url, 'Bob')
  await expect(noteByText(bob.page, 'Keep the demo').locator('[data-testid^="vote-"]')).toHaveCount(0)

  // Switch Continue on: both see the vote control.
  await column(page, 2).locator('[data-testid^="col-menu-"]').click()
  await page.getByTestId('col-rename').click()
  await expect(page.getByTestId('col-votable')).not.toBeChecked()
  const scan = await axe(page).include('[data-testid="col-votable"]').analyze()
  expect(scan.violations).toEqual([])
  await page.getByTestId('col-votable').check()
  await page.getByTestId('col-save').click()
  await expect(noteByText(page, 'Keep the demo').locator('[data-testid^="vote-"]').first()).toBeVisible()
  await expect(noteByText(bob.page, 'Keep the demo').locator('[data-testid^="vote-"]').first()).toBeVisible()
  await bob.ctx.close()
})

test('the creation form lists the columns where people vote and a change is applied to the new board', async ({
  page,
}) => {
  await page.goto('/new')
  await goStep(page, 'format')
  await page.getByTestId('theme-studio').click()
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-start-stop-continue').click()
  // A new board starts a chained agenda (change feedback-wave-6); this test needs free voting.
  await page.getByTestId('agenda-autostart').uncheck()
  await goStep(page, 'voting')
  // The group is open by default (change mode-parity).
  await expect(page.getByTestId('setup-votable')).toHaveAttribute('open', '')
  await expect(page.getByTestId('setup-votable-0')).toBeChecked()
  await expect(page.getByTestId('setup-votable-2')).not.toBeChecked()
  await page.getByTestId('setup-votable-0').uncheck()
  await page.getByTestId('setup-votable-2').check()
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
  await closeShare(page)
  await publishNote(page, 0, 'Start idea')
  await publishNote(page, 2, 'Continue idea')
  await expect(noteByText(page, 'Start idea').locator('[data-testid^="vote-"]')).toHaveCount(0)
  await expect(noteByText(page, 'Continue idea').locator('[data-testid^="vote-"]').first()).toBeVisible()
})

// Change fix-votes-after-format-change: counted, shown and votable agree after a format change.
test('a format change into a column that does not vote sets the votes aside, and they come back with the column', async ({
  page,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', autoAgenda: false })
  await publishNote(page, 0, 'Try pairing')
  const vote = noteByText(page, 'Try pairing').locator('[data-testid^="vote-"]').first()
  await vote.click()
  await expect(vote).toContainText('1')

  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-template').click()
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-went-well').click()
  await page.getByTestId('template-apply').click()
  await expect(page.getByTestId('template-votes-set-aside')).toContainText('1')
  await page.getByTestId('template-migrate').click()

  // Nothing is shown that the results do not include: no count, no vote control.
  await expect(column(page, 0)).toContainText('Try pairing')
  await expect(noteByText(page, 'Try pairing').locator('[data-testid^="vote-"]')).toHaveCount(0)
  await expect(noteByText(page, 'Try pairing').locator('[data-testid^="unvote-"]')).toHaveCount(0)

  // The column votes again: the idea is back with its vote.
  await column(page, 0).locator('[data-testid^="col-menu-"]').click()
  await page.getByTestId('col-rename').click()
  await page.getByTestId('col-votable').check()
  await page.getByTestId('col-save').click()
  await expect(
    noteByText(page, 'Try pairing').locator('[data-testid^="unvote-"], [data-testid^="vote-"]').first(),
  ).toContainText('1')
})
