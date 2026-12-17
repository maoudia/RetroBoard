import { expect, test } from '@playwright/test'
import { axe, createBoard, join } from './helpers'

/** Change profile-avatars-and-team-space, groups 3.2 and 3.3: the identity block and "how others see me". */

test('the profile button never shows a question mark; the dialog shows the same face as the name block', async ({
  page,
}) => {
  await page.goto('/')
  const button = page.getByTestId('btn-profile')
  await expect(button).not.toContainText('?')
  await expect(button.locator('svg, .iconify').first()).toBeVisible()
  await button.click()
  await expect(page.getByTestId('profile-avatar')).toHaveAttribute('data-face', 'icon')
  await page.getByTestId('profile-name').fill('moncef')
  await page.getByTestId('profile-name').blur()
  await expect(page.getByTestId('profile-avatar')).toHaveAttribute('data-face', 'initial')
  await expect(page.getByTestId('profile-avatar')).toHaveText('M')
  // The colour picker stays the avatar background.
  const before = await page.getByTestId('profile-avatar').evaluate((e) => getComputedStyle(e).backgroundColor)
  await page.getByRole('radio', { name: /175/ }).click()
  await expect
    .poll(() => page.getByTestId('profile-avatar').evaluate((e) => getComputedStyle(e).backgroundColor))
    .not.toBe(before)
})

test('the live preview follows the mode and the name, and the dialog stays accessible', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('profile-name').fill('Alice')
  await page.getByTestId('profile-name').blur()
  const preview = page.getByTestId('look-preview')
  await expect(preview).toContainText('Alice')
  await expect(page.getByTestId('look-preview-avatar')).toHaveText('A')

  await page.getByTestId('look-name').click()
  await expect(page.getByTestId('look-preview-avatar')).toHaveCount(0)
  await expect(page.getByTestId('look-preview-name')).toHaveText('Alice')

  await page.getByTestId('look-icon').click()
  await expect(page.getByTestId('look-preview-avatar')).toHaveAttribute('data-face', 'icon')
  await expect(page.getByTestId('look-preview-name')).toHaveCount(0)

  await page.getByTestId('look-anonymous').click()
  await expect(page.getByTestId('look-preview-name')).toHaveText(/^(Anonyme|Anonymous)$/)
  await expect(page.getByTestId('look-preview-avatar')).toHaveClass(/neutral/)
  expect((await axe(page).analyze()).violations).toEqual([])

  // The old switch and the picker never contradict each other.
  await page.getByTestId('look-icon-name').click()
  await expect(page.getByTestId('profile-show')).toBeChecked()
  await page.getByTestId('look-icon').click()
  await expect(page.getByTestId('profile-show')).not.toBeChecked()
  await page.reload()
  await page.getByTestId('btn-profile').click()
  await expect(page.getByTestId('look-icon')).toHaveAttribute('aria-checked', 'true')
})

test('two participants: each mode shows the others what it promises', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  const bob = await join(browser, url, 'Bob')

  const row = (name: RegExp | string) => bob.page.getByTestId('peers').locator('li', { hasText: name })
  await bob.page.getByTestId('btn-participants').click()
  await expect(row('Alice')).toBeVisible()
  await expect(row('Alice').locator('[data-face="initial"]')).toHaveText(/^A/)

  const setLook = async (look: string) => {
    await page.getByTestId('btn-profile').click()
    await page.getByTestId(`look-${look}`).click()
    await page.keyboard.press('Escape')
  }

  // Name only: no avatar next to the name.
  await setLook('name')
  await expect(row('Alice')).toBeVisible()
  await expect(row('Alice').locator('[data-face]')).toHaveCount(0)

  // Icon only: an avatar, no name for Bob.
  await setLook('icon')
  await expect(bob.page.getByTestId('peers').locator('li:not(:first-child) [data-face="icon"]')).toHaveCount(1)
  await expect(bob.page.getByTestId('peers')).not.toContainText('Alice')
  await expect(bob.page.getByTestId('peers').locator('li:not(:first-child) .nm .sr-only')).toHaveCount(1)

  // Anonymous: a neutral badge and no name.
  await setLook('anonymous')
  await expect(bob.page.getByTestId('peers').locator('li:not(:first-child) .neutral')).toHaveCount(1)
  await expect(bob.page.getByTestId('peers')).not.toContainText('Alice')

  // Icon and name: back to the full picture.
  await setLook('icon-name')
  await expect(row('Alice')).toBeVisible()
  await expect(row('Alice').locator('[data-face="initial"]')).toHaveText(/^A/)
  await bob.ctx.close()
})
