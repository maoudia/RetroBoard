import { expect, test } from '@playwright/test'
import { createBoard, join, overflowing } from './helpers'

type P = import('@playwright/test').Page
const hide = (page: P, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
async function raiseOne(page: P) {
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  await hide(page, true)
  await page.getByTestId('voting-open').click()
}

test.describe('the attention surfaces fit 360 px in the pseudo-locale', () => {
  test.use({ locale: 'fr-FR' })
  test('the centre, the per-board section, the indicator and the digest', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await createBoard(page, {
      template: 'start-stop-continue',
      name: 'Alice',
      title: 'Rétrospective du sprint',
      oneFacilitator: true,
    })
    // The board lives in this browser: reload the same page with the lengthened interface (never stored).
    const url = new URL(page.url())
    url.search = '?lang=pseudo'
    await page.goto(url.href)
    await expect(page.getByTestId('board')).toBeVisible()

    await page.getByTestId('btn-profile').click()
    await expect(page.getByTestId('notification-centre')).toBeVisible()
    await page.getByTestId('notification-centre').locator('summary').click()
    await page.getByTestId('attn-privacy-full').click()
    await page.getByTestId('attn-dnd-forever').click()
    expect(await overflowing(page)).toEqual([])
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('btn-dnd')).toBeVisible()
    await page.getByTestId('attn-dnd-forever').count()

    // Do not disturb keeps the item for the digest: it is listed on return and fits too.
    await raiseOne(page)
    await hide(page, false)
    await expect(page.getByTestId('attention-digest')).toBeVisible()
    expect(await overflowing(page)).toEqual([])
  })
})

test('reduced motion: the title never blinks and the digest has no animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => localStorage.setItem('retroboard:settings', JSON.stringify({ attentionBlink: true })))
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await raiseOne(page)
  await expect(page).toHaveTitle(`(1) ${plain}`)
  const seen = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const titles = new Set<string>()
        const id = setInterval(() => titles.add(document.title), 100)
        setTimeout(() => {
          clearInterval(id)
          resolve([...titles])
        }, 3300)
      }),
  )
  expect(seen).toEqual([`(1) ${plain}`])
  await hide(page, false)
  const digest = page.getByTestId('attention-digest')
  await expect(digest).toBeVisible()
  expect(await digest.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  // The global reduced-motion rule shortens every transition to a microsecond.
  expect(
    await digest.evaluate((el) => Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat))),
  ).toBeLessThanOrEqual(0.001)
})

test('raising attention sends nothing: no relay frame from the hidden tab and no request to another origin', async ({
  page,
  browser,
}) => {
  const frames: string[] = []
  const foreign: string[] = []
  page.on('websocket', (ws) => ws.on('framesent', (f) => frames.push(String(f.payload))))
  page.on('request', (r) => {
    if (!r.url().startsWith(`http://127.0.0.1:${process.env.E2E_PORT ?? 8787}/`) && !/^(data|blob):/.test(r.url()))
      foreign.push(r.url())
  })
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  const plain = await page.title()
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  const bob = await join(browser, page.url(), 'Bob')
  await page.waitForTimeout(1500)

  await hide(page, true)
  const before = frames.length
  await bob.page.getByTestId('voting-open').click()
  // Alice's tab raises the attention on its own, from what it received.
  await expect(page).toHaveTitle(`(1) ${plain}`)
  await hide(page, false)
  await expect(page.getByTestId('attention-digest')).toBeVisible()
  await page.getByTestId('digest-read').click()
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('attn-dnd-60').click()
  await page.getByTestId('attn-privacy-names').click()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(1500)
  expect(frames.slice(before)).toEqual([])
  expect(foreign).toEqual([])
  await bob.ctx.close()
})
