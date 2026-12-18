import { expect, test } from '@playwright/test'
import { room } from './poker-room'

/** The chat of a poker room is the board's chat over the room's ledger (change poker-in-retroboard, S4, task 6.1): three people, one thread. */
test('three people chat in a room, a participant cannot clear it, the moderator can', async ({ browser }) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob', 'Cy'])
  const [a, b, c] = pages as [(typeof pages)[0], (typeof pages)[0], (typeof pages)[0]]
  // The activity feed lists who came after me.
  await a.getByTestId('btn-activity').click()
  await expect(a.getByTestId('activity-panel')).toContainText('Bob')
  await a.keyboard.press('Escape')
  await b.getByTestId('btn-chat').click()
  await b.locator('#chat-input').fill('Is the login story really 5?')
  await b.locator('#chat-input').press('Enter')
  // Everybody receives it: an unread badge for the others, the thread for the one who opens it.
  await expect(a.getByTestId('chat-unread')).toHaveText('1')
  await c.getByTestId('btn-chat').click()
  await expect(c.getByTestId('chat-log')).toContainText('Is the login story really 5?')
  await c.locator('#chat-input').fill('I think 3')
  await c.locator('#chat-input').press('Enter')
  await expect(b.getByTestId('chat-log')).toContainText('I think 3')
  // Only the moderator clears the thread.
  await expect(b.getByTestId('chat-clear')).toHaveCount(0)
  await a.getByTestId('btn-chat').click()
  await expect(a.getByTestId('chat-log')).toContainText('I think 3')
  await a.getByTestId('chat-clear').click()
  await a.getByTestId('confirm').click()
  await expect(b.getByTestId('chat-log')).not.toContainText('I think 3')
  expect(errors).toEqual([])
  await Promise.all(contexts.map((x) => x.close()))
})
