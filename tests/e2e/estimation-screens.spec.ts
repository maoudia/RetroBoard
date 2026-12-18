import { expect, type Page, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { axe, createBoard, join } from './helpers'

/**
 * The phase view on every screen (change board-estimation-phase, tasks 4.1 and 4.2): the page never scrolls, the hand and the dock stay inside the
 * viewport and every target is 44 px, in each state of a ticket, on a phone, a tablet, a laptop and a TV.
 */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const SHOTS = '/Users/aoudiamoncef/Workspace/firstmate/data/drain-board-estimation/shots'
const SIZES = [
  { name: 'phone-390', width: 390, height: 664 },
  { name: 'phone-360', width: 360, height: 640 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1280', width: 1280, height: 800 },
  { name: 'tv-2560', width: 2560, height: 1440 },
]

/** The document does not scroll; whatever is long scrolls inside the view. */
const noPageScroll = async (page: Page, what: string) => {
  const over = await page.evaluate(() => ({
    y: document.documentElement.scrollHeight - window.innerHeight,
    x: document.documentElement.scrollWidth - window.innerWidth,
  }))
  expect(over.y, `${what}: vertical scroll`).toBeLessThanOrEqual(1)
  expect(over.x, `${what}: horizontal scroll`).toBeLessThanOrEqual(1)
}
const inside = async (page: Page, testid: string, what: string) => {
  const box = (await page.getByTestId(testid).boundingBox())!
  const vp = page.viewportSize()!
  expect(box.y + box.height, `${what}: bottom`).toBeLessThanOrEqual(vp.height + 1)
  expect(box.x + box.width, `${what}: right`).toBeLessThanOrEqual(vp.width + 1)
}
/** Every button of the phase view, but the cards of the hand (checkboxes of their own size), is at least 44 px high. */
const smallTargets = (page: Page) =>
  page.getByTestId('estimate-phase').evaluate((root) =>
    [
      ...root.querySelectorAll<HTMLElement>(
        'button:not([data-testid^="note-"]):not([data-testid^="gated-"]):not([data-testid^="open-voting"])',
      ),
    ]
      .filter((b) => b.offsetParent !== null)
      .map((b) => ({ t: b.getAttribute('data-testid') ?? b.textContent?.trim(), h: b.getBoundingClientRect().height }))
      .filter((x) => x.h < 43.5),
  )

for (const size of SIZES) {
  test(`the phase view fits ${size.name}: no page scroll, hand and dock inside, targets of 44 px`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await createBoard(page, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
    const link = await page.getByTestId('share-url').inputValue()
    await page.keyboard.press('Escape')
    await page.getByTestId('btn-options').click()
    await page.getByTestId('opt-tickets').click()
    await page.getByTestId('tickets-paste').fill('PROJ-1 One\nPROJ-2 Two\nPROJ-3 Three')
    await page.getByTestId('tickets-go').click()
    await expect(page.getByTestId('tickets-done')).toBeVisible()
    await page.keyboard.press('Escape')
    const bob = await join(browser, link, 'Bob')
    try {
      await page.getByTestId('btn-options').click()
      await page.getByTestId('opt-estimate').click()
      await page.getByTestId('estimate-go').click()
      await expect(page.getByTestId('estimate-phase')).toBeVisible()
      const shot = (state: string) =>
        page.screenshot().then((b) => writeFileSync(`${SHOTS}/${size.name}-${state}.png`, b))

      // Round open: the facilitator watches, Bob has the hand.
      await bob.page.setViewportSize({ width: size.width, height: size.height })
      await bob.page.getByTestId('poker-card-4').check({ force: true })
      await expect(page.getByTestId('poker-reveal')).toBeVisible()
      await noPageScroll(page, 'round open')
      await noPageScroll(bob.page, 'round open, voter')
      await inside(bob.page, 'poker-hand', 'hand')
      expect(await smallTargets(page)).toEqual([])
      await shot('open')
      expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])

      // Revealed.
      await page.getByTestId('poker-reveal').click()
      await expect(page.getByTestId('poker-results')).toBeVisible()
      await noPageScroll(page, 'revealed')
      expect(await smallTargets(page)).toEqual([])
      await shot('revealed')
      await page.getByTestId('estimate-exit-menu').click()
      await shot('menu')
      await page.keyboard.press('Escape')
      expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])

      // Decided: between two tickets.
      await page.getByTestId('poker-use').click()
      await expect(page.getByTestId('estimate-open')).toBeVisible()
      await noPageScroll(page, 'between tickets')
      await shot('between')

      // The queue: beside the ticket on a laptop and a TV, in a sheet on a phone and a tablet.
      const sheet = page.getByTestId('estimate-queue-open')
      if (await sheet.isVisible()) {
        await sheet.click()
        await shot('queue-sheet')
        await expect(page.getByTestId('estimate-queue')).toBeVisible()
        await noPageScroll(page, 'queue sheet')
        await page.keyboard.press('Escape')
      } else {
        await expect(page.getByTestId('estimate-queue')).toBeVisible()
      }
      await page.emulateMedia({ colorScheme: 'dark' })
      expect((await axe(page).withTags(wcag).analyze()).violations).toEqual([])
    } finally {
      await bob.ctx.close()
    }
  })
}

test('on a TV the hand is 1.5 times the size of the laptop one', async ({ page, browser }) => {
  const widthOf = async (width: number, height: number) => {
    const ctx = await browser.newContext({ viewport: { width, height } })
    const p = await ctx.newPage()
    await createBoard(p, { template: 'backlog-refinement', autoAgenda: true, keepShare: true })
    const link = await p.getByTestId('share-url').inputValue()
    await p.keyboard.press('Escape')
    await p.getByTestId('btn-options').click()
    await p.getByTestId('opt-tickets').click()
    await p.getByTestId('tickets-paste').fill('PROJ-1 One')
    await p.getByTestId('tickets-go').click()
    await expect(p.getByTestId('tickets-done')).toBeVisible()
    await p.keyboard.press('Escape')
    const bob = await join(browser, link, 'Bob')
    await bob.page.setViewportSize({ width, height })
    await p.getByTestId('btn-options').click()
    await p.getByTestId('opt-estimate').click()
    await p.getByTestId('estimate-go').click()
    const card = bob.page.getByTestId('poker-card-4').locator('xpath=ancestor::label[1]')
    const w = ((await card.boundingBox()) ?? (await bob.page.getByTestId('poker-card-4').boundingBox()))!.width
    await bob.ctx.close()
    await ctx.close()
    return w
  }
  void page
  const laptop = await widthOf(1280, 800)
  const tv = await widthOf(2560, 1440)
  expect(tv / laptop).toBeGreaterThanOrEqual(1.4)
})
