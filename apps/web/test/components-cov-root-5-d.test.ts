// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIMITS, presetPhases, type PhaseInput } from '@retroboard/domain'
import { Icon, stubVue } from './components-cov-root-5-env'
import AgendaEditor, { type AgendaDraft } from '../app/components/AgendaEditor.vue'

enableAutoUnmount(afterEach)
const ToggleSwitch = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: '<button type="button" @click="$emit(\'update:modelValue\', !modelValue)">{{ label }}</button>',
}
const CheckPill = { props: ['modelValue', 'label'], template: '<input type="checkbox" :checked="modelValue" />' }
const stubs = { Icon, ToggleSwitch, CheckPill }

const base = (extra: Partial<AgendaDraft> = {}): AgendaDraft => ({
  enabled: true,
  phases: presetPhases(60),
  rules: false,
  autoPublish: false,
  ...extra,
})

function setup(draft: AgendaDraft, mode: 'simple' | 'advanced' = 'advanced') {
  vi.stubGlobal('useSettingsStore', () => ({ s: { uiMode: mode } }))
  const w = mount(AgendaEditor, {
    props: { modelValue: draft, 'onUpdate:modelValue': (v: AgendaDraft) => w.setProps({ modelValue: v }) },
    global: { stubs },
  })
  return w
}
const draftOf = (w: ReturnType<typeof setup>) => w.props('modelValue') as AgendaDraft

beforeEach(() => {
  vi.unstubAllGlobals()
  stubVue()
})

describe('AgendaEditor', () => {
  it('shows only the switch while disabled and enables through it', async () => {
    const w = setup(base({ enabled: false }))
    expect(w.find('[data-testid="agenda-total"]').exists()).toBe(false)
    await w.get('[data-testid="agenda-enabled"]').trigger('click')
    expect(draftOf(w).enabled).toBe(true)
    expect(w.find('[data-testid="agenda-total"]').exists()).toBe(true)
  })

  it('applies presets, marks the matching one and totals minutes', async () => {
    const w = setup(base({ phases: presetPhases(60) }))
    expect(w.get('[data-testid="agenda-preset-60"]').classes()).toContain('on')
    await w.get('[data-testid="agenda-preset-30"]').trigger('click')
    expect(draftOf(w).phases).toEqual(presetPhases(30))
    expect(w.get('[data-testid="agenda-preset-30"]').classes()).toContain('on')
    expect(w.get('[data-testid="agenda-preset-60"]').classes()).not.toContain('on')
  })

  it('clamps minutes, with a 1 minute floor for non-numbers', async () => {
    const w = setup(base())
    const input = w.get('[data-testid="agenda-minutes-0"]')
    await input.setValue('9999')
    expect(draftOf(w).phases[0]!.minutes).toBe(LIMITS.maxPhaseMinutes)
    await input.setValue('abc')
    expect(draftOf(w).phases[0]!.minutes).toBe(1)
    await input.setValue('7.4')
    expect(draftOf(w).phases[0]!.minutes).toBe(7)
    expect(draftOf(w).phases[1]!.minutes).toBe(presetPhases(60)[1]!.minutes)
  })

  it('moves a phase down and up, with the edges disabled', async () => {
    const w = setup(base())
    const kinds = () => draftOf(w).phases.map((p) => p.kind)
    const first = kinds()
    const rows = () => w.findAll('li[data-testid^="agenda-row-"]')
    const [up0, down0] = rows()[0]!.findAll('.mini-btn')
    expect(up0!.attributes('disabled')).toBeDefined()
    await down0!.trigger('click')
    expect(kinds().slice(0, 2)).toEqual([first[1], first[0]])
    await rows()[1]!.findAll('.mini-btn')[0]!.trigger('click')
    expect(kinds()).toEqual(first)
    const last = rows().at(-1)!.findAll('.mini-btn')[1]!
    expect(last.attributes('disabled')).toBeDefined()
    // a click that slips through on the edge does nothing
    last.element.removeAttribute('disabled')
    await last.trigger('click')
    expect(kinds()).toEqual(first)
    up0!.element.removeAttribute('disabled')
    await up0!.trigger('click')
    expect(kinds()).toEqual(first)
  })

  it('removes a phase and offers the estimate back', async () => {
    const withEstimate: PhaseInput[] = [...presetPhases(30), { kind: 'estimate', minutes: 5 }]
    const w = setup(base({ phases: withEstimate }))
    expect(w.find('[data-testid="agenda-add-estimate"]').exists()).toBe(false)
    const n = withEstimate.length
    await w.get('[data-testid="agenda-row-8"] .mini-btn:last-of-type').trigger('click')
    expect(draftOf(w).phases).toHaveLength(n - 1)
    await w.get('[data-testid="agenda-add-estimate"]').trigger('click')
    expect(draftOf(w).phases.at(-1)).toEqual({ kind: 'estimate', minutes: 40 })
  })

  it('does not let the last phase go', () => {
    const w = setup(base({ phases: [{ kind: 'write', minutes: 5 }] }))
    expect(w.get('[data-testid="agenda-row-0"] .mini-btn:last-of-type').attributes('disabled')).toBeDefined()
  })

  it('toggles the rules and options through their pills and switches', async () => {
    const w = setup(base({ progressBar: false, chain: false, autoStart: true }))
    expect(w.get('[data-testid="agenda-progress-bar"]').text()).toBe('agenda.progressBar')
    await w.get('[data-testid="agenda-progress-bar"]').trigger('click')
    expect(draftOf(w).progressBar).toBe(true)
    for (const [id, key] of [
      ['rules', 'rules'],
      ['autopublish', 'autoPublish'],
      ['chain', 'chain'],
      ['autostart', 'autoStart'],
    ] as const) {
      const box = w.get(`[data-testid="agenda-${id}"]`)
      const was = (draftOf(w) as unknown as Record<string, unknown>)[key]
      ;(box.element as HTMLInputElement).checked = !was
      await box.trigger('change')
      expect((draftOf(w) as unknown as Record<string, unknown>)[key]).toBe(!was)
    }
    expect(draftOf(w).chain).toBe(true)
    expect(draftOf(w).autoStart).toBe(false)
  })

  it('keeps the policy switches out of the simple mode', () => {
    const w = setup(base(), 'simple')
    expect(w.find('[data-testid="agenda-policy-0"]').exists()).toBe(false)
  })

  it('keeps only what differs from the preset in a phase policy, and resets it', async () => {
    const w = setup(base())
    expect(w.find('[data-testid="agenda-policy-reset-0"]').exists()).toBe(false)
    const caps = w.findAll('[data-testid^="agenda-policy-0-"]')
    expect(caps.length).toBeGreaterThan(0)
    const toggled = [] as string[]
    for (const c of caps) {
      await c.trigger('click')
      if (draftOf(w).phases[0]!.policy) toggled.push(c.attributes('data-testid')!)
      await c.trigger('click')
      expect(draftOf(w).phases[0]!.policy).toBeUndefined()
      expect('policy' in draftOf(w).phases[0]!).toBe(false)
    }
    expect(toggled.length).toBeGreaterThan(0)
    await w.get(`[data-testid="${toggled[0]}"]`).trigger('click')
    expect(draftOf(w).phases[0]!.policy).toBeDefined()
    expect(w.get('[data-testid="agenda-policy-0"] .badge').exists()).toBe(true)
    await w.get('[data-testid="agenda-policy-reset-0"]').trigger('click')
    expect('policy' in draftOf(w).phases[0]!).toBe(false)
    expect(w.find('[data-testid="agenda-policy-reset-0"]').exists()).toBe(false)
  })
})
