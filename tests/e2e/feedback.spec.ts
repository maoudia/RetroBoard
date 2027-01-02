import { expect, test } from '@playwright/test'
import { createBoard, facilitatorLink } from './helpers'

test('landing and help offer bug, idea, discussion and the owner profiles (change community-feedback)', async ({
  page,
}) => {
  await page.goto('/')
  const block = page.getByTestId('landing-community')
  await block.scrollIntoViewIfNeeded()
  await expect(block.getByTestId('feedback-bug')).toBeVisible()
  await expect(block.getByTestId('follow-linkedin')).toHaveAttribute('href', /^https:\/\/([a-z]+\.)?linkedin\.com\//)
  await expect(page.getByTestId('link-feedback')).toBeVisible()
})

test('the bug link from a board carries the environment and no board data', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue' })
  const hash = new URL(await facilitatorLink(page)).hash
  // Focus off the composer first, or the key is typed into it.
  await page.locator('body').click({ position: { x: 5, y: 300 } })
  await page.keyboard.press('?')
  const bug = page.getByTestId('feedback-bug')
  await expect(bug).toBeVisible()
  const href = (await bug.getAttribute('href'))!
  const decoded = decodeURIComponent(href.replace(/\+/g, ' '))
  expect(decoded).toMatch(/RetroBoard \d+\.\d+\.\d+, \w+ \d+, (phone|tablet|desktop|tv), (fr|en)/)
  // The post-quantum link: room id, room key and facilitator secret, none of which may reach the report.
  expect(hash).toMatch(/^#q=[A-Za-z0-9_-]{108}&s=3$/)
  for (const part of [hash.slice(3, 25), hash.slice(25, 68), hash.slice(68, 111)]) expect(href).not.toContain(part)
  expect(href).not.toContain('#q=')
})
