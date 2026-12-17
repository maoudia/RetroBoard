import { expect, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { room, wcag } from './poker-room'

/**
 * The results panel of a poker room (change scrum-poker, task 3.2): the "please explain" timer of the extreme cards and the history of the
 * rounds of an item after a re-vote. Nothing is told by colour alone and the page has no accessibility violation.
 */
test('the extreme card is asked to explain with a timer, and a re-vote lists the round before it', async ({
  browser,
}) => {
  const {
    pages: [a, b, c],
    contexts,
    errors,
  } = await room(browser, ['Ann', 'Bob', 'Cy'])
  // Fibonacci deck: card-3 is the 3, card-6 the 13.
  await a!.getByTestId('poker-card-3').check({ force: true })
  await b!.getByTestId('poker-card-3').check({ force: true })
  await c!.getByTestId('poker-card-6').check({ force: true })
  await expect(a!.getByTestId('poker-reveal')).toBeEnabled()
  // The mesh can carry the reveal ahead of a vote: the moderator reveals once the room shows all three.
  await expect(a!.locator('[data-testid="poker-seat"][data-voted="true"]')).toHaveCount(3)
  // No history and no timer before a reveal and for a first round.
  await expect(a!.getByTestId('poker-history')).toHaveCount(0)
  await a!.getByTestId('poker-reveal').click()
  for (const page of [a!, b!, c!]) {
    await expect(page.getByTestId('poker-outlier-highest')).toContainText('Cy')
    await expect(page.getByTestId('poker-history')).toHaveCount(0)
  }

  // The timer starts at one minute, in words and numbers, and stops on request.
  await a!.clock.install()
  await a!.getByTestId('poker-explain-start').click()
  await expect(a!.getByTestId('poker-explain-clock')).toContainText('1:00')
  await a!.clock.runFor(5_000)
  await expect(a!.getByTestId('poker-explain-clock')).toContainText('0:55')
  await a!.clock.runFor(60_000)
  await expect(a!.getByTestId('poker-explain-clock')).toContainText(/Time is up|Temps écoulé/)
  await a!.getByTestId('poker-explain-stop').click()
  await expect(a!.getByTestId('poker-explain-start')).toBeVisible()
  // Nothing was asked of the relay by the timer, and the other tabs have none running.
  await expect(b!.getByTestId('poker-explain-clock')).toHaveCount(0)

  // A re-vote: round 2 lists round 1 with its figures and its verdict, and the same on every tab.
  await a!.getByTestId('poker-revote').click()
  await a!.getByTestId('poker-card-3').check({ force: true })
  await b!.getByTestId('poker-card-3').check({ force: true })
  await c!.getByTestId('poker-card-3').check({ force: true })
  await a!.getByTestId('poker-reveal').click()
  for (const page of [a!, b!, c!]) {
    await expect(page.getByTestId('poker-meter')).toHaveAttribute('aria-valuenow', '100')
    const history = page.getByTestId('poker-history')
    await expect(history.locator('li')).toHaveCount(1)
    await expect(history.locator('li')).toContainText(/(Round|Tour) 1/)
    await expect(history.locator('li')).toContainText(/(average|moyenne) 6\.33/)
    await expect(history.locator('li')).toContainText(/(median|médiane) 3/)
    await expect(history.locator('li')).toContainText(/(Some agreement|Accord partiel)/)
    // Unanimous: nobody to explain.
    await expect(page.getByTestId('poker-explain-start')).toHaveCount(0)
  }
  await a!.getByTestId('poker-history').locator('summary').click()
  await expect(a!.getByTestId('poker-history').locator('li')).toBeVisible()
  await settle(a!)
  for (const colorScheme of ['light', 'dark'] as const) {
    await a!.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    expect((await axe(a!).withTags(wcag).analyze()).violations.map((v) => `${colorScheme} ${v.id}`)).toEqual([])
  }
  expect(errors).toEqual([])
  await Promise.all(contexts.map((ctx) => ctx.close()))
})
