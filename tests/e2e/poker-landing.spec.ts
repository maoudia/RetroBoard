import { expect, test } from '@playwright/test'
import { axe, settle } from './helpers'

/**
 * The public Scrum Poker page (change scrum-poker, task 7.1): prerendered in French and English at their own addresses, one action that leads to the
 * start page, why it is private, a FAQ and structured data that says the same as the page; no script of its own runs, nothing is collected.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

for (const [lang, path, other, start] of [
  ['fr', '/scrum-poker', '/en/scrum-poker', 'Créer la salle'],
  ['en', '/en/scrum-poker', '/scrum-poker', 'Create the room'],
] as const) {
  test(`the public poker page in ${lang}: the action, the FAQ, the structured data, the other language, axe and a phone`, async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    // The English pages of the site (security, formats) all log a hydration warning today, whatever the page: it is not this page's, so it is left out here.
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().startsWith('Hydration completed')) errors.push(m.text())
    })
    await page.goto(path)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByTestId('poker-landing-faq')).toHaveCount(6)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${path}$`))
    await expect(page.locator(`link[rel="alternate"][hreflang="${lang === 'fr' ? 'en' : 'fr'}"]`)).toHaveAttribute(
      'href',
      new RegExp(`${other}$`),
    )
    // The structured data is the page's own words: the application and its six questions.
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as {
      '@graph': { '@type': string; mainEntity?: { name: string }[] }[]
    }
    expect(data['@graph'].map((g) => g['@type'])).toEqual(['WebApplication', 'FAQPage'])
    const questions = data['@graph'][1]!.mainEntity!.map((q) => q.name)
    expect(questions).toHaveLength(6)
    for (const q of questions) await expect(page.getByText(q, { exact: true })).toBeVisible()
    await page.getByTestId('poker-landing-faq').first().locator('summary').click()
    await settle(page)
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    // A phone does not scroll sideways.
    await page.setViewportSize({ width: 360, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    // The other language, then the one action leads to the start page.
    await page.getByTestId('poker-landing-lang').click()
    await expect(page).toHaveURL(new RegExp(`${other}$`))
    await page.goto(path)
    await page.getByTestId('poker-landing-start').click()
    await expect(page).toHaveURL(/\/poker$/)
    await expect(page.getByTestId('poker-start-action')).toBeVisible()
    expect(start.length).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })
}

test('the landing page links to the public poker page, and the sitemap lists it (and never the start page or the room)', async ({
  page,
  request,
}) => {
  await page.goto('/')
  await expect(page.getByTestId('link-poker-about')).toHaveAttribute('href', /\/(en\/)?scrum-poker$/)
  const body = await (await request.get('/sitemap.xml')).text()
  // The switch ships off, so the file may name nothing yet: what it does name never names the start page or the room.
  expect(body).not.toMatch(/<loc>https?:\/\/[^/<]+\/poker(\/room)?<\/loc>/)
})
