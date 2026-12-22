// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ChartGauge from '../app/components/ChartGauge.vue'
import CompanionBubble from '../app/components/CompanionBubble.vue'
import DndIndicator from '../app/components/DndIndicator.vue'
import FeedbackLinks from '../app/components/FeedbackLinks.vue'
import IconSyncShield from '../app/components/IconSyncShield.vue'
import KindSwitch from '../app/components/KindSwitch.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const stubs = { Icon }
const settings = reactive({ s: { attnDndUntil: 0 } })
const board = reactive<{ roomId: string; access: { canSteer: boolean } }>({ roomId: 'r1', access: { canSteer: true } })
const perBoard = { of: vi.fn((_id: string): { muted: boolean } | undefined => undefined) }
const ui = { open: vi.fn() }
const replace = vi.fn()
const locale = vue.ref('en')
vi.stubGlobal('useT', () => ({ t: (k: string) => k, locale }))
vi.stubGlobal('useSettingsStore', () => settings)
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useBoardAttentionStore', () => perBoard)
vi.stubGlobal('useUiStore', () => ui)
vi.stubGlobal('useRouter', () => ({ replace }))
vi.stubGlobal('useRuntimeConfig', () => ({ public: { appVersion: '1.2.3' } }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  settings.s.attnDndUntil = 0
  board.access.canSteer = true
  perBoard.of.mockReturnValue(undefined)
})

it('ChartGauge clamps the share', () => {
  const dash = (share: number) =>
    mount(ChartGauge, { props: { share, centre: 'c' } })
      .find('.fill')
      .attributes('stroke-dasharray')
  expect(dash(-1)).toMatch(/^0 /)
  expect(dash(2)).toBe(dash(1))
  expect(dash(0.5)).not.toBe(dash(1))
})

it('IconSyncShield dashes the shield for off and unsupported only', () => {
  const dashed = (status: 'off' | 'unsupported' | 'synced') =>
    mount(IconSyncShield, { props: { status } }).find('path').attributes('stroke-dasharray')
  expect(dashed('off')).toBe('3 2.2')
  expect(dashed('unsupported')).toBe('3 2.2')
  expect(dashed('synced')).toBeUndefined()
})

it('KindSwitch navigates to the chosen kind', async () => {
  const w = mount(KindSwitch, { props: { kind: 'retro' } })
  await w.find('[data-testid="new-kind-poker"]').trigger('click')
  expect(replace).toHaveBeenCalledWith({ path: '/new', query: { kind: 'poker' } })
  await w.find('[data-testid="new-kind-retro"]').trigger('click')
  expect(replace).toHaveBeenLastCalledWith({ path: '/new' })
  expect(w.find('[data-testid="new-kind-retro"]').attributes('aria-pressed')).toBe('true')
})

it('DndIndicator shows for a running timed do-not-disturb and ends on time', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
  settings.s.attnDndUntil = 1_000_000 + 5000
  const w = mount(DndIndicator, { global: { stubs } })
  expect(w.find('[data-testid="btn-dnd"]').attributes('aria-label')).toBe('attention.dnd.on')
  await w.find('[data-testid="btn-dnd"]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('profile')
  await vi.advanceTimersByTimeAsync(5100)
  expect(w.find('[data-testid="btn-dnd"]').exists()).toBe(false)
})

it('DndIndicator shows for a muted board and re-arms when the end changes', async () => {
  vi.useFakeTimers()
  perBoard.of.mockReturnValue({ muted: true })
  const w = mount(DndIndicator, { global: { stubs } })
  expect(w.find('[data-testid="btn-dnd"]').attributes('title')).toBe('attention.board.muted')
  settings.s.attnDndUntil = Date.now() + 1000
  await vue.nextTick()
  expect(w.find('[data-testid="btn-dnd"]').attributes('title')).toBe('attention.dnd.on')
  perBoard.of.mockReturnValue(undefined)
  w.unmount()
})

it('DndIndicator is hidden when nothing is on', () => {
  expect(mount(DndIndicator, { global: { stubs } }).find('button').exists()).toBe(false)
})

const message = { persona: 'fox', source: 'ai', text: 'Hello' } as never

it('CompanionBubble hides itself after a delay unless held, and shares and closes', async () => {
  vi.useFakeTimers()
  const w = mount(CompanionBubble, { props: { message }, global: { stubs } })
  const aside = w.find('aside')
  await aside.trigger('pointerenter')
  await vi.advanceTimersByTimeAsync(13_000)
  expect(w.emitted('close')).toBeUndefined()
  await aside.trigger('pointerleave')
  await vi.advanceTimersByTimeAsync(12_000)
  expect(w.emitted('close')).toHaveLength(1)
  await w.find('[data-testid="companion-share"]').trigger('click')
  expect(w.emitted('share')).toHaveLength(1)
  await w.find('[data-testid="companion-close"]').trigger('click')
  expect(w.emitted('close')).toHaveLength(2)
  expect(w.find('[data-testid="companion-line"]').text()).toBe('Hello')
})

it('CompanionBubble hides share without steering rights', () => {
  board.access.canSteer = false
  const w = mount(CompanionBubble, { props: { message }, global: { stubs } })
  expect(w.find('[data-testid="companion-share"]').exists()).toBe(false)
})

it('FeedbackLinks reads the environment once mounted, with a lead unless compact', async () => {
  const w = mount(FeedbackLinks, { global: { stubs } })
  expect(w.find('.fb-lead').exists()).toBe(true)
  expect(w.find('[data-testid="feedback-bug"]').attributes('href')).toContain('1.2.3')
  const c = mount(FeedbackLinks, { props: { compact: true }, global: { stubs } })
  expect(c.find('.fb-lead').exists()).toBe(false)
  expect(c.classes()).toContain('compact')
})
