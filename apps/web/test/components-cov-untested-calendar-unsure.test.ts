// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import * as vue from 'vue'
import { expect, it, vi } from 'vitest'

vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<typeof import('@retroboard/application')>()),
  parsePastedInvitation: () => ({
    ok: true,
    meeting: { title: 'T', start: null, durationMs: 60_000, attendees: 0 },
    confidence: { duration: 'low' },
  }),
}))
for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
vi.stubGlobal('useT', () => ({ t: (k: string) => k, locale: vue.ref('en') }))

it('flags a duration the reader is not sure of', async () => {
  const { default: CalendarImport } = await import('../app/components/CalendarImport.vue')
  const w = mount(CalendarImport, { global: { stubs: { Icon: true } } })
  await w.get('[data-testid="calendar-paste"]').setValue('anything')
  await w.get('[data-testid="calendar-read"]').trigger('click')
  expect(w.findAll('.check')).toHaveLength(1)
  expect(w.get('[data-testid="calendar-f-minutes"]').element.parentElement!.querySelector('.check')).not.toBeNull()
})
