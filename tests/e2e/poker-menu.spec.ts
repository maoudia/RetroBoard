import { expect, test } from '@playwright/test'
import { room } from './poker-room'

/** The room's bar has the board's tools, Present included, on a laptop and in the phone's More menu (change poker-menu-parity). */
test('the room has the presenter tool of the board, in the bar and in the phone menu', async ({ browser }) => {
  const { pages, contexts, errors } = await room(browser, ['Ann'])
  const [a] = pages as [(typeof pages)[0]]
  await a.setViewportSize({ width: 1280, height: 800 })
  await expect(a.getByTestId('btn-presenter')).toHaveAttribute('aria-pressed', 'false')
  await a.setViewportSize({ width: 390, height: 800 })
  await a.getByTestId('poker-more').click()
  await expect(a.getByTestId('poker-more-panel').getByTestId('btn-presenter')).toBeVisible()
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})
