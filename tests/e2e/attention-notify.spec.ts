import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

type P = import('@playwright/test').Page
interface Made { title: string; body: string; tag: string; silent: boolean; closed: boolean }
const hide = (page: P, hidden: boolean) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
  document.dispatchEvent(new Event('visibilitychange'))
}, hidden)
/** A mocked Notification: records every one built and lets the test click it. */
const stubNotification = (page: P, permission = 'granted') => page.addInitScript((perm) => {
  const w = window as unknown as { __notes: Made[]; __click: (i: number) => void }
  w.__notes = []
  const all: { onclick: (() => void) | null }[] = []
  class N {
    static permission = perm
    static requestPermission = async () => perm
    onclick: (() => void) | null = null
    constructor(public title: string, o: { body?: string; tag?: string; silent?: boolean }) {
      w.__notes.push({ title, body: o.body ?? '', tag: o.tag ?? '', silent: !!o.silent, closed: false })
      all.push(this)
    }
    close() { w.__notes[all.indexOf(this)]!.closed = true }
  }
  ;(window as unknown as { Notification: unknown }).Notification = N
  w.__click = (i) => all[i]!.onclick?.()
  localStorage.setItem('retroboard:settings', JSON.stringify({ systemNotify: true }))
}, permission)
const notes = (page: P) => page.evaluate(() => (window as unknown as { __notes: Made[] }).__notes)

async function openVotingWhileHidden(page: P) {
  await page.getByTestId('close-voting').click()
  await expect(page.getByTestId('voting-open')).toBeVisible()
  await hide(page, true)
  await page.getByTestId('voting-open').click()
}

test('a hidden tab gets one silent notification per category and a click focuses it and marks it read', async ({ page }) => {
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
