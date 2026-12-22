// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LandingWalkthrough from '../app/components/LandingWalkthrough.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
vi.stubGlobal('useT', () => ({ t: (k: string) => k }))

let reduced = false
enableAutoUnmount(afterEach)
beforeEach(() => {
  reduced = false
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  window.matchMedia = (() => ({ matches: reduced })) as never
})
afterEach(() => vi.useRealTimers())

const scene = (w: ReturnType<typeof mount>) => w.get('[data-testid="walkthrough"]').attributes('data-scene')

it('moves to the next scene every six seconds and wraps around', async () => {
  const w = mount(LandingWalkthrough, { global: { stubs: { Icon: true } } })
  expect(scene(w)).toBe('0')
  await vi.advanceTimersByTimeAsync(6000)
  expect(scene(w)).toBe('1')
  await vi.advanceTimersByTimeAsync(36000)
  expect(scene(w)).toBe('0')
  expect(w.find('[data-testid="wt-scene-1"]').classes()).toContain('on')
  expect(w.find('.screen').attributes('aria-live')).toBe('off')
})

it('pauses, resumes with announcements and jumps to a scene', async () => {
  const w = mount(LandingWalkthrough, { global: { stubs: { Icon: true } } })
  const toggle = w.get('[data-testid="wt-toggle"]')
  await toggle.trigger('click')
  expect(w.get('.wt').classes()).toContain('paused')
  await vi.advanceTimersByTimeAsync(12000)
  expect(scene(w)).toBe('0')
  await w.get('[data-testid="wt-pip-4"]').trigger('click')
  expect(scene(w)).toBe('3')
  await vi.advanceTimersByTimeAsync(12000)
  expect(scene(w)).toBe('3')
  await toggle.trigger('click')
  expect(w.get('.wt').classes()).not.toContain('paused')
  expect(w.find('.screen').attributes('aria-live')).toBe('polite')
  await vi.advanceTimersByTimeAsync(3000)
  await w.get('[data-testid="wt-pip-2"]').trigger('click')
  await vi.advanceTimersByTimeAsync(5000)
  expect(scene(w)).toBe('1')
  await vi.advanceTimersByTimeAsync(1000)
  expect(scene(w)).toBe('2')
  expect(w.get('[data-testid="wt-pip-3"]').attributes('aria-current')).toBe('step')
})

it('shows every frame and does not move with reduced motion', async () => {
  reduced = true
  const w = mount(LandingWalkthrough, { global: { stubs: { Icon: true } } })
  await vue.nextTick()
  expect(w.get('.wt').classes()).toContain('paused')
  await vi.advanceTimersByTimeAsync(20000)
  expect(scene(w)).toBe('0')
})
