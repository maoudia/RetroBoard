import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

type P = import('@playwright/test').Page
interface Made {
  title: string
  body: string
  tag: string
  silent: boolean
  closed: boolean
}
const hide = (page: P, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
/** A mocked Notification: records every one built and lets the test click it. */
const stubNotification = (page: P, permission = 'granted', answer = 'granted', enabled = true) =>
  page.addInitScript(
    ([perm, ans, on]) => {
      const w = window as unknown as { __notes: Made[]; __click: (i: number) => void; __asked: number }
      w.__notes = []
      w.__asked = 0
      const all: { onclick: (() => void) | null }[] = []
      class N {
        static permission = perm
        static requestPermission = async () => {
          w.__asked++
          N.permission = ans as string
          return ans
        }
        onclick: (() => void) | null = null
        constructor(
          public title: string,
          o: { body?: string; tag?: string; silent?: boolean },
        ) {
          w.__notes.push({ title, body: o.body ?? '', tag: o.tag ?? '', silent: !!o.silent, closed: false })
          all.push(this)
        }
        close() {
          w.__notes[all.indexOf(this)]!.closed = true
        }
      }
      ;(window as unknown as { Notification: unknown }).Notification = N
      w.__click = (i) => all[i]!.onclick?.()
      localStorage.setItem('retroboard:settings', JSON.stringify({ systemNotify: on }))
    },
    [permission, answer, enabled] as const,
  )
const asked = (page: P) => page.evaluate(() => (window as unknown as { __asked: number }).__asked)
const notes = (page: P) => page.evaluate(() => (window as unknown as { __notes: Made[] }).__notes)

async function openVotingWhileHidden(page: P) {
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  await hide(page, true)
  await page.getByTestId('voting-open').click()
}

test('a hidden tab gets one silent notification per category and a click focuses it and marks it read', async ({
  page,
}) => {
  await stubNotification(page)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await openVotingWhileHidden(page)
  await expect.poll(async () => (await notes(page)).length).toBe(1)
  const [n] = await notes(page)
  expect(n).toMatchObject({ tag: 'retroboard-voting', silent: true })
  expect(n!.title.length).toBeGreaterThan(0)
  await expect(page).toHaveTitle(`(1) ${plain}`)

  await page.evaluate(() => (window as unknown as { __click: (i: number) => void }).__click(0))
  await expect(page).toHaveTitle(plain)
  expect((await notes(page))[0]!.closed).toBe(true)
})

test('nothing is shown while the tab is visible or when the permission is not granted', async ({ page }) => {
  await stubNotification(page, 'default')
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await openVotingWhileHidden(page)
  await expect(page).toHaveTitle(/^\(1\) /)
  expect(await notes(page)).toHaveLength(0)
})

test('no prompt on load; the offer comes once on return from the first hidden event and the click asks', async ({
  page,
}) => {
  await stubNotification(page, 'default', 'granted', false)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  expect(await asked(page)).toBe(0)
  await expect(page.getByTestId('notify-offer-on')).toHaveCount(0)
  await openVotingWhileHidden(page)
  expect(await asked(page)).toBe(0)
  await hide(page, false)
  await expect(page.getByTestId('notify-offer-on')).toBeVisible()
  expect(await asked(page)).toBe(0)
  await page.getByTestId('notify-offer-on').click()
  await expect.poll(() => asked(page)).toBe(1)
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('retroboard:settings') ?? '{}').systemNotify))
    .toBe(true)
})

test('a refusal is remembered: the offer never returns and the title still works', async ({ page }) => {
  await stubNotification(page, 'default', 'denied', false)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const plain = await page.title()
  await openVotingWhileHidden(page)
  // The title still carries the count while the permission is undecided or refused.
  await expect(page).toHaveTitle(`(1) ${plain}`)
  await hide(page, false)
  await page.getByTestId('notify-offer-on').click()
  await expect.poll(() => asked(page)).toBe(1)
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('retroboard:settings') ?? '{}').notifyOffer))
    .toBe('refused')
  await hide(page, true)
  await hide(page, false)
  await expect(page.getByTestId('notify-offer-on')).toHaveCount(0)
  await expect(page).toHaveTitle(plain)
  expect(await notes(page)).toHaveLength(0)
})
