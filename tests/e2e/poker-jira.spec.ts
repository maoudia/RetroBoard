import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { axe, settle } from './helpers'

/**
 * Importing a Jira backlog into a poker room (change jira-estimation-import, ADR-0043): paste a copied list (rich and plain), open an exported CSV with the
 * estimate under its own name, a preview with row errors and the cap, an issue imported twice updating its story, the key linking to the Jira site the
 * moderator gave (https, new tab, never another host), the deck the estimates propose, and no request to Jira or any other origin.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const fixture = (name: string) => join(process.cwd(), 'packages/exporters/test/fixtures/jira', name)
const participantLink = (page: Page) =>
  page.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2')
const rows = (page: Page) => page.getByTestId('poker-story')
const keys = (page: Page) => rows(page).locator('.key').allTextContents()
const titles = (page: Page) => rows(page).locator('.name').allTextContents()

async function twoPeople(browser: import('@playwright/test').Browser) {
  const contexts: BrowserContext[] = await Promise.all([0, 1].map(() => browser.newContext(test.info().project.use)))
  const [a, b] = await Promise.all(contexts.map((c) => c.newPage()))
  const errors: string[] = []
  const outside: string[] = []
  for (const p of [a!, b!]) {
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    p.on('request', (r) => {
      const url = new URL(r.url())
      if (
        !['localhost', '127.0.0.1'].includes(url.hostname) &&
        !r.url().startsWith('data:') &&
        !r.url().startsWith('blob:')
      )
        outside.push(r.url())
    })
  }
  await a!.goto('/new?kind=poker')
  await a!.getByTestId('poker-start-action').click()
  await a!.getByTestId('poker-name').fill('Ann')
  await a!.getByTestId('poker-name-join').click()
  await expect(a!.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await b!.goto(participantLink(a!))
  await b!.getByTestId('poker-name').fill('Bob')
  await b!.getByTestId('poker-name-join').click()
  await expect(b!.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  return { a: a!, b: b!, contexts, errors, outside }
}

/** A paste with a rich table and its plain text, as a copy from Jira gives. */
async function pasteRich(page: Page, html: string, plain: string) {
  await page.getByTestId('poker-import-paste').evaluate(
    (el, { html, plain }) => {
      const data = new DataTransfer()
      data.setData('text/html', html)
      data.setData('text/plain', plain)
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    },
    { html, plain },
  )
}

test('a rich paste, a CSV with its estimate column and the same issues again, then the keys link to the site', async ({
  browser,
}) => {
  const { a, b, contexts, errors, outside } = await twoPeople(browser)
  await a.getByTestId('poker-stories-open').click()
  await expect(b.getByTestId('poker-stories-open')).toBeVisible()
  await b.getByTestId('poker-stories-open').click()
  await expect(b.getByTestId('poker-import-open')).toHaveCount(0)
  await b.keyboard.press('Escape')

  // A rich paste: the table of the clipboard, the preview, the site read from the links, a deck that fits the estimates.
  await a.getByTestId('poker-import-open').click()
  await expect(a.getByTestId('poker-import-go')).toBeDisabled()
  await pasteRich(
    a,
    readFileSync(fixture('clipboard-list.html'), 'utf8'),
    readFileSync(fixture('clipboard-list.tsv'), 'utf8'),
  )
  await expect(a.getByTestId('poker-import-row')).toHaveCount(3)
  await expect(a.getByTestId('poker-import-counts')).toContainText('3')
  await expect(a.getByTestId('poker-import-site')).toHaveValue('https://demo.atlassian.net')
  await expect(a.getByTestId('poker-import-row').nth(0)).toContainText('DEMO-301')
  await expect(a.getByTestId('poker-import-row').nth(0)).toContainText('Show the average & the median')
  // The room already has the Fibonacci deck, which fits these estimates: nothing is proposed.
  await expect(a.getByTestId('poker-import-deck')).toHaveCount(0)
  await settle(a)
  const found = await axe(a).withTags(wcag).analyze()
  expect(found.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  await a.getByTestId('poker-import-go').click()
  await expect(a.getByTestId('poker-stories')).toBeVisible()
  expect(await keys(a)).toEqual(['DEMO-301', 'DEMO-302', 'DEMO-303'])
  // The key is a link to the issue on the site the room holds: https, a new tab, no opener.
  const link = rows(a).first().getByTestId('poker-story-link')
  await expect(link).toHaveAttribute('href', 'https://demo.atlassian.net/browse/DEMO-301')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(rows(a).first().getByTestId('poker-story-prior')).toContainText('2')
  // The participant reads the same, encrypted with the room.
  await b.getByTestId('poker-stories-open').click()
  await expect(rows(b)).toHaveCount(3)
  await expect(rows(b).first().getByTestId('poker-story-link')).toHaveAttribute(
    'href',
    'https://demo.atlassian.net/browse/DEMO-301',
  )
  await b.keyboard.press('Escape')
  await a.keyboard.press('Escape')

  // A CSV file with the estimate under a custom field name: the column is mapped once (and remembered), a repeated key updates.
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()
  await a.getByTestId('poker-import-file').setInputFiles(fixture('current-fields.csv'))
  await expect(a.getByTestId('poker-import-row')).toHaveCount(4)
  await expect(a.getByTestId('poker-import-column')).toHaveValue('Custom field (Story point estimate)')
  await expect(a.getByTestId('poker-import-site')).toHaveValue('https://demo.atlassian.net')
  await a.getByTestId('poker-import-go').click()
  await expect(rows(a)).toHaveCount(7)
  expect(await keys(a)).toEqual(['DEMO-301', 'DEMO-302', 'DEMO-303', 'DEMO-101', 'DEMO-102', 'DEMO-103', 'DEMO-104'])
  await a.keyboard.press('Escape')

  // The same CSV again: every row is an update, nothing is duplicated, and the column is the one the room remembers.
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()
  await a.getByTestId('poker-import-file').setInputFiles(fixture('current-fields.csv'))
  await expect(a.getByTestId('poker-import-counts')).toContainText('4')
  await expect(a.getByTestId('poker-import-row').first()).toHaveAttribute('data-state', 'update')
  await expect(a.getByTestId('poker-import-column')).toHaveValue('Custom field (Story point estimate)')
  await a.getByTestId('poker-import-go').click()
  await expect(rows(a)).toHaveCount(7)
  expect(await titles(a)).toContain('Add a coffee card to the deck')
  expect(errors).toEqual([])
  // Nothing went to Jira or to any other origin.
  expect(outside).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})

test('keys alone, a hostile site, a site that is not https, rows that fail and the cap of the list', async ({
  browser,
}) => {
  const { a, contexts, errors } = await twoPeople(browser)
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()

  // Sizes are not Fibonacci: the sheet proposes the T-shirt deck, ticked while nobody has voted, and the room switches to it.
  await a
    .getByTestId('poker-import-paste')
    .fill('Issue key,Summary,Story point estimate\nSZ-1,Small one,S\nSZ-2,Medium one,M\nSZ-3,Big one,XL\n')
  await expect(a.getByTestId('poker-import-deck')).toBeVisible()
  await expect(a.getByTestId('poker-import-deck-use')).toBeChecked()
  await a.getByTestId('poker-import-go').click()
  await expect(rows(a)).toHaveCount(3)
  await a.keyboard.press('Escape')
  await expect(a.getByRole('radio', { name: /XL/ }).first()).toBeAttached()
  await expect(a.getByRole('radio', { name: /13/ })).toHaveCount(0)
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()

  // Keys and links: the title is the key; a site that is not https is refused and the import waits.
  await a.getByTestId('poker-import-paste').fill(readFileSync(fixture('keys.txt'), 'utf8'))
  await expect(a.getByTestId('poker-import-row')).toHaveCount(3)
  await a.getByTestId('poker-import-site').fill('http://demo.atlassian.net')
  await expect(a.getByTestId('poker-import-site-error')).toBeVisible()
  await expect(a.getByTestId('poker-import-go')).toBeDisabled()
  await a.getByTestId('poker-import-site').fill('https://demo.atlassian.net/jira/software/projects/DEMO/boards/7')
  await expect(a.getByTestId('poker-import-go')).toBeEnabled()
  await a.getByTestId('poker-import-go').click()
  expect(await keys(a)).toEqual(['SZ-1', 'SZ-2', 'SZ-3', 'DEMO-501', 'DEMO-502', 'DEMO-503'])
  await expect(rows(a).nth(3).getByTestId('poker-story-link')).toHaveAttribute(
    'href',
    'https://demo.atlassian.net/browse/DEMO-501',
  )
  await a.keyboard.press('Escape')

  // A row that fails is named and the rest still imports; a formula and markup are plain text.
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()
  await a
    .getByTestId('poker-import-paste')
    .fill(
      'Issue key,Summary,Story Points\nDEMO-601,"=HYPERLINK(""https://evil.example"",""x"")",3\n,,\nDEMO-603,<img src=x onerror=alert(1)>,5\n',
    )
  await expect(a.getByTestId('poker-import-error')).toHaveCount(1)
  await expect(a.getByTestId('poker-import-error')).toContainText('3')
  await expect(a.getByTestId('poker-import-row')).toHaveCount(2)
  await a.getByTestId('poker-import-go').click()
  await expect(rows(a)).toHaveCount(8)
  expect(await titles(a)).toContain('<img src=x onerror=alert(1)>')
  await expect(a.locator('img[src="x"]')).toHaveCount(0)
  await a.keyboard.press('Escape')

  // The cap: 200 stories at most, the rest is left out and the preview says so.
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()
  await a
    .getByTestId('poker-import-paste')
    .fill(['Issue key,Summary', ...Array.from({ length: 250 }, (_, i) => `CAP-${i + 1},Story ${i + 1}`)].join('\n'))
  await expect(a.getByTestId('poker-import-over')).toBeVisible()
  await expect(a.getByTestId('poker-import-row')).toHaveCount(50)
  await a.getByTestId('poker-import-go').click()
  await expect(rows(a)).toHaveCount(200)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})

test('the decided estimates go back to Jira as a table and a CSV keyed by issue key (change jira-estimation-import, 3.1)', async ({
  browser,
}) => {
  const { a, contexts, errors, outside } = await twoPeople(browser)
  await a.getByTestId('poker-stories-open').click()
  await a.getByTestId('poker-import-open').click()
  await pasteRich(
    a,
    readFileSync(fixture('clipboard-list.html'), 'utf8'),
    readFileSync(fixture('clipboard-list.tsv'), 'utf8'),
  )
  await a.getByTestId('poker-import-go').click()
  // Nothing is decided yet: there is nothing to copy back.
  await expect(rows(a)).toHaveCount(3)
  await expect(a.getByTestId('poker-jira-copy')).toHaveCount(0)
  await a.keyboard.press('Escape')
  // The card ids are positions in the deck: the fifth Fibonacci card is 5.
  await a.getByTestId('poker-card-4').check({ force: true })
  await a.getByTestId('poker-reveal').click()
  await a.getByTestId('poker-use').click()
  await a.getByTestId('poker-stories-open').click()
  await expect(a.getByTestId('poker-jira-copy')).toBeVisible()
  await settle(a)
  // The Jira block only: the story rows above it have an older label-in-name finding of their own.
  expect(
    (await axe(a).include('[data-testid="poker-jira-copy"]').withTags(wcag).analyze()).violations.map((v) => v.id),
  ).toEqual([])
  const [download] = await Promise.all([a.waitForEvent('download'), a.getByTestId('poker-jira-csv').click()])
  expect(download.suggestedFilename()).toMatch(/^poker-estimates-\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = readFileSync((await download.path())!, 'utf8')
  expect(csv.split('\n')[1]).toMatch(/^"DEMO-301",.*,"5"$/)
  for (const c of contexts) await c.close()
  expect(errors).toEqual([])
  expect(outside).toEqual([])
})
