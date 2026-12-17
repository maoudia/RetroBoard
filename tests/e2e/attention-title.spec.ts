import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

type P = import('@playwright/test').Page
const hide = (page: P, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
const stubBadge = (page: P) =>
  page.addInitScript(() => {
    const calls: (number | null)[] = []
    ;(window as unknown as { __badge: (number | null)[] }).__badge = calls
    Object.defineProperty(navigator, 'setAppBadge', {
      configurable: true,
      value: async (n: number) => {
        calls.push(n)
      },
    })
    Object.defineProperty(navigator, 'clearAppBadge', {
      configurable: true,
      value: async () => {
        calls.push(null)
      },
    })
  })
const badge = (page: P) => page.evaluate(() => (window as unknown as { __badge: (number | null)[] }).__badge)

async function raiseOne(page: P) {
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  await hide(page, true)
  await page.getByTestId('voting-open').click()
}

test('the title carries the count and the app badge follows while hidden, both restored on return', async ({
  page,
}) => {
  await stubBadge(page)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  expect(plain).not.toMatch(/^\(\d+\)/)
  await raiseOne(page)
  await expect(page).toHaveTitle(`(1) ${plain}`)
  await expect.poll(() => badge(page)).toEqual([1])

  await hide(page, false)
  await expect(page).toHaveTitle(plain)
  await expect.poll(() => badge(page)).toEqual([1, null])
})

test('without the badge API the title still works', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await raiseOne(page)
  await expect(page).toHaveTitle(`(1) ${plain}`)
})

const blinkOn = (page: P) =>
  page.addInitScript(() => localStorage.setItem('retroboard:settings', JSON.stringify({ attentionBlink: true })))
/** Every distinct title seen over a window: the blink beats every 1.5 s, so 4 s shows both states. */
const titlesOver = (page: P, ms: number) =>
  page.evaluate(
    (span) =>
      new Promise<string[]>((resolve) => {
        const seen = new Set<string>()
        const id = setInterval(() => seen.add(document.title), 100)
        setTimeout(() => {
          clearInterval(id)
          resolve([...seen])
        }, span)
      }),
    ms,
  )

test('the blink is off by default: the title stays still while hidden with items', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await raiseOne(page)
  await expect(page).toHaveTitle(`(1) ${plain}`)
  expect(await titlesOver(page, 3300)).toEqual([`(1) ${plain}`])
})

test('the blink alternates the title when turned on and stops on return', async ({ page }) => {
  await blinkOn(page)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await raiseOne(page)
  await expect(page).toHaveTitle(`(1) ${plain}`)
  expect((await titlesOver(page, 4000)).sort()).toEqual([plain, `(1) ${plain}`].sort())
  await hide(page, false)
  await expect(page).toHaveTitle(plain)
  expect(await titlesOver(page, 2000)).toEqual([plain])
})

test('reduced motion keeps the title still even with the blink on', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await blinkOn(page)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await raiseOne(page)
  await expect(page).toHaveTitle(`(1) ${plain}`)
  expect(await titlesOver(page, 3300)).toEqual([`(1) ${plain}`])
  await ctx.close()
})
