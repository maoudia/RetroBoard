import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { barTool } from './poker-room'

/**
 * The summary and the library of a poker room (change scrum-poker, task 4.2): the summary sheet lists the items, their estimates, the total and the rounds
 * to agree; the room is listed in the library of the person who created it, paused until every story has an estimate, finished after, and reopens from there.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

test('the summary lists the items and the total, and the room waits in the library, paused then finished, and reopens from it', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  // Nothing was played: no summary tool yet.
  await expect(page.getByTestId('poker-summary-open')).toHaveCount(0)

  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-story-paste').fill('Pay by card\nRefund')
  await page.getByTestId('poker-story-paste-add').click()
  await page.getByTestId('poker-story').nth(0).getByTestId('poker-story-select').click()

  // First story: voted, revealed and kept at 3.
  await page.getByTestId('poker-card-3').check({ force: true })
  await page.getByTestId('poker-reveal').click()
  await page.getByTestId('poker-use').click()
  await (await barTool(page, 'poker-summary-open')).click()
  await expect(page.getByTestId('poker-summary-row')).toHaveCount(2)
  await expect(page.getByTestId('poker-summary-row').nth(0)).toContainText('Pay by card')
  await expect(page.getByTestId('poker-summary-row').nth(0).getByTestId('poker-summary-estimate')).toHaveText('3')
  await expect(page.getByTestId('poker-summary-total')).toContainText('3')
  // Export (task 6.1): the CSV is one row per story, with the columns a Jira import maps.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('poker-summary-csv').click()])
  expect(download.suggestedFilename()).toMatch(/^poker-summary-\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = readFileSync((await download.path())!, 'utf8').split('\n')
  expect(csv[0]).toMatch(/^"Issue key","Summary","Story Points","[^"]+"$/)
  expect(csv[1]).toMatch(/^"","Pay by card","3","1"$/)
  await settle(page)
  expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')

  // The library lists the room as paused: the second story has no estimate yet.
  const room = page.url()
  await page.goto('/boards')
  const row = page.locator('[data-testid^="library-row-"]').filter({ hasText: /Poker|Salle de poker/ })
  await expect(row).toHaveCount(1)
  await expect(row.locator('[data-testid^="library-phase-"]')).toHaveAttribute('data-phase', 'paused')
  expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])

  // Reopen from the library: the seat, the stories and the summary are still there; the second story is estimated and the room is finished.
  await row.getByRole('link', { name: /Poker/ }).first().click()
  await expect(page).toHaveURL(/\/poker\/room#/)
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-next').click()
  await page.getByTestId('poker-card-5').check({ force: true })
  await page.getByTestId('poker-reveal').click()
  await page.getByTestId('poker-use').click()
  await (await barTool(page, 'poker-summary-open')).click()
  await expect(page.getByTestId('poker-summary-total')).toContainText('11')
  await page.keyboard.press('Escape')
  await page.goto('/boards')
  await expect(row.locator('[data-testid^="library-phase-"]')).toHaveAttribute('data-phase', 'finished')
  expect(room).toContain('/poker/room#')
  expect(errors).toEqual([])
})
