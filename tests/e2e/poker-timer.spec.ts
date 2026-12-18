import { expect, test } from '@playwright/test'
import { room } from './poker-room'

/** The room's timer is the board's (change poker-in-retroboard, task 6.2): the moderator starts a break, every seat sees the clock run, a participant cannot press it. */
test('the moderator starts a break and every seat sees the clock run', async ({ browser }) => {
  const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'])
  const [a, b] = pages as [(typeof pages)[0], (typeof pages)[0]]
  await expect(b.getByTestId('timer-toggle')).toBeDisabled()
  await expect(a.getByTestId('timer-toggle')).toBeEnabled()
  const before = await b.getByTestId('clock').textContent()
  await a.getByTestId('timer-toggle').click()
  await expect(b.getByTestId('timer-toggle')).toHaveAccessibleName(/pause/i)
  await expect.poll(async () => b.getByTestId('clock').textContent()).not.toBe(before)
  await a.getByTestId('timer-toggle').click()
  await expect(b.getByTestId('timer-toggle')).toHaveAccessibleName(/start|démarrer/i)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((c) => c.close()))
})
