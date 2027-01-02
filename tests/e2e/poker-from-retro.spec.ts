import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createBoard, publishNote, settle, enterName } from './helpers'
import { wcag } from './poker-room'

/** Stories from a board of the library (change poker-in-retroboard, task 7.1): read once, picked, and nothing is written to the board. */
test('the notes of a board of the library become the stories of a room, and the board stays closed to the room', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Everything the page sends on a socket, to prove no story title leaves it in the clear.
  const frames: string[] = []
  page.on('websocket', (ws) =>
    ws.on('framesent', (f) => frames.push(typeof f.payload === 'string' ? f.payload : f.payload.toString('latin1'))),
  )
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann', title: 'Sprint 12', oneFacilitator: true })
  await publishNote(page, 0, 'Pair on reviews')
  await publishNote(page, 1, 'Late meetings')
  await publishNote(page, 2, 'Zebra-canary-story-title')

  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-retro-open').click()
  await page.getByTestId('poker-retro-board').selectOption({ label: 'Sprint 12' })
  await expect(page.getByTestId('poker-retro-item')).toHaveCount(3)
  const axe = await new AxeBuilder({ page }).withTags(wcag).analyze()
  expect(axe.violations).toEqual([])
  await page.getByTestId('poker-retro-item').nth(1).uncheck()
  await page.getByTestId('poker-retro-add').click()
  await expect(page.getByTestId('poker-stories')).toContainText('Pair on reviews')
  await expect(page.getByTestId('poker-stories')).toContainText('Zebra-canary-story-title')
  await expect(page.getByTestId('poker-stories')).not.toContainText('Late meetings')
  expect(frames.length).toBeGreaterThan(0)
  expect(frames.join('')).not.toContain('Zebra-canary-story-title')
  expect(errors).toEqual([])
})

async function openRoomStories(page: import('@playwright/test').Page) {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-retro-open').click()
}

test('the open actions of a board come first and all three reach the room', async ({ page }) => {
  await createBoard(page, {
    template: 'start-stop-continue',
    name: 'Ann',
    title: 'Actions board',
    oneFacilitator: true,
  })
  await page.getByTestId('btn-actions').click()
  for (const text of ['Write the runbook', 'Fix the flaky test', 'Book the review']) {
    await page.getByTestId('action-text').fill(text)
    await page.getByTestId('action-add').click()
  }
  await page.keyboard.press('Escape')
  await openRoomStories(page)
  await page.getByTestId('poker-retro-board').selectOption({ label: 'Actions board' })
  await expect(page.getByTestId('poker-retro-item')).toHaveCount(3)
  await expect(page.getByTestId('poker-retro-group-actions')).toBeVisible()
  await page.getByTestId('poker-retro-add').click()
  for (const text of ['Write the runbook', 'Fix the flaky test', 'Book the review'])
    await expect(page.getByTestId('poker-stories')).toContainText(text)
})

test('a board with a passcode is read with the passcode this device remembers', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann', title: 'Guarded', passcode: 'Secret-pass-1' })
  await publishNote(page, 0, 'Behind a passcode')
  await openRoomStories(page)
  await page.getByTestId('poker-retro-board').selectOption({ label: 'Guarded' })
  await expect(page.getByTestId('poker-retro-item')).toHaveCount(1)
  await expect(page.getByTestId('poker-retro-locked')).toHaveCount(0)
})

test('a board with no local copy is read from the live board', async ({ page, context }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann', title: 'Away', oneFacilitator: true })
  await publishNote(page, 0, 'Only on the relay')
  // The board stays open in this tab (so the relay holds it); the room tab has no local copy of it.
  const room = await context.newPage()
  await room.goto('/new?kind=poker')
  await room.evaluate(
    () =>
      new Promise<void>((ok) => {
        const r = indexedDB.deleteDatabase('retroboard-replica')
        r.onsuccess = r.onerror = r.onblocked = () => ok()
      }),
  )
  await room.getByTestId('poker-start-action').click()
  await expect(room.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await room.getByTestId('poker-stories-open').click()
  await room.getByTestId('poker-retro-open').click()
  await room.getByTestId('poker-retro-board').selectOption({ label: 'Away' })
  await expect(room.getByTestId('poker-retro-item')).toHaveCount(1, { timeout: 15_000 })
})

async function importTickets(page: import('@playwright/test').Page) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-tickets').click()
  await page
    .getByTestId('tickets-paste')
    .fill(Array.from({ length: 3 }, (_, i) => `PROJ-${i + 1} Ticket ${i + 1}`).join('\n'))
  await page.getByTestId('tickets-go').click()
  await expect(page.getByTestId('tickets-done')).toBeVisible()
  await page.keyboard.press('Escape')
}

/** The room keeps an estimate for the second story (one voter: Reveal, then Use) and sends it to the board of the library. */
async function keepAndSend(room: import('@playwright/test').Page) {
  await room.getByTestId('poker-stories-open').click()
  await room.getByTestId('poker-retro-open').click()
  await room.getByTestId('poker-retro-board').selectOption({ index: 1 })
  await expect(room.getByTestId('poker-retro-item')).toHaveCount(3)
  await room.getByTestId('poker-retro-add').click()
  await room.getByTestId('poker-story-select').nth(1).click()
  await room.keyboard.press('Escape')
  await room.locator('.pick').nth(4).click()
  await room.getByTestId('poker-reveal').click()
  await room.getByTestId('poker-use').click()
  await room.getByTestId('poker-stories-open').click()
  await room.getByTestId('poker-back-menu').click()
  await settle(room) // contrast on settled frames: the dialog fades in
  expect((await new AxeBuilder({ page: room }).withTags(wcag).analyze()).violations).toEqual([])
  await room.getByTestId('poker-back-board').selectOption({ index: 1 })
  await room.getByTestId('poker-back-send').click()
  await expect(room.getByTestId('poker-back-sent')).toBeVisible()
}

async function startPhase(page: import('@playwright/test').Page) {
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-estimate').click()
  await page.getByTestId('estimate-go').click()
  await expect(page.getByTestId('estimation')).toBeVisible()
}

/** The cards kept on a board, by note: the notes are not on the page while the estimation phase is (the badges come back with them). */
const kept = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const app = (
      document.querySelector('#__nuxt') as unknown as {
        __vue_app__?: {
          config: { globalProperties: { $pinia: { _s: Map<string, { estimates: Record<string, unknown> }> } } }
        }
      }
    ).__vue_app__
    return Object.keys(app?.config.globalProperties.$pinia._s.get('estimation')?.estimates ?? {}).length
  })

async function newRoom(page: import('@playwright/test').Page) {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
}

test('the estimates of a room come back to the board in its estimation phase, as badges on its notes', async ({
  page,
  context,
}) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, title: 'Sprint 13' })
  await importTickets(page)
  await startPhase(page)
  const room = await context.newPage()
  await newRoom(room)
  await keepAndSend(room)
  await expect.poll(() => kept(page)).toBe(1)
})

test('a board that has not started its estimation keeps the estimates waiting and says so', async ({
  page,
  context,
}) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, title: 'Sprint 15' })
  await importTickets(page)
  const room = await context.newPage()
  await newRoom(room)
  await keepAndSend(room)
  await expect(page.getByText(/Estimates from a room are waiting|estimations d'une salle attendent/)).toBeVisible()
  await startPhase(page)
  await expect.poll(() => kept(page)).toBe(1)
})

test('a board the person cannot write says so and offers the export', async ({ page, browser }) => {
  await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, title: 'Sprint 14', keepShare: true })
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  await importTickets(page)
  await startPhase(page)
  // Another browser opens the board with the participant link, and the tab that holds the facilitator link goes away: this one cannot write.
  const context = await browser.newContext()
  // That person keeps the boards they join: the room can then send to this one.
  await context.addInitScript(() =>
    localStorage.setItem(
      'retroboard:settings',
      JSON.stringify({ uiMode: 'advanced', defaultTheme: 'studio', saveJoinedBoards: true }),
    ),
  )
  const guest = await context.newPage()
  await guest.goto(link)
  await enterName(guest, 'Gus')
  await expect(guest.getByTestId('estimation')).toBeVisible()
  await page.close()
  const room = await context.newPage()
  await newRoom(room)
  await keepAndSend(room)
  await expect(guest.getByTestId('poker-back-export')).toBeVisible()
  expect(await kept(guest)).toBe(0)
  await context.close()
})
