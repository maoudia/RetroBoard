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
