import { expect, test } from '@playwright/test'
import { axe, createBoard, join } from './helpers'

/** Change profile-avatars-and-team-space, groups 1.2 to 1.4: persona avatars shared by id, and the Gravatar opt-in. */

/** A request to Gravatar, by its host: never a match anywhere in an address. */
const isGravatar = (host: string) => host === 'gravatar.com' || host.endsWith('.gravatar.com')

test('no avatar is ever a question mark, on any page that has one', async ({ page }) => {
  for (const path of ['/', '/new', '/poker', '/boards', '/privacy']) {
    await page.goto(path)
    const button = page.getByTestId('btn-profile')
    if ((await button.count()) === 0) continue
    await expect(button.first(), path).not.toContainText('?')
    await expect(button.first().locator('svg, .iconify'), path).toBeVisible()
  }
})

test('a chosen persona follows me to the other participant, and axe stays quiet', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  const bob = await join(browser, url, 'Bob')
  await bob.page.getByTestId('btn-participants').click()
  const alice = bob.page.getByTestId('peers').locator('li', { hasText: 'Alice' })
  await expect(alice.locator('[data-face="initial"]')).toBeVisible()

  await page.getByTestId('btn-profile').click()
  await page.getByTestId('persona-open').click()
  await expect(page.getByTestId('persona-picker').getByRole('radio')).toHaveCount(33)
  await page.getByTestId('persona-rocket').click()
  await expect(page.getByTestId('persona-rocket')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('profile-avatar')).toHaveAttribute('data-face', 'icon')
  expect((await axe(page).analyze()).violations).toEqual([])
  await expect(alice.locator('[data-face="icon"]')).toHaveCount(1)

  await page.getByTestId('persona-auto').click()
  await expect(alice.locator('[data-face="initial"]')).toBeVisible()
  await bob.ctx.close()
})

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

test('nothing is asked of Gravatar until it is turned on, and the picture stays mine', async ({
  page,
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium routes the requests of a dedicated worker through the test')
  const asked: string[] = []
  await page.context().route(
    (url) => isGravatar(url.hostname),
    (route) => {
      asked.push(route.request().url())
      return route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PIXEL })
    },
  )
  const violations: string[] = []
  page.on('console', (m) => {
    if (/Content.Security.Policy/i.test(m.text())) violations.push(m.text())
  })

  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await page.getByTestId('btn-profile').click()
  await expect(page.getByTestId('profile-avatar')).toHaveAttribute('data-face', 'initial')
  expect(asked).toEqual([])

  await page.getByTestId('gravatar-email').fill('not an email')
  await page.getByTestId('gravatar-on').click()
  await expect(page.getByTestId('gravatar').getByRole('alert')).toBeVisible()
  expect(asked).toEqual([])

  await page.getByTestId('gravatar-email').fill('  Alice@Example.com ')
  await page.getByTestId('gravatar-on').click()
  await expect(page.getByTestId('profile-avatar')).toHaveAttribute('data-face', 'image')
  // SHA-256 of "alice@example.com": the address itself never appears.
  expect(asked[0]).toContain('/avatar/ff8d9819fc0e12bf0d24892e45987e249a28dce836a85cad60e28eaaa8c6d976?')
  expect((await page.evaluate(() => JSON.stringify(localStorage))).toLowerCase()).not.toContain('example.com')
  expect(violations).toEqual([])

  const asks: string[] = []
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  const bob = await join(browser, url, 'Bob')
  bob.page.on('request', (r) => {
    if (isGravatar(new URL(r.url()).hostname)) asks.push(r.url())
  })
  await bob.page.getByTestId('btn-participants').click()
  await expect(
    bob.page.getByTestId('peers').locator('li', { hasText: 'Alice' }).locator('[data-face="initial"]'),
  ).toBeVisible()
  expect(asks).toEqual([])
  await bob.ctx.close()

  await page.getByTestId('btn-profile').click()
  await page.getByTestId('gravatar-off').click()
  await expect(page.getByTestId('profile-avatar')).toHaveAttribute('data-face', 'initial')
})
