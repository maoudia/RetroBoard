import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator } from '@playwright/test'
import { settle } from './helpers'
import { room, wcag } from './poker-room'

/** The results of a round and the table around them, on a phone and a tablet (change score-charts). */
test.skip(({ isMobile }) => isMobile, 'sets its own sizes')
const box = async (l: Locator) => (await l.boundingBox())!

for (const [votes, names, cards] of [
  ['one vote', ['Ann'], [5]],
  ['three people', ['Ann', 'Bob', 'Cleo'], [3, 4, 4]],
  ['six different cards', ['Ann', 'Bob', 'Cleo', 'Dan', 'Eve', 'Fay', 'Gus'], [1, 4, 4, 5, 6, 7, 8]],
] as const)
  for (const size of [
    { width: 390, height: 712 },
    { width: 360, height: 640 },
    { width: 820, height: 1100 },
  ])
    test(`a reveal with ${votes} reads at a glance at ${size.width}x${size.height}`, async ({ browser }) => {
      const { pages, contexts, errors } = await room(browser, names, undefined, {
        defaultTheme: 'noel',
        variant: size.width === 360 ? 'dark' : 'light',
      })
      const page = pages[0]!
      await page.setViewportSize(size)
      for (const p of pages) await expect(p.getByTestId('poker-seat')).toHaveCount(names.length)
      for (const [i, p] of pages.entries()) {
        const card = p.getByTestId(`poker-card-${cards[i]}`)
        await expect(async () => {
          await card.click({ force: true })
          await expect(card).toBeChecked({ timeout: 1000 })
        }).toPass()
      }
      await expect(page.locator('[data-testid="poker-seat"][data-voted="true"]')).toHaveCount(names.length)
      await page.getByTestId('poker-reveal').click()
      await expect(page.getByTestId('poker-results')).toBeVisible()
      await settle(page)

      // The table is clear of the bar, and an avatar is clear of its card.
      const bar = await box(page.getByTestId('poker-bar'))
      const marks = [page.getByTestId('poker-felt'), ...(await page.getByTestId('poker-seat').all())]
      if (names.length === 1) marks.push(page.getByTestId('poker-ghost'))
      for (const m of marks) expect((await box(m)).y).toBeGreaterThanOrEqual(bar.y + bar.height)
      for (const seat of await page.getByTestId('poker-seat').all()) {
        const [avatar, slot] = [await box(seat.locator('.av')), await box(seat.locator('> .slot'))]
        expect(avatar.y + avatar.height).toBeLessThanOrEqual(slot.y + 3)
      }

      // A column per card played, no wider than its card, as high as its count.
      const fills = page.getByTestId('poker-distribution').locator('.rail > i')
      await expect(fills).toHaveCount(new Set(cards).size)
      const drawn = await Promise.all((await fills.all()).map(box))
      for (const f of drawn) expect(f.width).toBeLessThanOrEqual(34)
      // All on one line: they end at the same height.
      expect(new Set(drawn.map((f) => Math.round(f.y + f.height))).size).toBe(1)
      if (names.length > 1) expect(drawn[1]!.height).toBeGreaterThan(drawn[0]!.height * 1.3)

      // A message covers no figure.
      const results = await box(page.getByTestId('poker-results'))
      for (const m of await page.getByTestId('toasts').locator('> *').all()) {
        const b = await box(m)
        expect(b.y + b.height).toBeLessThanOrEqual(results.y)
      }

      // The atmosphere is behind the room, and nothing runs out of the screen.
      expect(await page.locator('canvas.ambient').evaluate((el) => getComputedStyle(el).zIndex)).toBe('-1')
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

      const { violations } = await new AxeBuilder({ page }).withTags(wcag).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([])
      expect(errors).toEqual([])
      for (const c of contexts) await c.close()
    })
