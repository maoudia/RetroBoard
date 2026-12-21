// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ModeSwitch from '../app/components/ModeSwitch.vue'
import NoteCounter from '../app/components/NoteCounter.vue'
import SizePicker from '../app/components/SizePicker.vue'
import SkipLink from '../app/components/SkipLink.vue'
import VariantToggle from '../app/components/VariantToggle.vue'

const patch = vi.fn()
const settings = { s: { uiMode: 'simple' }, patch }
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const global = { stubs: { Icon } }

beforeEach(() => {
  patch.mockClear()
  settings.s.uiMode = 'simple'
  vi.stubGlobal('useT', () => ({ t: (key: string, p?: object) => (p ? `${key}:${JSON.stringify(p)}` : key) }))
  vi.stubGlobal('useSettingsStore', () => settings)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('onMounted', onMounted)
  vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
})
afterEach(() => {
  delete document.documentElement.dataset.variant
  document.body.innerHTML = ''
})

it('ModeSwitch marks the current mode and patches the other', async () => {
  const w = mount(ModeSwitch, { global })
  expect(w.get('[data-testid=mode-simple]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-testid=mode-advanced]').trigger('click')
  expect(patch).toHaveBeenCalledWith({ uiMode: 'advanced' })
  await w.get('[data-testid=mode-simple]').trigger('click')
  expect(patch).toHaveBeenCalledWith({ uiMode: 'simple' })
})

it.each([
  [10, 100, 'ok', ''],
  [80, 100, 'near', ''],
  [90, 100, 'warn', 'note.counter.near'],
  [100, 100, 'limit', 'note.counter.limit'],
])('NoteCounter level for %i/%i', (value, max, level, sr) => {
  const w = mount(NoteCounter, { props: { value, max } })
  expect(w.attributes('data-level')).toBe(level)
  expect(w.find('[role=status]').text()).toContain(sr)
  expect(w.find('[aria-hidden=true]').exists()).toBe(level !== 'ok')
})

it('SizePicker emits the picked option, in pressed or menu mode', async () => {
  const props = {
    modelValue: 'm',
    options: ['s', 'm'],
    label: 'L',
    optionLabel: (o: string) => o,
    testid: (o: string) => `t-${o}`,
  }
  const w = mount(SizePicker, { props })
  expect(w.get('[data-testid=t-m]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-testid=t-s]').trigger('click')
  expect(w.emitted('update:modelValue')?.[0]).toEqual(['s'])
  const m = mount(SizePicker, { props: { ...props, menu: true } })
  expect(m.get('[data-testid=t-m]').attributes('aria-checked')).toBe('true')
  expect(m.get('[data-testid=t-m]').attributes('role')).toBe('menuitemradio')
})

it('SkipLink focuses main, giving it a tabindex once', async () => {
  const w = mount(SkipLink)
  await w.get('a').trigger('click')
  document.body.innerHTML = '<main id="m"></main>'
  await w.get('a').trigger('click')
  expect(document.querySelector('main')?.getAttribute('tabindex')).toBe('-1')
  expect(document.activeElement).toBe(document.querySelector('main'))
  await w.get('a').trigger('click')
})

it('VariantToggle follows the root variant and patches the opposite', async () => {
  document.documentElement.dataset.variant = 'dark'
  const w = mount(VariantToggle, { props: { labelled: true }, global })
  await nextTick()
  expect(w.get('button').attributes('aria-pressed')).toBe('true')
  expect(w.text()).toBe('toolbar.variant.toLight')
  await w.get('button').trigger('click')
  expect(patch).toHaveBeenCalledWith({ variant: 'light' })
  document.documentElement.dataset.variant = 'light'
  await new Promise((r) => setTimeout(r))
  await nextTick()
  expect(w.get('button').attributes('aria-pressed')).toBe('false')
  await w.get('button').trigger('click')
  expect(patch).toHaveBeenCalledWith({ variant: 'dark' })
  w.unmount()
})
