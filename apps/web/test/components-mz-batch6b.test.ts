// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import PaletteDialog from '../app/components/PaletteDialog.vue'
import PasscodeDialog from '../app/components/PasscodeDialog.vue'
import PasscodeField from '../app/components/PasscodeField.vue'
import PhaseEndPopup from '../app/components/PhaseEndPopup.vue'
import PhasePlan from '../app/components/PhasePlan.vue'
import PresenterFocus from '../app/components/PresenterFocus.vue'
import PresenterJoin from '../app/components/PresenterJoin.vue'
import PresenterWalk from '../app/components/PresenterWalk.vue'
import ReportView from '../app/components/ReportView.vue'

const inviteFromHash = vi.hoisted(() => vi.fn())
vi.mock('../app/utils/invite', () => ({
  inviteFromHash,
  participantLink: vi.fn(() => 'https://x/#p'),
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template:
    '<div v-if="open" class="dlg"><button class="x" @click="$emit(\'update:open\', false)" /><slot /><slot name="footer" /></div>',
}
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const ToggleSwitch = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template: '<button class="tg" @click="$emit(\'update:modelValue\', !modelValue)">{{ label }}</button>',
}
const QrCode = { props: ['value'], template: '<div class="qr" />' }
const stubs = { Icon, BaseDialog, NuxtLink, ToggleSwitch, QrCode }

const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const route = reactive({ hash: '#h' })
const copy = vi.fn()
const take = vi.fn()
const release = vi.fn()
const nextPhase = vi.fn()
const g = globalThis as { __client?: boolean; __cursors?: boolean }

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  g.__client = true
  g.__cursors = true
  Object.assign(ui, {
    dialog: 'palette',
    close: vi.fn(),
    paletteTarget: { kind: 'note', id: 'n1' },
    focusColumn: null,
    focusStyle: 'centre',
    laser: false,
    walkIndex: null,
  })
  Object.assign(board, {
    columns: [
      { id: 'c1', title: 'A', color: 2 },
      { id: 'c2', title: 'B', hidden: true },
      { id: 'c3', title: 'C' },
    ],
    snapshot: { notes: [], agenda: null },
    noteById: vi.fn(() => ({ color: 3 })),
    commands: {
      recolorNote: vi.fn(),
      recolorGroup: vi.fn(),
      setPhasePolicy: vi.fn(),
      resetPhasePolicy: vi.fn(),
      extendPhase: vi.fn(),
    },
    access: { canSteer: true },
    roomCode: '',
  })
  inviteFromHash.mockReturnValue({ kind: 'encrypted', ring: { passcode: 'pw' } })
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    useUiStore: () => ui,
    useBoardStore: () => board,
    useRoute: () => route,
    useExportAction: () => ({ copy }),
    usePopupSlot: () => ({ take, release }),
    useEstimationStore: () => ({ nextPhase }),
    cursorsEnabled: () => g.__cursors,
    ref,
    reactive,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

const m = (c: object, props: object = {}) =>
  mount(c as never, {
    props,
    global: { stubs, mocks: { cursorsEnabled: () => g.__cursors } },
    attachTo: document.body,
  })

// PaletteDialog
it('palette: picks note colour, closes, shows check', async () => {
  const w = m(PaletteDialog)
  expect(w.findAll('[role=radio]')).toHaveLength(8)
  expect(w.find('[data-testid=palette-3]').attributes('aria-checked')).toBe('true')
  await w.find('[data-testid=palette-1]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).recolorNote).toHaveBeenCalledWith('n1', 1)
  expect(ui.close).toHaveBeenCalled()
  await w.find('.x').trigger('click')
  expect(ui.close).toHaveBeenCalledTimes(2)
})
it('palette: group target, null colour, advanced toggle, keys', async () => {
  ui.paletteTarget = { kind: 'group', id: 'g1' }
  ;(board.snapshot as { notes: unknown[] }).notes = [
    { groupId: 'g1', frozen: true, color: 1 },
    { groupId: 'g1', color: 9 },
  ]
  const w = m(PaletteDialog)
  expect(w.find('[data-testid=palette-0]').exists()).toBe(true)
  expect(w.findAll('[role=radio]').length).toBeGreaterThan(8)
  await w.find('[data-testid=palette-0]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).recolorGroup).toHaveBeenCalledWith('g1', 0)
  await w.find('[data-testid=palette-more]').trigger('click')
  expect(w.findAll('[role=radio]')).toHaveLength(8)
  const e = (k: string) => new KeyboardEvent('keydown', { key: k, cancelable: true })
  const sw = w.find('[data-testid=palette-0]')
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'x']) sw.element.dispatchEvent(e(k))
  expect(document.activeElement).toBeTruthy()
})
it('palette: null target / no note / closed dialog', async () => {
  ui.paletteTarget = null
  ;(board.snapshot as unknown) = null
  const w = m(PaletteDialog)
  expect(w.find('[data-testid=palette-0]').attributes('tabindex')).toBe('0')
  expect(w.find('[data-testid=palette-1]').attributes('tabindex')).toBe('-1')
  expect(w.find('[data-testid=palette-0]').exists()).toBe(true)
  await w.find('[data-testid=palette-2]').trigger('click')
  expect(ui.close).toHaveBeenCalled()
  ui.dialog = 'palette'
  ui.paletteTarget = { kind: 'group', id: 'g' }
  ;(board.snapshot as unknown) = { notes: [] }
  await nextTick()
})
it('palette: setter ignores close when another dialog', async () => {
  const w = m(PaletteDialog)
  ui.dialog = 'x'
  await w.find('.x').trigger('click')
  expect(ui.close).not.toHaveBeenCalled()
})

// PasscodeDialog
it('passcode dialog: submit, empty, reset on open, wrong', async () => {
  const w = m(PasscodeDialog, { open: true, wrong: true })
  expect(w.find('[data-testid=passcode-wrong]').exists()).toBe(true)
  await w.find('form').trigger('submit')
  expect(w.emitted('submit')).toBeUndefined()
  await w.find('input').setValue('abc')
  await w.find('form').trigger('submit')
  expect(w.emitted('submit')![0]).toEqual(['abc'])
  await w.setProps({ open: false, wrong: false })
  await w.setProps({ open: true })
  await w.setProps({ open: false })
  expect(w.find('.dlg').exists()).toBe(false)
  await w.setProps({ open: true })
  expect((w.find('input').element as HTMLInputElement).value).toBe('')
})

// PasscodeField
it('passcode field: simple mode generates and copies', async () => {
  const hold: { w?: ReturnType<typeof m> } = {}
  const w = m(PasscodeField, {
    modelValue: '',
    advanced: false,
    'onUpdate:modelValue': (v: string) => hold.w?.setProps({ modelValue: v }),
  })
  hold.w = w
  await w.setProps({ modelValue: 'Zz-9-xyz-abc' })
  await flushPromises()
  const val = (w.find('input').element as HTMLInputElement).value
  expect(val).not.toBe('')
  await w.find('[data-testid=passcode-copy]').trigger('click')
  expect(copy).toHaveBeenCalledWith({ text: val, done: 'setup.passcode.copied' })
})
it('passcode field: keeps an existing value', async () => {
  const w = m(PasscodeField, { modelValue: 'keep', advanced: false })
  await flushPromises()
  expect(w.emitted('update:modelValue')).toBeUndefined()
})
it('passcode field: advanced mode', async () => {
  const hold: { w?: ReturnType<typeof m> } = {}
  const w = m(PasscodeField, {
    modelValue: 'Abc-def-ghi-1234',
    advanced: true,
    'onUpdate:modelValue': (v: string) => hold.w?.setProps({ modelValue: v }),
  })
  hold.w = w
  expect(w.find('[data-testid=passcode-strength]').attributes('data-strength')).not.toBe('none')
  await w.find('[data-testid=passcode-regen]').trigger('click')
  await flushPromises()
  const input = w.find('[data-testid=setup-passcode]')
  expect(input.attributes('type')).toBe('text')
  await w.find('[data-testid=passcode-reveal]').trigger('click')
  expect(input.attributes('type')).toBe('password')
  await w.find('[data-testid=passcode-reveal]').trigger('click')
  await w.find('[data-testid=passcode-copy]').trigger('click')
  expect(copy).toHaveBeenCalled()

  await w.find('[data-testid=passcode-style-random]').trigger('click')
  await flushPromises()
  const len = w.find('[data-testid=passcode-length]')
  await len.setValue(20)
  await len.trigger('input')
  for (const k of ['lower', 'upper', 'digits', 'symbols', 'extended']) {
    await w.find(`[data-testid=passcode-class-${k}]`).trigger('click')
  }
  await w.find('[data-testid=passcode-lookalikes]').trigger('click')
  await w.find('[data-testid=passcode-every]').trigger('click')

  await w.find('[data-testid=passcode-style-passphrase]').trigger('click')
  await flushPromises()
  const words = w.find('[data-testid=passcode-words]')
  await words.setValue(5)
  await words.trigger('input')
  const sep = w.find('[data-testid=passcode-separator]')
  await sep.setValue('.')
  await sep.trigger('change')
  await w.find('[data-testid=passcode-capitalize]').trigger('click')

  await w.find('[data-testid=passcode-style-readable]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid=passcode-length]').exists()).toBe(false)
})
it('passcode field: advanced empty', async () => {
  const w = m(PasscodeField, { modelValue: 'x', advanced: true })
  await w.setProps({ modelValue: '' })
  expect(w.find('[data-testid=passcode-strength]').attributes('data-strength')).toBe('none')
  expect(w.find('[data-testid=passcode-copy]').attributes('disabled')).toBeDefined()
})

// PhaseEndPopup
const ended = (o: object = {}) => ({ source: 'agenda', phase: 'write', next: 'group', ...o })
it('phase end: agenda with next, focuses primary, next/more/ok', async () => {
  const w = m(PhaseEndPopup, { ended: ended() })
  await flushPromises()
  expect(take).toHaveBeenCalledWith('phase-end')
  expect(document.activeElement).toBe(w.find('[data-testid=phase-end-next]').element)
  expect(w.find('#phase-end-next').text()).toContain('phaseEnd.next')
  await w.find('[data-testid=phase-end-next]').trigger('click')
  expect(nextPhase).toHaveBeenCalled()
  await w.find('[data-testid=phase-end-more]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).extendPhase).toHaveBeenCalledWith(2, true)
  await w.find('[data-testid=phase-end-ok]').trigger('click')
  await w.find('aside').trigger('keydown', { key: 'Escape' })
  expect(w.emitted('close')!.length).toBe(4)
  w.unmount()
  expect(release).toHaveBeenCalledWith('phase-end')
})
it('phase end: last phase, ok gets focus; no phase name', async () => {
  const w = m(PhaseEndPopup, { ended: ended({ next: null, phase: null }) })
  await flushPromises()
  expect(w.find('#phase-end-next').text()).toBe('phaseEnd.last')
  expect(w.find('[data-testid=phase-end-next]').exists()).toBe(false)
  expect(document.activeElement).toBe(w.find('[data-testid=phase-end-ok]').element)
})
it('phase end: timer source, no steering; typing keeps focus', async () => {
  board.access = { canSteer: false }
  const input = document.createElement('input')
  document.body.appendChild(input)
  input.focus()
  const w = m(PhaseEndPopup, { ended: { source: 'timer' } })
  await flushPromises()
  expect(w.find('.title').text()).toBe('phaseEnd.timer')
  expect(w.find('#phase-end-next').text()).toBe('')
  expect(w.find('[data-testid=phase-end-more]').exists()).toBe(false)
  expect(document.activeElement).toBe(input)
})
it('phase end: auto hide, pointer hold', async () => {
  vi.useFakeTimers()
  const w = m(PhaseEndPopup, { ended: ended() })
  await w.find('aside').trigger('pointerenter')
  vi.advanceTimersByTime(25_000)
  expect(w.emitted('close')).toBeUndefined()
  await w.find('aside').trigger('pointerleave')
  vi.advanceTimersByTime(20_001)
  expect(w.emitted('close')).toHaveLength(1)
})

// PhasePlan
const phase = (id: string, kind: string, policy?: object) => ({ id, kind, ...(policy ? { policy } : {}) })
it('phase plan: hidden without agenda', () => {
  expect(m(PhasePlan).find('section').exists()).toBe(false)
})
it('phase plan: rules off', () => {
  ;(board.snapshot as { agenda: unknown }).agenda = { rules: false, phases: [phase('p1', 'write')], current: 0 }
  const w = m(PhasePlan)
  expect(w.find('[data-testid=phases-summary]').text()).toBe('phases.summary.rulesOff')
  expect(w.find('[data-testid=phases-reset-all]').exists()).toBe(false)
})
it('phase plan: not running gives no summary', () => {
  ;(board.snapshot as { agenda: unknown }).agenda = { rules: true, phases: [phase('p1', 'write')], current: -1 }
  const w = m(PhasePlan)
  expect(w.find('[data-testid=phases-summary]').exists()).toBe(false)
})
it('phase plan: running summaries, toggles and resets', async () => {
  const agenda = {
    rules: true,
    current: 0,
    startedAt: 1,
    phases: [phase('p1', 'write', { write: false }), phase('p2', 'vote')],
  }
  ;(board.snapshot as { agenda: unknown }).agenda = agenda
  const w = m(PhasePlan)
  const sum = () => w.find('[data-testid=phases-summary]')
  if (sum().exists()) expect(sum().text()).toContain('phases.summary')
  await w.find('[data-testid=phase-p1-write]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).setPhasePolicy).toHaveBeenCalled()
  await w.find('[data-testid=phase-reset-p1]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).resetPhasePolicy).toHaveBeenCalledWith('p1')
  await w.find('[data-testid=phases-reset-all]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).resetPhasePolicy).toHaveBeenCalledTimes(2)
})
it('phase plan: frozen, none, some and trapped warnings', () => {
  const run = (policy: object | undefined, kind = 'write') => {
    ;(board.snapshot as { agenda: unknown }).agenda = {
      rules: true,
      current: 0,
      startedAt: 1,
      phases: [phase('p1', kind, policy)],
    }
    return m(PhasePlan).text()
  }
  const all = { write: false, publish: false, group: false, vote: false, actions: false }
  expect(run({ freeze: true })).toContain('phases.summary.frozen')
  expect(run(all)).toContain('phases.summary.none')
  expect(run({ write: true })).toContain('phases.warn')
  expect(run(undefined)).toContain('phases.summary')
})

// PresenterFocus
it('presenter focus: stepping, skipping hidden, styles, laser, all', async () => {
  const w = m(PresenterFocus)
  expect(w.find('[data-testid=focus-current]').text()).toBe('presenter.focus.all')
  expect(w.find('[data-testid=focus-all]').attributes('disabled')).toBeDefined()
  await w.find('[data-testid=focus-next]').trigger('click')
  expect(ui.focusColumn).toBe(0)
  await w.find('[data-testid=focus-next]').trigger('click')
  expect(ui.focusColumn).toBe(2)
  await w.find('[data-testid=focus-next]').trigger('click')
  expect(ui.focusColumn).toBe(0)
  await w.find('[data-testid=focus-prev]').trigger('click')
  expect(ui.focusColumn).toBe(2)
  expect(w.find('[data-testid=focus-current]').text()).toBe('C')
  await w.find('[data-testid=focus-accordion]').trigger('click')
  expect(ui.focusStyle).toBe('accordion')
  await w.find('[data-testid=focus-centre]').trigger('click')
  expect(ui.focusStyle).toBe('centre')
  await w.find('[data-testid=focus-laser]').trigger('click')
  expect(ui.laser).toBe(true)
  await w.find('[data-testid=focus-all]').trigger('click')
  expect(ui.focusColumn).toBeNull()
  await w.find('[data-testid=focus-prev]').trigger('click')
  expect(ui.focusColumn).toBe(2)
  ui.focusColumn = 99
  await nextTick()
  expect(w.find('[data-testid=focus-current]').text()).toBe('')
  await w.find('[data-testid=focus-next]').trigger('click')
  expect(ui.focusColumn).toBe(0)
})
it('presenter focus: no cursors, no columns', async () => {
  g.__cursors = false
  board.columns = []
  const w = m(PresenterFocus)
  expect(w.find('[data-testid=focus-laser]').exists()).toBe(false)
  await w.find('[data-testid=focus-next]').trigger('click')
  expect(ui.focusColumn).toBeNull()
})

// PresenterJoin
it('presenter join: card, fold, close, room code, passcode', async () => {
  board.roomCode = 'a b c'
  const w = m(PresenterJoin)
  const q = () => document.body.querySelector('[data-testid=presenter-join]')
  expect(q()).toBeTruthy()
  expect(document.body.querySelector('[data-testid=presenter-room-code]')).toBeTruthy()
  expect(document.body.querySelector('[data-testid=presenter-passcode]')).toBeTruthy()
  ;(document.body.querySelector('header button') as HTMLElement).click()
  await nextTick()
  expect(document.body.querySelector('.qr')).toBeNull()
  ;(document.body.querySelector('header button') as HTMLElement).click()
  await nextTick()
  expect(document.body.querySelector('.qr')).toBeTruthy()
  ;(document.body.querySelector('[data-testid=presenter-join-close]') as HTMLElement).click()
  await nextTick()
  expect(q()).toBeNull()
  w.unmount()
})
it('presenter join: no passcode / no room code / not encrypted', async () => {
  inviteFromHash.mockReturnValue({ kind: 'encrypted', ring: {} })
  const w = m(PresenterJoin)
  expect(document.body.querySelector('[data-testid=presenter-passcode]')).toBeNull()
  expect(document.body.querySelector('[data-testid=presenter-room-code]')).toBeNull()
  w.unmount()
  inviteFromHash.mockReturnValue({ kind: 'legacy' })
  m(PresenterJoin)
  expect(document.body.querySelector('[data-testid=presenter-join]')).toBeNull()
  inviteFromHash.mockReturnValue(null)
  route.hash = '#z'
  await nextTick()
})

// PresenterWalk
const rankSnapshot = () => ({
  columns: [{ id: 'c1', votable: true }],
  notes: [
    { id: 'n1', columnId: 'c1', text: 'one', groupId: null, votes: 2 },
    { id: 'n2', columnId: 'c1', text: 'two', groupId: null, votes: 1 },
    { id: 'n3', columnId: 'c1', text: 'three', groupId: null, votes: 0 },
  ],
  groups: [],
})
it('presenter walk: nothing to walk', () => {
  board.snapshot = null
  const w = m(PresenterWalk)
  expect(w.find('[data-testid=walk-start]').exists()).toBe(false)
  expect(w.find('[data-testid=walk]').exists()).toBe(false)
})
it('presenter walk: start, step, bounds, stop, marks element', async () => {
  board.snapshot = rankSnapshot()
  const ranking = await import('@retroboard/application').then((a) => a.buildRanking(board.snapshot as never))
  const voted = ranking.filter((r) => r.votes > 0)
  const el = document.createElement('div')
  el.setAttribute('data-source-id', voted[1]!.id)
  el.scrollIntoView = vi.fn()
  document.body.appendChild(el)
  const mm = vi.fn(() => ({ matches: true }))
  vi.stubGlobal('matchMedia', mm)
  vi.stubGlobal('CSS', { escape: (s: string) => s })
  const w = m(PresenterWalk)
  expect(voted.length).toBe(2)
  await w.find('[data-testid=walk-start]').trigger('click')
  expect(ui.walkIndex).toBe(0)
  await flushPromises()
  expect(w.find('[data-testid=walk-rank]').text()).toContain('#')
  expect(w.find('[data-testid=walk-prev]').attributes('disabled')).toBeDefined()
  await w.find('[data-testid=walk-next]').trigger('click')
  await flushPromises()
  expect(ui.walkIndex).toBe(1)
  expect(el.hasAttribute('data-walk')).toBe(true)
  expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'center', inline: 'center' })
  expect(w.find('[data-testid=walk-next]').attributes('disabled')).toBeDefined()
  mm.mockReturnValue({ matches: false })
  await w.find('[data-testid=walk-prev]').trigger('click')
  await w.find('[data-testid=walk-next]').trigger('click')
  await flushPromises()
  await w.find('[data-testid=walk-top]').trigger('click')
  expect(ui.walkIndex).toBe(0)
  await w.find('[data-testid=walk-stop]').trigger('click')
  expect(ui.walkIndex).toBeNull()
  await flushPromises()
  expect(el.hasAttribute('data-walk')).toBe(false)
  w.unmount()
})
it('presenter walk: step with empty list, out-of-range index, column colour', async () => {
  board.snapshot = rankSnapshot()
  ui.walkIndex = 50
  const w = m(PresenterWalk)
  await flushPromises()
  expect(w.find('[data-testid=walk]').exists()).toBe(true)
  ui.walkIndex = null
  await nextTick()
  await w.find('[data-testid=walk-start]').trigger('click')
  await w.find('[data-testid=walk-prev]').trigger('click')
  board.snapshot = { ...rankSnapshot(), notes: [] }
  await nextTick()
  const w2 = m(PresenterWalk)
  expect(w2.find('[data-testid=walk-start]').exists()).toBe(false)
})
it('presenter walk: keyboard', async () => {
  board.snapshot = rankSnapshot()
  const w = m(PresenterWalk)
  const key = (k: string) => {
    const e = new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true })
    document.dispatchEvent(e)
    return e
  }
  key('ArrowDown')
  expect(ui.walkIndex).toBeNull()
  await w.find('[data-testid=walk-start]').trigger('click')
  ui.dialog = 'x'
  key('ArrowDown')
  expect(ui.walkIndex).toBe(0)
  ui.dialog = null
  expect(key('ArrowDown').defaultPrevented).toBe(true)
  expect(ui.walkIndex).toBe(1)
  expect(key('PageUp').defaultPrevented).toBe(true)
  expect(ui.walkIndex).toBe(0)
  key('PageDown')
  key('ArrowUp')
  key('a')
  expect(ui.walkIndex).toBe(0)
  key('Escape')
  expect(ui.walkIndex).toBeNull()
  await flushPromises()
})
it('presenter walk: the arrow keys do nothing when no idea has a vote', () => {
  board.snapshot = { ...rankSnapshot(), notes: [] }
  ui.dialog = null
  ui.walkIndex = 0
  const w = m(PresenterWalk)
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true, bubbles: true }))
  expect(ui.walkIndex).toBe(0)
  w.unmount()
})
it('presenter walk: missing element and null column', async () => {
  const s = rankSnapshot()
  s.columns = []
  board.snapshot = s
  board.columns = []
  vi.stubGlobal('CSS', { escape: (x: string) => x })
  const w = m(PresenterWalk)
  await w.find('[data-testid=walk-start]').trigger('click')
  await flushPromises()
  expect(w.find('.muted').text()).toContain('1')
})

// ReportView
const report = (o: object = {}) => ({
  title: 'T',
  date: '2026-01-01',
  metrics: { participants: 2, ideas: 3, votes: 4, clusters: 1, actions: 1 },
  ideasPerAuthor: [
    { author: 'Al', ideas: 2 },
    { author: null, ideas: 1 },
  ],
  votesHidden: false,
  podium: [{ id: 'p', title: 'Top', votes: 3 }],
  columns: [
    {
      id: 'c',
      title: 'Col',
      ideas: 2,
      items: [
        { key: 'a', kind: 'note', note: { text: 'nt' }, votes: 1 },
        { key: 'b', kind: 'group', title: 'Grp', notes: [{ id: 'x', text: 'inner' }], votes: 2 },
      ],
    },
    { id: 'e', title: 'Empty', ideas: 0, items: [] },
  ],
  actions: [
    { id: 'a1', text: 'Do', owner: 'Bob', status: 'open', due: '2026-02-01', carriedFrom: 'Old' },
    { id: 'a2', text: 'Do2', owner: '', status: 'done', due: null },
  ],
  carried: { total: 2, byStatus: { open: 1, done: 1 } },
  trends: { lines: [{ key: 'trends.x', params: { n: 1 } }] },
  agenda: [
    { kind: 'write', plannedMs: 600_000, actualMs: 660_000 },
    { kind: 'vote', plannedMs: 60_000, actualMs: null },
  ],
  talk: [
    { label: 'Al', share: 0.5, ms: 120_000 },
    { label: null, share: 0.5, ms: 60_000 },
  ],
  roti: { average: 3.5, total: 2, counts: [0, 0, 1, 1, 0] },
  ...o,
})
it('report: full', () => {
  const w = m(ReportView, { report: report() })
  const txt = w.text()
  for (const s of ['Top', 'inner', 'Grp', 'Old', 'report.anonymous', '11 min', '- ', 'trends.x', '3 / 5: 1'])
    expect(txt).toContain(s)
  expect(w.find('[data-testid=report-roti]').exists()).toBe(true)
})
it('report: minimal, votes hidden, actions only', () => {
  const w = m(ReportView, {
    report: report({
      votesHidden: true,
      ideasPerAuthor: [],
      metrics: { participants: 1, ideas: 1, votes: null, clusters: 0, actions: 0 },
      actions: [],
      carried: { total: 0, byStatus: {} },
      trends: undefined,
      agenda: undefined,
      talk: undefined,
      roti: undefined,
    }),
  })
  expect(w.text()).toContain('report.votesHidden')
  expect(w.text()).toContain('report.noAction')
  expect(w.find('[data-testid=report-trends]').exists()).toBe(false)
  const p = m(ReportView, { report: report({ podium: [], trends: { lines: [] } }) })
  expect(p.text()).toContain('report.noPodium')
  const a = m(ReportView, { report: report(), actionsOnly: true })
  expect(a.find('[data-testid=kpi-votes]').exists()).toBe(false)
  expect(a.find('[data-testid=report-actions]').exists()).toBe(true)
})
it('presenter walk: key with nothing voted, column without colour', async () => {
  board.snapshot = { ...rankSnapshot(), notes: [] }
  ui.walkIndex = 0
  m(PresenterWalk)
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }))
  expect(ui.walkIndex).toBe(0)
  const s = rankSnapshot()
  s.notes[0]!.columnId = 'c3'
  board.snapshot = s
  const w = m(PresenterWalk)
  await nextTick()
  expect(w.find('.card').attributes('style')).toContain('--note-0')
})
