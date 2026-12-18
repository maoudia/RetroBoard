import { expect, test } from '@playwright/test'
import { room, wcag } from './poker-room'
import AxeBuilder from '@axe-core/playwright'

/** The table's keys, the help that lists them and the presenter (change poker-in-retroboard, task 6.4). */
test('r reveals, n opens the next round, v votes again, ? lists them, a participant has none of the moderator keys', async ({
  browser,
}) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'])
  const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
  await a.locator('.pick').nth(3).click()
  await b.locator('.pick').nth(3).click()
  await expect(a.getByTestId('poker-reveal')).toBeVisible()
  // A participant presses r: nothing, the moderator is the one with Reveal.
  await b.keyboard.press('r')
  await expect(a.getByTestId('poker-reveal')).toBeVisible()
  await a.keyboard.press('r')
  await expect(a.getByTestId('poker-revote')).toBeVisible()
  await a.keyboard.press('v')
  await expect(a.getByTestId('poker-hand')).toBeVisible()
  await a.locator('.pick').nth(3).click()
  await b.locator('.pick').nth(3).click()
  await a.keyboard.press('r')
  await expect(a.getByTestId('poker-next')).toBeVisible()
  await b.keyboard.press('n')
  await expect(a.getByTestId('poker-next')).toBeVisible()
  await a.keyboard.press('n')
  await expect(a.getByTestId('poker-hand')).toBeVisible()
  await a.keyboard.press('?')
  await expect(a.getByTestId('kbd-poker')).toContainText(/Reveal|Retourner/)
  const axe = await new AxeBuilder({ page: a }).withTags(wcag).analyze()
  expect(axe.violations).toEqual([])
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})

test('Shift+p presents: the bar slides away, the join card shows, everybody hears it; Escape ends it', async ({
  browser,
}) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'])
  const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
  await a.keyboard.press('Shift+P')
  await expect(a.locator('html')).toHaveAttribute('data-presenter', '')
  await expect(a.getByTestId('poker-bar')).toBeHidden()
  await expect(a.getByTestId('presenter-join')).toBeVisible()
  await expect(b.getByTestId('poker-bar')).toBeVisible()
  await a.keyboard.press('Escape')
  await expect(a.getByTestId('poker-bar')).toBeVisible()
  await expect(a.getByTestId('presenter-join')).toHaveCount(0)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})

const hide = (page: import('@playwright/test').Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

test('a hidden tab shows the favicon dot when the cards are revealed, and a new round, and it clears on return', async ({
  browser,
}) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'])
  const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
  const dot = b.locator('link[rel="icon"][data-attention]')
  await a.locator('.pick').nth(3).click()
  await b.locator('.pick').nth(3).click()
  await expect(dot).toHaveCount(0)
  await hide(b, true)
  await a.keyboard.press('r')
  await expect(dot).toHaveAttribute('href', /^data:image\/png/)
  await hide(b, false)
  await expect(dot).toHaveCount(0)
  await hide(b, true)
  await a.keyboard.press('v')
  await expect(dot).toHaveAttribute('href', /^data:image\/png/)
  await hide(b, false)
  await expect(dot).toHaveCount(0)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})
