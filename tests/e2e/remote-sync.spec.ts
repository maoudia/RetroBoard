import { randomBytes } from 'node:crypto'
import { type APIRequestContext, type Page, expect, test } from '@playwright/test'
import { axe, createBoard, noteByText, publishNote } from './helpers'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const PASSWORD = 'correct horse battery staple'
const TITLE = 'CANARY-title-7f3a'
const NOTE = 'CANARY-note-91bc'
const FAKE = `http://127.0.0.1:${process.env.E2E_GRAPH_PORT ?? 8789}`

/**
 * Change user-drive-storage, groups 4 to 9: a vault in each other place, against fake servers (tests/e2e/support). Each place is
 * connected from the settings, gets a vault and a board, and a second browser with the same details finds both. Only real
 * servers and accounts prove the rest (docs/owner-checks.md; WebDAV and S3 also run against rclone, apps/web/test/remote-live.test.ts).
 */
const control = async (request: APIRequestContext, body: Record<string, unknown>) =>
  (await request.post(`${FAKE}/__fake/control`, { data: body })).json()
const unique = () => randomBytes(5).toString('hex')

async function openSync(page: Page) {
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('sync-section').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('sync-section')).toBeVisible()
}

async function fillForm(page: Page, kind: string, fields: Record<string, string>) {
  await page.getByTestId('sync-remote-toggle').click()
  await page.getByTestId(`sync-remote-${kind}`).click()
  for (const [key, value] of Object.entries(fields)) await page.getByTestId(`sync-field-${key}`).fill(value)
}

async function createVault(page: Page) {
  await expect(page.getByTestId('sync-create-form')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('sync-password').fill(PASSWORD)
  await page.getByTestId('sync-password-confirm').fill(PASSWORD)
  await page.getByTestId('sync-create').click()
  await expect(page.getByTestId('sync-recovery-key')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('sync-ack-stored').check()
  await page.getByTestId('sync-ack-understand').check()
  await page.getByTestId('sync-start').click()
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 30_000 })
}

async function unlock(page: Page) {
  await expect(page.getByTestId('sync-unlock-form')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('sync-unlock-secret').fill(PASSWORD)
  await page.getByTestId('sync-unlock').click()
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-status', 'synced', { timeout: 30_000 })
}

/** Nothing readable is in the place: no title, note or password in any name or object. */
async function expectSealed(request: APIRequestContext, space: string) {
  const { objects } = (await control(request, { action: 'space', account: space })) as {
    objects: { path: string; text: string }[]
  }
  expect(objects.map((o) => o.path)).toContain('info.json')
  expect(objects.some((o) => o.path.startsWith('s/'))).toBe(true)
  const all = objects.map((o) => `${o.path}\n${o.text}`).join('\n')
  for (const secret of [TITLE, NOTE, PASSWORD]) expect(all).not.toContain(secret)
}

interface Place {
  readonly name: string
  /** Connects from the open sync section. */
  connect(page: Page, id: string): Promise<void>
  space(id: string): string
}

const PLACES: readonly Place[] = [
  {
    name: 'a WebDAV folder',
    async connect(page, id) {
      await fillForm(page, 'webdav', { url: `${FAKE}/t/${id}/dav/vault`, username: 'ann', password: 'app-password' })
      await page.getByTestId('sync-remote-connect').click()
    },
    space: (id) => `dav:${id}`,
  },
  {
    name: 'an S3 bucket',
    async connect(page, id) {
      await fillForm(page, 's3', {
        endpoint: FAKE,
        region: 'eu-west-3',
        bucket: `bucket-${id}`,
        accessKeyId: 'AKIAFAKE',
        secretAccessKey: 'secret',
      })
      await page.getByTestId('sync-remote-connect').click()
    },
    space: (id) => `s3:bucket-${id}`,
  },
  {
    name: 'an HTTP store',
    async connect(page, id) {
      await fillForm(page, 'http', {
        url: `${FAKE}/t/${id}/store`,
        header: 'Authorization',
        token: 'Bearer secret-token',
      })
      await page.getByTestId('sync-remote-connect').click()
    },
    space: (id) => `store:${id}`,
  },
  {
    name: 'a private GitHub repository',
    async connect(page, id) {
      await fillForm(page, 'github', { repository: `ann/${id}`, token: 'github_pat_fake' })
      await page.getByTestId('sync-remote-connect').click()
    },
    space: (id) => `github:ann/${id}`,
  },
]

for (const place of PLACES) {
  test(`${place.name}: connect, make the vault, and a second browser finds the board`, async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(120_000)
    const id = unique()
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: TITLE })
    await publishNote(page, 0, NOTE)
    await openSync(page)
    await place.connect(page, id)
    await createVault(page)
    await expectSealed(request, place.space(id))

    const ctx = await browser.newContext()
    const other = await ctx.newPage()
    await other.goto('/new')
    await openSync(other)
    await place.connect(other, id)
    await unlock(other)
    // A reload keeps the place and asks for the password again.
    await other.goto('/boards')
    await expect(other.getByTestId('library')).toContainText(TITLE, { timeout: 30_000 })
    await other.reload()
    await other.getByTestId('library').getByRole('link', { name: TITLE, exact: true }).click()
    await expect(noteByText(other, NOTE)).toBeVisible({ timeout: 30_000 })
    await ctx.close()
  })
}

for (const service of [
  { id: 'dropbox', name: 'Dropbox' },
  { id: 'gdrive', name: 'Google Drive' },
] as const) {
  test(`${service.name}: sign in, make the vault, and disconnect`, async ({ page, request }) => {
    test.setTimeout(120_000)
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: TITLE })
    await publishNote(page, 0, NOTE)
    await page.goto('/boards')
    await page.goto('/new')
    await openSync(page)
    await page.getByTestId('sync-remote-toggle').click()
    await page.getByTestId(`sync-remote-${service.id}`).click()
    await createVault(page)
    // Nothing of the redirect stays in the address bar.
    expect(page.url()).not.toMatch(/code=|access_token/)
    await expectSealed(request, service.id)
    await page.getByTestId('sync-disconnect').click()
    await page.getByTestId('confirm').click()
    await expect(page.getByTestId('sync-status')).toHaveCount(0)
  })
}

test('a public repository and an unreachable server are refused with a reason, and the forms are accessible', async ({
  page,
  request,
}) => {
  const id = unique()
  await control(request, { action: 'public', account: `ann/${id}` })
  await page.goto('/new')
  await openSync(page)
  await fillForm(page, 'github', { repository: `ann/${id}`, token: 'github_pat_fake' })
  expect((await axe(page).withTags(WCAG).analyze()).violations).toEqual([])
  await page.getByTestId('sync-remote-connect').click()
  await expect(page.getByTestId('sync-error')).toContainText(/N’importe qui|Anyone/i, { timeout: 20_000 })
  await expect(page.getByTestId('sync-create-form')).toHaveCount(0)
  await page.getByTestId('sync-remote-webdav').click()
  await page.getByTestId('sync-field-url').fill(`${FAKE}/nocors/dav`)
  await page.getByTestId('sync-field-username').fill('ann')
  await page.getByTestId('sync-field-password').fill('x')
  await page.getByTestId('sync-remote-connect').click()
  await expect(page.getByTestId('sync-error')).toContainText(/CORS/, { timeout: 20_000 })
})
