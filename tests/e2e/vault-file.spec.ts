import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import { axe, createBoard, noteByText, publishNote } from './helpers'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const WEBKIT_NO_OPFS =
  "Playwright's WebKit has no origin private file system in its ephemeral contexts, so the folder stub has nothing to hand out"
const PASSWORD = 'correct horse battery staple'
const TITLE = 'CANARY-title-7f3a'
const NOTE = 'CANARY-note-91bc'

/**
 * Change sync-ux, group 4: the sealed vault file. The first browser holds a vault in a folder (the picker is stubbed with the origin
 * private file system, as in `folder-sync`), saves it as a `.rbv` file by the share sheet (stubbed both ways) and the second browser, which
 * has no vault at all, opens it with the password and finds the library and the board.
 */
async function stubPicker(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    ;(window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle('SyncFolder', { create: true })
  })
}

/** A share sheet that can share files and keeps what it was given in `window.__shared`. */
async function stubShare(ctx: BrowserContext, mode: 'files' | 'none' | 'closed') {
  await ctx.addInitScript((m) => {
    const nav = navigator as unknown as Record<string, unknown>
    if (m === 'none') {
      nav.share = undefined
      nav.canShare = undefined
      return
    }
    nav.canShare = () => true
    nav.share = async (data: { files: File[] }) => {
      if (m === 'closed') throw Object.assign(new Error('closed'), { name: 'AbortError' })
      const bytes = new Uint8Array(await data.files[0]!.arrayBuffer())
      ;(window as unknown as { __shared: { name: string; bytes: number[] } }).__shared = {
        name: data.files[0]!.name,
        bytes: [...bytes],
      }
    }
  }, mode)
}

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

test('the vault is saved by the share sheet, and a device with no vault opens it with the password', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(120_000)
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubPicker(ctxA)
  await stubShare(ctxA, 'files')
  const a = await ctxA.newPage()
  await createBoard(a, { template: 'start-stop-continue', name: 'Alice', title: TITLE })
  await publishNote(a, 0, NOTE)
  await connectVault(a)

  await expect(a.getByTestId('sync-file-last')).toContainText(/Aucun fichier|No file/)
  await a.getByTestId('sync-file-save').click()
  await expect
    .poll(() => a.evaluate(() => (window as unknown as { __shared?: unknown }).__shared !== undefined))
    .toBe(true)
  const shared = await a.evaluate(() => (window as unknown as { __shared: { name: string; bytes: number[] } }).__shared)
  expect(shared.name).toMatch(/^retroboard-\d{4}-\d{2}-\d{2}\.rbv$/)
  const file = Buffer.from(shared.bytes)
  expect(file.subarray(0, 4).toString()).toBe('RBVF')
  // Nothing readable in the file, whatever the encoding.
  for (const canary of [TITLE, NOTE]) {
    expect(file.toString('latin1').toLowerCase()).not.toContain(canary.toLowerCase())
    expect(file.toString('utf16le')).not.toContain(canary)
    expect(file.toString('latin1')).not.toContain(Buffer.from(canary).toString('base64').slice(0, 12))
  }
  await expect(a.getByTestId('sync-file-last')).toContainText(/Dernier fichier|Last file/)
  expect((await axe(a).withTags(WCAG).analyze()).violations).toEqual([])

  // A second browser with no vault: a damaged file is refused, a wrong password is refused, the right one brings the boards.
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const b = await ctxB.newPage()
  await b.goto('/new')
  await openSync(b)
  await b
    .getByTestId('sync-file-input')
    .setInputFiles({ name: 'cut.rbv', mimeType: 'application/octet-stream', buffer: file.subarray(0, file.length - 5) })
  await expect(b.getByTestId('sync-error')).toBeVisible()
  await expect(b.getByTestId('sync-file-form')).toHaveCount(0)
  await b
    .getByTestId('sync-file-input')
    .setInputFiles({ name: 'x.rbv', mimeType: 'application/octet-stream', buffer: file })
  await expect(b.getByTestId('sync-file-form')).toBeVisible()
  expect((await axe(b).withTags(WCAG).analyze()).violations).toEqual([])
  await b.getByTestId('sync-file-secret').fill('not the right password')
  await b.getByTestId('sync-file-open').click()
  await expect(b.getByTestId('sync-error')).toBeVisible({ timeout: 20_000 })
  await b.getByTestId('sync-file-secret').fill(PASSWORD)
  await b.getByTestId('sync-file-open').click()
  await expect(b.getByTestId('sync-file-form')).toHaveCount(0, { timeout: 30_000 })

  await b.keyboard.press('Escape')
  await b.goto('/boards')
  const row = b.locator('[data-testid^="library-row-"]').filter({ hasText: TITLE })
  await expect(row).toBeVisible({ timeout: 15_000 })
  await row
    .getByRole('link', { name: new RegExp(TITLE) })
    .first()
    .click()
  await expect(noteByText(b, NOTE)).toBeVisible({ timeout: 20_000 })
  await ctxA.close()
  await ctxB.close()
})

test('without a share sheet the file is downloaded, and a closed sheet saves nothing', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(90_000)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  await stubPicker(ctx)
  await stubShare(ctx, 'none')
  const page = await ctx.newPage()
  await page.goto('/new')
  await connectVault(page)
  const download = page.waitForEvent('download')
  await page.getByTestId('sync-file-save').click()
  expect((await download).suggestedFilename()).toMatch(/\.rbv$/)
  await expect(page.getByTestId('sync-file-last')).toContainText(/Dernier fichier|Last file/)
  await ctx.close()

  const ctxClosed = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubPicker(ctxClosed)
  await stubShare(ctxClosed, 'closed')
  const closed = await ctxClosed.newPage()
  await closed.goto('/new')
  await connectVault(closed)
  await closed.getByTestId('sync-file-save').click()
  await expect(closed.getByTestId('sync-file-save')).toBeEnabled()
  await expect(closed.getByTestId('sync-file-last')).toContainText(/Aucun fichier|No file/)
  await ctxClosed.close()
})

test('a file of another vault is refused when a vault is connected, and the sheet offers the file path on a phone-like browser', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(90_000)
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubPicker(ctxA)
  await stubShare(ctxA, 'files')
  const a = await ctxA.newPage()
  await a.goto('/new')
  await connectVault(a)
  await a.getByTestId('sync-file-save').click()
  await expect
    .poll(() => a.evaluate(() => (window as unknown as { __shared?: unknown }).__shared !== undefined))
    .toBe(true)
  const file = Buffer.from(
    await a.evaluate(() => (window as unknown as { __shared: { bytes: number[] } }).__shared.bytes),
  )

  // Another browser has its own vault in its own folder: the first one's file belongs to a different vault.
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubPicker(ctxB)
  const b = await ctxB.newPage()
  await b.goto('/new')
  await connectVault(b)
  await b
    .getByTestId('sync-file-input')
    .setInputFiles({ name: 'other.rbv', mimeType: 'application/octet-stream', buffer: file })
  await expect(b.getByTestId('sync-error')).toBeVisible()
  await expect(b.getByTestId('sync-file-form')).toHaveCount(0)
  await ctxA.close()
  await ctxB.close()

  // A browser without a folder picker (Safari, a phone): the sheet offers the file path.
  const ctxP = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctxP.addInitScript(() => {
    delete (window as unknown as Record<string, unknown>).showDirectoryPicker
  })
  const p = await ctxP.newPage()
  await p.goto('/new')
  await p.getByTestId('btn-profile').click()
  await p.getByTestId('sync-open-sheet').click()
  await expect(p.getByTestId('sync-path-file')).toBeVisible()
  await expect(p.getByTestId('sync-path-folder')).toHaveCount(0)
  expect((await axe(p).withTags(WCAG).analyze()).violations).toEqual([])
  await p
    .getByTestId('sync-file-input')
    .setInputFiles({ name: 'x.rbv', mimeType: 'application/octet-stream', buffer: file })
  await expect(p.getByTestId('sync-file-form')).toBeVisible()
  await ctxP.close()
})

test('a poker room rides in the sealed vault file: a device with no vault opens it with the password and finds the room and its story', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(150_000)
  const STORY = 'CANARY-story-c3d9'
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubPicker(ctxA)
  await stubShare(ctxA, 'files')
  const a = await ctxA.newPage()
  await a.goto('/new?kind=poker')
  await a.getByTestId('poker-start-action').click()
  await a.getByTestId('name-input').fill('Ann')
  await a.getByTestId('name-save').click()
  await expect(a.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-story-title').fill(STORY)
  await a.getByTestId('poker-story-add').click()
  await expect(a.getByTestId('poker-story')).toHaveCount(1)
  await a.keyboard.press('Escape')
  await a.goto('/new')
  await connectVault(a)
  await a.getByTestId('sync-now').click()
  await expect(a.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })
  await a.getByTestId('sync-file-save').click()
  await expect
    .poll(() => a.evaluate(() => (window as unknown as { __shared?: unknown }).__shared !== undefined))
    .toBe(true)
  const shared = await a.evaluate(() => (window as unknown as { __shared: { name: string; bytes: number[] } }).__shared)
  const file = Buffer.from(shared.bytes)
  expect(file.toString('latin1').toLowerCase()).not.toContain(STORY.toLowerCase())

  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const b = await ctxB.newPage()
  await b.goto('/new')
  await openSync(b)
  await b
    .getByTestId('sync-file-input')
    .setInputFiles({ name: 'x.rbv', mimeType: 'application/octet-stream', buffer: file })
  await b.getByTestId('sync-file-secret').fill(PASSWORD)
  await b.getByTestId('sync-file-open').click()
  await expect(b.getByTestId('sync-file-form')).toHaveCount(0, { timeout: 30_000 })
  await b.keyboard.press('Escape')
  await b.goto('/boards')
  const row = b.locator('[data-testid^="library-row-"]').first()
  await expect(row.locator('[data-testid^="library-kind-"]')).toBeVisible({ timeout: 15_000 })
  await row.getByRole('link').first().click()
  await expect(b).toHaveURL(/\/poker\/room#/)
  const name = b.getByTestId('name-input')
  if (
    await name.waitFor({ timeout: 4_000 }).then(
      () => true,
      () => false,
    )
  ) {
    await name.fill('Ann')
    await b.getByTestId('name-save').click()
  }
  await expect(b.getByTestId('poker-status')).toHaveAttribute('data-status', 'live', { timeout: 20_000 })
  await b.getByTestId('poker-stories-open').click()
  await expect(b.getByTestId('poker-story')).toContainText(STORY, { timeout: 20_000 })
  await ctxA.close()
  await ctxB.close()
})
