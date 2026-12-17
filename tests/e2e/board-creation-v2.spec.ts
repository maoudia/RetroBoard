import { expect, test } from '@playwright/test'
import { closeShare, enterName, goStep, join, setMode } from './helpers'

// Change board-creation-v2: the advanced creation flow is a stepper, quick start is one click, and the participant cap holds.
test.use({ storageState: { cookies: [], origins: [] } })

test('the stepper walks Team and title, Format and agenda, Voting, Actions, Access and Review, then creates the board', async ({
  page,
}) => {
  await page.goto('/new')
  await setMode(page, 'advanced')
  const order = ['team', 'format', 'voting', 'actions', 'access', 'review'] as const
  await expect(page.getByTestId('step-team')).toHaveAttribute('aria-current', 'step')
  await expect(page.getByTestId('team-card')).toBeVisible()
  await expect(page.getByTestId('setup-voting')).toBeHidden()
  await expect(page.getByTestId('setup-submit')).toBeHidden()
  await page.getByTestId('setup-title').fill('Stepper retro')
  for (const id of order.slice(1)) {
    await page.getByTestId('step-next').click()
    await expect(page.getByTestId(`step-${id}`)).toHaveAttribute('aria-current', 'step')
  }
  await expect(page.getByTestId('step-next')).toHaveCount(0)
  await expect(page.getByTestId('review-title')).toHaveText('Stepper retro')
  await page.getByTestId('step-back').click()
  await expect(page.getByTestId('step-access')).toHaveAttribute('aria-current', 'step')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
})

test('quick start creates the board with the team defaults and the next sprint title', async ({ page }) => {
  await page.goto('/new')
  await expect(page.getByTestId('quick-start')).toHaveCount(0)
  await page.getByTestId('setup-title').fill('Sprint 42')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
  await page.goto('/new')
  await expect(page.getByTestId('setup-title')).toHaveValue('Sprint 43')
  await page.getByTestId('quick-start').click()
  await expect(page.getByTestId('board')).toBeVisible()
  await expect(page.getByTestId('board-title')).toContainText('Sprint 43')
})

test('a board limited to two participants turns the third away with "This retro is full"', async ({
  page,
  browser,
}) => {
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'access')
  await page.getByTestId('setup-max-participants').fill('2')
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await expect(page.getByTestId('review-cap')).toHaveText('2')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
  const link = await page.getByTestId('share-url').inputValue()
  await closeShare(page)
  const bob = await join(browser, link, 'Bob')
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const carol = await ctx.newPage()
  await carol.goto(link)
  // The fresh browser context opens in French: "Cette rétro est complète" / "This retro is full" (2 participants max).
  await expect(carol.getByTestId('room-full')).toContainText(/(complète|is full) \(2 participants max\)/)
  await expect(page.getByTestId('board')).toBeVisible()
  await expect(bob.page.getByTestId('board')).toBeVisible()
  await ctx.close()
  await bob.ctx.close()
})

test('the maximum cannot exceed the plan', async ({ page }) => {
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'access')
  await page.getByTestId('setup-max-participants').fill('99')
  await goStep(page, 'review')
  await expect(page.getByTestId('review-cap')).toHaveText('15')
})
