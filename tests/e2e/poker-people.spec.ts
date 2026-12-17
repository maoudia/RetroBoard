import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { room, wcag } from './poker-room'

/** Change poker-in-retroboard, task 5.3: people on the seats (the profile of this browser, presence, duplicate names, the moderator's rename). */
const seatNames = (page: import('@playwright/test').Page) =>
  page.locator('[data-testid="poker-seat"] .name').allTextContents()

test('two people called Ann are told apart, the others see the dot of presence, and the moderator renames a seat', async ({
  browser,
}) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob', 'Ann'])
  const [ann, bob, ann2] = pages as [(typeof pages)[0], (typeof pages)[0], (typeof pages)[0]]
  for (const p of pages) await expect(p.getByTestId('poker-seat')).toHaveCount(3)
  // The second Ann reads as the second one on every screen, in join order.
  for (const p of pages) expect(await seatNames(p)).toEqual(['Ann', 'Bob', 'Ann (2)'])
  // The seat of someone else has a dot; yours has none.
  await expect(bob.locator('[data-testid="poker-seat"] [data-testid="conn-dot"]')).toHaveCount(2)
  // Away and back: the seat stays (the voter's key is kept sealed in the tab), the room still has three.
  await ann2.reload()
  await expect(ann2.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  for (const p of pages) await expect(p.getByTestId('poker-seat')).toHaveCount(3)
  // The moderator renames a seat; everybody sees the new name.
  await ann.getByTestId('poker-roles').click()
  await ann.locator('[data-testid="poker-rename-input"][data-name="Ann (2)"]').fill('Anna')
  await ann.locator('[data-testid="poker-rename"][data-name="Ann (2)"]').click()
  for (const p of pages) await expect.poll(() => seatNames(p)).toEqual(['Ann', 'Bob', 'Anna'])
  expect((await new AxeBuilder({ page: ann }).withTags(wcag).analyze()).violations).toEqual([])
  expect(errors).toEqual([])
  for (const c of contexts) await c.close()
})

test("a card chosen before a reload is still the voter's, and nothing of the card or the seed is in clear at rest", async ({
  browser,
}) => {
  const { pages, contexts } = await room(browser, ['Ann', 'Bob'])
  const [, bob] = pages as [(typeof pages)[0], (typeof pages)[0]]
  await bob.getByTestId('poker-card-3').check({ force: true })
  await expect(bob.locator('[data-testid="poker-seat"][data-voted="true"]')).toHaveCount(1)
  await bob.reload()
  await expect(bob.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await expect(bob.getByTestId('poker-card-3')).toBeChecked()
  const slots = await bob.evaluate(() =>
    Object.entries({ ...sessionStorage, ...localStorage }).filter(([k]) => k.startsWith('retroboard:poker:')),
  )
  for (const [k, v] of slots) if (/:(key|card):/.test(k)) expect(v, k).not.toMatch(/index|round|^[A-Za-z0-9_-]{43}$/)
  for (const c of contexts) await c.close()
})
