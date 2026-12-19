import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, join } from './helpers'

/**
 * The queue of the estimation phase (change board-estimation-phase, tasks 2.1 and 2.2): twelve tickets reordered by mouse, by touch, by keys and by
 * buttons, with nothing that needs a drag; then the exits of a revealed round.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const keyOf = (n: number) => `PROJ-${n}`

async function start(page: Page, count: number, before?: () => Promise<unknown>) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page
    .getByTestId('tickets-paste')
    .fill(Array.from({ length: count }, (_, i) => `${keyOf(i + 1)} Ticket ${i + 1}`).join('\n'))
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
  await before?.()
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-estimate').click()
  await page.getByTestId('estimate-go').click()
  // On a phone and a tablet the queue is in a sheet under the ticket.
  const sheet = page.getByTestId('estimate-queue-open')
  if (await sheet.isVisible()) await sheet.click()
  await expect(page.getByTestId('estimate-queue')).toBeVisible()
}

/** The keys of the queued rows, in order. */
const order = async (page: Page) =>
  (await page.getByTestId('estimate-queue-row').locator('b').allTextContents()).map((k) => k.trim())
const natural = (n: number, ...moved: number[]) =>
  [...moved, ...Array.from({ length: n }, (_, i) => i + 1).filter((i) => !moved.includes(i))].map(keyOf)
const row = (page: Page, n: number) => page.locator(`[data-testid="estimate-queue-row"]:has(b:text-is("${keyOf(n)}"))`)

test('twelve tickets: reorder by buttons, keys, mouse drag and a long press, and say so', async ({ page }) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true })
  await start(page, 12)
  await expect.poll(() => order(page)).toEqual(natural(12))

  // Buttons: the way that needs no drag at all.
  await row(page, 3).getByTestId('estimate-queue-earlier').click()
  await expect.poll(async () => (await order(page)).slice(0, 3)).toEqual([keyOf(1), keyOf(3), keyOf(2)])
  await expect(page.getByTestId('estimate-queue-said')).toContainText('PROJ-3')
  await row(page, 3).getByTestId('estimate-queue-later').click()
  await expect.poll(() => order(page)).toEqual(natural(12))

  // Keys: Alt+Arrow, Alt+End, Alt+Home on a focused row.
  await row(page, 2).focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(async () => (await order(page)).slice(0, 3)).toEqual([keyOf(1), keyOf(3), keyOf(2)])
  await page.keyboard.press('Alt+End')
  await expect.poll(async () => (await order(page)).at(-1)).toBe(keyOf(2))
  await page.keyboard.press('Alt+Home')
  await expect.poll(async () => (await order(page))[0]).toBe(keyOf(2))
  await expect(row(page, 2)).toBeFocused()

  // The mouse: drag a ticket onto the first.
  await row(page, 4).dragTo(row(page, 2))
  await expect.poll(async () => (await order(page)).slice(0, 2)).toEqual([keyOf(4), keyOf(2)])

  // Skip sends the ticket to the end; Estimate now puts one on the table.
  await row(page, 4).getByTestId('estimate-queue-skip').click()
  await expect.poll(async () => (await order(page)).at(-1)).toBe(keyOf(4))
  await row(page, 5).getByTestId('estimate-queue-pick').click()
  await expect(page.getByTestId('estimate-ticket')).toContainText('PROJ-5')

  expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
})

test('a long press lifts a ticket and a finger moves it', async ({ browser }) => {
  const ctx = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  try {
    await createBoard(page, { template: 'backlog-refinement', autoAgenda: true })
    await start(page, 12)
    const cdp = await ctx.newCDPSession(page)
    // The queue at the top of the screen, clear of the hand that sits at the foot of it.
    await page.getByTestId('estimate-queue').evaluate((e) => e.scrollIntoView({ block: 'start' }))
    const from = (await row(page, 3).boundingBox())!
    const to = (await row(page, 1).boundingBox())!
    const touch = (type: string, y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + 40, y }] })
    await touch('touchStart', from.y + from.height / 2)
    await page.waitForTimeout(450)
    for (let i = 1; i <= 8; i++) await touch('touchMove', from.y + ((to.y - from.y) * i) / 8 + from.height / 2)
    await touch('touchEnd', 0)
    await expect.poll(async () => (await order(page))[0]).toBe(keyOf(3))
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
  } finally {
    await ctx.close()
  }
})

test('after a reveal: park the ticket, put it back; a participant only reads the queue', async ({ page, browser }) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  let bob!: Awaited<ReturnType<typeof join>>
  await start(page, 4, async () => {
    bob = await join(browser, link, 'Bob')
  })
  try {
    await expect(bob.page.getByTestId('estimate-queue')).toBeVisible()
    await expect(bob.page.getByTestId('estimate-queue-earlier')).toHaveCount(0)
    await expect.poll(() => order(bob.page)).toEqual(natural(4))

    await bob.page.getByTestId('poker-card-4').check({ force: true })
    await page.getByTestId('poker-reveal').click()
    await expect(page.getByTestId('poker-results')).toBeVisible()
    await page.getByTestId('estimate-exit-menu').click()
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    await page.getByTestId('estimate-exit-park').click()
    await expect(page.getByTestId('estimate-queue').locator('[data-state="parked"]')).toBeVisible()
    await expect(page.getByTestId('estimate-ticket')).toContainText('PROJ-2')
    await expect(bob.page.getByTestId('estimate-queue').locator('[data-state="parked"]')).toBeVisible()
    await page.getByTestId('estimate-queue-back').click()
    await expect.poll(() => order(page)).toEqual([keyOf(2), keyOf(3), keyOf(4), keyOf(1)])
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
  } finally {
    await bob.ctx.close()
  }
})
