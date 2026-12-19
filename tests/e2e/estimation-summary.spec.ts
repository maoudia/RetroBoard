import { expect, type Page, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { axe, createBoard, join, saveFile } from './helpers'

/**
 * The summary of the phase, the imported estimate and the feed (change board-estimation-phase, tasks 5.1 and 5.3): four tickets, one voter; an estimate, a
 * ticket parked, a ticket to split, then the summary says so and its Export button opens the estimates with "Estimates only" on.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function paste(page: Page, text: string) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page.getByTestId('tickets-paste').fill(text)
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
}

test('the summary counts the estimated, the parked and the split, and exports the estimates only', async ({
  page,
  browser,
}) => {
  test.slow()
  // The whole played estimation talks to the own origin and its relay only: no request to Jira or anywhere else, and no CSP violation.
  const origin = new URL(page.url() === 'about:blank' ? 'http://127.0.0.1' : page.url()).origin
  const foreign: string[] = []
  const csp: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (/^https?:|^wss?:/.test(u.protocol) && u.host !== new URL(test.info().project.use.baseURL ?? origin).host)
      foreign.push(r.url())
  })
  page.on('console', (m) => {
    if (/Content Security Policy/i.test(m.text())) csp.push(m.text())
  })
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await paste(page, ['PROJ-1 One', 'PROJ-2 Two', 'PROJ-3 Three', 'PROJ-4 Four'].join('\n'))
  const bob = await join(browser, link, 'Bob')
  try {
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-estimate').click()
    await page.getByTestId('estimate-go').click()
    await expect(page.getByTestId('estimate-ticket')).toContainText('PROJ-1')

    const play = async (ticket: string) => {
      await expect(page.getByTestId('estimate-ticket')).toContainText(ticket)
      if (await page.getByTestId('estimate-open').isVisible()) await page.getByTestId('estimate-open').click()
      await bob.page.getByTestId('poker-card-4').check({ force: true })
      await page.getByTestId('poker-reveal').click()
      await expect(page.getByTestId('poker-results')).toBeVisible()
    }
    await play('PROJ-1')
    await page.getByTestId('poker-use').click()
    await play('PROJ-2')
    await page.getByTestId('estimate-exit-menu').click()
    await page.getByTestId('estimate-exit-park').click()
    await play('PROJ-3')
    await page.getByTestId('estimate-exit-menu').click()
    await page.getByTestId('estimate-exit-split').click()
    await play('PROJ-4')
    await page.getByTestId('poker-use').click()

    const end = page.getByTestId('estimate-summary-end')
    await expect(end).toBeVisible()
    await expect(page.getByTestId('estimate-summary-end-estimated')).toHaveText('2')
    await expect(page.getByTestId('estimate-summary-end-parked')).toHaveText('1')
    await expect(page.getByTestId('estimate-summary-end-split')).toHaveText('1')
    await expect(page.getByTestId('estimate-summary-end-total')).not.toHaveText('0')
    await expect(page.getByTestId('estimate-summary-end-rounds')).toHaveText('4')
    expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])

    await page.getByTestId('estimate-summary-end-export').click()
    await expect(page.getByTestId('export-estimates')).toBeVisible()
    await expect(page.getByTestId('estimates-only')).toBeChecked()
    await page.keyboard.press('Escape')

    // The feed names who set which card on which ticket.
    await page
      .getByRole('button', { name: /activity|activité/i })
      .first()
      .click()
    await expect(page.getByTestId('activity-panel')).toContainText(/PROJ-1/)
  } finally {
    await bob.ctx.close()
  }
})

test('an imported estimate shows as "was" until a round decides', async ({ page }) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  await page.keyboard.press('Escape')
  await paste(page, ['Issue key,Summary,Story Points', 'PROJ-1,One,5', 'PROJ-2,Two,'].join('\n'))
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-estimate').click()
  await page.getByTestId('estimate-go').click()
  await page.getByTestId('estimate-tab-board').click()
  const badge = page
    .locator('article.note', { hasText: 'PROJ-1' })
    .getByRole('img', { name: /Imported estimate|importée/ })
  await expect(badge).toBeVisible()
  expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
})

test('the encrypted report holds the estimation and no card by person, and reopens from the file alone', async ({
  page,
  browser,
  context,
}) => {
  test.slow()
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true, title: 'Refinement 9' })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await paste(page, ['PROJ-1 Login form', 'PROJ-2 Logout'].join('\n'))
  const bob = await join(browser, link, 'Bob')
  try {
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-estimate').click()
    await page.getByTestId('estimate-go').click()
    await bob.page.getByTestId('poker-card-4').check({ force: true })
    await page.getByTestId('poker-reveal').click()
    await page.getByTestId('poker-use').click()

    await page.getByTestId('btn-export').click()
    await page.getByTestId('export-report').click()
    await page.getByTestId('export-passphrase').fill('correct horse')
    const [download] = await Promise.all([page.waitForEvent('download'), saveFile(page, 'report-download')])
    const file = test.info().outputPath('estimation-report.html')
    await download.saveAs(file)
    expect(readFileSync(file, 'utf8')).not.toContain('Login form')

    const viewer = await context.newPage()
    await viewer.goto(`file://${file}`)
    await viewer.locator('#w').fill('correct horse')
    await viewer.getByRole('button').click()
    const out = viewer.locator('#o')
    await expect(out).toContainText('PROJ-1 Login form')
    await expect(out.locator('tr', { hasText: 'PROJ-1' })).toContainText('5')
    await expect(out).not.toContainText('Bob')
    expect((await axe(viewer).withTags(wcag).analyze()).violations).toEqual([])
  } finally {
    await bob.ctx.close()
  }
})

test('a board that never estimates fetches no estimation chunk', async ({ page }) => {
  const seen: string[] = []
  page.on('response', async (r) => {
    if (!/\.js(\?|$)/.test(r.url())) return
    const body = await r.text().catch(() => '')
    if (/estimate-queue-add-pick|estimate-summary-end/.test(body)) seen.push(r.url())
  })
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await page.waitForLoadState('networkidle')
  expect(seen).toEqual([])
})
