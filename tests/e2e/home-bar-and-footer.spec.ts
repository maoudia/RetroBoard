import { expect, test } from '@playwright/test'

/** The bar and the footer of the home page (change living-visuals). */
test('the bar marks the part on screen, its links answer to the hand, and one press turns the page dark for good', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.goto('/')
  const link = page.locator('.links a[href="#themes"]')
  const ground = () => link.evaluate((el) => getComputedStyle(el).backgroundColor)
  const rest = await ground()
  await link.hover()
  await expect.poll(ground).not.toBe(rest)
  await page.mouse.down()
  await expect(link).toHaveCSS('scale', '0.94')
  await page.mouse.up()
  await expect(link).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.links a[aria-current]')).toHaveCount(1)

  const html = page.locator('html')
  const before = await html.getAttribute('data-variant')
  await page.getByTestId('btn-variant').click()
  const after = before === 'dark' ? 'light' : 'dark'
  await expect(html).toHaveAttribute('data-variant', after)
  await page.reload()
  await expect(html).toHaveAttribute('data-variant', after)
})

test('the footer has its round icons, each with a name and 44 px, and fits a phone of 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  const icons = page.getByTestId('foot-icons').getByRole('link')
  await expect(icons).toHaveCount(7)
  for (const icon of await icons.all()) {
    await expect(icon).toHaveAccessibleName(/\S/)
    await expect(icon.locator('svg')).toHaveCount(1)
    const box = (await icon.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
