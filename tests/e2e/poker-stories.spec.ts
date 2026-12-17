import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { axe, settle } from './helpers'

/**
 * The story list of a poker room (change scrum-poker, task 4.1): the moderator adds a story and pastes a list (keys recognised), picks the story to
 * estimate, reorders, edits and removes; a participant reads the list; a round is bound to its story and "Next story" moves on, keeping the estimate.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const participantLink = (page: Page) =>
  page.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2')
const rows = (page: Page) => page.getByTestId('poker-story')
const titles = (page: Page) => rows(page).locator('.name').allTextContents()

async function twoPeople(browser: import('@playwright/test').Browser) {
  const contexts: BrowserContext[] = await Promise.all([0, 1].map(() => browser.newContext(test.info().project.use)))
  const [a, b] = await Promise.all(contexts.map((c) => c.newPage()))
  const errors: string[] = []
  for (const p of [a!, b!]) {
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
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
  return { a: a!, b: b!, contexts, errors }
}

test('the moderator pastes a list, a participant reads it, a round follows its story and Next story keeps the estimate', async ({
  browser,
}) => {
  const { a, b, contexts, errors } = await twoPeople(browser)

  // An empty room says so; a participant cannot change the list.
  await a.getByTestId('poker-stories-open').click()
  await expect(a.getByTestId('poker-stories-empty')).toBeVisible()
  await a.getByTestId('poker-story-title').fill('Typed story')
  await a.getByTestId('poker-story-add').click()
  await expect(rows(a)).toHaveCount(1)

  // A pasted list: one story per line, keys recognised, bullets and blank lines dropped, in order.
  await a.getByTestId('poker-story-paste').fill('- PAY-12: Pay by card\n\n2. Log in\nPAY-13 – Refund\n')
  await a.getByTestId('poker-story-paste-add').click()
  await expect(rows(a)).toHaveCount(4)
  expect(await titles(a)).toEqual(['Typed story', 'Pay by card', 'Log in', 'Refund'])
  await expect(rows(a).nth(1).locator('.key')).toHaveText('PAY-12')
  await expect(rows(a).nth(3).locator('.key')).toHaveText('PAY-13')
  // The first story is the one being estimated.
  await expect(rows(a).nth(0)).toHaveAttribute('data-current', 'true')

  await b.getByTestId('poker-stories-open').click()
  await expect(rows(b)).toHaveCount(4)
  expect(await titles(b)).toEqual(['Typed story', 'Pay by card', 'Log in', 'Refund'])
  await expect(b.getByTestId('poker-story-title')).toHaveCount(0)
  await expect(b.getByTestId('poker-story-up')).toHaveCount(0)
  await expect(b.getByTestId('poker-story-select')).toHaveCount(4)
  await settle(b)
  const found = await axe(b).withTags(wcag).analyze()
  expect(found.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  await b.keyboard.press('Escape')

  // Reorder, edit and remove.
  await rows(a).nth(3).getByTestId('poker-story-up').click()
  await expect.poll(() => titles(a)).toEqual(['Typed story', 'Pay by card', 'Refund', 'Log in'])
  await rows(a).nth(2).getByTestId('poker-story-edit').click()
  await a.getByTestId('poker-story-edit-title').fill('Refund an order')
  await a.getByTestId('poker-story-edit-key').fill('bad')
  await expect(a.getByTestId('poker-story-save')).toBeDisabled()
  await a.getByTestId('poker-story-edit-key').fill('PAY-14')
  await a.getByTestId('poker-story-save').click()
  await expect.poll(() => titles(a)).toEqual(['Typed story', 'Pay by card', 'Refund an order', 'Log in'])
  await expect(rows(a).nth(2).locator('.key')).toHaveText('PAY-14')
  await rows(a).nth(0).getByTestId('poker-story-remove').click()
  await expect.poll(() => titles(a)).toEqual(['Pay by card', 'Refund an order', 'Log in'])
  // Removing the selected story clears the selection; the moderator picks one (a click) and the sheet closes.
  await expect(a.locator('[data-testid="poker-story"][data-current="true"]')).toHaveCount(0)
  await rows(a).nth(0).getByTestId('poker-story-select').click()
  await expect(a.getByTestId('poker-stories')).toHaveCount(0)
  for (const page of [a, b]) await expect(page.getByTestId('poker-story-line')).toContainText('Pay by card')

  // A round on that story: both vote, the moderator reveals and keeps the estimate; the next story opens a new round.
  await a.getByTestId('poker-card-3').check({ force: true })
  await b.getByTestId('poker-card-3').check({ force: true })
  await a.getByTestId('poker-reveal').click()
  await expect(a.getByTestId('poker-use')).toBeVisible()
  await a.getByTestId('poker-use').click()
  await expect(a.getByTestId('poker-next')).toContainText(/Next story|Story suivante/)
  await a.getByTestId('poker-next').click()
  for (const page of [a, b]) {
    await expect(page.getByTestId('poker-round')).toHaveText(/2/)
    await expect(page.getByTestId('poker-story-line')).toContainText('Refund an order')
    await expect(page.locator('[data-testid="poker-seat"][data-voted="true"]')).toHaveCount(0)
  }
  await b.getByTestId('poker-stories-open').click()
  await expect(rows(b).nth(0).getByTestId('poker-story-estimate')).toBeVisible()
  await expect(rows(b).nth(1)).toHaveAttribute('data-current', 'true')
  await expect(rows(b).nth(2).getByTestId('poker-story-estimate')).toHaveCount(0)
  await settle(b)
  for (const colorScheme of ['light', 'dark'] as const) {
    await b.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await settle(b)
    const violations = (await axe(b).withTags(wcag).analyze()).violations
    expect(violations.map((v) => `${colorScheme} ${v.id}`)).toEqual([])
  }
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})

test('a long pasted list goes in batches and stops at the cap of the list', async ({ browser }) => {
  const { a, b, contexts, errors } = await twoPeople(browser)
  await a.getByTestId('poker-stories-open').click()
  await a
    .getByTestId('poker-story-paste')
    .fill(Array.from({ length: 130 }, (_, i) => `Story number ${i + 1}`).join('\n'))
  await a.getByTestId('poker-story-paste-add').click()
  await expect(rows(a)).toHaveCount(130)
  await a.getByTestId('poker-story-paste').fill(Array.from({ length: 100 }, (_, i) => `More ${i + 1}`).join('\n'))
  await a.getByTestId('poker-story-paste-add').click()
  await expect(rows(a)).toHaveCount(200)
  await expect(a.getByTestId('poker-stories-full')).toBeVisible()
  await expect(a.getByTestId('poker-story-paste')).toHaveCount(0)
  await b.getByTestId('poker-stories-open').click()
  await expect(rows(b)).toHaveCount(200)
  expect((await titles(b)).slice(129, 131)).toEqual(['Story number 130', 'More 1'])
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})
