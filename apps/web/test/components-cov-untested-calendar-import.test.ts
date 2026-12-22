// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import CalendarImport from '../app/components/CalendarImport.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
vi.stubGlobal('useT', () => ({
  t: (k: string, p?: object) => (p ? `${k}${JSON.stringify(p)}` : k),
  locale: vue.ref('en'),
}))
enableAutoUnmount(afterEach)

const ics = (extra = '') =>
  [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'SUMMARY:Sprint retro',
    'DTSTART:20261201T100000Z',
    'DTEND:20261201T110000Z',
    extra,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n')
const mnt = () => mount(CalendarImport, { global: { stubs: { Icon: true } } })
const read = async (w: ReturnType<typeof mnt>, text: string) => {
  await w.get('[data-testid="calendar-paste"]').setValue(text)
  await w.get('[data-testid="calendar-read"]').trigger('click')
}
const file = (text: string, size = text.length) => ({ size, text: async () => text }) as unknown as File
const pick = async (w: ReturnType<typeof mnt>, f: File | undefined) => {
  const input = w.get('[data-testid="calendar-file"]')
  Object.defineProperty(input.element, 'files', { value: f ? [f] : [], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

it('keeps the read button off until something is pasted', async () => {
  const w = mnt()
  expect(w.get('[data-testid="calendar-read"]').attributes('disabled')).toBeDefined()
  await w.get('[data-testid="calendar-paste"]').setValue('x')
  expect(w.get('[data-testid="calendar-read"]').attributes('disabled')).toBeUndefined()
})

it('reads a pasted ics, lets the person edit it and applies it', async () => {
  const w = mnt()
  await read(w, ics('ATTENDEE:mailto:a@b.co\r\nATTENDEE:mailto:c@d.co\r\nRRULE:FREQ=WEEKLY;INTERVAL=2'))
  expect((w.get('[data-testid="calendar-f-title"]').element as HTMLInputElement).value).toBe('Sprint retro')
  expect((w.get('[data-testid="calendar-f-minutes"]').element as HTMLInputElement).value).toBe('60')
  expect(w.get('[data-testid="calendar-f-people"]').text()).toContain('"n":2')
  expect(w.get('[data-testid="calendar-f-repeat"]').text()).toContain('calendar.every')
  expect(w.get('[data-testid="calendar-f-start"]').text()).not.toContain('calendar.f.unknown')
  await w.get('[data-testid="calendar-f-title"]').setValue('  Retro  ')
  await w.get('[data-testid="calendar-f-minutes"]').setValue('45')
  await w.get('[data-testid="calendar-apply"]').trigger('click')
  const [m] = w.emitted('apply')![0] as [{ title: string; durationMs: number }]
  expect(m.title).toBe('Retro')
  expect(m.durationMs).toBe(45 * 60_000)
})

it('applies no title and no duration when both are cleared, and names a repeat that is not weekly', async () => {
  const w = mnt()
  await read(w, ics('RRULE:FREQ=DAILY'))
  expect(w.get('[data-testid="calendar-f-repeat"]').text()).toContain('calendar.repeats')
  expect(w.find('[data-testid="calendar-f-people"]').exists()).toBe(false)
  await w.get('[data-testid="calendar-f-title"]').setValue('')
  await w.get('[data-testid="calendar-f-minutes"]').setValue('')
  await w.get('[data-testid="calendar-apply"]').trigger('click')
  const [m] = w.emitted('apply')![0] as [{ title: null; durationMs: null }]
  expect(m.title).toBeNull()
  expect(m.durationMs).toBeNull()
})

it('says why a text that is no invitation is refused and drops a former proposal', async () => {
  const w = mnt()
  await read(w, ics())
  expect(w.find('[data-testid="calendar-proposal"]').exists()).toBe(true)
  await read(w, 'BEGIN:VCALENDAR\r\nEND:VCALENDAR')
  expect(w.find('[data-testid="calendar-error"]').exists()).toBe(true)
  expect(w.find('[data-testid="calendar-proposal"]').exists()).toBe(false)
})

it('reads an invitation pasted as plain text and flags the fields it is unsure of', async () => {
  const w = mnt()
  await read(w, 'Retro\nTuesday 1 December 2026 10:00 - 11:00\nevery 2 weeks')
  expect(w.findAll('.check').length).toBeGreaterThan(0)
  expect(w.get('[data-testid="calendar-f-repeat"]').text()).toContain('calendar.every{"n":2}')
})

it('refuses a pasted text that holds no event and an invitation without a title', async () => {
  const w = mnt()
  await read(w, 'x'.repeat(130))
  expect(w.get('[data-testid="calendar-error"]').exists()).toBe(true)
  await read(w, ics().replace('SUMMARY:Sprint retro\r\n', ''))
  expect((w.get('[data-testid="calendar-f-title"]').element as HTMLInputElement).value).toBe('')
})

it('says the start is unknown when the pasted text has no day', async () => {
  const w = mnt()
  await read(w, 'Retro')
  expect(w.get('[data-testid="calendar-f-start"]').text()).toContain('calendar.f.unknown')
})

it('reads a dropped or picked file, refuses a huge one and reports an unreadable one', async () => {
  const w = mnt()
  await pick(w, file(ics()))
  expect(w.find('[data-testid="calendar-proposal"]').exists()).toBe(true)
  await pick(w, file('x', 10_000_000))
  expect(w.get('[data-testid="calendar-error"]').text()).toContain('too-large')
  expect(w.find('[data-testid="calendar-proposal"]').exists()).toBe(false)
  await pick(w, { size: 1, text: async () => Promise.reject(new Error('no')) } as unknown as File)
  expect(w.get('[data-testid="calendar-error"]').text()).toContain('unreadable')
  await pick(w, undefined)
  const drop = w.get('[data-testid="calendar-drop"]')
  await drop.trigger('dragover')
  expect(drop.classes()).toContain('over')
  await drop.trigger('dragleave')
  expect(drop.classes()).not.toContain('over')
  await drop.trigger('dragover')
  await drop.trigger('drop', { dataTransfer: { files: [file(ics())] } })
  await flushPromises()
  expect(drop.classes()).not.toContain('over')
  expect(w.find('[data-testid="calendar-proposal"]').exists()).toBe(true)
  await drop.trigger('drop', {})
})
