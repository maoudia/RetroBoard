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
