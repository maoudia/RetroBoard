import { expect, test } from '@playwright/test'
import { room } from './poker-room'

/** The theme of a poker room is the room's, imposed on every seat; light or dark stays personal (change poker-in-retroboard, S2, tasks 1.1 to 1.3). */
const bg = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      document.documentElement.dataset.theme ??
      getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
  )

test('the moderator chooses the theme, every seat sees it, a participant cannot', async ({ browser }) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'], async (p) => {
    await p.getByTestId('poker-theme-toggle').click()
    await p.getByTestId('theme-noel').click()
  })
  const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
  // Both seats show the room's theme, whatever the device default was.
  await expect.poll(() => bg(b)).toBe(await bg(a))
  const noel = await bg(a)
  // The moderator changes it from the room options; the participant follows.
  await a.getByTestId('poker-roles').click()
  await a.getByTestId('theme-sakura').click()
  await expect.poll(() => bg(b)).not.toBe(noel)
  await expect.poll(() => bg(a)).toBe(await bg(b))
  // A participant has no control over it.
  await expect(b.getByTestId('poker-roles')).toHaveCount(0)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})
