import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, goStep, noteByText, replicaEnvelopes, settle } from './helpers'

/**
 * Tickets onto a board (change board-estimation-phase, task 1.2): the "Backlog refinement" format, the import of a pasted list into the Tickets column in
 * batches, the same list twice (idempotent by key), the 300 notes of a board, imported text staying in the page, and no request to Jira or any other origin.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const list = (n: number, title = (i: number) => `Ticket number ${i}`) =>
  Array.from({ length: n }, (_, i) => `PROJ-${i + 1} ${title(i + 1)}`).join('\n')

async function openImport(page: Page) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await expect(page.getByTestId('tickets-dialog')).toBeVisible()
}
async function paste(page: Page, text: string) {
  await page.getByTestId('tickets-paste').fill(text)
  await expect(page.getByTestId('tickets-counts')).toBeVisible()
}
const notes = (page: Page) => page.locator('article.note')

async function tickets(page: Page) {
  const outside: string[] = []
  const frames: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (
      !['localhost', '127.0.0.1'].includes(url.hostname) &&
      !r.url().startsWith('data:') &&
      !r.url().startsWith('blob:')
    )
      outside.push(r.url())
  })
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => frames.push(String(f.payload)))
    ws.on('framereceived', (f) => frames.push(String(f.payload)))
  })
  await createBoard(page, {
    template: 'backlog-refinement',
    // The agenda is the format's own until it is edited by hand: the helper leaves it alone (and the clock runs).
    autoAgenda: true,
    // The agenda of the format: Write, Estimate, Close.
    onFormat: async (p) => {
      await goStep(p, 'format')
      await expect(p.getByTestId('agenda-row-0')).toContainText(/Write|Écriture/)
      await expect(p.getByTestId('agenda-row-1')).toContainText(/Estimat/)
      await expect(p.getByTestId('agenda-row-2')).toContainText(/Close|Clôture/)
      await expect(p.getByTestId('agenda-row-3')).toHaveCount(0)
    },
  })
  return { outside, frames }
}

test('45 tickets in two batches, the same list again with one title changed, and nothing sent to Jira', async ({
  page,
}) => {
  const { outside, frames } = await tickets(page)
  await expect(page.locator('section[data-testid^="column-"]')).toHaveCount(1)
  await expect(page.locator('section[data-testid^="column-"]').first()).toContainText('Tickets')

  await openImport(page)
  await expect(page.getByTestId('tickets-go')).toBeDisabled()
  await paste(page, list(45))
  await expect(page.getByTestId('tickets-counts')).toContainText('45')
  await expect(page.getByTestId('tickets-row').first()).toContainText('PROJ-1 Ticket number 1')
  await settle(page)
  const found = await axe(page).withTags(wcag).analyze()
  expect(found.violations).toEqual([])

  const before = await replicaEnvelopes(page)
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toContainText('45')
  await expect(notes(page)).toHaveCount(45)
  // 45 tickets are two events of at most 30 notes each.
  expect((await replicaEnvelopes(page)) - before).toBe(2)

  // The same list with one title changed: nothing is duplicated, that ticket's text is updated.
  await paste(
    page,
    list(45, (i) => (i === 7 ? 'A new title' : `Ticket number ${i}`)),
  )
  await expect(page.getByTestId('tickets-counts')).toContainText('1')
  await expect(page.getByTestId('tickets-row')).toHaveCount(1)
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await expect(noteByText(page, 'PROJ-7 A new title')).toHaveCount(1)
  await expect(noteByText(page, 'PROJ-7 Ticket number 7')).toHaveCount(0)
  await expect(notes(page)).toHaveCount(45)

  // Imported text is content: it travels sealed, never in the clear, and nothing went to another origin.
  expect(frames.some((f) => f.includes('Ticket number'))).toBe(false)
  expect(outside).toEqual([])
})

test('stops at the 300 notes of a board and says how many did not fit', async ({ page }) => {
  await tickets(page)
  await openImport(page)
  await paste(page, list(320))
  await expect(page.getByTestId('tickets-over')).toContainText('20')
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toContainText('300')
  // Importing again adds nothing: the board is full and the tickets are on it.
  await paste(page, list(320))
  await expect(page.getByTestId('tickets-over')).toContainText('20')
  await expect(page.getByTestId('tickets-go')).toBeDisabled()
})

test('a list of titles, hostile input and the rows that cannot be read', async ({ page }) => {
  await tickets(page)
  await openImport(page)
  // One title per line, a markup title kept as text, control characters dropped, a very long line cut to the note length.
  await paste(
    page,
    ['Fix the build', '<img src=x onerror=alert(1)> PROJ-9', `PROJ-3 ${'long '.repeat(100)}`, 'bell\u0007here'].join(
      '\n',
    ),
  )
  await expect(page.getByTestId('tickets-lines')).toBeVisible()
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await expect(noteByText(page, 'Fix the build')).toHaveCount(1)
  await expect(page.locator('article.note img')).toHaveCount(0)
  await expect(noteByText(page, 'bellhere')).toHaveCount(1)
  // Nothing to read.
  await page.getByTestId('tickets-paste').fill('   ')
  await expect(page.getByTestId('tickets-go')).toBeDisabled()
})
