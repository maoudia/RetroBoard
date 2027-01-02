// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { DEFAULT_LOOK, LOOK_KEY, clock, isNight, lookVars, parseLook } from '../app/utils/look'

const root = document.documentElement
const settings = { patch: vi.fn() }
let unmount: () => void = () => {}
beforeEach(() => {
  localStorage.clear()
  settings.patch.mockClear()
  for (const [k, v] of Object.entries({
    computed,
    ref,
    shallowRef,
    watch,
    useSettingsStore: () => settings,
    onBeforeUnmount: (f: () => void) => (unmount = f),
  }))
    vi.stubGlobal(k, v)
})
afterEach(() => vi.unstubAllGlobals())

describe('the look of the pages of the brand (change home-look)', () => {
  it('says the hour, and when it is night', () => {
    expect([clock(0), clock(9.25), clock(24)]).toEqual(['00:00', '09:15', '00:00'])
    expect([6.9, 7, 18.9, 19].map(isNight)).toEqual([true, false, false, true])
  })

  it('reads whatever was stored', () => {
    expect(parseLook({ material: 'matte' }).material).toBe('matte')
    expect(parseLook({ material: 'gold' }).material).toBe('matte')
    expect(parseLook({ material: 'glass' }).material).toBe('glass')
    for (const bad of [null, 'x', 3, { hour: 99, hue: -1, depth: 'deep' }]) expect(parseLook(bad)).toEqual(DEFAULT_LOOK)
    expect(parseLook({ hour: 8, hue: 40, depth: 0 })).toEqual({ material: 'matte', hour: 8, hue: 40, depth: 0 })
  })

  it('writes nothing for the look of the brand, turns every colour, warms dawn and flattens without depth', () => {
    expect(lookVars(DEFAULT_LOOK, 'light')).toEqual({})
    const turned = lookVars({ ...DEFAULT_LOOK, hue: 200 }, 'light')
    expect(turned['--sky-a']).toBe('oklch(0.83 0.095 80)')
    expect(turned['--look-hue']).toBe('200')
    const noon = lookVars({ ...DEFAULT_LOOK, hour: 13 }, 'dark')['--sky-b']
    const dawn = lookVars({ ...DEFAULT_LOOK, hour: 7 }, 'dark')['--sky-b']
    expect([noon, dawn]).toEqual(['oklch(0.32 0.090 42)', 'oklch(0.32 0.160 42)'])
    expect(lookVars({ ...DEFAULT_LOOK, depth: 0 }, 'light')['--shade']).toBe('rgb(68 92 138 / 0)')
  })

  it('wears the look, keeps it on the device, turns the light with the hour and gives the page back', async () => {
    const { useLook, wearLook } = await import('../app/composables/useLook')
    localStorage.setItem(LOOK_KEY, JSON.stringify({ hue: 90 }))
    const variant = ref<'light' | 'dark'>('light')
    wearLook(() => variant.value)
    expect(root.style.getPropertyValue('--look-hue')).toBe('90')
    expect(root.dataset.look).toBe('')
    const { look, set, reset } = useLook()
    set({ hour: 22 })
    expect(settings.patch).toHaveBeenLastCalledWith({ variant: 'dark' })
    set({ hour: 23 })
    expect(settings.patch).toHaveBeenCalledTimes(1)
    set({ hour: 9 })
    expect(settings.patch).toHaveBeenLastCalledWith({ variant: 'light' })
    set({ depth: 0.2, material: 'soft' })
    await nextTick()
    expect(root.dataset.material).toBe('soft')
    expect(JSON.parse(localStorage.getItem(LOOK_KEY)!)).toEqual(look.value)
    reset()
    await nextTick()
    expect(root.style.getPropertyValue('--look-hue')).toBe('')
    expect('look' in root.dataset).toBe(false)
    expect(root.dataset.material).toBe('matte')
    expect(localStorage.getItem(LOOK_KEY)).toBeNull()
    set({ hue: 10 })
    await nextTick()
    unmount()
    expect(root.style.getPropertyValue('--sky-a')).toBe('')
    expect('material' in root.dataset).toBe(false)
  })
})

describe('HomeLook', () => {
  it('turns the three knobs, surprises and goes back to the original', async () => {
    vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
    const look = shallowRef({ ...DEFAULT_LOOK })
    const set = vi.fn()
    const reset = vi.fn()
    vi.stubGlobal('useLook', () => ({ look, set, reset }))
    const { default: HomeLook } = await import('../app/components/HomeLook.vue')
    const Dropdown = { template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot /></div>' }
    const w = mount(HomeLook, { global: { stubs: { Dropdown, Icon: true, LocaleSwitch: true } } })
    const [hour, hue, depth] = w.findAll('input[type=range]')
    await w.get('[data-testid=look-matte]').trigger('click')
    expect(set).toHaveBeenLastCalledWith({ material: 'matte' })
    set.mockClear()
    await hour!.setValue('20')
    await hue!.setValue('45')
    await depth!.setValue('0.75')
    expect(set.mock.calls.map(([v]) => v)).toEqual([{ hour: 20 }, { hue: 45 }, { depth: 0.75 }])
    expect(hour!.attributes('aria-valuetext')).toBe('12:00')
    look.value = { material: 'glass', hour: 22, hue: 0, depth: 1 }
    await nextTick()
    expect(w.html()).toContain('lucide:moon')
    await w.get('[data-testid=look-surprise]').trigger('click')
    expect(parseLook(set.mock.lastCall![0])).toEqual(set.mock.lastCall![0])
    await w.get('[data-testid=look-reset]').trigger('click')
    expect(reset).toHaveBeenCalled()
  })
})
