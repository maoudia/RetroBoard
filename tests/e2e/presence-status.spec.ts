import { type Browser, expect, test } from '@playwright/test'
import { axe, closeShare, createBoard, enterName, goStep } from './helpers'

async function shareUrl(page: import('@playwright/test').Page) {
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return url
}

async function joinAs(browser: Browser, url: string, name: string, p2p: boolean) {
  const ctx = await browser.newContext()
  if (!p2p) await ctx.addInitScript(() => localStorage.setItem('retroboard:settings', JSON.stringify({ p2p: false })))
  const page = await ctx.newPage()
  await page.goto(url)
  await enterName(page, name)
  await expect(page.getByTestId('board')).toBeVisible()
  return { ctx, page }
}

test.skip(({ isMobile }) => isMobile, 'participants menu flows are covered on desktop')

test('connection dots: direct for a linked participant, relay for a relay-only one, in words and with my own line', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  const url = await shareUrl(page)
  const bob = await joinAs(browser, url, 'Bob', true)
  const carol = await joinAs(browser, url, 'Carol', false)

  await page.getByTestId('btn-participants').click()
  const rowOf = (name: string) => page.locator('[data-testid="peers"] li', { hasText: name })
  // Bob links directly with Alice, Carol (relay only) cannot.
  await expect(rowOf('Bob').getByTestId('conn-dot')).toHaveAttribute('data-state', 'direct', { timeout: 20_000 })
  await expect(rowOf('Carol').getByTestId('conn-dot')).toHaveAttribute('data-state', 'relay')
  await expect(rowOf('Carol')).toContainText('Via le relais')
  await expect(page.getByTestId('my-conn')).toHaveCount(0)

  // Carol sees her own state explained, Alice sees her own as direct.
  await carol.page.getByTestId('btn-participants').click()
  await expect(carol.page.getByTestId('my-conn')).toContainText('relais')
  await expect(
    carol.page.locator('[data-testid="peers"] li', { hasText: 'Carol' }).getByTestId('conn-dot'),
  ).toHaveAttribute('data-state', 'relay')

  const scan = await axe(page).include('[data-testid="peers"]').analyze()
  expect(scan.violations).toEqual([])
  await bob.ctx.close()
  await carol.ctx.close()
})

test('joins and departures go to the activity feed for everyone', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  const bob = await joinAs(browser, await shareUrl(page), 'Bob', true)
  await page.getByTestId('btn-activity').click()
  await expect(page.getByText('Bob a rejoint le board')).toBeVisible({ timeout: 15_000 })
  await bob.ctx.close()
  await expect(page.getByText('Bob a quitté le board')).toBeVisible({ timeout: 20_000 })
})

test('arrival popups: a toast when someone joins by default, none when the option is off, the feed lists both', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  const url = await shareUrl(page)
  const bob = await joinAs(browser, url, 'Bob', true)
  await expect(page.getByText('Bob a rejoint le board').first()).toBeVisible({ timeout: 15_000 })

  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-arrivals').uncheck()
  await page.keyboard.press('Escape')
  await expect(page.locator('.toasts').getByText('Bob a rejoint le board')).toHaveCount(0, { timeout: 8000 })
  const carol = await joinAs(browser, url, 'Carol', true)
  await page.getByTestId('btn-activity').click()
  await expect(page.getByRole('region', { name: 'Activité' }).getByText('Carol a rejoint le board')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.locator('.toasts').getByText('Carol a rejoint le board')).toHaveCount(0)
  await bob.ctx.close()
  await carol.ctx.close()
})

test('arrival popups chosen off at creation: no popup, the feed still says who joined', async ({ page, browser }) => {
  await page.goto('/new')
  await goStep(page, 'format')
  await page.getByTestId('theme-studio').click()
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-start-stop-continue').click()
  await goStep(page, 'access')
  await page.getByTestId('setup-arrivals').uncheck()
  // No passcode: the joiner opens the plain link.
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
  await closeShare(page)
  const url = await shareUrl(page)
  const bob = await joinAs(browser, url, 'Bob', true)
  await page.getByTestId('btn-activity').click()
  await expect(page.getByRole('region', { name: 'Activité' }).getByText('Bob a rejoint le board')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.locator('.toasts').getByText('Bob a rejoint le board')).toHaveCount(0)
  await bob.ctx.close()
})
