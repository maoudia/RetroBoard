import { expect, test } from '@playwright/test'
import { createBoard, publishNote, settle } from './helpers'

/** Bugs seen on an iPhone, in Brave (change living-visuals): the keyboard shrinks the page while the window still says its full height. */
test.use({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true })
test.skip(({ browserName }) => browserName === 'firefox', 'Firefox has no mobile emulation')

test('the sheet to write stays above the keys with its field in view, and the board fills the phone again after them', async ({
  page,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann' })
  await page.evaluate(() => Object.defineProperty(window, 'innerHeight', { get: () => 740, configurable: true }))
  await page.getByTestId('compose-open').click()
  const field = page.getByTestId('compose-sheet').locator('textarea')
  await expect(field).toBeFocused()
  // The keys come: the page is 400 px high, the window still says 740.
  await page.setViewportSize({ width: 390, height: 400 })
  await settle(page)
  const box = async () => (await field.boundingBox())!
  await expect.poll(async () => (await box()).y).toBeGreaterThanOrEqual(0)
  expect((await box()).y + (await box()).height).toBeLessThanOrEqual(400)
  const sheet = (await page.getByTestId('compose-sheet').boundingBox())!
  expect(Math.abs(sheet.y + sheet.height - 400)).toBeLessThanOrEqual(2)
  // The keys go.
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 740 })
  await expect.poll(() => page.locator('.page').evaluate((el) => el.getBoundingClientRect().height)).toBe(740)
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('a note keeps its author, its votes and its menu on one line, and the title of the board can be read', async ({
  page,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Malaka', title: 'Rétro 02/01' })
  await publishNote(page, 0, 'Then')
  await publishNote(page, 0, 'Next')
  await page.getByTestId('agenda-toggle').click()
  const note = page.locator('article.note').first()
  await settle(page)
  const middles = await note.locator('footer > *').evaluateAll((els) =>
    els
      .filter((e) => e.getBoundingClientRect().width > 0)
      .map((e) => {
        const r = e.getBoundingClientRect()
        return r.top + r.height / 2
      }),
  )
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(12)
  const title = page.getByTestId('board-title').locator('strong')
  await expect(title).toBeVisible()
  // Under half a line: no letter is cut (the tall glyphs of the font stand out of a tight line).
  expect(await title.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(7)
  expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})
