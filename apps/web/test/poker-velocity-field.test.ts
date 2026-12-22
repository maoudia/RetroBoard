// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import VelocityField from '../app/components/poker/VelocityField.vue'

const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button @click="$emit(\'update:modelValue\', !modelValue)" />',
}
const global = { components: { ToggleSwitch } }
const props = (o: object = {}) => ({ modelValue: { pointsPerDay: 1, enabled: true }, numeric: true, ...o })

it('sends the switch and a valid rate keeps the other half', async () => {
  const w = mount(VelocityField, { props: props({ modelValue: { pointsPerDay: 1.5, enabled: true } }), global })
  await w.get('[data-testid=poker-velocity-on]').trigger('click')
  expect(w.emitted('update:modelValue')![0]).toEqual([{ pointsPerDay: 1.5, enabled: false }])
  await w.get('[data-testid=poker-velocity-rate]').setValue(1.7)
  expect(w.emitted('update:modelValue')![1]).toEqual([{ pointsPerDay: 1.7, enabled: true }])
})

it('sends nothing for a rate out of range and puts the last good one back; follows the model', async () => {
  const w = mount(VelocityField, { props: props(), global })
  const input = w.get<HTMLInputElement>('[data-testid=poker-velocity-rate]')
  await input.setValue(0)
  expect(w.emitted('update:modelValue')).toBeUndefined()
  expect(input.element.value).toBe('1')
  await w.setProps({ modelValue: { pointsPerDay: 2.5, enabled: true } })
  expect(input.element.value).toBe('2.5')
})

it('says it applies to numeric decks only when the deck is not one', () => {
  expect(mount(VelocityField, { props: props(), global }).find('[data-testid=poker-velocity-numeric]').exists()).toBe(
    false,
  )
  expect(
    mount(VelocityField, { props: props({ numeric: false }), global })
      .find('[data-testid=poker-velocity-numeric]')
      .exists(),
  ).toBe(true)
})
