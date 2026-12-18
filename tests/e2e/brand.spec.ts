import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

// Change brand-identity, task 2.2: the product pictograms come from the local icon bundle.
test('the feature grid draws its pictograms with no request leaving the origin', async ({ page }) => {
  const origin = new URL(page.url() === 'about:blank' ? 'http://localhost:8787' : page.url()).origin
  const outside: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (
      /^(data|blob|about):/.test(url) ||
      new URL(url).origin === (process.env.E2E_ORIGIN ?? origin) ||
      url.startsWith('http://localhost') ||
      url.startsWith('http://127.0.0.1')
    )
      return route.continue()
    outside.push(url)
    return route.abort()
  })
  await page.goto('/')
  const grid = page.locator('#features')
  await grid.scrollIntoViewIfNeeded()
  const icons = grid.locator('.v-icon svg')
  await expect(icons).toHaveCount(await icons.count())
  expect(await icons.count()).toBeGreaterThanOrEqual(3)
  for (const svg of await icons.all()) {
    await expect(svg).toBeVisible()
    expect(await svg.locator('path, rect, circle').count()).toBeGreaterThan(0)
  }
  expect(outside).toEqual([])
})

// Change brand-identity, task 1.2: the note-loop mark is in the landing nav, the setup page and the board bar, in both variants; the axe audit of those pages is a11y.spec.ts.
for (const scheme of ['light', 'dark'] as const) {
  test(`the mark shows on /, /new and a board in ${scheme} (axe: a11y.spec.ts audits the same pages)`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    for (const path of ['/', '/new']) {
      await page.goto(path)
      await expect(page.getByTestId('brand-mark').first()).toBeVisible()
    }
    await createBoard(page)
    await expect(page.getByTestId('app-home').getByTestId('brand-mark')).toBeVisible()
  })
}
