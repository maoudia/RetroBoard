import { expect, type Page, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { room } from './poker-room'

/**
 * The deck in the room (change poker-deck-studio, tasks 5.2 and 5.3): "Deck" in the bar opens the sheet for everybody, the moderator switches the deck
 * (from the next round when cards are in, at once for a round nobody voted in), a voter only reads and can keep the deck for their team on their own
 * device, which sends nothing.
 */
const hand = (page: Page) => page.getByTestId('poker-hand').locator('.pick')
const choose = (page: Page, name: string) =>
  page.getByTestId('poker-deck-sheet').locator('label.tile', { hasText: name }).click()

test('the moderator switches the deck of an empty round at once, everybody sees the new hand; a voter cannot switch', async ({
  browser,
}) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob', 'Cleo'])
  const [ann, bob, cleo] = pages as [Page, Page, Page]
  for (const p of pages) await expect(hand(p)).toHaveCount(13)
  // A voter reads the deck and can keep it; there is no switch for them.
  await bob.getByTestId('poker-deck-open').click()
  await expect(bob.getByTestId('poker-deck-sheet')).toBeVisible()
  await expect(bob.getByTestId('poker-sheet-use')).toHaveCount(0)
  await expect(bob.getByTestId('poker-sheet-save')).toBeVisible()
  await bob.keyboard.press('Escape')
  await expect(bob.getByTestId('poker-deck-open')).toBeFocused()
  // The moderator: nobody has voted, so the sheet offers a new round at once.
  await ann.getByTestId('poker-deck-open').click()
  await choose(ann, 'T-shirt')
  await expect(ann.getByTestId('poker-sheet-new')).toBeVisible()
  await ann.getByTestId('poker-sheet-new').click()
  for (const p of pages) await expect(hand(p)).toHaveCount(8)
  await expect(cleo.getByTestId('poker-round')).toContainText(/2/)
  expect(errors).toEqual([])
  for (const c of contexts) await c.close()
})

test('with cards in, a new deck applies from the next round and the round on the table keeps its own', async ({
  browser,
}) => {
  const { pages, contexts } = await room(browser, ['Ann', 'Bob'])
  const [ann, bob] = pages as [Page, Page]
  await bob.getByTestId('poker-card-3').check({ force: true })
  await expect(ann.getByTestId('poker-status')).toContainText(/1/)
  await ann.getByTestId('poker-deck-open').click()
  await choose(ann, 'Puissances de 2')
  await expect(ann.getByTestId('poker-sheet-new')).toHaveCount(0)
  await expect(ann.getByTestId('poker-sheet-use')).toContainText(/tour suivant/i)
  await ann.getByTestId('poker-sheet-use').click()
  // The round in progress is still the Fibonacci one for both.
  for (const p of pages) await expect(hand(p)).toHaveCount(13)
  await ann.getByTestId('poker-card-3').check({ force: true })
  await ann.getByTestId('poker-reveal').click()
  await ann.getByTestId('poker-next').click()
  for (const p of pages) await expect(hand(p)).toHaveCount(9)
  for (const c of contexts) await c.close()
})

test('keeping a deck for the team writes to this device only: no frame is sent, and the sheet passes axe', async ({
  browser,
}) => {
  const { pages, contexts } = await room(browser, ['Ann', 'Bob'])
  const bob = pages[1]!
  let sent = 0
  bob.on('websocket', (ws) => ws.on('framesent', () => (sent += 1)))
  await bob.getByTestId('poker-deck-open').click()
  for (const colorScheme of ['light', 'dark'] as const) {
    await bob.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await settle(bob)
    const found = await axe(bob).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(found.violations.map((v) => `${colorScheme} ${v.id}`)).toEqual([])
  }
  await bob.waitForTimeout(500)
  const before = sent
  await bob.getByTestId('poker-sheet-save').click()
  await bob.waitForTimeout(800)
  // At most a heartbeat of the connection, never an event about the deck.
  expect(sent - before).toBeLessThanOrEqual(1)
  const team = await bob.evaluate(() => localStorage.getItem('retroboard:workspace') ?? '')
  expect(team).toContain('"decks"')
  for (const c of contexts) await c.close()
})

test('on a 360 px phone the bar has no Deck tool and the moderator reaches the deck sheet from the roles sheet', async ({
  browser,
}) => {
  const { pages, contexts, errors } = await room(browser, ['Ann'])
  const ann = pages[0] as Page
  await ann.setViewportSize({ width: 360, height: 640 })
  await expect(ann.getByTestId('poker-deck-open')).toBeHidden()
  await ann.getByTestId('poker-roles').click()
  await ann.getByTestId('poker-roles-deck').click()
  await expect(ann.getByTestId('poker-deck-sheet')).toBeVisible()
  expect(errors).toEqual([])
  for (const c of contexts) await c.close()
})
