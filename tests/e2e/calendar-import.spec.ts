import { expect, type Page, test } from '@playwright/test'
import { createBoard, setMode } from './helpers'

const stamp = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
const ics = (opts: { title?: string; start: number; minutes: number; people?: number; rrule?: string }) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    `DTSTART:${stamp(opts.start)}`,
    `DTEND:${stamp(opts.start + opts.minutes * 60_000)}`,
    ...(opts.rrule ? [`RRULE:${opts.rrule}`] : []),
    `SUMMARY:${opts.title ?? 'Sprint 42 retro'}`,
    ...Array.from({ length: opts.people ?? 0 }, (_, i) => `ATTENDEE;CN=Person ${i}:mailto:person${i}@example.org`),
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

const open = async (page: Page) => {
  await page.goto('/new')
  await expect(async () => {
    await page.getByTestId('calendar-import').locator('summary').click({ timeout: 1500 })
    await expect(page.getByTestId('calendar-file')).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 15_000 })
}
const drop = (page: Page, text: string) =>
  page
    .getByTestId('calendar-file')
    .setInputFiles({ name: 'invite.ics', mimeType: 'text/calendar', buffer: Buffer.from(text) })

test.describe('calendar import (change calendar-agenda-import)', () => {
  test('an .ics file proposes the title, the length and the participants, and sizes the agenda; nothing is sent', async ({
    page,
  }) => {
    const sent: { url: string; body: string | null }[] = []
    page.on('request', (r) => sent.push({ url: r.url(), body: r.postData() }))
    await open(page)
    const before = sent.length
    await drop(page, ics({ start: Date.now() + 3 * 86_400_000, minutes: 45, people: 8 }))
    await expect(page.getByTestId('calendar-f-title')).toHaveValue('Sprint 42 retro')
    await expect(page.getByTestId('calendar-f-minutes')).toHaveValue('45')
    await expect(page.getByTestId('calendar-f-people')).toContainText('8')
    await expect(page.getByTestId('calendar-proposal')).not.toContainText('example.org')
    await page.getByTestId('calendar-apply').click()
    await expect(page.getByTestId('setup-title')).toHaveValue('Sprint 42 retro')
    await expect(page.getByTestId('calendar-sized')).toContainText('45')
    await setMode(page, 'advanced')
    await expect(page.getByTestId('agenda-total')).toContainText('45')
    const phases = await page
      .locator('[data-testid^="agenda-minutes-"]')
      .evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)))
    expect(phases).toHaveLength(8)
    expect(Math.min(...phases)).toBeGreaterThanOrEqual(1)
    expect(phases.reduce((a, b) => a + b, 0)).toBe(45)
    expect(sent.slice(before).filter((r) => /Sprint|person\d|BEGIN:VEVENT/.test(`${r.url} ${r.body ?? ''}`))).toEqual(
      [],
    )
  })

  test('a pasted invitation is read and its uncertain fields are flagged for confirmation', async ({ page }) => {
    await open(page)
    await page
      .getByTestId('calendar-paste')
      .fill('Subject: Team retrospective\nWhen: Tuesday, November 3 2:00 PM-3:00 PM')
    await page.getByTestId('calendar-read').click()
    await expect(page.getByTestId('calendar-f-title')).toHaveValue('Team retrospective')
    await expect(page.getByTestId('calendar-f-minutes')).toHaveValue('60')
    await expect(page.getByTestId('calendar-f-start')).toContainText('à vérifier')
    await page.getByTestId('calendar-f-title').fill('Retro of the week')
    await page.getByTestId('calendar-apply').click()
    await expect(page.getByTestId('setup-title')).toHaveValue('Retro of the week')
  })

  test('text that is not an invitation shows an error and offers nothing', async ({ page }) => {
    await open(page)
    await page.getByTestId('calendar-paste').fill('BEGIN:VCALENDAR\nEND:VCALENDAR')
    await page.getByTestId('calendar-read').click()
    await expect(page.getByTestId('calendar-error')).toBeVisible()
    await expect(page.getByTestId('calendar-proposal')).toHaveCount(0)
  })

  test('a meeting of a length that is no retro leaves the agenda alone', async ({ page }) => {
    await open(page)
    await drop(page, ics({ start: Date.now() + 86_400_000, minutes: 5 }))
    await page.getByTestId('calendar-apply').click()
    await expect(page.getByTestId('calendar-sized')).toBeVisible()
    await setMode(page, 'advanced')
    await expect(page.getByTestId('agenda-total')).toContainText('60')
  })

  test('the start arms a "starts in 5 minutes" reminder (mocked clock)', async ({ page }) => {
    const t0 = Date.parse('2026-11-03T12:00:00Z')
    await page.clock.install({ time: t0 })
    await open(page)
    await drop(page, ics({ start: t0 + 30 * 60_000, minutes: 45 }))
    await page.getByTestId('calendar-apply').click()
    await expect(page.getByTestId('calendar-reminder')).toHaveCount(0)
    await page.clock.fastForward('20:00')
    await expect(page.getByTestId('calendar-reminder')).toHaveCount(0)
    await page.clock.fastForward('05:30')
    await expect(page.getByTestId('calendar-reminder')).toBeVisible()
  })

  test("a recurring invitation numbers the title from the team's last sprint", async ({ page }) => {
    await createBoard(page, { title: 'Sprint 41' })
    await open(page)
    await drop(
      page,
      ics({ title: 'Team retro', start: Date.now() + 14 * 86_400_000, minutes: 45, rrule: 'FREQ=WEEKLY;INTERVAL=2' }),
    )
    await expect(page.getByTestId('calendar-f-repeat')).toBeVisible()
    await page.getByTestId('calendar-apply').click()
    await expect(page.getByTestId('setup-title')).toHaveValue('Sprint 42')
  })
})
