import { expect, test } from '@playwright/test'
import { axe, createBoard, goStep, setMode } from './helpers'

/** Change column-defaults-and-collapse (group 3): the phase bar can be turned off at creation and later in the board options. */
test('the phase bar is on by default and the creation switch is on', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue' })
  await expect(page.getByTestId('stepper')).toBeVisible()
})

test('turned off at creation the bar is hidden, the ring stays, and the options bring it back', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', progressBar: false })
  await expect(page.getByTestId('agenda-ring')).toBeVisible()
  await expect(page.getByTestId('stepper')).toHaveCount(0)
  await page.getByTestId('btn-options').click()
  const sw = page.getByTestId('opt-progress-bar')
  await expect(sw).not.toBeChecked()
  await sw.check()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('stepper')).toBeVisible()
  await expect(page.getByTestId('agenda-ring')).toBeVisible()
})

test('simple and advanced creation show the switch on, with no accessibility violation', async ({ page }) => {
  await page.goto('/new')
  await setMode(page, 'simple')
  await expect(page.getByTestId('agenda-progress-bar')).toBeChecked()
  const simple = await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(simple.violations).toEqual([])
  await setMode(page, 'advanced')
  await goStep(page, 'format')
  await expect(page.getByTestId('agenda-progress-bar')).toBeChecked()
  const advanced = await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(advanced.violations).toEqual([])
})
