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
        problems.push(
          ...result.violations.map(
            (v) =>
              `${id}/${variant} ${v.id}: ${v.nodes
                .slice(0, 3)
                .map((n) => n.target.join(' '))
                .join(' | ')}`,
          ),
        )
      }
      expect(problems).toEqual([])
    })
  }

  test('keyboard: the select shows its value and chevron, opens, moves, picks and closes', async ({ page }) => {
    await page.goto('/dev/components')
    const select = page.getByRole('button', { name: /^Language: Francais$/ })
    await expect(select).toBeVisible()
    await expect(select.locator('svg')).toBeVisible()
    await select.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitemradio', { name: 'English' })).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^Language: English$/ })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menuitemradio')).toHaveCount(0)
  })

  test('keyboard: the menu runs a command and skips a disabled one; the popover closes on Escape and returns focus', async ({
    page,
  }) => {
    await page.goto('/dev/components')
    const actions = page.getByRole('button', { name: 'Actions' })
    await actions.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('picked')).toHaveText('delete')
    const about = page.getByRole('button', { name: 'About' })
    await about.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('A short explanation')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByText('A short explanation')).toHaveCount(0)
    await expect(about).toBeFocused()
  })

  for (const variant of ['light', 'dark'] as const) {
    test(`axe with the select, the menu and the popover open, ${variant}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const errors: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text())
      })
      for (const open of ['Language: Francais', 'Actions', 'About']) {
        await page.goto(`/dev/components?theme=cyber&variant=${variant}`)
        await expect(page.locator('html')).toHaveAttribute('data-variant', variant)
        await page.getByRole('button', { name: open }).click()
        await page.waitForTimeout(300)
        await settle(page)
        const result = await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        expect(
          result.violations.map(
            (v) =>
              `${open} ${v.id}: ${v.nodes
                .slice(0, 3)
                .map((n) => n.target.join(' '))
                .join(' | ')}`,
          ),
        ).toEqual([])
      }
      expect(errors, 'no CSP violation or console error while the overlays open').toEqual([])
    })
  }
})
