import { expect, type Page, test } from '@playwright/test'
import { SCREENS } from './screens'

/**
 * The primary action of every creation journey is in view, uncovered and clickable (change create-actions-visible): at a phone and a laptop size the
 * Create or Next button is inside the viewport before any scroll, and the element at its centre is the button itself.
 */
const SIZES = [SCREENS.phone, SCREENS.laptop]
const JOURNEYS = [
  { name: 'retro, simple', path: '/new', mode: 'simple', action: 'setup-submit' },
  { name: 'retro, advanced', path: '/new', mode: 'advanced', action: 'step-next' },
  { name: 'estimation, simple', path: '/new?kind=poker', mode: 'simple', action: 'poker-start-action' },
  { name: 'estimation, advanced', path: '/new?kind=poker', mode: 'advanced', action: 'poker-start-action' },
  { name: 'poker shortcut', path: '/poker', mode: 'simple', action: 'poker-start-action' },
] as const

const reachable = (page: Page, testid: string) =>
  page.getByTestId(testid).evaluate((e) => {
    const r = e.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return { inView: r.top >= 0 && r.bottom <= innerHeight, hit: !!hit && (e === hit || e.contains(hit)) }
  })

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size })
    for (const j of JOURNEYS) {
      test(`${j.name}: the primary action is in view and clickable`, async ({ page }) => {
        // The mode is a device setting; the poker pages have no switch of their own.
        await page.addInitScript(
          (uiMode) => localStorage.setItem('retroboard:settings', JSON.stringify({ uiMode })),
          j.mode,
        )
        await page.goto(j.path)
        const action = page.getByTestId(j.action)
        await expect(action).toBeVisible()
        expect(await reachable(page, j.action)).toEqual({ inView: true, hit: true })
        if (j.action === 'step-next') {
          await action.click()
          await expect(page.getByTestId('step-format')).toHaveAttribute('aria-current', 'step')
          expect(await reachable(page, j.action)).toEqual({ inView: true, hit: true })
        }
      })
    }
  })
}
