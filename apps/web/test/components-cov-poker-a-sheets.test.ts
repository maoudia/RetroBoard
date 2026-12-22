// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COUNTDOWN_CHOICES } from '@retroboard/application'
import { nuxtEnv } from './nuxt-env'

await nuxtEnv()
const PokerRoles = (await import('../app/components/poker/PokerRoles.vue')).default
const PokerSummary = (await import('../app/components/poker/PokerSummary.vue')).default

const VelocityField = {
  props: ['modelValue', 'numeric'],
  emits: ['update:modelValue'],
  template: '<button class="velocity" @click="$emit(\'update:modelValue\', { pointsPerDay: 2, enabled: true })" />',
}
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /></div>',
}
const ToggleSwitch = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: '<button type="button" @click="$emit(\'update:modelValue\', !modelValue)">{{ label }}</button>',
}
const ThemePicker = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button class="theme" @click="$emit(\'update:modelValue\', \'noel\')" />',
}

enableAutoUnmount(afterEach)
beforeEach(() => vi.clearAllMocks())

describe('PokerRoles', () => {
  const seat = (key: string, name: string) => ({
    key,
    name,
    me: false,
    moderator: false,
    voter: true,
    voted: false,
    hue: 1,
  })
  const base = {
    open: true,
    seats: [seat('a', 'Ada'), seat('b', 'Bob')],
    themeId: 'studio',
    everyone: false,
    autoReveal: false,
    countdown: 0,
    quick: false,
    velocity: { pointsPerDay: 1, enabled: true },
    numeric: true,
  }
  const mountRoles = (props: Record<string, unknown> = {}) =>
    mount(PokerRoles, {
      props: { ...base, ...props },
      global: { stubs: { BaseDialog, Icon, ToggleSwitch, ThemePicker, VelocityField } },
    })

  it('forwards the velocity of the team field', async () => {
    const w = mountRoles()
    await w.get('.velocity').trigger('click')
    expect(w.emitted('velocity')![0]).toEqual([{ pointsPerDay: 2, enabled: true }])
  })

  it('emits the theme, the everyone switch and the rhythm settings', async () => {
    const w = mountRoles()
    await w.get('.theme').trigger('click')
    expect(w.emitted('theme')![0]).toEqual(['noel'])
    await w.get('[data-testid="poker-everyone"]').trigger('click')
    expect(w.emitted('everyone')![0]).toEqual([true])
    await w.get('[data-testid="poker-auto-reveal"]').trigger('click')
    await w.get('[data-testid="poker-quick"]').trigger('click')
    const select = w.get('[data-testid="poker-countdown"]')
    expect(select.findAll('option')).toHaveLength(COUNTDOWN_CHOICES.length)
    await select.setValue(String(COUNTDOWN_CHOICES.at(-1)))
    expect(w.emitted('rhythm')).toEqual([
      [{ autoReveal: true }],
      [{ quick: true }],
      [{ countdown: COUNTDOWN_CHOICES.at(-1) }],
    ])
  })

  it('passes the role on and closes the sheet', async () => {
    const w = mountRoles()
    await w.findAll('[data-testid="poker-pass"]')[1]!.trigger('click')
    expect(w.emitted('transfer')![0]).toEqual(['b'])
    expect(w.emitted('update:open')![0]).toEqual([false])
  })

  it('renames a seat once a name is typed, ignores a blank one, and clears the field', async () => {
    const w = mountRoles()
    const form = w.findAll('form.rename')[0]!
    await form.trigger('submit')
    expect(w.emitted('rename')).toBeUndefined()
    const input = form.get('[data-testid="poker-rename-input"]')
    await input.setValue('   ')
    await form.trigger('submit')
    expect(w.emitted('rename')).toBeUndefined()
    await input.setValue('Adaline')
    await form.trigger('submit')
    expect(w.emitted('rename')![0]).toEqual(['a', 'Adaline'])
    expect((input.element as HTMLInputElement).value).toBe('')
  })

  it('offers the deck and the closing of the room', async () => {
    const w = mountRoles()
    await w.get('[data-testid="poker-roles-deck"]').trigger('click')
    await w.get('[data-testid="poker-close-room"]').trigger('click')
    expect(w.emitted('deck')).toHaveLength(1)
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('says nobody can take the role when the room has no other seat', () => {
    const w = mountRoles({ seats: [] })
    expect(w.find('[data-testid="poker-pass-list"]').exists()).toBe(false)
    expect(w.findAll('.hint').length).toBeGreaterThan(0)
  })

  it('forwards the close of its dialog', () => {
    const w = mountRoles()
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')![0]).toEqual([false])
  })
})

describe('PokerSummary', () => {
  const story = (id: string, title: string, key: string | null = null) => ({
    id,
    title,
    key,
    type: null,
    prior: null,
    current: false,
    estimate: null,
    rounds: 0,
  })
  const item = (index: number, story: string | null, estimate: string | null, rounds: number, rtc: number | null) => ({
    index,
    story,
    estimate,
    rounds,
    roundsToConsensus: rtc,
  })
  const summary = {
    items: [item(1, 's1', '5', 2, 1), item(2, null, '8', 1, null), item(3, 'gone', null, 3, 2)],
    estimated: 2,
    total: 13,
    rounds: 6,
  }
  const ExportAction = {
    props: ['kind', 'label', 'build', 'direct'],
    template: '<button class="export" :data-kind="kind" @click="$emit(\'built\', build())" />',
    emits: ['built'],
  }
  const mountSummary = (props: Record<string, unknown> = {}) =>
    mount(PokerSummary, {
      props: { open: true, summary, stories: [story('s1', 'Login', 'KEY-1'), story('s2', 'Logout')], ...props },
      global: { stubs: { BaseDialog, Icon, ExportAction } },
    })

  it('lists the stories of the list, then the rounds that belong to none, with the total', () => {
    const w = mountSummary()
    const rows = w.findAll('[data-testid="poker-summary-row"]')
    expect(rows).toHaveLength(4)
    expect(rows[0]!.find('th').text()).toBe('KEY-1 Login')
    expect(rows[0]!.findAll('td').map((c) => c.text())).toEqual(['5', '2', '1'])
    expect(rows[1]!.find('th').text()).toBe('Logout')
    expect(rows[1]!.findAll('td')[0]!.text()).toBe('-')
    expect(rows[1]!.findAll('td')[1]!.text()).toBe('-')
    expect(rows[2]!.find('td').text()).toBe('8')
    expect(rows[3]!.find('td').text()).toBe('-')
    expect(w.get('[data-testid="poker-summary-total"]').text()).toContain('13')
    expect(w.get('[data-testid="poker-summary-count"]').text()).toContain('6')
  })

  it('says it is empty without any story or round', () => {
    const w = mountSummary({ summary: { items: [], estimated: 0, total: 0, rounds: 0 }, stories: [] })
    expect(w.find('[data-testid="poker-summary-empty"]').exists()).toBe(true)
    expect(w.find('[data-testid="poker-summary"]').exists()).toBe(false)
  })

  it('hands the result of each export door to the actions', () => {
    const w = mountSummary()
    const results = w.findAllComponents(ExportAction).map((c) => (c.props('build') as () => Record<string, string>)())
    const [md, csv, json, copy] = results as [
      Record<string, string>,
      Record<string, string>,
      Record<string, string>,
      Record<string, string>,
    ]
    expect(md!.mime).toBe('text/markdown')
    expect(md!.name).toMatch(/^poker-summary.*\.md$/)
    expect(md!.content).toContain('KEY-1')
    expect(csv!.mime).toBe('text/csv')
    expect(json!.mime).toBe('application/json')
    expect(() => JSON.parse(json!.content!)).not.toThrow()
    expect(copy!.text).toContain('Login')
    expect(copy!.done).not.toBe('')
  })

  it('asks for the full export dialog and forwards the close of its dialog', async () => {
    const w = mountSummary()
    await w.get('[data-testid="poker-summary-export-open"]').trigger('click')
    expect(w.emitted('export')).toHaveLength(1)
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')![0]).toEqual([false])
  })
})
