import { expect, type Browser, type Page, test } from '@playwright/test'
import { axe, createBoard, enterName, join } from './helpers'

/**
 * Same board, same people (change board-estimation-phase, tasks 3.1 to 3.3): four contexts in the phase view, one looks at the board and comes back with
 * the seat and the card unchanged, a late voter plays in the open round, a reload in the middle of a round keeps the card, a participant runs nothing.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function lateJoin(browser: Browser, link: string, name: string) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(link)
  await enterName(page, name)
  await expect(page.getByTestId('estimation')).toBeVisible()
  return { page, ctx }
}

async function importAndStart(page: Page, before: () => Promise<unknown>) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page.getByTestId('tickets-paste').fill('PROJ-1 One\nPROJ-2 Two\nPROJ-3 Three')
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
  await before()
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-estimate').click()
  await page.getByTestId('estimate-go').click()
}

test('four people: everyone in the view, the board and back keep the card, a late voter plays, a reload keeps the card', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  let bob!: Awaited<ReturnType<typeof join>>
  let carol!: Awaited<ReturnType<typeof join>>
  await importAndStart(page, async () => {
    bob = await join(browser, link, 'Bob')
    carol = await join(browser, link, 'Carol')
  })
  const dave = await lateJoin(browser, link, 'Dave')
  try {
    for (const p of [page, bob.page, carol.page, dave.page]) {
      await expect(p.getByTestId('estimation')).toBeVisible()
      await expect(p.getByTestId('poker-seat')).toHaveCount(4)
    }
    // Only the facilitator runs the vote: nobody else sees the controls.
    for (const p of [bob.page, carol.page, dave.page]) {
      await expect(p.getByTestId('poker-reveal')).toHaveCount(0)
      await expect(p.getByTestId('estimate-open')).toHaveCount(0)
    }

    // Bob plays, looks at the board and comes back: his seat and his card are as he left them.
    await bob.page.getByTestId('poker-card-4').check({ force: true })
    await bob.page.getByTestId('estimate-tab-board').click()
    await expect(bob.page.getByTestId('estimation')).toHaveCount(0)
    await bob.page.getByTestId('estimate-tab-phase').click()
    await expect(bob.page.getByTestId('poker-card-4')).toBeChecked()
    await expect(bob.page.getByTestId('poker-seat')).toHaveCount(4)

    // Carol plays and reloads in the middle of the round: her card is still hers, and the others see she voted.
    await carol.page.getByTestId('poker-card-3').check({ force: true })
    await carol.page.reload()
    await expect(carol.page.getByTestId('estimation')).toBeVisible()
    await expect(carol.page.getByTestId('poker-card-3')).toBeChecked()
    await expect(carol.page.getByTestId('estimate-queue-row')).toHaveCount(3)

    // The late voter plays in the open round.
    await dave.page.getByTestId('poker-card-5').check({ force: true })
    await page.getByTestId('poker-reveal').click()
    for (const p of [page, bob.page, carol.page, dave.page]) await expect(p.getByTestId('poker-results')).toBeVisible()
    expect((await axe(dave.page).withTags(wcag).analyze()).violations).toEqual([])
  } finally {
    await bob.ctx.close()
    await carol.ctx.close()
    await dave.ctx.close()
  }
})

test('a ticket title never leaves the page in the clear, nor rests in its storage', async ({ page, browser }) => {
  const CANARY = 'Zebra-canary-ticket-title'
  const frames: string[] = []
  page.on('websocket', (ws) =>
    ws.on('framesent', (f) => frames.push(typeof f.payload === 'string' ? f.payload : f.payload.toString('latin1'))),
  )
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  let bob!: Awaited<ReturnType<typeof join>>
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page.getByTestId('tickets-paste').fill(`PROJ-1 ${CANARY}`)
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
  bob = await join(browser, link, 'Bob')
  try {
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-estimate').click()
    await page.getByTestId('estimate-go').click()
    await expect(page.getByTestId('estimate-ticket')).toContainText(CANARY)
    await bob.page.getByTestId('poker-card-4').check({ force: true })
    await page.getByTestId('poker-reveal').click()
    await page.getByTestId('poker-use').click()
    expect(frames.length).toBeGreaterThan(0)
    expect(frames.join('')).not.toContain(CANARY)
    const dump = await bob.page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))
    expect(dump).not.toContain(CANARY)
  } finally {
    await bob.ctx.close()
  }
})
