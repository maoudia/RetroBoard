import { expect, test } from '@playwright/test'
import { createBoard } from './helpers'

type P = import('@playwright/test').Page
const settingsOf = (page: P) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('retroboard:settings') ?? '{}') as Record<string, unknown>)
/** The browser of the suite is French: the settings are merged once (not on a reload) with what the test needs. */
const seed = (page: P, extra: Record<string, unknown> = {}) =>
  page.addInitScript((init) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    const now = JSON.parse(localStorage.getItem('retroboard:settings') ?? '{}') as Record<string, unknown>
    localStorage.setItem('retroboard:settings', JSON.stringify({ ...now, ...init }))
  }, extra)
async function openCentre(page: P, extra: Record<string, unknown> = {}, lang: 'en' | 'fr' = 'en') {
  await seed(page, extra)
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await page.getByTestId('btn-profile').click()
  await page.getByTestId(`pref-lang-${lang}`).click()
  await expect(page.getByTestId('notification-centre')).toBeVisible()
}

test('every category has a switch that says its importance in words and its default', async ({ page }) => {
  await openCentre(page)
  const phase = page.getByTestId('attn-cat-phase')
  await expect(phase).toBeChecked()
  await expect(page.getByTestId('notification-centre')).toContainText('Important, on by default')
  const idea = page.getByTestId('attn-cat-idea')
  await expect(idea).not.toBeChecked()
  await expect(page.getByTestId('notification-centre')).toContainText('Quiet, off by default')
  await idea.check()
  await expect.poll(async () => (await settingsOf(page)).attnCats).toEqual({ idea: true })
})

test('do not disturb is a visible state, with a duration and an off choice', async ({ page }) => {
  await openCentre(page)
  await page.getByTestId('attn-dnd-60').click()
  await expect(page.getByTestId('notification-centre')).toContainText('Do not disturb is on')
  const until = (await settingsOf(page)).attnDndUntil as number
  expect(until).toBeGreaterThan(Date.now() + 50 * 60_000)
  await page.getByTestId('attn-dnd-forever').click()
  expect((await settingsOf(page)).attnDndUntil).toBe(-1)
  await page.getByTestId('attn-dnd-off').click()
  expect((await settingsOf(page)).attnDndUntil).toBe(0)
})

test('the privacy level says in words that the text leaves the app, and the default is generic', async ({ page }) => {
  await openCentre(page)
  const hint = page.getByTestId('attn-privacy-hint')
  await expect(hint).toContainText('no idea, no name')
  await page.getByTestId('attn-privacy-full').click()
  await expect(hint).toContainText("operating system's notification centre")
  expect((await settingsOf(page)).attnPrivacy).toBe('full')
})

test('the supported surfaces are explained, and the old switch is migrated without asking again', async ({ page }) => {
  await openCentre(page, { systemNotify: true })
  await expect(page.getByTestId('attn-surfaces')).toContainText('Tab title count')
  const s = await settingsOf(page)
  expect(s.systemNotify).toBe(true)
  expect(s.attnCats).toEqual({ timer: true, phase: true })
})

test('the centre is in French too', async ({ page }) => {
  await openCentre(page, {}, 'fr')
  await expect(page.getByTestId('notification-centre')).toContainText('Centre de notifications')
  await expect(page.getByTestId('notification-centre')).toContainText('Important, activé par défaut')
})
