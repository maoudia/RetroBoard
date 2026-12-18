import { expect, type Page, test } from '@playwright/test'
import { axe, columnId, createBoard, join, publishNote } from './helpers'

/**
 * The estimation phase in the agenda (change board-estimation-phase, tasks 2.3 and 2.4): inserted after the running phase, entered from a column,
 * left with a vote open, entered again with its state, and read-only for a participant.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function importTickets(page: Page, count = 3) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page
    .getByTestId('tickets-paste')
    .fill(Array.from({ length: count }, (_, i) => `PROJ-${i + 1} Ticket ${i + 1}`).join('\n'))
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
}
const panel = async (page: Page, testid: string) => {
  await page.getByTestId('agenda-ring').click()
  await expect(page.getByTestId('agenda-panel')).toBeVisible()
  await page.getByTestId(testid).click()
  await page.keyboard.press('Escape')
}

test('a running agenda gets an estimate phase after the current one; leaving with a vote open asks, and coming back keeps the queue', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await importTickets(page)
  const bob = await join(browser, link, 'Bob')
  try {
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-estimate').click()
    await page.getByTestId('estimate-go').click()
    for (const p of [page, bob.page]) await expect(p.getByTestId('estimation')).toBeVisible()
    await expect(page.getByTestId('stepper-line')).toContainText(/Ticket 1 (of|sur) 3/)
    await expect(page.getByTestId('stepper-line')).toContainText(/Estimat/)

    // A participant cannot write on the board during the estimation: the composer is closed with the reason.
    await bob.page.getByTestId('estimate-tab-board').click()
    const col = await columnId(bob.page, 0)
    await expect(bob.page.getByTestId(`draft-${col}`)).toBeDisabled()
    await expect(bob.page.getByTestId(`gated-${col}`)).toContainText(/Estimat/)
    await bob.page.getByTestId('estimate-tab-phase').click()
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])

    // The vote of the first ticket is open: going on asks first, and a "no" changes nothing.
    await page.getByTestId('agenda-ring').click()
    await page.getByTestId('agenda-next').click()
    await expect(page.getByTestId('confirm')).toBeVisible()
    await page.getByRole('button', { name: /Cancel|Annuler/ }).click()
    await expect(page.getByTestId('estimation')).toBeVisible()
    if (!(await page.getByTestId('agenda-panel').isVisible())) await page.getByTestId('agenda-ring').click()
    await page.getByTestId('agenda-next').click()
    await page.getByTestId('confirm').click()
    await expect(page.getByTestId('estimation')).toHaveCount(0)

    // Back to the estimate phase: the queue is where it was left.
    await panel(page, 'agenda-prev')
    await expect(page.getByTestId('estimation')).toBeVisible()
    await expect(page.getByTestId('estimate-queue-row')).toHaveCount(3)
    await expect(page.getByTestId('estimate-ticket')).toContainText('PROJ-1')
  } finally {
    await bob.ctx.close()
  }
})

test('"Estimate this column" opens the starter on that column; the agenda editor adds one estimate phase only', async ({
  page,
}) => {
  await createBoard(page, {
    template: 'start-stop-continue',
    autoAgenda: true,
    onFormat: async (p) => {
      await p.getByTestId('agenda-add-estimate').click()
      await expect(p.getByTestId('agenda-add-estimate')).toHaveCount(0)
      await expect(p.getByTestId('agenda-row-8')).toContainText(/Estimat/)
    },
  })
  await publishNote(page, 0, 'PROJ-7 First column ticket')
  await importTickets(page, 2)
  const first = await columnId(page, 0)
  await page.getByTestId(`col-menu-${first}`).click()
  await page.getByTestId('col-estimate').click()
  await expect(page.getByTestId('estimate-start')).toBeVisible()
  await expect(page.getByTestId(`estimate-col-${first}`)).toBeChecked()
  // Only that column: the Tickets column of the import is not ticked.
  const ticked = await page
    .locator('[data-testid^="estimate-col-"]')
    .evaluateAll(
      (els) => els.filter((e) => (e as HTMLInputElement).checked || e.getAttribute('aria-checked') === 'true').length,
    )
  expect(ticked).toBe(1)
  expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
})
