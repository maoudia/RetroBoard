import { expect, test, type Page } from '@playwright/test'
import { axe, enterName, setMode, goStep } from './helpers'

// Change simple-mode-ux-pass (groups 3 and 5.1): the options information architecture, the settings search and the mode escape hatch.
test.use({ storageState: { cookies: [], origins: [] } })

async function openOptions(page: Page) {
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Options')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-halloween').click()
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-options').click()
  await expect(page.getByTestId('opt-group-retro')).toBeVisible()
}

test('simple options: Retro, Votes, Access and Columns and format, with Reset and delete folded and still confirmed', async ({
  page,
}) => {
  await openOptions(page)
  const dialog = page.getByRole('dialog')
  for (const id of ['opt-group-retro', 'opt-group-votes', 'opt-group-access', 'opt-group-format'])
    await expect(dialog.getByTestId(id), id).toBeVisible()
  expect(await dialog.locator('h3').allTextContents()).toEqual([
    'Rétro',
    'Votes',
    'Accès',
    'Colonnes et format',
    'Estimation',
    'Tickets',
    'Réinitialiser et supprimer',
  ])
  // Advanced-only groups and rows are not there, and there is no search.
  for (const id of [
    'opt-display',
    'opt-note-max',
    'opt-action-checkbox',
    'opt-talk-off',
    'opt-arrivals',
    'opt-open-facilitation',
    'opt-hide-writing',
    'opt-browser-agents',
    'opt-all-on-one',
    'settings-search',
  ])
    await expect(dialog.getByTestId(id), id).toHaveCount(0)
  // Votes keep three simple rows, access keeps the lock.
  for (const id of ['opt-voting-enabled', 'opt-votes', 'opt-secret', 'opt-lock', 'opt-title'])
    await expect(dialog.getByTestId(id), id).toBeVisible()
  // Destructive actions start folded; opening them shows four buttons that each ask first.
  await expect(dialog.getByTestId('opt-danger')).not.toHaveAttribute('open', '')
  await expect(dialog.getByTestId('opt-reset')).toBeHidden()
  await dialog.getByTestId('opt-danger').locator('summary').click()
  for (const id of ['opt-reset-votes', 'opt-reset-clock', 'opt-reset', 'opt-destroy'])
    await expect(dialog.getByTestId(id), id).toBeVisible()
  await dialog.getByTestId('opt-reset-votes').click()
  await expect(page.getByTestId('confirm')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog').getByTestId('opt-group-retro')).toBeVisible()
  expect(
    (await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations,
  ).toEqual([])
})

test('mode escape in the open options: in place, scroll and values kept, focus, announcement, remembered, and back', async ({
  page,
}) => {
  await openOptions(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('opt-title').fill('Kept title')
  await dialog.getByTestId('opt-title').blur()
  // The button ends the dialog: scroll to it first (the browser would otherwise move the scroll itself), then press it.
  await dialog.getByTestId('mode-advanced').scrollIntoViewIfNeeded()
  const placeOf = async () => (await dialog.getByTestId('mode-escape').boundingBox())!.y
  const before = await placeOf()
  await dialog.getByTestId('mode-advanced').click()
  // The dialog stays open, advanced groups appear, the scroll is where it was, nothing was reset.
  await expect(dialog.getByTestId('opt-display')).toBeVisible()
  await expect(dialog.getByTestId('opt-per-item')).toBeVisible()
  // The scroll keeps what she was looking at: the button stays where it was on screen (the new groups grew above it).
  expect(Math.abs((await placeOf()) - before)).toBeLessThan(4)
  await expect(dialog.getByTestId('opt-title')).toHaveValue('Kept title')
  // Focus moved into what appeared, and a polite announcement says how many options were added.
  expect(
    await page.evaluate(
      () =>
        !!document.activeElement?.closest('[data-advanced]') || document.activeElement?.hasAttribute('data-advanced'),
    ),
  ).toBe(true)
  await expect(dialog.getByTestId('mode-escape-live')).toHaveText(/\d+ options de plus sont affichées/)
  await expect(dialog.getByTestId('mode-escape-live')).toHaveAttribute('aria-live', 'polite')
  // Remembered across a reload.
  await page.reload()
  await page.getByTestId('btn-options').click()
  await expect(page.getByRole('dialog').getByTestId('opt-display')).toBeVisible()
  // Back to simple: the groups go, the values stay.
  await page.getByRole('dialog').getByTestId('mode-simple').click()
  await expect(page.getByRole('dialog').getByTestId('opt-display')).toHaveCount(0)
  await expect(page.getByRole('dialog').getByTestId('mode-escape-live')).toHaveText('Retour à la vue simple')
  await expect(page.getByRole('dialog').getByTestId('opt-title')).toHaveValue('Kept title')
})

test('advanced options search: unaccented word, live count, empty state, Escape clears', async ({ page }) => {
  await openOptions(page)
  await setMode(page, 'advanced')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByTestId('settings-search')
  await expect(search).toHaveAttribute('role', 'search')
  const input = dialog.getByTestId('settings-search-input')
  // "reinitialiser" has no accent here, the heading has: the folded match keeps the group and its rows.
  await input.fill('reinitialiser')
  await expect(dialog.getByTestId('opt-danger')).toBeVisible()
  await expect(dialog.getByTestId('opt-reset-votes')).toBeVisible()
  await expect(dialog.getByTestId('opt-group-votes')).toBeHidden()
  await expect(dialog.getByTestId('settings-search-count')).toHaveText(/\d+ réglages correspondent/)
  // A label word without accent finds the setting and only its group.
  await input.fill('verrouiller')
  await expect(dialog.getByTestId('opt-lock')).toBeVisible()
  await expect(dialog.getByTestId('opt-secret')).toBeHidden()
  await expect(dialog.getByTestId('opt-group-retro')).toBeHidden()
  // No match: the empty state and its clear button.
  await input.fill('zzzzzz')
  await expect(dialog.getByTestId('settings-search-none')).toContainText('Aucun réglage ne correspond')
  await dialog.getByTestId('settings-search-clear').click()
  await expect(input).toHaveValue('')
  await expect(dialog.getByTestId('opt-group-retro')).toBeVisible()
  // Escape clears the search and keeps the dialog open; a second Escape closes it.
  await input.fill('verrouiller')
  await input.press('Escape')
  await expect(input).toHaveValue('')
  await expect(dialog.getByTestId('opt-group-votes')).toBeVisible()
  await input.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('profile: search finds the density by an unaccented word, and the mode escape works there too', async ({
  page,
}) => {
  await page.goto('/new')
  await page.getByTestId('btn-profile').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByTestId('settings-search')).toHaveCount(0)
  await expect(dialog.getByTestId('density-compact')).toHaveCount(0)
  await dialog.getByTestId('mode-advanced').click()
  await expect(dialog.getByTestId('density-compact')).toBeVisible()
  await dialog.getByTestId('settings-search-input').fill('densite')
  await expect(dialog.getByTestId('density-compact')).toBeVisible()
  await expect(dialog.getByTestId('set-sound')).toBeHidden()
  await expect(dialog.getByTestId('settings-search-count')).toHaveText(/\d+ réglages? correspondent/)
  await dialog.getByTestId('settings-search-input').press('Escape')
  await expect(dialog.getByTestId('set-sound')).toBeVisible()
  await dialog.getByTestId('mode-simple').click()
  await expect(dialog.getByTestId('density-compact')).toHaveCount(0)
})

test('creation page: the escape hatch ends the page, keeps what was typed and is remembered', async ({ page }) => {
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Typed before')
  await expect(page.getByTestId('mode-escape')).toBeVisible()
  await page.getByTestId('mode-advanced').click()
  await expect(page.getByTestId('team-card')).toBeVisible()
  await expect(page.getByTestId('setup-title')).toHaveValue('Typed before')
  await expect(page.getByTestId('mode-escape-live')).toHaveText(/options de plus sont affichées/)
  await page.reload()
  await expect(page.getByTestId('team-card')).toBeVisible()
  await page.getByTestId('mode-simple').click()
  await expect(page.getByTestId('team-card')).toHaveCount(0)
})
