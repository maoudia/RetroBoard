import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createBoard, publishNote } from './helpers'
import { wcag } from './poker-room'

/** Stories from a board of the library (change poker-in-retroboard, task 7.1): read once, picked, and nothing is written to the board. */
test('the notes of a board of the library become the stories of a room, and the board stays closed to the room', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Everything the page sends on a socket, to prove no story title leaves it in the clear.
  const frames: string[] = []
  page.on('websocket', (ws) =>
    ws.on('framesent', (f) => frames.push(typeof f.payload === 'string' ? f.payload : f.payload.toString('latin1'))),
  )
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann', title: 'Sprint 12', oneFacilitator: true })
  await publishNote(page, 0, 'Pair on reviews')
  await publishNote(page, 1, 'Late meetings')
  await publishNote(page, 2, 'Zebra-canary-story-title')

  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-retro-open').click()
  await page.getByTestId('poker-retro-board').selectOption({ label: 'Sprint 12' })
  await expect(page.getByTestId('poker-retro-item')).toHaveCount(3)
  const axe = await new AxeBuilder({ page }).withTags(wcag).analyze()
  expect(axe.violations).toEqual([])
  await page.getByTestId('poker-retro-item').nth(1).uncheck()
  await page.getByTestId('poker-retro-add').click()
  await expect(page.getByTestId('poker-stories')).toContainText('Pair on reviews')
  await expect(page.getByTestId('poker-stories')).toContainText('Zebra-canary-story-title')
  await expect(page.getByTestId('poker-stories')).not.toContainText('Late meetings')
  expect(frames.length).toBeGreaterThan(0)
  expect(frames.join('')).not.toContain('Zebra-canary-story-title')
  expect(errors).toEqual([])
})

async function openRoomStories(page: import('@playwright/test').Page) {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-retro-open').click()
}

test('the open actions of a board come first and all three reach the room', async ({ page }) => {
  await createBoard(page, {
    template: 'start-stop-continue',
    name: 'Ann',
    title: 'Actions board',
    oneFacilitator: true,
  })
  await page.getByTestId('btn-actions').click()
  for (const text of ['Write the runbook', 'Fix the flaky test', 'Book the review']) {
    await page.getByTestId('action-text').fill(text)
    await page.getByTestId('action-add').click()
  }
  await page.keyboard.press('Escape')
  await openRoomStories(page)
  await page.getByTestId('poker-retro-board').selectOption({ label: 'Actions board' })
  await expect(page.getByTestId('poker-retro-item')).toHaveCount(3)
  await expect(page.getByTestId('poker-retro-group-actions')).toBeVisible()
  await page.getByTestId('poker-retro-add').click()
  for (const text of ['Write the runbook', 'Fix the flaky test', 'Book the review'])
    await expect(page.getByTestId('poker-stories')).toContainText(text)
})

test('a board with a passcode is read with the passcode this device remembers', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann', title: 'Guarded', passcode: 'Secret-pass-1' })
  await publishNote(page, 0, 'Behind a passcode')
  await openRoomStories(page)
  await page.getByTestId('poker-retro-board').selectOption({ label: 'Guarded' })
  await expect(page.getByTestId('poker-retro-item')).toHaveCount(1)
  await expect(page.getByTestId('poker-retro-locked')).toHaveCount(0)
})

test('a board with no local copy is read from the live board', async ({ page, context }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann', title: 'Away', oneFacilitator: true })
  await publishNote(page, 0, 'Only on the relay')
  // The board stays open in this tab (so the relay holds it); the room tab has no local copy of it.
  const room = await context.newPage()
  await room.goto('/new?kind=poker')
  await room.evaluate(
    () =>
      new Promise<void>((ok) => {
        const r = indexedDB.deleteDatabase('retroboard-replica')
        r.onsuccess = r.onerror = r.onblocked = () => ok()
      }),
  )
  await room.getByTestId('poker-start-action').click()
  await expect(room.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await room.getByTestId('poker-stories-open').click()
  await room.getByTestId('poker-retro-open').click()
  await room.getByTestId('poker-retro-board').selectOption({ label: 'Away' })
  await expect(room.getByTestId('poker-retro-item')).toHaveCount(1, { timeout: 15_000 })
})
