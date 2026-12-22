// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Loose } from './nuxt-env'
import { stubVue } from './components-cov-root-5-env'

stubVue()
const AgendaRing = (await import('../app/components/AgendaRing.vue')).default

const MIN = 60_000
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot /></div>',
}
const ActivityRings = { props: ['progress', 'steps'], template: '<i class="rings" />' }
const stubs = { Icon, Dropdown, ActivityRings, GuideLink: true }

const phase = (id: string, kind: string, plannedMs = 5 * MIN, actualMs: number | null = null) => ({
  id,
  kind,
  plannedMs,
  actualMs,
})
const agendaOf = (o: Loose = {}) => ({
  current: 0,
  startedAt: Date.now(),
  pausedAt: null,
  rules: true,
  phases: [phase('a', 'write'), phase('b', 'vote'), phase('c', 'close')],
  ...o,
})

const board = reactive<Loose>({})
const settings = reactive<Loose>({})
const ui = { open: vi.fn() }
const estimation = { nextPhase: vi.fn() }
const announcer = { collect: vi.fn() }
let closedBy: Record<string, string | null>
const commands = Object.fromEntries(
  ['restartAgenda', 'previousPhase', 'pauseAgenda', 'startAgenda', 'endAgenda', 'extendPhase'].map((k) => [k, vi.fn()]),
)

function setup(agenda: Loose, over: { canSteer?: boolean; ringTime?: string } = {}) {
  closedBy = { 'note.addMany': null, 'vote.add': 'write', 'note.group': 'write', 'action.add': 'write' }
  Object.assign(board, {
    snapshot: { agenda },
    skew: 0,
    access: { canSteer: over.canSteer ?? true },
    commands,
    availability: (c: string) => ({ closedBy: closedBy[c] }),
  })
  Object.assign(settings, { s: { ringTime: over.ringTime ?? 'remaining' }, patch: vi.fn() })
  return mount(AgendaRing, { global: { stubs } })
}
const id = (w: ReturnType<typeof setup>, t: string) => w.find(`[data-testid="${t}"]`)

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('useSettingsStore', () => settings)
  vi.stubGlobal('useUiStore', () => ui)
  vi.stubGlobal('useLiveAnnouncer', () => announcer)
})
afterEach(() => vi.useRealTimers())

it('shows the planned total before the retro starts, and starts it from the panel or the clock', async () => {
  const w = setup(agendaOf({ current: -1 }))
  expect(id(w, 'agenda-time').text()).toBe('15 min')
  expect(id(w, 'agenda-phase').text()).toBe('agenda.notStarted')
  expect(id(w, 'agenda-prev').attributes('disabled')).toBeDefined()
  expect(id(w, 'agenda-next').attributes('disabled')).toBeDefined()
  expect(id(w, 'agenda-to-close').attributes('disabled')).toBeDefined()
  expect(id(w, 'agenda-pause').exists()).toBe(false)
  expect(id(w, 'agenda-start').attributes('title')).toBe('agenda.start')
  await id(w, 'agenda-start').trigger('click')
  await id(w, 'agenda-toggle').trigger('click')
  expect(commands.startAgenda).toHaveBeenCalledTimes(2)
  expect(id(w, 'agenda-toggle').attributes('title')).toBe('agenda.start')
})

it('drives a running phase: pause, next, end, extend with or without borrowing, jump to the close', async () => {
  const w = setup(agendaOf())
  expect(id(w, 'agenda-phase').text()).toBe('agenda.phase.write')
  expect(id(w, 'phase-0').attributes('aria-current')).toBe('step')
  expect(id(w, 'phase-1').attributes('aria-current')).toBeUndefined()
  expect(id(w, 'phase-0').find('[data-icon="lucide:circle-dot"]').exists()).toBe(true)
  expect(id(w, 'phase-1').find('[data-icon="lucide:circle"]').exists()).toBe(true)
  await id(w, 'agenda-pause').trigger('click')
  await id(w, 'agenda-toggle').trigger('click')
  expect(commands.pauseAgenda).toHaveBeenCalledTimes(2)
  await id(w, 'agenda-next').trigger('click')
  expect(estimation.nextPhase).toHaveBeenCalled()
  await id(w, 'agenda-end').trigger('click')
  expect(commands.endAgenda).toHaveBeenCalled()
  await id(w, 'agenda-plus1').trigger('click')
  expect(commands.extendPhase).toHaveBeenLastCalledWith(1, true)
  await id(w, 'agenda-borrow').setValue(false)
  await id(w, 'agenda-plus3').trigger('click')
  expect(commands.extendPhase).toHaveBeenLastCalledWith(3, false)
  await id(w, 'agenda-to-close').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('toClose')
  expect(id(w, 'agenda-to-close').attributes('title')).toBe('agenda.toClose.label')
  await id(w, 'agenda-prev').trigger('click')
  expect(commands.previousPhase).not.toHaveBeenCalled()
})

it('goes back a phase, and disables the jump to the close once there or without a close phase', async () => {
  const w = setup(agendaOf({ current: 1 }))
  expect(id(w, 'phase-0').find('[data-icon="lucide:circle-check"]').exists()).toBe(true)
  await id(w, 'agenda-prev').trigger('click')
  expect(commands.previousPhase).toHaveBeenCalled()
  const atClose = setup(agendaOf({ current: 2 }))
  expect(id(atClose, 'agenda-to-close').attributes('disabled')).toBeDefined()
  expect(id(atClose, 'agenda-to-close').attributes('title')).toBe('agenda.toClose.here')
  const none = setup(agendaOf({ phases: [phase('a', 'write'), phase('b', 'vote')] }))
  expect(id(none, 'agenda-to-close').attributes('disabled')).toBeDefined()
})

it('resumes a paused agenda and says so on both buttons', async () => {
  const w = setup(agendaOf({ pausedAt: Date.now() }))
  expect(id(w, 'agenda-pause').exists()).toBe(false)
  expect(id(w, 'agenda-start').attributes('title')).toBe('agenda.resume')
  expect(id(w, 'agenda-toggle').attributes('title')).toBe('agenda.resume')
  expect(w.get('.ring').classes()).toContain('paused')
  await id(w, 'agenda-toggle').trigger('click')
  expect(commands.startAgenda).toHaveBeenCalled()
})

it('arms the restart on the first tap and confirms on the second, or disarms by itself', async () => {
  vi.useFakeTimers()
  const w = setup(agendaOf())
  const restart = id(w, 'agenda-restart')
  expect(restart.attributes('title')).toBe('agenda.restart')
  await restart.trigger('click')
  expect(restart.classes()).toContain('armed')
  expect(restart.attributes('title')).toBe('agenda.restart.confirm')
  expect(commands.restartAgenda).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(3000)
  expect(restart.classes()).not.toContain('armed')
  await restart.trigger('click')
  await restart.trigger('click')
  expect(commands.restartAgenda).toHaveBeenCalledTimes(1)
  expect(restart.classes()).not.toContain('armed')
})

it('shows the time left in overtime with a plus sign, and says it to the facilitator only', async () => {
  const late = agendaOf({ startedAt: Date.now() - 6 * MIN })
  const w = setup(late)
  expect(id(w, 'phase-0').text()).toContain('+')
  expect(id(w, 'agenda-overtime').exists()).toBe(true)
  expect(w.get('.ring').classes()).toContain('over')
  const guest = setup(late, { canSteer: false })
  expect(id(guest, 'agenda-overtime').exists()).toBe(false)
})

it('says when the whole retro time is used up', () => {
  const w = setup(agendaOf({ startedAt: Date.now() - 48 * 60 * MIN }))
  expect(id(w, 'agenda-capped').exists()).toBe(true)
  expect(id(w, 'agenda-overtime').exists()).toBe(false)
})

it('reads as done after the last phase, with no way to start or pause', () => {
  const w = setup(
    agendaOf({ current: 3, phases: [phase('a', 'write', 5 * MIN, 5 * MIN), phase('b', 'vote'), phase('c', 'close')] }),
  )
  expect(id(w, 'agenda-time').text()).toBe('agenda.done')
  expect(id(w, 'agenda-phase').text()).toBe('agenda.ended')
  expect(id(w, 'agenda-start').exists()).toBe(false)
  expect(id(w, 'agenda-pause').exists()).toBe(false)
  expect(id(w, 'agenda-toggle').exists()).toBe(false)
})

it('gives a guest the readout only: no transport, no switch', () => {
  const w = setup(agendaOf(), { canSteer: false })
  expect(id(w, 'agenda-restart').exists()).toBe(false)
  expect(id(w, 'agenda-plus1').exists()).toBe(false)
  expect(id(w, 'agenda-borrow').exists()).toBe(false)
  expect(id(w, 'agenda-toggle').exists()).toBe(false)
  expect(id(w, 'agenda-panel').exists()).toBe(true)
})

it('switches the ring between time left and time elapsed, and counts long retros in hours', async () => {
  const w = setup(agendaOf())
  const mode = id(w, 'ring-mode')
  expect(mode.attributes('aria-pressed')).toBe('false')
  expect(mode.find('[data-icon="lucide:hourglass"]').exists()).toBe(true)
  await mode.trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ ringTime: 'elapsed' })
  const elapsed = setup(agendaOf(), { ringTime: 'elapsed' })
  expect(id(elapsed, 'ring-mode').attributes('aria-pressed')).toBe('true')
  await id(elapsed, 'ring-mode').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ ringTime: 'remaining' })
  const long = setup(
    agendaOf({
      current: 1,
      phases: [phase('a', 'write', 5 * MIN, 200 * MIN), phase('b', 'vote'), phase('c', 'close')],
    }),
  )
  expect(long.get('.total').text()).toContain('3h20 / ')
})

it('announces a phase change with what it opens and closes, and the end without a phase', async () => {
  const w = setup(agendaOf())
  closedBy = { 'note.addMany': 'write', 'vote.add': null, 'note.group': 'write', 'action.add': 'write' }
  board.snapshot = { agenda: agendaOf({ current: 1 }) }
  await nextTick()
  expect(announcer.collect).toHaveBeenLastCalledWith({
    kind: 'phase',
    phase: 'agenda.phase.vote',
    detail: 'gated.opened|{"list":"gated.noun.vote"} gated.closedList|{"list":"gated.noun.write"}',
  })
  board.snapshot = { agenda: agendaOf({ current: 2 }) }
  await nextTick()
  expect(announcer.collect).toHaveBeenLastCalledWith({ kind: 'phase', phase: 'agenda.phase.close' })
  board.snapshot = { agenda: agendaOf({ current: 3 }) }
  await nextTick()
  expect(announcer.collect).toHaveBeenLastCalledWith({ kind: 'phase', phase: 'agenda.ended' })
  w.unmount()
})
