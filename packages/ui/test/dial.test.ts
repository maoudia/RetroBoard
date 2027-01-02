// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref, watch } from 'vue'
import Dial from '../src/Dial.vue'

beforeAll(() => {
  for (const [k, v] of Object.entries({ computed, ref, watch })) vi.stubGlobal(k, v)
})
const knob = (props: Record<string, unknown>) => {
  const w = mount(Dial, { props: { label: 'Hue', value: '0', max: 360, step: 5, modelValue: 90, ...props } })
  const ring = w.get('.ui-dial-ring')
  const el = ring.element as HTMLElement
  el.getBoundingClientRect = () => ({ x: 0, y: 0, width: 100, height: 100 }) as DOMRect
  el.setPointerCapture = vi.fn()
  const at = (type: string, x: number, y: number) =>
    el.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1 }))
  const last = () => w.emitted('update:modelValue')?.at(-1)?.[0]
  return { w, at, last }
}

describe('Dial', () => {
  it('turns with the hand, all the way round when it is endless', async () => {
    const { at, last, w } = knob({ endless: true })
    await nextTick()
    expect((w.element as HTMLElement).style.getPropertyValue('--at')).toBe('90deg')
    at('pointermove', 100, 50)
    expect(w.emitted('update:modelValue')).toBeUndefined() // nobody holds it
    at('pointerdown', 100, 50)
    at('pointermove', 50, 100) // a quarter to the right
    expect(last()).toBe(180)
    at('pointermove', 0, 50)
    at('pointermove', 50, 0)
    expect(last()).toBe(0)
    at('pointerup', 50, 0)
    const n = w.emitted('update:modelValue')!.length
    at('pointermove', 100, 50)
    expect(w.emitted('update:modelValue')).toHaveLength(n)
  })

  it('stops at both ends when it is not, and the keyboard has the range input', async () => {
    const { at, last, w } = knob({ max: 1, step: 0.05, modelValue: 0.9 })
    at('pointerdown', 100, 50)
    at('pointermove', 50, 100)
    expect(last()).toBe(1)
    at('pointermove', 50, 0)
    at('pointermove', 0, 50)
    at('pointercancel', 0, 50)
    await w.get('input').setValue('0.5')
    expect(last()).toBe(0.5)
  })
})
