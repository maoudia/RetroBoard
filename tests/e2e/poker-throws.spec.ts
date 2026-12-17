import { expect, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { room, wcag } from './poker-room'

/**
 * Emoji thrown at the table (change scrum-poker, task 5.2): a live frame, so the others see it at once and a reload shows nothing of it.
 * The relay's budget of live frames (60 per window per socket) is the limit that is tested on the relay itself (`apps/relay/test/room-core.test.ts`).
 */
test('an emoji thrown by one person appears for the other, is not kept, and the row passes axe', async ({
  browser,
}) => {
  const {
    pages: [a, b],
    contexts,
    errors,
  } = await room(browser, ['Ann', 'Bob'])
  await expect(a!.getByTestId('poker-throws')).toBeVisible()
  await a!.getByTestId('poker-throw-party').click()
  await expect(b!.getByTestId('poker-thrown')).toContainText('\u{1F389}')
  await expect(b!.getByTestId('poker-thrown')).toContainText('Ann')
  await expect(a!.getByTestId('poker-thrown')).toHaveCount(1)
  // It goes by itself, and nothing of it is in the room when Bob reloads.
  await expect(b!.getByTestId('poker-thrown')).toHaveCount(0, { timeout: 6_000 })
  await settle(b!)
  expect((await axe(b!).withTags(wcag).analyze()).violations).toEqual([])
  await b!.reload()
  await expect(b!.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await expect(b!.getByTestId('poker-thrown')).toHaveCount(0)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})
