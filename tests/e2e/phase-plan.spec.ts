import { expect, type Page, test } from '@playwright/test'
import { axe, closeCompose, composeField, createBoard, join, setMode } from './helpers'

// Change phase-controls (group 3.1): the advanced "Phases" section of the board options.
const shareLink = async (page: Page) => {
  if (!(await page.getByTestId('share-url').isVisible())) await page.getByTestId('btn-share').click()
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return link
}
const panel = async (page: Page, testid: string) => {
  await page.getByTestId('agenda-ring').click()
  await expect(page.getByTestId('agenda-panel')).toBeVisible()
  await page.getByTestId(testid).click()
  await page.keyboard.press('Escape')
}
const row = (page: Page, kind: string) => page.getByTestId('opt-phases').locator(`[data-kind="${kind}"]`)

test('advanced mode: publish during Vote, freeze, reset to recommended; simple mode shows no switch', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const bob = await join(browser, await shareLink(page), 'Bob')
  const colId = (await bob.page.locator('section[data-testid^="column-"]').first().getAttribute('data-testid'))!.replace('column-', '')
  const area = bob.page.getByTestId(`draft-${colId}`)

  // Simple mode: no per-phase switch.
  await page.getByTestId('btn-options').click()
  await setMode(page.getByRole('dialog'), 'simple')
  await expect(page.getByTestId('opt-group-retro')).toBeVisible()
  await expect(page.getByTestId('opt-phases')).toHaveCount(0)
  await page.keyboard.press('Escape')

  // Run to Vote (start, then four steps): writing is closed for Bob.
  await panel(page, 'agenda-start')
  for (let i = 0; i < 4; i++) await panel(page, 'agenda-next')
  await expect(area).toBeDisabled()

  await page.getByTestId('btn-options').click()
  const dialog = page.getByRole('dialog')
  await setMode(dialog, 'advanced')
  await expect(dialog.getByTestId('opt-phases')).toBeVisible()
  await expect(dialog.getByTestId('phases-summary')).toContainText(/Vote/)
  await expect(dialog.getByTestId('phases-reset-all')).toHaveCount(0)

  // Publish on in Vote (the composer follows it): Bob can write, the phase says it is custom.
  const phase = row(page, 'vote')
  await phase.locator('input[data-testid$="-publish"]').check()
  await expect(phase.getByTestId('phase-custom')).toBeVisible()
  await expect(area).toBeEnabled()
  expect((await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([])

  // Freeze on in Vote: nothing for Bob again.
  await phase.locator('input[data-testid$="-freeze"]').check()
  await expect(area).toBeDisabled()

  // Reset the phase: the preset applies and the custom marker goes.
  await phase.locator('[data-testid^="phase-reset-"]').click()
  await expect(phase.getByTestId('phase-custom')).toHaveCount(0)
  await expect(area).toBeDisabled()

  // A custom plan stays in force in simple mode, with a line to reset it.
  await phase.locator('input[data-testid$="-publish"]').check()
  await setMode(dialog, 'simple')
  await expect(page.getByRole('dialog').getByTestId('opt-custom-plan')).toBeVisible()
  await page.getByRole('dialog').getByTestId('opt-custom-plan-reset').click()
  await expect(page.getByRole('dialog').getByTestId('opt-custom-plan')).toHaveCount(0)
  await expect(area).toBeDisabled()
  const mine = await composeField(page, 0)
  await expect(mine).toBeEnabled()
  await closeCompose(page)
  await bob.ctx.close()
})
