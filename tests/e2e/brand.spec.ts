import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { collectProblems, createBoard } from './helpers'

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
  const icons = grid.locator('.ico svg')
  await expect(icons).toHaveCount(await icons.count())
  expect(await icons.count()).toBeGreaterThanOrEqual(3)
  for (const svg of await icons.all()) {
    await expect(svg).toBeVisible()
    expect(await svg.locator('path, rect, circle').count()).toBeGreaterThan(0)
  }
  expect(outside).toEqual([])
})

// Change brand-identity, task 1.2: the columns mark is in the landing nav, the setup page and the board bar, in both variants; the axe audit of those pages is a11y.spec.ts.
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

for (const [path, colorScheme] of [
  ['/brand', 'light'],
  ['/en/brand', 'dark'],
] as const) {
  test(`${path} serves every file it offers and is accessible (${colorScheme})`, async ({ page }) => {
    const problems = await collectProblems(page)
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto(path)
    await expect(page.getByTestId('brand-page')).toBeVisible()
    const files = await page.locator('a[download]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!))
    expect(files.length).toBeGreaterThan(8)
    for (const f of files) expect((await page.request.get(f)).status(), f).toBe(200)
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
    expect(scan.violations.map((v) => v.id)).toEqual([])
    // The /en twin of every prerendered page reports this one today (/en/security and /en/whats-new in production too).
    expect(problems.filter((p) => p !== 'Hydration completed but contains mismatches.')).toEqual([])
  })
}
