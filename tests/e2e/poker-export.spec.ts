import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { axe, setMode, settle } from './helpers'

/**
 * Export and report of a poker room (change poker-in-retroboard, tasks 4.2 and 4.3): the Export door of the room's bar, each format of a three-story
 * session, "Estimates only", the card by person that is off by default and off again after an export, Slack to its own origin only, and the
 * estimation report (on screen, saved, and sealed under a passphrase that opens it offline).
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const text = async (d: { createReadStream(): Promise<NodeJS.ReadableStream | null> }) =>
  Buffer.concat((await (await d.createReadStream())!.toArray()) as Buffer[]).toString('utf8')

/** One person plays three stories: 3 and 5 are kept as the estimate, the third is revealed and left without one. */
async function played(page: Page) {
  await page.goto('/poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('poker-name').fill('Ann')
  await page.getByTestId('poker-name-join').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-story-paste').fill('PAY-1: Pay by card\nRefund\nReceipt email')
  await page.getByTestId('poker-story-paste-add').click()
  await page.getByTestId('poker-story').nth(0).getByTestId('poker-story-select').click()
  // The testid of a card is its place in the deck (0 1 2 3 5 8 ...): 3, 5 and 8 are the places 3, 4 and 5.
  for (const [i, place] of [3, 4, 5].entries()) {
    await page.getByTestId(`poker-card-${place}`).check({ force: true })
    await page.getByTestId('poker-reveal').click()
    if (i < 2) {
      await expect(page.getByTestId('poker-use')).toBeVisible()
      await page.getByTestId('poker-use').click()
      await expect(page.getByTestId('poker-next')).toContainText(/Next story|Story suivante/)
      await page.getByTestId('poker-next').click()
      await expect(page.getByTestId('poker-round')).toHaveText(new RegExp(String(i + 2)))
    } else await expect(page.getByTestId('poker-use')).toBeVisible()
  }
}

const preview = (page: Page) => page.getByTestId('export-preview')

test('the room exports its estimates: the door, every format, estimates only, a card by person only on request, Slack to its own origin', async ({
  page,
}) => {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.message))
  const outside: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (/^https?:$/.test(u.protocol) && !['localhost', '127.0.0.1'].includes(u.hostname)) outside.push(r.url())
  })
  const hook = 'https://hooks.slack.com/services/T0123ABCD/B0456EFGH/s3cretT0ken123'
  const seen: string[] = []
  await page.route('https://hooks.slack.com/**', async (route) => {
    seen.push(route.request().postData() ?? '')
    await route.fulfill({
      status: 200,
      contentType: 'text/plain',
      headers: { 'access-control-allow-origin': '*' },
      body: 'ok',
    })
  })
  await played(page)

  // The bar has the door and the key of the boards opens it.
  await page.keyboard.press('Escape')
  await page.keyboard.press('e')
  await expect(page.getByTestId('export-dest-files')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('export-dest-files')).toBeHidden()
  await page.getByTestId('poker-export-open').click()
  await expect(page.getByTestId('export-dest-files')).toBeVisible()
  await expect(preview(page)).toContainText('PAY-1')
  await expect(preview(page)).toContainText('Refund')
  await expect(preview(page)).toContainText('Receipt email')
  await settle(page)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect(
      (await axe(page).exclude('[data-testid="file-preview-frame"]').withTags(wcag).analyze()).violations.map(
        (v) => v.id,
      ),
    ).toEqual([])
  }
  await setMode(page, 'advanced')

  // Markdown, CSV and JSON files of the whole session.
  const save = async (button: string) => {
    await page.getByTestId(button).click()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('file-preview-save').click()])
    return { name: download.suggestedFilename(), body: await text(download) }
  }
  const md = await save('export-md')
  expect(md.name).toMatch(/\.md$/)
  expect(md.body).toContain('## PAY-1 Pay by card')
  expect(md.body).not.toContain('Ann')
  const csv = await save('export-csv')
  expect(csv.name).toMatch(/\.csv$/)
  expect(csv.body.split('\n')[0]).toBe('"Issue key","Summary","Story Points","Rounds","Consensus"')
  expect(csv.body).toContain('"PAY-1","Pay by card","3"')
  expect(csv.body).toContain('"","Receipt email","","1"')
  const json = JSON.parse((await save('export-json')).body) as {
    kind: string
    stories: { estimate: string | null }[]
    participants: number
  }
  expect(json).toMatchObject({ kind: 'poker', participants: 1 })
  expect(json.stories.map((s) => s.estimate)).toEqual(['3', '5', null])

  // Estimates only: the story with no estimate is gone from the preview and from the file.
  await page.getByTestId('export-actions-only').check()
  await expect(preview(page)).not.toContainText('Receipt email')
  expect((await save('export-md')).body).not.toContain('Receipt email')
  await page.getByTestId('export-actions-only').uncheck()

  // Jira: the field name is the person's, and a story with no key is said.
  await page.getByTestId('export-dest-jira').click()
  await expect(page.getByTestId('export-poker-unkeyed')).toBeVisible()
  await page.getByTestId('export-poker-field').fill('Size')
  await expect(preview(page)).toContainText('"Size"')
  await page.getByTestId('export-poker-field').fill('')

  // A card by person is off by default, on for one export, and off again after it.
  await page.getByTestId('export-dest-files').click()
  const voters = page.getByTestId('export-poker-voters')
  await expect(voters).not.toBeChecked()
  await voters.check()
  await expect(preview(page)).toContainText('Ann')
  expect((await save('export-md')).body).toContain('Ann 3')
  await expect(voters).not.toBeChecked()
  await expect(preview(page)).not.toContainText('Ann')

  // Slack: the person's own webhook, and no origin other than the room's own and Slack's.
  await page.getByTestId('export-dest-slack').click()
  await page.getByTestId('slack-webhook').fill(hook)
  await page.getByTestId('slack-post').click()
  await expect.poll(() => seen.length).toBe(1)
  expect(JSON.parse(seen[0]!).text).toContain('PAY-1')
  expect(JSON.parse(seen[0]!).text).not.toContain('Ann')
  expect(outside.filter((u) => !u.startsWith('https://hooks.slack.com/'))).toEqual([])
  expect(problems).toEqual([])
})

test('the estimation report shows the estimates, saves as one file and seals under a passphrase that opens it offline', async ({
  page,
  context,
}) => {
  await played(page)
  await page.keyboard.press('Escape')
  await page.getByTestId('poker-export-open').click()
  await page.getByTestId('export-report').click()
  const report = page.getByTestId('poker-report')
  await expect(report).toContainText('Pay by card')
  await expect(page.getByTestId('poker-report-table')).toContainText('Refund')
  await expect(page.getByTestId('poker-kpi-participants')).toContainText('1')
  await expect(page.getByTestId('poker-report-trend')).toBeVisible()
  await expect(page.getByTestId('poker-report-parked')).toContainText('Receipt email')
  await settle(page)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect(
      (await axe(page).exclude('[data-testid="file-preview-frame"]').withTags(wcag).analyze()).violations.map(
        (v) => v.id,
      ),
    ).toEqual([])
  }

  const [plain] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByTestId('report-download').click()
      await page.getByTestId('file-preview-save').click()
    })(),
  ])
  const html = await text(plain)
  expect(html).toContain('Pay by card')
  expect(html).not.toMatch(/<script|src=|href=/i)
  await page.getByTestId('export-passphrase').fill('correct horse')
  const [sealed] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByTestId('report-download').click()
      await page.getByTestId('file-preview-save').click()
    })(),
  ])
  expect(sealed.suggestedFilename()).toMatch(/-report-\d{4}-\d{2}-\d{2}-encrypted\.html$/)
  const file = test.info().outputPath('poker-report-encrypted.html')
  await sealed.saveAs(file)
  expect(readFileSync(file, 'utf8')).not.toContain('Pay by card')

  // The sealed file opens with no network at all.
  const viewer = await context.newPage()
  const requests: string[] = []
  viewer.on('request', (r) => requests.push(r.url()))
  await context.setOffline(true)
  await viewer.goto(`file://${file}`)
  await viewer.locator('#w').fill('wrong')
  await viewer.getByRole('button').click()
  await expect(viewer.locator('#e')).toBeVisible()
  await viewer.locator('#w').fill('correct horse')
  await viewer.getByRole('button').click()
  await expect(viewer.locator('#o')).toContainText('Pay by card')
  expect(requests.filter((u) => !u.startsWith('file://'))).toEqual([])
  await context.setOffline(false)
})
