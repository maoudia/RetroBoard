import { type Browser, type BrowserContext, type Page, expect, test } from '@playwright/test'
import { axe, createBoard, noteByText, publishNote } from './helpers'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WEBKIT_NO_OPFS =
  "Playwright's WebKit has no origin private file system in its ephemeral contexts, so the folder stub has nothing to hand out"
const PASSWORD = 'correct horse battery staple'

/**
 * Change sync-ux, group 5: pairing without a platform. One browser holds a vault in a folder (the picker is stubbed with the origin
 * private file system); the other has no folder picker and no vault, and receives the boards through the code, and sends its own back.
 */
async function stubPicker(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    ;(window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle('SyncFolder', { create: true })
  })
}
const noPicker = (ctx: BrowserContext) =>
  ctx.addInitScript(() => {
    delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker
  })

async function openSync(page: Page) {
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('sync-section').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('sync-section')).toBeVisible()
}

async function connectVault(page: Page) {
  await openSync(page)
  await page.getByTestId('sync-choose').click()
  await page.getByTestId('sync-password').fill(PASSWORD)
  await page.getByTestId('sync-password-confirm').fill(PASSWORD)
  await page.getByTestId('sync-create').click()
  await expect(page.getByTestId('sync-recovery-key')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('sync-ack-stored').check()
  await page.getByTestId('sync-ack-understand').check()
  await page.getByTestId('sync-start').click()
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })
}

async function hostWithBoard(browser: Browser, title: string, note: string) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubPicker(ctx)
  const page = await ctx.newPage()
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title })
  await publishNote(page, 0, note)
  await connectVault(page)
  return { ctx, page }
}

async function showCode(page: Page) {
  await page.getByTestId('pair-add').click()
  await expect(page.getByTestId('pair-code')).toHaveText(/^\d{4} [a-z]+ [a-z]+ [a-z]+$/)
  return (await page.getByTestId('pair-code').textContent())!.trim()
}

async function openDevicePath(page: Page) {
  await page.goto('/')
  await openSync(page)
  await page.getByTestId('sync-open-sheet').click()
  await page.getByTestId('sync-path-device').click()
  await expect(page.getByTestId('pair-join')).toBeVisible()
}

const done = (page: Page) =>
  expect(page.getByTestId('pair-state')).toHaveAttribute('data-stage', 'done', { timeout: 30_000 })

test('a typed code brings the boards to a device with no vault, and its own board goes back', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(120_000)
  const a = await hostWithBoard(browser, 'Board of the laptop', 'note from the laptop')
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await noPicker(ctxB)
  const b = await ctxB.newPage()
  await createBoard(b, { template: 'start-stop-continue', name: 'Bob', title: 'Board of the phone' })

  const code = await showCode(a.page)
  expect((await axe(a.page).withTags(WCAG).analyze()).violations).toEqual([])
  await openDevicePath(b)
  await b.getByTestId('pair-input').fill('not a code')
  await b.getByTestId('pair-connect').click()
  await expect(b.getByTestId('pair-invalid')).toBeVisible()
  await b.getByTestId('pair-input').fill(code.toUpperCase())
  await b.getByTestId('pair-connect').click()
  await done(b)
  await done(a.page)
  await expect(b.getByTestId('pair-carry')).toContainText('SyncFolder')
  expect((await axe(b).withTags(WCAG).analyze()).violations).toEqual([])

  for (const page of [a.page, b]) {
    await page.goto('/boards')
    await expect(page.getByTestId('library')).toContainText('Board of the laptop', { timeout: 20_000 })
    await expect(page.getByTestId('library')).toContainText('Board of the phone', { timeout: 20_000 })
  }
  await b.getByTestId('library').getByRole('link', { name: 'Board of the laptop', exact: true }).click()
  await expect(noteByText(b, 'note from the laptop')).toBeVisible({ timeout: 20_000 })
  await a.ctx.close()
  await ctxB.close()
})

test('the QR link opens the sheet and pairs, and a wrong code pairs nothing', async ({ browser, browserName }) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(120_000)
  const a = await hostWithBoard(browser, 'Board of the laptop', 'note from the laptop')
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await noPicker(ctxB)
  const b = await ctxB.newPage()

  const code = await showCode(a.page)
  const [channel, first, second] = code.split(' ')
  await openDevicePath(b)
  await b.getByTestId('pair-input').fill(`${channel} ${first} ${second} ${second === 'zinc' ? 'yacht' : 'zinc'}`)
  await b.getByTestId('pair-connect').click()
  await expect(b.getByTestId('pair-state')).toHaveAttribute('data-stage', 'failed', { timeout: 30_000 })
  await expect(a.page.getByTestId('pair-state')).toHaveAttribute('data-stage', 'failed')

  await a.page.getByTestId('pair-again').click()
  await expect(a.page.getByTestId('pair-code')).not.toHaveText(code)
  const next = (await a.page.getByTestId('pair-code').textContent())!.trim()
  await b.goto(`/boards#pair=${next.replaceAll(' ', '-')}`)
  await done(b)
  expect(new URL(b.url()).hash).toBe('')
  await a.ctx.close()
  await ctxB.close()
})

test('a channel that drops resumes and ends with the whole library', async ({ browser, browserName }) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(150_000)
  const a = await hostWithBoard(browser, 'Board of the laptop', 'note from the laptop')
  const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await noPicker(ctxB)
  // No direct path in this test, so that every frame goes through the relay, which is unplugged once.
  await ctxB.addInitScript(() => {
    delete (window as unknown as { RTCPeerConnection?: unknown }).RTCPeerConnection
  })
  let sockets = 0
  await ctxB.routeWebSocket(/\/ws2\?/, (ws) => {
    const server = ws.connectToServer()
    const mine = ++sockets
    let frames = 0
    server.onMessage((message) => {
      // The first socket is cut after the handshake, in the middle of the transfer.
      if (mine === 1 && ++frames === 6) {
        void ws.close()
        return
      }
      ws.send(message)
    })
  })
  const b = await ctxB.newPage()

  const code = await showCode(a.page)
  await b.goto(`/boards#pair=${code.replaceAll(' ', '-')}`)
  await done(b)
  await done(a.page)
  expect(sockets).toBeGreaterThan(1)
  await b.goto('/boards')
  await expect(b.getByTestId('library')).toContainText('Board of the laptop', { timeout: 20_000 })
  await a.ctx.close()
  await ctxB.close()
})
