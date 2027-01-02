import { expect, test, type Page } from '@playwright/test'

/** The moderator key leaves the address bar (change moderator-key-out-of-the-address). */
const enter = async (page: Page, name: string) => {
  await page.getByTestId('name-input').fill(name)
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
}

test("a copied address gives a seat of one's own, never the moderator's; a reload and the library still moderate", async ({
  page,
  browser,
}) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await enter(page, 'Ann')
  const address = page.url()
  // The history of the router holds no key either.
  const secret = await page.evaluate(() => JSON.stringify(history.state))
  expect(address).toMatch(/#q=[A-Za-z0-9_-]{65}(&|$)/)
  expect(secret).not.toMatch(/#q=[A-Za-z0-9_-]{66}/)

  // Ann copies the address of her browser instead of the invitation.
  const ctx = await browser.newContext()
  const bob = await ctx.newPage()
  await bob.goto(address)
  await enter(bob, 'Bob')
  await expect(page.getByTestId('poker-seat')).toHaveCount(2)
  await expect(page.getByTestId('poker-seat').filter({ hasText: 'Ann' })).toHaveCount(1)
  for (const p of [page, bob]) await p.getByTestId('poker-card-4').check({ force: true })
  await expect(page.getByTestId('poker-reveal')).toBeVisible()
  await expect(bob.getByTestId('poker-reveal')).toHaveCount(0)

  // A reload keeps the role, and so does the library of this browser once the tab went elsewhere.
  await page.reload()
  await expect(page.getByTestId('poker-reveal')).toBeVisible()
  // Her own address in another tab of the same browser is a participant there, and never costs the library its moderator link.
  const second = await page.context().newPage()
  await second.goto(address)
  await expect(second.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await expect(page.getByTestId('poker-seat')).toHaveCount(3)
  await second.close()
  await page.goto('/boards')
  await page.locator('[data-testid^="library-row-"]').getByRole('link').first().click()
  await expect(page).toHaveURL(address)
  await expect(page.getByTestId('poker-reveal')).toBeVisible()
  await expect(page.getByTestId('poker-seat').first()).toBeVisible()

  // Nothing readable is left in the tab: the link is sealed.
  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))
  expect(stored).not.toMatch(/q=[A-Za-z0-9_-]{66}/)
  await ctx.close()
})
