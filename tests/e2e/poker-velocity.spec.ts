import { expect, type Page, test } from '@playwright/test'
import { axe, settle } from './helpers'

/**
 * The team velocity of a poker room (change poker-team-velocity): the moderator starts at 1.7 points per workday, the room agrees on 8 and every
 * participant reads about 4.7 workdays; a T-shirt deck shows none; the switch hides the line from everyone.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const join = async (page: Page, link: string, name: string) => {
  await page.goto(link)
  await page.getByTestId('name-input').fill(name)
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
}
const rate = async (page: Page, value: string) => {
  const field = page.getByTestId('poker-velocity-rate')
  await field.fill(value)
  await field.blur()
}

test('a velocity of 1.7 shows 8 points as about 4.7 workdays to everyone, and the switch hides it', async ({
  browser,
}) => {
  const [ann, bob] = await Promise.all(
    [0, 1].map(async () => (await browser.newContext(test.info().project.use)).newPage()),
  )
  await ann!.goto('/new?kind=poker')
  await expect(ann!.getByTestId('poker-velocity-on')).toBeChecked()
  await expect(ann!.getByTestId('poker-velocity-rate')).toHaveValue('1')
  await expect(ann!.getByTestId('poker-velocity-numeric')).toHaveCount(0)
  await rate(ann!, '1.7')
  await ann!.getByTestId('poker-start-action').click()
  await ann!.getByTestId('name-input').fill('Ann')
  await ann!.getByTestId('name-save').click()
  await expect(ann!.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await join(
    bob!,
    ann!.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2'),
    'Bob',
  )

  for (const page of [ann!, bob!]) await page.getByTestId('poker-card-5').check({ force: true })
  await expect(ann!.getByTestId('poker-reveal')).toBeEnabled()
  await ann!.getByTestId('poker-reveal').click()
  await ann!.getByTestId('poker-use').click()
  for (const page of [ann!, bob!]) await expect(page.getByTestId('poker-days')).toContainText(/4\.7/)

  // The room's options carry the same value; the switch off hides the line on every replica.
  await ann!.getByTestId('poker-roles').click()
  await expect(ann!.getByTestId('poker-velocity-rate')).toHaveValue('1.7')
  await ann!.getByTestId('poker-velocity-on').click({ force: true })
  for (const page of [ann!, bob!]) await expect(page.getByTestId('poker-days')).toHaveCount(0)
  await settle(ann!)
  expect((await axe(ann!).withTags(wcag).analyze()).violations.map((v) => v.id)).toEqual([])
  await ann!.getByTestId('poker-velocity-on').click({ force: true })
  await rate(ann!, '2')
  for (const page of [ann!, bob!]) await expect(page.getByTestId('poker-days')).toContainText(/4/)
})

test('the team remembers the velocity for its next room, and a T-shirt deck shows no workdays', async ({ page }) => {
  await page.goto('/new?kind=poker')
  await rate(page, '1.7')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.goto('/new?kind=poker')
  await expect(page.getByTestId('poker-velocity-rate')).toHaveValue('1.7')
  await page.getByTestId('poker-deck-tshirt').check({ force: true })
  await expect(page.getByTestId('poker-velocity-numeric')).toBeVisible()
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-card-2').check({ force: true })
  await page.getByTestId('poker-reveal').click()
  await expect(page.getByTestId('poker-results')).toBeVisible()
  await expect(page.getByTestId('poker-days')).toHaveCount(0)
})
