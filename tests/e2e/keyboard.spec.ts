import { expect, test } from '@playwright/test'
import { axe, createBoard, join, noteByText, phoneLayout, publishNote } from './helpers'

test('write and publish without the mouse; typing a shortcut letter in a note does nothing', async ({
  page,
  isMobile,
}) => {
  test.skip(
    phoneLayout({ isMobile, viewport: page.viewportSize() }),
    'hardware keyboard flow; on touch the return key adds a line',
  )
  await createBoard(page, { template: 'start-stop-continue' })
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press('2')
  await page.keyboard.press('n')
  const area = page.locator('section[data-anchor-kind="column"]').nth(1).locator('textarea')
  await expect(area).toBeFocused()
  await page.keyboard.type('plan pour 2 pompes')
  await expect(area).toHaveValue('plan pour 2 pompes')
  await expect(page.locator('article.note')).toHaveCount(0)
  await page.keyboard.press('Enter')
  // Enter turns the text into a draft and the composer then takes the focus back: Escape before that is overtaken by the refocus and the next key is typed in the field.
  await expect(area).toHaveValue('')
  await expect(page.getByText('plan pour 2 pompes')).toBeVisible()
  await expect(area).toBeFocused()
  // Escape may land before the composer handled Enter on a slow runner: press it until the field lets go.
  await expect(async () => {
    await page.keyboard.press('Escape')
    await expect(area).not.toBeFocused({ timeout: 500 })
  }).toPass({ timeout: 8000 })
  // Publishing with p may land before the composer let go of the key: press again until the note is there.
  await expect(async () => {
    await page.keyboard.press('p')
    await expect(noteByText(page, 'plan pour 2 pompes')).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 8000 })
  await expect(page.locator('section[data-anchor-kind="column"]').nth(1).locator('article.note')).toHaveCount(1)
})

test('arrows move between notes and columns, Enter edits, v votes, c opens the palette', async ({ page, isMobile }) => {
  test.skip(isMobile, 'hardware keyboard navigation')
  await createBoard(page, { template: 'start-stop-continue' })
  await publishNote(page, 0, 'Première')
  await publishNote(page, 0, 'Seconde')
  await publishNote(page, 1, 'Autre colonne')
  await page.locator('body').click({ position: { x: 5, y: 300 } })

  await page.keyboard.press('1')
  const first = page.locator('article.note').first()
  await expect(first).toBeFocused()
  expect(await first.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('section[data-anchor-kind="column"]').first().locator('article.note').nth(1)).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(noteByText(page, 'Autre colonne')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('v')
  await expect.poll(() => page.locator('article.note:focus').getAttribute('data-testid')).toBeTruthy()

  await page.keyboard.press('c')
  await expect(page.getByTestId('palette')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('palette')).toBeHidden()

  await page.keyboard.press('1')
  await expect(page.locator('article.note').first()).toBeFocused()
  // The key handler may not be bound yet right after the focus moved: press again until the editor opens.
  await expect(async () => {
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-testid^="edit-bar-"]')).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 8000 })
  await page.keyboard.press('Escape')
})

test('facilitator keys drive the phase; participants of a one-facilitator board do not get them', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await page.getByTestId('btn-share').click()
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press(' ')
  await expect(page.getByTestId('agenda-phase')).toHaveText('Inclusion')
  await page.keyboard.press(']')
  await expect(page.getByTestId('agenda-phase')).not.toHaveText('Inclusion')
  await page.keyboard.press('[')
  await expect(page.getByTestId('agenda-phase')).toHaveText('Inclusion')

  const bob = await join(browser, link, 'Bob')
  await bob.page.locator('body').click({ position: { x: 5, y: 300 } })
  await bob.page.keyboard.press(']')
  await expect(bob.page.getByTestId('agenda-phase')).toHaveText('Inclusion')
})

test('? opens the help overlay (axe clean); the profile switch turns shortcuts off', async ({ page }) => {
  await createBoard(page)
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog', { name: /Raccourcis clavier/ })).toBeVisible()
  const result = await axe(page).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual(
    [],
  )
  await page.keyboard.press('Escape')

  await page.getByTestId('btn-profile').click()
  await page.getByTestId('set-shortcuts').uncheck()
  await page.keyboard.press('Escape')
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press('n')
  await expect(page.locator('textarea:focus')).toHaveCount(0)
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('key caps show next to toolbar actions on desktop and can be turned off (keyboard-shortcuts-v2)', async ({
  page,
  isMobile,
}) => {
  test.skip(
    phoneLayout({ isMobile, viewport: page.viewportSize() }) || (page.viewportSize()?.width ?? 0) < 1024,
    'hints are for a mouse and keyboard on a laptop screen: below it the toolbar shows icons only',
  )
  await createBoard(page, { template: 'start-stop-continue' })
  const caps = page.getByTestId('btn-presenter').getByTestId('keycap')
  await expect(caps).toBeVisible()
  await expect(page.getByTestId('btn-filter').getByTestId('keycap')).toHaveText('/')
  // Decorative: never part of the accessible name.
  await expect(page.getByTestId('btn-share')).toHaveAccessibleName('Partager')
  // The composer hint no longer carries shortcut text.
  await expect(page.locator('textarea').first()).not.toHaveAttribute('placeholder', /Entrée/)
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('set-key-hints').uncheck()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('keycap')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('keycap')).toHaveCount(0)
})

test('AZERTY: the unshifted digit key focuses a column through its physical key', async ({ page, isMobile }) => {
  test.skip(phoneLayout({ isMobile, viewport: page.viewportSize() }), 'hardware keyboard flow')
  await createBoard(page, { template: 'start-stop-continue' })
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  // On AZERTY the top row types "e-acute" (key) from the physical Digit2 (code).
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'é', code: 'Digit2', bubbles: true })),
  )
  await page.keyboard.press('n')
  await expect(page.locator('section[data-anchor-kind="column"]').nth(1).locator('textarea')).toBeFocused()
})
