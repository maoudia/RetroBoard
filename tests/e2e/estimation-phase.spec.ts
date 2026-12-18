import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, join, overflowing } from './helpers'

/**
 * Start and play one ticket of a board (change board-estimation-phase, task 1.3): three people, five tickets, one voter plays, the facilitator reveals and
 * keeps the card, and every person sees the estimate on the note.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function importTickets(page: Page) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page
    .getByTestId('tickets-paste')
    .fill(Array.from({ length: 5 }, (_, i) => `PROJ-${i + 1} Ticket ${i + 1}`).join('\n'))
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
}

test('five tickets, three people, one ticket estimated: the card shows on the note for everyone', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await importTickets(page)
  const bob = await join(browser, link, 'Bob')
  const carol = await join(browser, link, 'Carol')
  try {
    await expect(bob.page.locator('article.note')).toHaveCount(5)

    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-estimate').click()
    await expect(page.getByTestId('estimate-start')).toBeVisible()
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    await page.getByTestId('estimate-go').click()

    for (const p of [page, bob.page, carol.page]) {
      await expect(p.getByTestId('estimation')).toBeVisible()
      await expect(p.getByTestId('estimate-ticket')).toContainText('PROJ-1')
      await expect(p.getByTestId('estimate-position')).toContainText('1')
    }

    await bob.page.getByTestId('poker-card-4').check({ force: true })
    await expect(page.getByTestId('poker-reveal')).toBeVisible()
    await page.getByTestId('poker-reveal').click()
    for (const p of [page, bob.page, carol.page]) await expect(p.getByTestId('poker-results')).toBeVisible()
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])

    await page.getByTestId('poker-use').click()
    // The Board tab shows the estimate on the note, to every context.
    for (const p of [page, bob.page, carol.page]) {
      await p.getByTestId('estimate-tab-board').click()
      await expect(
        p.locator('article.note', { hasText: 'PROJ-1' }).getByRole('img', { name: /Estimate: 5|Estimation : 5/ }),
      ).toBeVisible()
      await p.getByTestId('estimate-tab-phase').click()
    }
    // The footer of the note wraps at 360 px and the page does not overflow, in the light and in the dark.
    await page.setViewportSize({ width: 360, height: 740 })
    await page.getByTestId('estimate-tab-board').click()
    await expect(
      page.locator('article.note', { hasText: 'PROJ-1' }).getByRole('img', { name: /Estimate|Estimation/ }),
    ).toBeVisible()
    expect(await overflowing(page)).toEqual([])
    await page.emulateMedia({ colorScheme: 'dark' })
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    await page.getByTestId('estimate-tab-phase').click()
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    await page.emulateMedia({ colorScheme: 'light' })
    await page.setViewportSize({ width: 1280, height: 720 })
    // The next ticket is on the table, waiting for the vote to open.
    await expect(page.getByTestId('estimate-ticket')).toContainText('PROJ-2')
    await expect(page.getByTestId('estimate-open')).toBeVisible()
  } finally {
    await bob.ctx.close()
    await carol.ctx.close()
  }
})
