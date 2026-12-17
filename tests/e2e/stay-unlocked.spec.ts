import { type BrowserContext, type Page, expect, test } from '@playwright/test'
import { axe, createBoard } from './helpers'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const PASSWORD = 'correct horse battery staple'

/** Change sync-ux, group 6: "Stay unlocked on this device" is an explicit opt-in that survives a reload, and off locks again. */
async function stubPicker(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    ;(window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker =
      async () => (await navigator.storage.getDirectory()).getDirectoryHandle('SyncFolder', { create: true })
  })
}

async function openSync(page: Page) {
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('sync-section').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('sync-section')).toBeVisible()
}

test('a reload stays unlocked once the person asked for it, and turning it off locks again', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName === 'webkit', "Playwright's WebKit has no origin private file system in its ephemeral contexts")
  test.setTimeout(120_000)
  await stubPicker(context)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: 'Stay unlocked' })
  await openSync(page)
  await page.getByTestId('sync-choose').click()
  await page.getByTestId('sync-password').fill(PASSWORD)
  await page.getByTestId('sync-password-confirm').fill(PASSWORD)
  await page.getByTestId('sync-create').click()
  await page.getByTestId('sync-ack-stored').check()
  await page.getByTestId('sync-ack-understand').check()
  await page.getByTestId('sync-start').click()
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })

  // Off by default: a reload asks for the password.
  const toggle = page.getByTestId('sync-stay-switch')
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await page.reload()
  await openSync(page)
  await expect(page.getByTestId('sync-unlock-form')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('sync-unlock-secret').fill(PASSWORD)
  await page.getByTestId('sync-unlock').click()
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })

  // The trade-off is stated before anything is kept.
  await toggle.click()
  await expect(
    page
      .getByRole('dialog')
      .filter({ hasText: /navigateur|browser/ })
      .last(),
  ).toBeVisible()
  expect((await axe(page).withTags(WCAG).analyze()).violations).toEqual([])
  await page.getByTestId('confirm').click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await page.reload()
  await openSync(page)
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 20_000 })
  await expect(page.getByTestId('sync-unlock-form')).toHaveCount(0)
  // Nothing readable is kept: no password, and the stored key is sealed.
  const stored = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open('retroboard-sync')
        open.onsuccess = () => {
          const get = open.result.transaction('state').objectStore('state').get('stay-unlocked')
          get.onsuccess = () => resolve(JSON.stringify(get.result))
        }
      }),
  )
  expect(stored).toContain('sealed')
  expect(stored).not.toContain('correct horse')

  await page.getByTestId('sync-stay-switch').click()
  await expect(page.getByTestId('sync-stay-switch')).toHaveAttribute('aria-checked', 'false')
  await page.reload()
  await openSync(page)
  await expect(page.getByTestId('sync-unlock-form')).toBeVisible({ timeout: 20_000 })
})
