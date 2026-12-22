// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import GroupCard from '../app/components/GroupCard.vue'

const reduced = vi.hoisted(() => ({ on: false }))
vi.mock('~/utils/fx', () => ({ prefersReducedMotion: () => reduced.on }))
for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const stub = (name: string) => ({ name, props: ['id', 'item', 'note'], template: `<i class="${name}" />` })
const stubs = { Icon: true, VoteControl: stub('vote'), NoteCard: stub('note'), LazyGroupMenu: stub('menu') }

const board = reactive<Record<string, unknown>>({})
const ui = reactive({
  dragNoteId: null as string | null,
  dragGroupId: null as string | null,
  openGroup: vi.fn(),
  closeGroup: vi.fn(),
  openActionsFor: vi.fn(),
})
const openZoom = vi.fn(() => true)
let gesture: { enabled: () => boolean; zoom: () => void }
let touchOpts: { enabled: () => boolean; begin: () => void; end: () => void }
const touching = vi.fn(() => false)
vi.stubGlobal('useT', () => ({ t: (k: string, p?: object) => (p ? `${k}${JSON.stringify(p)}` : k) }))
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useUiStore', () => ui)
vi.stubGlobal('useNoteZoom', () => ({ openZoom }))
vi.stubGlobal('useNoteZoomGesture', (_el: unknown, o: typeof gesture) => (gesture = o))
vi.stubGlobal('useTouchDrag', (_el: unknown, o: typeof touchOpts) => {
  touchOpts = o
  return { touching }
})

const note = (id: string, color = 'yellow') => ({ id, color, text: `text ${id}` })
const item = (over: Record<string, unknown> = {}, count = 2) => ({
  kind: 'group',
  title: 'Cluster',
  votes: 3,
  notes: Array.from({ length: count }, (_, i) => note(`n${i}`, i ? 'pink' : 'yellow')),
  group: { id: 'g1', columnId: 'c1', votable: false, votes: 0, ...over },
})
const mnt = (props: Record<string, unknown> = {}) =>
  mount(GroupCard, { props: { item: item(), secret: false, ...props }, global: { stubs }, attachTo: document.body })
const stack = (w: ReturnType<typeof mnt>) => w.get('[data-testid="group-g1"]')

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  reduced.on = false
  touching.mockReturnValue(false)
  Object.assign(board, {
    actionsBySource: new Map(),
    votingEnabled: false,
    columns: [{ id: 'c1', votable: true }],
    locked: false,
    commands: { mergeGroups: vi.fn(), groupNotes: vi.fn() },
  })
  ui.dragNoteId = null
  ui.dragGroupId = null
})

it('shows the stack with its count, pin, frozen and vote badges', () => {
  const w = mnt({ item: item({ pinned: true, frozen: true }) })
  expect(stack(w).attributes('aria-label')).toContain('group.label')
  expect(w.find('[data-testid="pinned-g1"]').exists()).toBe(true)
  expect(w.find('[data-testid="frozen-g1"]').exists()).toBe(true)
  expect(w.find('.votes').text()).toBe('3')
  expect(stack(w).attributes('style')).toContain('--note-pink')
  expect(mnt({ secret: true }).find('.votes').exists()).toBe(false)
  board.columns = [{ id: 'c1', votable: false }, { id: 'other' }]
  expect(mnt().find('.votes').exists()).toBe(false)
  board.columns = []
  expect(mnt().find('.votes').exists()).toBe(true)
  expect(
    mnt({ item: item({}, 1) })
      .get('[data-testid="group-g1"]')
      .attributes('style'),
  ).toContain('--c2: var(--note-yellow)')
})

it('docks the action badge and the cluster vote on the stack', async () => {
  board.actionsBySource = new Map([['g1', [1, 2]]])
  const w = mnt()
  await w.get('[data-testid="action-badge-g1"]').trigger('click')
  expect(ui.openActionsFor).toHaveBeenCalledWith('g1')
  expect(w.find('.vote').exists()).toBe(false)
  board.votingEnabled = true
  board.actionsBySource = new Map()
  const v = mnt({ item: item({ votable: true }) })
  expect(v.find('[data-testid="dock-g1"]').exists()).toBe(true)
  expect(v.find('[data-testid="action-badge-g1"]').exists()).toBe(false)
  expect(v.find('.vote').exists()).toBe(true)
  expect(
    mnt({ item: item({ votable: true }), expanded: true })
      .find('[data-testid="dock-g1"]')
      .exists(),
  ).toBe(false)
})

it('opens the cluster on click and shows the expanded frame with its own vote', async () => {
  const w = mnt()
  await stack(w).trigger('click')
  expect(ui.openGroup).toHaveBeenCalledWith('c1', 'g1')
  board.votingEnabled = true
  const e = mnt({ expanded: true, item: item({ votable: true }) })
  expect(e.findAll('.note')).toHaveLength(2)
  expect(e.find('.vote').exists()).toBe(true)
  await e.get('.ihead').trigger('click')
  expect(ui.openGroup).toHaveBeenCalledTimes(2)
  board.votingEnabled = false
  expect(mnt({ expanded: true }).find('.vote').exists()).toBe(false)
})

it('merges a dropped cluster, groups a dropped note and ignores the rest', async () => {
  const w = mnt()
  await stack(w).trigger('dragover')
  expect(stack(w).classes()).not.toContain('over')
  ui.dragNoteId = 'x'
  await stack(w).trigger('dragover')
  expect(stack(w).classes()).toContain('over')
  await stack(w).trigger('dragleave')
  expect(stack(w).classes()).not.toContain('over')
  await stack(w).trigger('drop')
  expect(board.commands.groupNotes).toHaveBeenCalledWith('x', 'n0')
  expect(ui.dragNoteId).toBeNull()
  ui.dragNoteId = 'n1'
  await stack(w).trigger('drop')
  expect((board.commands as { groupNotes: ReturnType<typeof vi.fn> }).groupNotes).toHaveBeenCalledTimes(1)
  await stack(w).trigger('drop')
  ui.dragGroupId = 'g2'
  await stack(w).trigger('drop')
  expect(board.commands.mergeGroups).toHaveBeenCalledWith('g2', 'g1')
  ui.dragGroupId = 'g1'
  await stack(w).trigger('drop')
  expect(board.commands.mergeGroups).toHaveBeenCalledTimes(1)
  expect(ui.dragGroupId).toBeNull()
  const e = mnt({ expanded: true })
  const frame = e.get('[data-testid="cluster-inline-g1"]')
  ui.dragGroupId = 'g3'
  await frame.trigger('dragover')
  expect(frame.classes()).toContain('over')
  await frame.trigger('dragleave')
  await frame.trigger('drop')
  expect(board.commands.mergeGroups).toHaveBeenCalledWith('g3', 'g1')
})

it('lifts the cluster by drag, except under a finger', async () => {
  const w = mnt()
  const setData = vi.fn()
  const plain = new Event('dragstart', { cancelable: true, bubbles: true }) as DragEvent & { dataTransfer: unknown }
  stack(w).element.dispatchEvent(plain)
  expect(ui.dragGroupId).toBe('g1')
  const withData = new Event('dragstart', { bubbles: true }) as DragEvent & { dataTransfer: unknown }
  Object.defineProperty(withData, 'dataTransfer', { value: { setData, effectAllowed: '' } })
  stack(w).element.dispatchEvent(withData)
  expect(setData).toHaveBeenCalledWith('text/plain', 'g1')
  expect((withData.dataTransfer as { effectAllowed: string }).effectAllowed).toBe('move')
  await stack(w).trigger('dragend')
  expect(ui.dragGroupId).toBeNull()
  touching.mockReturnValue(true)
  const blocked = new Event('dragstart', { cancelable: true, bubbles: true })
  stack(w).element.dispatchEvent(blocked)
  expect(blocked.defaultPrevented).toBe(true)
  expect(ui.dragGroupId).toBeNull()
})

it('snaps when a note joins, unless motion is reduced', async () => {
  const w = mnt()
  await w.setProps({ item: item({}, 3) })
  expect(stack(w).classes()).toContain('snap')
  await stack(w).trigger('animationend')
  expect(stack(w).classes()).not.toContain('snap')
  await w.setProps({ item: item({}, 2) })
  expect(stack(w).classes()).not.toContain('snap')
  reduced.on = true
  await w.setProps({ item: item({}, 3) })
  expect(stack(w).classes()).not.toContain('snap')
})

it('peeks after a rest of 300 ms, caps the list, and closes on Escape, leave, touch or drag', async () => {
  vi.useFakeTimers()
  const w = mnt({ item: item({}, 10) })
  Object.defineProperty(window, 'innerWidth', { value: 1000, configurable: true })
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
  const rect = (r: Partial<DOMRect>) =>
    vi.spyOn(stack(w).element, 'getBoundingClientRect').mockReturnValue(r as DOMRect)
  rect({ left: 100, top: 100, bottom: 150, width: 100 })
  const enter = (type = 'mouse') => stack(w).trigger('pointerenter', { pointerType: type })
  await enter('touch')
  vi.advanceTimersByTime(400)
  await nextTick()
  expect(document.querySelector('.peek')).toBeNull()
  await enter()
  await enter()
  vi.advanceTimersByTime(300)
  await nextTick()
  expect(document.querySelectorAll('.peek li')).toHaveLength(9)
  expect(document.querySelector('.peek .more')!.textContent).toContain('"n":2')
  expect((document.querySelector('.peek') as HTMLElement).style.width).toBe('240px')
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
  await nextTick()
  expect(document.querySelector('.peek')).not.toBeNull()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  await nextTick()
  expect(document.querySelector('.peek')).toBeNull()
  // near the bottom and the right edge: opens above, pulled in
  rect({ left: 990, top: 700, bottom: 790, width: 5000 })
  await enter()
  vi.advanceTimersByTime(300)
  await nextTick()
  expect((document.querySelector('.peek') as HTMLElement).style.width).toBe('984px')
  await stack(w).trigger('pointerleave')
  expect(document.querySelector('.peek')).toBeNull()
  // a note being dragged, before or during the rest, shows nothing
  ui.dragNoteId = 'n1'
  await enter()
  vi.advanceTimersByTime(300)
  expect(document.querySelector('.peek')).toBeNull()
  ui.dragNoteId = null
  await enter()
  ui.dragGroupId = 'g9'
  vi.advanceTimersByTime(300)
  expect(document.querySelector('.peek')).toBeNull()
  ui.dragGroupId = null
  // no box to measure: nothing is shown
  vi.spyOn(stack(w).element, 'getBoundingClientRect').mockReturnValue(undefined as never)
  await enter()
  vi.advanceTimersByTime(300)
  expect(document.querySelector('.peek')).toBeNull()
  // a click opens the cluster and closes a peek
  rect({ left: 100, top: 100, bottom: 150, width: 300 })
  await enter()
  vi.advanceTimersByTime(300)
  await nextTick()
  expect(document.querySelector('.peek')).not.toBeNull()
  await stack(w).trigger('click')
  expect(document.querySelector('.peek')).toBeNull()
  // a short cluster peeks without the "more" line
  const s = mnt({ item: item({}, 2) })
  vi.spyOn(s.get('[data-testid="group-g1"]').element, 'getBoundingClientRect').mockReturnValue({
    left: 10,
    top: 10,
    bottom: 40,
    width: 300,
  } as DOMRect)
  await s.get('[data-testid="group-g1"]').trigger('pointerenter', { pointerType: 'pen' })
  vi.advanceTimersByTime(300)
  await nextTick()
  expect(document.querySelector('.peek .more')).toBeNull()
})

it('zooms its first idea on a double tap and follows the board state for the gestures', async () => {
  const w = mnt()
  expect(gesture.enabled()).toBe(true)
  ui.dragGroupId = 'g'
  expect(gesture.enabled()).toBe(false)
  ui.dragGroupId = null
  gesture.zoom()
  expect(openZoom).toHaveBeenCalledWith('n0', 'g1')
  expect(ui.closeGroup).toHaveBeenCalledWith('c1')
  openZoom.mockReturnValueOnce(false)
  gesture.zoom()
  expect(ui.closeGroup).toHaveBeenCalledTimes(1)
  expect(touchOpts.enabled()).toBe(true)
  board.locked = true
  expect(touchOpts.enabled()).toBe(false)
  touchOpts.begin()
  expect(ui.dragGroupId).toBe('g1')
  touchOpts.end()
  expect(ui.dragGroupId).toBeNull()
  await w.setProps({ expanded: true })
  expect(gesture.enabled()).toBe(false)
})
