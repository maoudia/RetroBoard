import { expect, type Page, test } from '@playwright/test'
import { createBoard } from './helpers'

// Change brand-identity, task 3.2: Open Graph and Twitter metadata on the public pages, the product name only on a board.
const meta = (page: Page, key: string) =>
  page.evaluate(
    (k) => document.head.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content') ?? null,
    key,
  )

for (const [lang, locale, ogLocale] of [
  ['fr', 'fr-FR', 'fr_FR'],
  ['en', 'en-US', 'en_US'],
] as const) {
  test.describe(`share preview (${lang})`, () => {
    test.use({ locale })

    for (const path of ['/', '/new', '/privacy']) {
      test(`${path} has the tags and the share image`, async ({ page }) => {
        await page.goto(path)
        await expect.poll(() => meta(page, 'og:locale')).toBe(ogLocale)
        expect(await meta(page, 'og:title')).toBe(await page.title())
        expect((await meta(page, 'og:description'))?.length).toBeGreaterThan(20)
        expect(await meta(page, 'og:image')).toBe(`https://retroboard.maoudia.com/og/${lang}.png`)
        expect(await meta(page, 'twitter:card')).toBe('summary_large_image')
        expect(await meta(page, 'og:site_name')).toBe('RetroBoard')
      })
    }

    test('a board page shares the product name and no image', async ({ page }) => {
      await createBoard(page, { title: 'Secret title' })
      expect(await meta(page, 'og:title')).toBe('RetroBoard')
      expect(await meta(page, 'og:image')).toBeNull()
      expect(await meta(page, 'twitter:image')).toBeNull()
      expect(await meta(page, 'twitter:card')).toBe('summary')
    })
  })
}
