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

/** Live apply (change poker-theme-live-apply): the moderator's pick and a seat's own variant reach the page at once, in both modes. */
for (const uiMode of ['simple', 'advanced']) {
  test(`a theme change applies without reload, ${uiMode} mode (change poker-theme-live-apply)`, async ({ browser }) => {
    const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'], undefined, { uiMode })
    const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
    const html = (p: typeof a) => p.locator('html')
    await a.getByTestId('poker-roles').click()
    await a.getByTestId('theme-noel').click()
    for (const p of [a, b]) await expect(html(p)).toHaveAttribute('data-theme', 'noel')
    await a.getByTestId('theme-sakura').click()
    for (const p of [a, b]) await expect(html(p)).toHaveAttribute('data-theme', 'sakura')
    // A seat's variant is its own: the other seat does not move.
    const before = await html(a).getAttribute('data-variant')
    await b.getByTestId('btn-variant').click()
    await expect(html(b)).not.toHaveAttribute('data-variant', before ?? '')
    await expect(html(a)).toHaveAttribute('data-variant', before ?? '')
    expect(errors).toEqual([])
    await Promise.all(contexts.map((c) => c.close()))
  })
}
