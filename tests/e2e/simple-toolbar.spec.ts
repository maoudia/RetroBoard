import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, join, noteByText, publishNote, setMode } from './helpers'
import { SCREENS } from './screens'

/** The simple toolbar and its More menu (change simple-mode-ux-pass, 6.2). */
async function simpleBoard(page: Page, autoAgenda = false) {
  await createBoard(page, { template: 'start-stop-continue', autoAgenda })
  await page.getByTestId('btn-options').click()
  await setMode(page.getByRole('dialog'), 'simple')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('btn-more')).toBeVisible()
}

const IN_MORE = ['btn-redo', 'btn-history', 'btn-filter', 'btn-writing', 'btn-activity', 'btn-boards', 'btn-variant']
const IN_VIEW = [
  'btn-share',
  'btn-participants',
  'btn-actions',
  'btn-chat',
  'btn-presenter',
  'btn-export',
  'btn-options',
  'btn-more',
  'btn-profile',
]

/** Deleting a note is the shortest action that can be taken back, by undo and from the history. */
async function deleteNote(page: Page, text: string) {
  await publishNote(page, 0, text)
  await expect(async () => {
    await noteByText(page, text).locator('[data-testid^="note-menu-"]').click()
    await page.getByRole('menuitem', { name: 'Supprimer' }).click({ timeout: 2000 })
  }).toPass({ timeout: 10_000 })
  await expect(noteByText(page, text)).toHaveCount(0)
}

/** Buttons a person can see in the toolbar tools, the closed menus left out. */
const inView = (page: Page) =>
  page
    .locator('nav.tools button:visible')
    .evaluateAll((els) => els.filter((e) => !e.closest('[popover]')).map((e) => e.getAttribute('data-testid')))

test('simple mode keeps the essential tools in view, advanced keeps every button', async ({ page }) => {
  await simpleBoard(page)
  expect(await inView(page)).toEqual(IN_VIEW)
  for (const id of IN_MORE) await expect(page.getByTestId(id)).toHaveCount(0)

  await page.getByTestId('btn-more').click()
  const more = page.getByTestId('more-panel')
  for (const id of IN_MORE) await expect(more.getByTestId(id)).toBeVisible()
  for (const id of IN_MORE) await expect(more.getByTestId(id)).toHaveText(/\p{L}/u)
  await expect(more.getByTestId('btn-redo')).toBeDisabled()
  expect(
    (await axe(page).include('header.toolbar').analyze()).violations.map(
      (v) => `${v.id} ${v.nodes.map((n) => n.html).join(' ')}`,
    ),
  ).toEqual([])
  await page.keyboard.press('Escape')
  await expect(more).toBeHidden()
  await expect(page.getByTestId('btn-more')).toBeFocused()

  await page.getByTestId('btn-options').click()
  await setMode(page.getByRole('dialog'), 'advanced')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('btn-more')).toHaveCount(0)
  // A phone has no room for the boards menu beside the mark (AppToolbar.vue).
  const boards = page.viewportSize()!.width > 600 ? ['btn-boards'] : []
  for (const id of ['btn-history', 'btn-filter', 'btn-writing', 'btn-activity', 'btn-variant', ...boards])
    await expect(page.getByTestId(id)).toBeVisible()
})

test('the More menu works from the keyboard, one level of Escape at a time', async ({ page }) => {
  await simpleBoard(page)
  await deleteNote(page, 'Alpha')
  const trigger = page.getByTestId('btn-more')
  const more = page.getByTestId('more-panel')
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(more).toBeVisible()

  await page.getByTestId('btn-history').press('Enter')
  const history = page.getByTestId('history-panel')
  await expect(history).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(history).toBeHidden()
  await expect(more).toBeVisible()

  // The restore confirmation sits inside the menu: Escape closes the dialog and leaves the menu and the page usable.
  await page.getByTestId('btn-history').click()
  await history.getByTestId('history-restore').first().click()
  const dialog = page.locator('dialog[open]')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(more).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(more).toBeHidden()

  await trigger.click()
  await page.getByTestId('btn-writing').click()
  await expect(more).toBeHidden()
  await expect(trigger).toBeFocused()

  await trigger.click()
  await page.getByTestId('btn-filter').click()
  await expect(page.getByTestId('board-filter')).toBeVisible()
  await trigger.click()
  await expect(page.getByTestId('btn-filter')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('btn-filter').click()
  await expect(page.getByTestId('board-filter')).toBeHidden()

  await trigger.click()
  const dark = await page.locator('html').getAttribute('data-variant')
  await page.getByTestId('btn-variant').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-variant', dark!)
  await page.getByTestId('btn-boards').click()
  await expect(page.getByTestId('boards-new')).toBeVisible()
})

test('undo stays in view and redo waits in More; unread activity shows on More', async ({ page, browser }) => {
  await simpleBoard(page)
  const bob = await join(browser, page.url(), 'Bob')
  await publishNote(bob.page, 0, 'From Bob')
  await expect(page.getByTestId('more-unread')).toBeVisible()
  await page.getByTestId('btn-more').click()
  await page.getByTestId('btn-activity').click()
  await expect(page.getByTestId('activity-panel')).toBeVisible()
  await expect(page.getByTestId('more-unread')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await bob.ctx.close()

  // A grouping is taken back and done again.
  await publishNote(page, 0, 'Alpha')
  await publishNote(page, 0, 'Beta')
  await expect(async () => {
    await noteByText(page, 'Alpha').locator('[data-testid^="note-menu-"]').click()
    await page.locator('[data-testid^="group-with-"]').click({ timeout: 2000 })
  }).toPass({ timeout: 10_000 })
  await page.locator('[data-testid^="group-onto-"]').filter({ hasText: 'Beta' }).click()
  await page.getByTestId('group-bulk-go').click()
  await expect(noteByText(page, 'Alpha')).toHaveCount(0)
  await page.getByTestId('btn-undo').click()
  await expect(noteByText(page, 'Alpha')).toBeVisible()
  await page.getByTestId('btn-more').click()
  await expect(page.getByTestId('btn-redo')).toBeEnabled()
  await page.getByTestId('btn-redo').click()
  await expect(page.getByTestId('more-panel')).toBeHidden()
  await expect(noteByText(page, 'Alpha')).toHaveCount(0)
})

test('the tools never cover the agenda timer', async ({ page }) => {
  await simpleBoard(page, true)
  await deleteNote(page, 'Alpha') // undo joins the tools
  for (const width of [1101, 1180, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const timer = document.querySelector('header.toolbar .timer-slot')!
            const right = Math.max(
              ...[timer, ...timer.querySelectorAll('*')].map((e) => e.getBoundingClientRect().right),
            )
            return Math.round(document.querySelector('[data-testid="btn-share"]')!.getBoundingClientRect().left - right)
          }),
        `gap at ${width}`,
      )
      .toBeGreaterThanOrEqual(0)
  }
})

for (const [name, size] of [
  ['phone', SCREENS.phone],
  ['TV', SCREENS.tv],
] as const) {
  test(`the More menu fits on a ${name}`, async ({ page }) => {
    await simpleBoard(page)
    await page.setViewportSize(size)
    await page.getByTestId('btn-more').click()
    const more = page.getByTestId('more-panel')
    await expect(more).toBeVisible()
    for (const id of IN_MORE) {
      await more.getByTestId(id).scrollIntoViewIfNeeded()
      await expect(more.getByTestId(id)).toBeInViewport()
    }
  })
}
