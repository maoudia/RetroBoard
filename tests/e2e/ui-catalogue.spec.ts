import { expect, test } from '@playwright/test'
import { axe, settle } from './helpers'

/**
 * The component catalogue (change design-system-components, 2.1): every theme in light and in dark, audited with axe.
 * The catalogue is absent from the production site, so the audit runs on the catalogue build: pnpm e2e:catalogue.
 */
test('the component catalogue is not part of the production site', async ({ page }) => {
  test.skip(process.env.E2E_CATALOGUE === '1', 'the catalogue build ships it on purpose')
  await page.goto('/dev/components')
  await expect(page.getByTestId('ui-catalogue')).toHaveCount(0)
})

test.describe('catalogue', () => {
  test.skip(process.env.E2E_CATALOGUE !== '1', 'run with pnpm e2e:catalogue')
  for (const variant of ['light', 'dark'] as const) {
    test(`axe: every theme, ${variant}`, async ({ page }) => {
      test.setTimeout(180_000)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/dev/components')
      const ids = (await page.getByTestId('ui-catalogue').getAttribute('data-themes'))!.split(',')
      expect(ids.length).toBeGreaterThan(10)
      const problems: string[] = []
      for (const id of ids) {
        await page.goto(`/dev/components?theme=${id}&variant=${variant}`)
        await expect(page.locator('html')).toHaveAttribute('data-theme', id)
        await expect(page.locator('html')).toHaveAttribute('data-variant', variant)
        await settle(page)
        const result = await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        problems.push(...result.violations.map((v) => `${id}/${variant} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`))
      }
      expect(problems).toEqual([])
    })
  }
})
