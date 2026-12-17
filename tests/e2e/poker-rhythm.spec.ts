import { expect, type Page, test } from '@playwright/test'
import { axe, settle } from './helpers'
import { room, wcag } from './poker-room'

/**
 * The rhythm of a poker room (change scrum-poker, task 3.3): reveal by itself when everyone has voted, the countdown that reveals the cards
 * already in, and the quick-estimate mode that keeps a unanimous card and opens the next story. The countdown runs on a fake clock.
 */
const rhythm = async (page: Page, set: (page: Page) => Promise<void>) => {
  await page.getByTestId('poker-roles').click()
  await set(page)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('poker-rhythm')).toHaveCount(0)
}
const stories = async (page: Page, list: string) => {
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-story-paste').fill(list)
  await page.getByTestId('poker-story-paste-add').click()
  await expect(page.getByTestId('poker-story')).toHaveCount(list.split('\n').length)
  await page.keyboard.press('Escape')
}

test('with auto-reveal and quick estimate, the last card reveals the round, a unanimous card is kept and the next story opens', async ({
  browser,
}) => {
  const {
    pages: [a, b],
    contexts,
    errors,
  } = await room(browser, ['Ann', 'Bob'])
  await stories(a!, 'Alpha\nBeta')
  await rhythm(a!, async (p) => {
    // A voter cannot change the rhythm: the roles button is the moderator's.
    await expect(b!.getByTestId('poker-roles')).toHaveCount(0)
    await p.getByTestId('poker-auto-reveal').check()
    await p.getByTestId('poker-quick').check()
    await expect(p.getByTestId('poker-countdown')).toHaveValue('0')
    expect((await axe(p).withTags(wcag).analyze()).violations.map((v) => v.id)).toEqual([])
  })

  // 5 is card-4 of the Fibonacci deck. The first card does not reveal; the last one does, with no button pressed.
  await a!.getByTestId('poker-card-4').check({ force: true })
  await expect(a!.getByTestId('poker-reveal')).toHaveCount(0)
  await expect(a!.getByTestId('poker-results')).toHaveCount(0)
  // A click, not `check`: the room reveals the instant the last card is in (over the direct link too), before a check could read its own state back.
  await b!.getByTestId('poker-card-4').click({ force: true })
  // Unanimous: the card is kept for Alpha and the round of Beta opens, on both devices.
  for (const page of [a!, b!]) {
    await expect(page.getByTestId('poker-round')).toHaveText(/2/)
    await expect(page.getByTestId('poker-story-line')).toContainText('Beta')
    await expect(page.getByTestId('poker-results')).toHaveCount(0)
  }
  await a!.getByTestId('poker-stories-open').click()
  await expect(a!.getByTestId('poker-story').first().getByTestId('poker-story-estimate')).toContainText('5')
  await a!.keyboard.press('Escape')

  // Two different cards: the round reveals by itself and stops there for the discussion, nothing is decided.
  await a!.getByTestId('poker-card-3').check({ force: true })
  await b!.getByTestId('poker-card-5').click({ force: true })
  for (const page of [a!, b!]) {
    await expect(page.getByTestId('poker-results')).toBeVisible()
    await expect(page.getByTestId('poker-round')).toHaveText(/2/)
    await expect(page.getByTestId('poker-estimate')).toHaveCount(0)
  }
  await settle(a!)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((ctx) => ctx.close()))
})

test('a countdown shows the time left to everyone and reveals the cards already in when it is over', async ({
  browser,
}) => {
  const {
    pages: [a, b],
    contexts,
    errors,
  } = await room(browser, ['Ann', 'Bob'], async (first) => {
    await first.clock.install()
  })
  await rhythm(a!, async (p) => {
    await p.getByTestId('poker-countdown').selectOption('15')
  })
  // The setting is for the rounds to come: play the first one out and open the next.
  await a!.getByTestId('poker-card-2').check({ force: true })
  await a!.getByTestId('poker-reveal').click()
  await a!.getByTestId('poker-next').click()
  for (const page of [a!, b!]) {
    await expect(page.getByTestId('poker-round')).toHaveText(/2/)
    await expect(page.getByTestId('poker-status')).toContainText(/(0:1[45]) (left|restant)/)
  }
  // One card is in, the other voter is slow; the countdown is not over yet.
  await a!.getByTestId('poker-card-3').check({ force: true })
  await a!.clock.runFor(5_000)
  await expect(a!.getByTestId('poker-status')).toContainText(/0:(09|10) (left|restant)/)
  await expect(a!.getByTestId('poker-results')).toHaveCount(0)
  // Time is up: the device that opened the round reveals what is in, and everyone sees it.
  await a!.clock.runFor(11_000)
  for (const page of [a!, b!]) await expect(page.getByTestId('poker-results')).toBeVisible()
  await expect(b!.getByTestId('poker-median')).toHaveText('3')
  await expect(a!.getByTestId('poker-status')).not.toContainText(/(left|restant)/)
  expect(errors).toEqual([])
  await Promise.all(contexts.map((ctx) => ctx.close()))
})
