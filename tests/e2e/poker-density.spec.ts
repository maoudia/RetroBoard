import { expect, test } from '@playwright/test'

/** The table honours density and zoom as the notes of a board do (change poker-in-retroboard, task 6.4); the hand never goes under 44 px. */
test('the seats follow the density and the zoom, and a card stays a target', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  const seat = page.getByTestId('poker-seat').first()
  const card = page.locator('[data-testid="poker-hand"] .pick').first()
  const width = async () => (await seat.boundingBox())!.width
  const normal = await width()
  const set = (density: string, zoom: string) =>
    page.evaluate(
      ([d, z]) => {
        document.documentElement.dataset.density = d
        document.documentElement.dataset.zoom = z
      },
      [density, zoom],
    )
  await set('dense', '100')
  await expect.poll(width).toBeLessThan(normal * 0.9)
  await set('comfortable', '130')
  await expect.poll(width).toBeGreaterThan(normal * 1.15)
  await set('dense', '80')
  expect((await card.boundingBox())!.width).toBeGreaterThanOrEqual(44)
})
