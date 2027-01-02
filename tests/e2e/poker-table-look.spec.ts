import { expect, test, type Page } from '@playwright/test'
import { createBoard, settle } from './helpers'

/** The look of the poker table and of the empty places (change living-visuals). */
test.skip(({ isMobile }) => isMobile, 'laptop geometry; the phone fits are in poker.spec.ts')

const participantLink = (page: Page) =>
  page.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2')
const enter = async (page: Page, name: string) => {
  await page.getByTestId('name-input').fill(name)
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
}
const box = async (page: Page, id: string) => (await page.getByTestId(id).first().boundingBox())!

test('the table keeps its place from the vote to the reveal, no message covers it, and an agreement is celebrated once', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => localStorage.setItem('retroboard:sync-nudge-delay', '600000'))
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await enter(page, 'Ann')
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 } })
  const bob = await ctx.newPage()
  await bob.goto(participantLink(page))
  await enter(bob, 'Bob')
  await expect(page.getByTestId('poker-seat')).toHaveCount(2)

  // The message "Bob joined" is on screen and clear of the seats and the table.
  const toast = page.getByTestId('toasts').locator('> *').first()
  await expect(toast).toBeVisible()
  await settle(page)
  const t = (await toast.boundingBox())!
  const spots = [
    await box(page, 'poker-felt'),
    ...(await page.getByTestId('poker-seat').all()).map((s) => s.boundingBox()),
  ]
  for (const s of await Promise.all(spots))
    expect(t.x >= s!.x + s!.width || t.x + t.width <= s!.x || t.y >= s!.y + s!.height || t.y + t.height <= s!.y).toBe(
      true,
    )

  // A laptop card has its value twice small in the corners, the second upside down.
  expect(
    await page
      .locator('.hand .br')
      .first()
      .evaluate((el) => getComputedStyle(el).transform),
  ).toBe('matrix(-1, 0, 0, -1, 0, 0)')
  for (const p of [page, bob]) await p.getByTestId('poker-card-4').check({ force: true })
  await expect(page.locator('[data-testid="poker-seat"][data-voted="true"]')).toHaveCount(2)
  const before = await box(page, 'poker-felt')
  await page.evaluate(() => {
    const w = window as unknown as { sweeps: number }
    w.sweeps = 0
    document.addEventListener('animationstart', (e) => {
      if (e.animationName.startsWith('table-sweep')) w.sweeps++
    })
  })
  await page.getByTestId('poker-reveal').click()
  await expect(page.getByTestId('poker-meter')).toHaveAttribute('data-level', 'all')
  await page.waitForTimeout(1500)
  const after = await box(page, 'poker-felt')
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1)
  expect(await page.evaluate(() => (window as unknown as { sweeps: number }).sweeps)).toBe(1)
  expect(
    await page.evaluate(() =>
      document
        .querySelector('.region')!
        .getAnimations({ subtree: true })
        .map(
          (a) =>
            `${(a as CSSAnimation).animationName} ${a.playState} ${((a.effect as KeyframeEffect).target as HTMLElement).className}`,
        ),
    ),
  ).toEqual([])
  // White words on the cloth: its lightness is fixed whatever the accent (oklch 0.27 and under).
  await expect(page.getByTestId('poker-felt')).toHaveCSS('color', 'rgb(255, 255, 255)')
  await ctx.close()
})

test('an empty column draws two blank notes of its colour, and no shortcut hint covers an icon', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann' })
  const art = page.locator('.col .empty').first()
  expect(await art.evaluate((el) => getComputedStyle(el, '::after').width)).toBe('88px')
  const overlaps = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="keycap"]')]
      .filter((k) => k.checkVisibility())
      .filter((k) => {
        const icon = k.parentElement!.querySelector('.ico, svg, .iconify')
        if (!icon) return false
        const [a, b] = [k.getBoundingClientRect(), icon.getBoundingClientRect()]
        return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1
      })
      .map((k) => k.textContent),
  )
  expect(overlaps).toEqual([])
})

test('the moderator sheet uses the width of the screen, and the button of the timer points to the right', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await enter(page, 'Ann')
  // The ring of the dial is turned, its icon is not.
  await expect(page.getByTestId('timer-toggle').locator('svg')).toHaveCSS('rotate', 'none')
  await page.getByTestId('poker-roles').click()
  const themes = page.getByTestId('poker-options-theme').getByRole('radio')
  await expect(themes.first()).toBeVisible()
  await settle(page)
  const tops = await themes.evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
  await page.setViewportSize({ width: 360, height: 740 })
  const body = page.locator('dialog[open] .dlg-body')
  expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

test('a message that closes never takes the tap of a card (change living-visuals)', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-start-action').click()
  await enter(page, 'Ann')
  const ctx = await browser.newContext()
  const bob = await ctx.newPage()
  await bob.goto(participantLink(page))
  await enter(bob, 'Bob')
  const toast = page.getByTestId('toasts').locator('> *').first()
  await expect(toast).toBeVisible()
  await settle(page)
  // Every frame of the closing: the message stays above the hand, and a finger on it reaches what is under it.
  const seen = await toast.evaluate(async (el) => {
    const hand = document.querySelector('[data-testid="poker-hand"]')!
    const frames: string[] = []
    el.querySelector<HTMLElement>('.x')!.click()
    while (el.isConnected) {
      await new Promise(requestAnimationFrame)
      const [t, h] = [el.getBoundingClientRect(), hand.getBoundingClientRect()]
      if (t.height && t.bottom > h.top) frames.push(`${t.bottom} over ${h.top}`)
      if (getComputedStyle(el).pointerEvents === 'auto' && el.isConnected) frames.push('takes a tap')
    }
    return frames
  })
  expect(seen).toEqual([])
  await ctx.close()
})
