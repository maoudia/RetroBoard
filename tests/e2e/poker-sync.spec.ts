import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { barTool, participantLink, wcag } from './poker-room'

/**
 * A poker room in the vault (change scrum-poker, task 6.2): the room is a library entry of the person who made it and its sealed events are a board
 * stream, so a second computer on the same synced folder lists it and opens it with its stories. Nothing readable reaches the folder: the title of a
 * story is a canary. Headless browsers cannot show the folder picker, so it is stubbed with a folder of the origin private file system (as in
 * `folder-sync.spec.ts`), and the user's sync client is a function that copies the files.
 */
const WEBKIT_NO_OPFS = "Playwright's WebKit has no origin private file system in its ephemeral contexts"
const PASSWORD = 'correct horse battery staple'
const STORY = 'CANARY-story-4b1e'

async function stubPicker(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    ;(window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle('SyncFolder', { create: true })
  })
}

interface FolderFile {
  path: string
  b64: string
}
const readFolder = (page: Page) =>
  page.evaluate(async (): Promise<FolderFile[]> => {
    const out: FolderFile[] = []
    const walk = async (dir: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
      for await (const [entry, handle] of (
        dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }
      ).entries()) {
        if (handle.kind === 'directory') {
          await walk(handle as FileSystemDirectoryHandle, `${prefix}${entry}/`)
          continue
        }
        const bytes = new Uint8Array(await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer())
        let bin = ''
        for (const b of bytes) bin += String.fromCharCode(b)
        out.push({ path: `${prefix}${entry}`, b64: btoa(bin) })
      }
    }
    try {
      await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('SyncFolder'), '')
    } catch {
      /* no folder yet */
    }
    return out
  })
const writeFolder = (page: Page, files: FolderFile[]) =>
  page.evaluate(async (list) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('SyncFolder', { create: true })
    for (const f of list) {
      let dir = root
      const parts = f.path.split('/')
      const file = parts.pop()!
      for (const p of parts) dir = await dir.getDirectoryHandle(p, { create: true })
      const w = await (await dir.getFileHandle(file, { create: true })).createWritable()
      await w.write(Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)))
      await w.close()
    }
  }, files)

const status = (page: Page) => page.getByTestId('sync-status')
async function openSync(page: Page) {
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('sync-section').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('sync-section')).toBeVisible()
}

test('a poker room syncs through the vault: the second computer lists it and opens it with its stories, and the folder holds none of them in the clear', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName === 'webkit', WEBKIT_NO_OPFS)
  test.setTimeout(180_000)
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  await stubPicker(ctxA)
  await stubPicker(ctxB)
  const a = await ctxA.newPage()
  const b = await ctxB.newPage()

  // A makes a room with a story and plays nothing more: the room is listed and its events are in the browser's replica.
  await a.goto('/poker')
  await a.getByTestId('poker-start-action').click()
  await a.getByTestId('name-input').fill('Ann')
  await a.getByTestId('name-save').click()
  await expect(a.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-story-title').fill(STORY)
  await a.getByTestId('poker-story-add').click()
  await expect(a.getByTestId('poker-story')).toHaveCount(1)
  await a.keyboard.press('Escape')
  await a.getByTestId('poker-card-3').check({ force: true })
  await expect(a.getByTestId('poker-reveal')).toBeVisible()

  await a.goto('/new')
  await openSync(a)
  await a.getByTestId('sync-choose').click()
  await a.getByTestId('sync-password').fill(PASSWORD)
  await a.getByTestId('sync-password-confirm').fill(PASSWORD)
  await a.getByTestId('sync-create').click()
  await expect(a.getByTestId('sync-recovery-key')).toBeVisible({ timeout: 20_000 })
  await a.getByTestId('sync-ack-stored').check()
  await a.getByTestId('sync-ack-understand').check()
  await a.getByTestId('sync-start').click()
  await expect(status(a)).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })
  await expect
    .poll(async () => (await readFolder(a)).filter((f) => f.path.endsWith('.rbs')).length, { timeout: 15_000 })
    .toBeGreaterThan(2)

  // Nothing readable in any path or byte of the folder: not the title of the story, nor the room's link.
  const files = await readFolder(a)
  const everything =
    files.map((f) => Buffer.from(f.b64, 'base64').toString('latin1')).join('\n') + files.map((f) => f.path).join('\n')
  expect(everything.toLowerCase()).not.toContain(STORY.toLowerCase())
  expect(everything).not.toContain('poker')

  // The second computer connects the same folder, lists the room and opens it from the library: the story is there though the relay holds nothing.
  await b.goto('/new')
  await writeFolder(b, files)
  await openSync(b)
  await b.getByTestId('sync-choose').click()
  await b.getByTestId('sync-unlock-secret').fill(PASSWORD)
  await b.getByTestId('sync-unlock').click()
  await expect(status(b)).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })
  // The first pass brought the library; the next one brings the sealed events of the room it lists (a kept-offline entry is a stream of its own).
  await b.getByTestId('sync-now').click()
  await expect(status(b)).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })
  await b.keyboard.press('Escape')
  await b.goto('/boards')
  const row = b.locator('[data-testid^="library-row-"]').filter({ hasText: /Poker/ })
  await expect(row).toBeVisible({ timeout: 15_000 })
  await expect(row.locator('[data-testid^="library-kind-"]')).toBeVisible()
  await row.getByRole('link', { name: /Poker/ }).first().click()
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

test('the room has the sync shield of the product in its bar', async ({ page }) => {
  await page.goto('/poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  const shield = await barTool(page, 'sync-shield')
  await expect(shield).toBeVisible()
  await expect(shield).toHaveAccessibleName(/./)
})

test('the sync nudge follows the first room, once: "Not now" stays dismissed, and a joiner is never nudged', async ({
  browser,
  page,
  context,
}) => {
  await context.addInitScript(() => localStorage.setItem('retroboard:sync-nudge-delay', '0'))
  await page.route('**/providers.json', (route) => route.fulfill({ json: {} }))
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await expect(page.getByTestId('sync-nudge')).toBeVisible()
  expect((await new AxeBuilder({ page }).withTags(wcag).analyze()).violations).toEqual([])
  const joiner = await browser.newContext({ ...test.info().project.use })
  await joiner.addInitScript(() => localStorage.setItem('retroboard:sync-nudge-delay', '0'))
  const bob = await joiner.newPage()
  await bob.goto(participantLink(page))
  await bob.getByTestId('name-input').fill('Bob')
  await bob.getByTestId('name-save').click()
  await expect(bob.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await bob.waitForTimeout(500)
  await expect(bob.getByTestId('sync-nudge')).toHaveCount(0)
  await joiner.close()
  await page.getByTestId('sync-nudge-later').click()
  await expect(page.getByTestId('sync-nudge')).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.waitForTimeout(500)
  await expect(page.getByTestId('sync-nudge')).toHaveCount(0)
})
