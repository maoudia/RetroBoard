import { expect, test } from '@playwright/test'

/** The pages where a person starts are brand pages (change visual-quality-100). */
const SKY = '.brand-sky'

test.describe('entry pages', () => {
  test.beforeEach(({ page }) =>
    page.addInitScript(() =>
      localStorage.setItem('retroboard:settings', JSON.stringify({ uiMode: 'advanced', defaultTheme: 'noel' })),
    ),
  )

  test('the creation page is in Studio until a mood is chosen', async ({ page }) => {
    for (const [url, mood] of [
      ['/new', 'theme-cyber'],
      ['/new?kind=poker', 'theme-sakura'],
    ] as const) {
      await page.goto(url)
      if (url === '/new') await page.getByTestId('step-format').click()
      await expect(page.getByTestId('theme-noel')).toHaveAttribute('aria-checked', 'true')
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'studio')
      await expect(page.locator(SKY)).toHaveCount(1)
      await page.getByTestId(mood).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', mood.slice(6))
      await expect(page.locator(SKY)).toHaveCount(0)
    }
  })

  test('headings of the creation pages never skip a level', async ({ page }) => {
    for (const url of ['/new', '/new?kind=poker']) {
      await page.goto(url)
      if (url === '/new') await page.getByTestId('step-format').click()
      await expect(page.getByTestId('theme-studio')).toBeVisible()
      const levels = await page
        .locator('main :is(h1,h2,h3,h4):visible, form :is(h1,h2,h3,h4):visible')
        .evaluateAll((h) => [...new Set(h)].map((e) => Number(e.tagName[1])))
      levels.forEach((l, i) => expect(l, `${url} ${levels.join()}`).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1))
    }
  })

  test('the library is in Studio, its skip link works and it scrolls to its end', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 360 })
    await page.goto('/boards')
    await expect(page.getByTestId('library-page')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'studio')
    await page.getByTestId('skip-link').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#main')).toBeFocused()
    const last = page.locator('.legal-links a').last()
    await expect(last).not.toBeInViewport()
    await page.mouse.move(200, 250)
    await page.mouse.wheel(0, 3000)
    await expect(last).toBeInViewport()
  })

  test('the bar of the steps blurs what scrolls under it', async ({ page }) => {
    await page.goto('/new')
    await expect(page.getByTestId('step-nav')).toHaveCSS('backdrop-filter', /blur/)
  })

  test('no entry page opens in the dark or in the theme of the season', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.addInitScript(() => {
      const seen = ((window as unknown as { seen: string[] }).seen = [] as string[])
      const look = () => {
        if (document.body)
          seen.push(
            `${document.documentElement.dataset.theme ?? 'studio'} ${getComputedStyle(document.body).backgroundColor}`,
          )
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
    })
    for (const url of ['/', '/new', '/new?kind=poker', '/boards', '/poker']) {
      await page.goto(url, { waitUntil: 'networkidle' })
      const seen = await page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)])
      expect(seen, url).toEqual(['studio rgb(233, 240, 249)'])
    }
  })
})
