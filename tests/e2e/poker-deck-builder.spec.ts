import { expect, type Page, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { buildDeck } from './poker-room'

/**
 * The deck builder (change poker-deck-studio, group 3): cards added, edited in place, moved and removed, problems in words, looks and special cards,
 * the import of a list. Nothing changes until "Use this deck"; the typed list of the old start page is gone.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const strip = (page: Page) => page.getByTestId('poker-builder-card')
const labels = (page: Page) =>
  strip(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')?.split(': ')[1]))
const deckCards = (page: Page) => page.getByTestId('poker-deck-cards').locator('li')
const open = async (page: Page) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-deck-make').click()
}

test('the builder starts from the chosen deck, adds with the proposal, edits in place, removes with an undo and keeps two cards', async ({
  page,
}) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-deck-powers').check({ force: true })
  await page.getByTestId('poker-deck-make').click()
  expect(await labels(page)).toEqual(['1', '2', '4', '8', '16', '32', '64'])
  // The plus tile proposes the next card of the run; pressing it selects the new card and puts the cursor in its label.
  await expect(page.getByTestId('poker-builder-add')).toHaveAccessibleName(/128/)
  await page.getByTestId('poker-builder-add').click()
  await expect(page.getByTestId('poker-builder-label')).toBeFocused()
  await expect(page.getByTestId('poker-builder-label')).toHaveValue('128')
  // Edit in place: the strip follows what is typed.
  await page.getByTestId('poker-builder-label').fill('100')
  expect(await labels(page)).toEqual(['1', '2', '4', '8', '16', '32', '64', '100'])
  // Remove: an undo line stays, and brings the card back.
  await page.getByTestId('poker-builder-remove').click()
  await expect(strip(page)).toHaveCount(7)
  await expect(page.getByTestId('poker-builder-undo')).toContainText('100')
  await page.getByTestId('poker-builder-undo').getByRole('button').click()
  await expect(strip(page)).toHaveCount(8)
  // Close changes nothing: the start page still shows the preset (7 cards and 2 special ones), and the builder opens on it again.
  await page.keyboard.press('Escape')
  await expect(deckCards(page)).toHaveCount(9)
  await page.getByTestId('poker-deck-make').click()
  await expect(strip(page)).toHaveCount(7)
  // A deck of two cards cannot lose one (the two special cards count in its size).
  await page.getByTestId('poker-builder-special-info').click()
  await page.getByTestId('poker-builder-special-split').click()
  for (let i = 0; i < 5; i++) await page.getByTestId('poker-builder-remove').click()
  await expect(strip(page)).toHaveCount(2)
  await expect(page.getByTestId('poker-builder-remove')).toHaveAttribute('aria-disabled', 'true')
  await page.getByTestId('poker-builder-remove').click({ force: true })
  await expect(strip(page)).toHaveCount(2)
})

test('a card moves by the Earlier and Later buttons and by Alt+arrows, and the move is announced', async ({ page }) => {
  await open(page)
  const live = page.getByTestId('poker-builder-live')
  await strip(page).nth(3).click()
  await page.getByTestId('poker-builder-earlier').click()
  await expect(live).toContainText(/position 3 of 11|position 3 sur 11/)
  expect(await labels(page)).toEqual(['0', '1', '3', '2', '5', '8', '13', '21', '34', '55', '89'])
  await page.getByTestId('poker-builder-later').click()
  expect(await labels(page)).toEqual(['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89'])
  // The keys: Alt+Right, then Alt+Home.
  await strip(page).nth(3).focus()
  await page.keyboard.press('Alt+ArrowRight')
  expect((await labels(page)).slice(3, 5)).toEqual(['5', '3'])
  await page.keyboard.press('Alt+Home')
  expect((await labels(page))[0]).toBe('3')
  await expect(strip(page).first()).toBeFocused()
  // Delete removes the card under the selection.
  await page.keyboard.press('Delete')
  await expect(strip(page)).toHaveCount(10)
})

test('a mouse drag moves a card', async ({ page }) => {
  await open(page)
  await strip(page).nth(0).dragTo(strip(page).nth(3))
  await expect.poll(async () => (await labels(page)).slice(0, 4)).toEqual(['1', '2', '3', '0'])
})

test('problems are said in words and drawn on the cards; "Use this deck" goes to the first problem, and the strip stays drawn', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('poker-builder-add').click()
  await page.getByTestId('poker-builder-label').fill('5')
  await page.getByTestId('poker-builder-use').click()
  const problems = page.getByTestId('poker-builder-problems')
  await expect(problems).toContainText(/5/)
  await expect(strip(page).nth(4)).toHaveAttribute('aria-invalid', 'true')
  await expect(strip(page).nth(11)).toHaveAttribute('aria-invalid', 'true')
  await expect(strip(page).nth(4)).toBeFocused()
  await expect(strip(page)).toHaveCount(12)
  // An empty label, a comma and a reserved word.
  await strip(page).nth(11).click()
  await page.getByTestId('poker-builder-label').fill('')
  await expect(problems).toContainText(/empty|vide/)
  await page.getByTestId('poker-builder-label').fill('a,b')
  await expect(problems).toContainText(/comma|virgule/)
  await page.getByTestId('poker-builder-label').fill('~split')
  await expect(problems).toContainText(/special|spéciale/)
  await expect(problems).toHaveAttribute('role', 'alert')
  await expect(strip(page)).toHaveCount(12)
  // No problem, the deck goes: it is now the deck of the start page.
  await page.getByTestId('poker-builder-label').fill('144')
  await expect(problems).toHaveCount(0)
  await page.getByTestId('poker-builder-use').click()
  await expect(strip(page)).toHaveCount(0)
  await expect(deckCards(page)).toHaveCount(14)
})

test('looks and special cards: a look is chosen, a toggle adds its card after the scale in the fixed order', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('poker-builder-look-tee').check({ force: true })
  await expect(page.getByTestId('poker-builder-look-tee')).toBeChecked()
  await page.getByTestId('poker-builder-special-pass').click()
  await page.getByTestId('poker-builder-special-pass').click()
  await page.getByTestId('poker-builder-special-known').click()
  await expect(page.getByTestId('poker-builder-special-info')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('poker-builder-use').click()
  await expect(deckCards(page)).toHaveText([
    '0',
    '1',
    '2',
    '3',
    '5',
    '8',
    '13',
    '21',
    '34',
    '55',
    '89',
    '?',
    '~split',
    '~known',
  ])
})

test('Import a list: a French list on three lines, a comma list on one, 30 lines refused, nothing changes until a button', async ({
  page,
}) => {
  await open(page)
  await page.getByTestId('poker-builder-menu').click()
  await page.getByTestId('poker-builder-import').click()
  const text = page.getByTestId('poker-deck-import-text')
  const parsed = page.getByTestId('poker-deck-import-cards').locator('li')
  await text.fill('0,5\n1\n2')
  await expect(parsed).toHaveText(['0,5', '1', '2'])
  await text.fill('1, 2, 3')
  await expect(parsed).toHaveText(['1', '2', '3'])
  await text.fill(Array.from({ length: 30 }, (_, i) => `c${i}`).join('\n'))
  await expect(page.getByTestId('poker-deck-import-problem').first()).toContainText('30')
  await expect(page.getByTestId('poker-deck-import-replace')).toBeDisabled()
  await text.fill('1\n2\nextra-large')
  await expect(page.getByTestId('poker-deck-import-problem')).toContainText(/extra-large/)
  await expect(page.getByTestId('poker-deck-import-add')).toBeDisabled()
  await expect(strip(page)).toHaveCount(11)
  await text.fill('6\n7\n8')
  await page.getByTestId('poker-deck-import-add').click()
  await expect(strip(page)).toHaveCount(14)
})

test('no field of the start page is typed with commas, the builder passes axe and a deck of its own makes a room', async ({
  page,
}) => {
  await open(page)
  await expect(page.getByLabel(/commas|virgules/i)).toHaveCount(0)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await settle(page)
    const found = await axe(page).withTags(wcag).analyze()
    expect(
      found.violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
    ).toEqual([])
  }
  await page.keyboard.press('Escape')
  await buildDeck(page, '1, 2, 4, 8')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await expect(page.getByTestId('poker-card-3')).toBeAttached()
})
