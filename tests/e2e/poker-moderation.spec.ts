import { expect, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { room, wcag } from './poker-room'

/** The shared participants menu and the closing of a room (change poker-in-retroboard, task 6.3): hand over, remove, hide, close. */
test('the moderator hands over, removes, and closes the room', async ({ browser }) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob', 'Cy'])
  const [a, b, c] = pages as [(typeof pages)[0], (typeof pages)[0], (typeof pages)[0]]
  await a.getByTestId('btn-participants').click()
  await expect(a.getByTestId('peers').locator('li')).toHaveCount(3)
  await settle(a)
  const { violations } = await axe(a).withTags(wcag).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  const row = (name: string) => a.getByTestId('peers').locator('li', { hasText: name })
  // Bob becomes a moderator: his bar gets the roles button.
  await expect(b.getByTestId('poker-roles')).toHaveCount(0)
  await row('Bob').getByTestId('role-promote').click()
  await expect(b.getByTestId('poker-roles')).toBeVisible()
  // Cy is removed: the page says so and the seat leaves the table of the others.
  await row('Cy').getByTestId('role-remove').click()
  await expect(a.getByTestId('remove-move')).toHaveCount(0)
  await a.getByTestId('remove-only').click()
  await expect(c.getByTestId('poker-closed')).toBeVisible()
  // The moderator closes the room: everyone is told, nothing remains to play.
  await a.getByTestId('poker-roles').click()
  await a.getByTestId('poker-close-room').click()
  await a.getByTestId('destroy-title').fill('Scrum Poker')
  await a.getByTestId('destroy-confirm').click()
  await expect(a.getByTestId('poker-closed')).toBeVisible()
  await expect(b.getByTestId('poker-closed')).toBeVisible()
  expect(errors.filter((e) => !/closed|403|WebSocket/i.test(e))).toEqual([])
  await Promise.all(contexts.map((x) => x.close()))
})

test('the moderator link takes the role back after a hand-over, and a hidden seat is unhidden', async ({ browser }) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'])
  const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
  const row = (page: typeof a, name: string) => page.getByTestId('peers').locator('li', { hasText: name })
  // Hide: the moderator hides Bob, then shows him again.
  await a.getByTestId('btn-participants').click()
  await row(a, 'Bob').getByTestId('role-hide').click()
  await expect(row(a, 'Bob').getByTestId('role-unhide')).toBeVisible()
  await row(a, 'Bob').getByTestId('role-unhide').click()
  await expect(row(a, 'Bob').getByTestId('role-hide')).toBeVisible()
  await a.keyboard.press('Escape')
  // The address of her room is the participant link; the moderator link is in the share panel.
  await a.getByTestId('poker-invite').click()
  await a.getByTestId('share-facilitator-toggle').click()
  const moderatorLink = await a.getByTestId('share-facilitator-url').inputValue()
  expect(moderatorLink.length).toBeGreaterThan(a.url().length)
  await a.keyboard.press('Escape')
  await a.getByTestId('btn-participants').click()
  // Hand over: Bob moderates, Ann does not.
  await row(a, 'Bob').getByTestId('role-handover').click()
  await a.getByTestId('confirm').click()
  await expect(b.getByTestId('poker-roles')).toBeVisible()
  await expect(a.getByTestId('poker-roles')).toHaveCount(0)
  // Ann opens her moderator link on another device: it asks, and takes the role back.
  const ctx = await browser.newContext(test.info().project.use)
  contexts.push(ctx)
  const d = await ctx.newPage()
  await d.goto(moderatorLink)
  await d.getByTestId('name-input').fill('Ann')
  await d.getByTestId('name-save').click()
  await expect(d.getByTestId('confirm')).toBeVisible()
  expect((await axe(d).withTags(wcag).analyze()).violations.map((v) => v.id)).toEqual([])
  await d.getByTestId('confirm').click()
  await expect(d.getByTestId('poker-roles')).toBeVisible()
  await expect(b.getByTestId('poker-roles')).toHaveCount(0)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((x) => x.close()))
})
