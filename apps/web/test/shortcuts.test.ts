// @vitest-environment happy-dom
import { reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

const resolver = vi.hoisted(() => ({ override: null as unknown }))
vi.mock('@retroboard/application', async (importOriginal) => {
  const real = await importOriginal<typeof import('@retroboard/application')>()
  return {
    ...real,
    resolveShortcut: (...a: Parameters<typeof real.resolveShortcut>) => resolver.override ?? real.resolveShortcut(...a),
  }
})

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
const estimation = { nextPhase: vi.fn() }
const published: string[][] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
let off: (() => void) | undefined
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  const cmd = Object.fromEntries(
    [
      'setChoice',
      'addVote',
      'removeVote',
      'pauseAgenda',
      'startAgenda',
      'pauseTimer',
      'startTimer',
      'previousPhase',
    ].map((k) => [k, vi.fn()]),
  )
  Object.assign(board, {
    snapshot: { agenda: null },
    settings: { voteStyle: 'dots' },
    access: { canSteer: true },
    timer: { running: false },
    commands: cmd,
    notes: [],
    columns: [],
  })
  published.length = 0
  estimation.nextPhase.mockClear()
  useToasts().toasts.value = []
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useEstimationStore', () => estimation)
  vi.stubGlobal('usePublish', () => ({ publish: (ids: string[]) => published.push(ids) }))
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => (off = fn))
  document.body.innerHTML = `
    <section data-anchor-kind="column" data-anchor="c1" tabindex="-1">
      <div data-testid="cluster-inline-g" data-source-id="g1"><article class="note" data-anchor-kind="note" data-anchor="n1" tabindex="0"><span id="inner" tabindex="0"></span></article></div>
      <article class="note" data-anchor-kind="note" data-anchor="n2" tabindex="0"></article>
      <textarea id="area-c1"></textarea>
    </section>
    <section data-anchor-kind="column" data-anchor="c2" tabindex="-1">
      <article class="note" data-anchor-kind="note" data-anchor="n3" tabindex="0"></article>
    </section>
    <section data-anchor-kind="column" data-anchor="c3" tabindex="-1"></section>
    <button data-testid="btn-participants">p</button>`
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  resolver.override = null
  off?.()
  document.body.innerHTML = ''
})

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
const mount = async () => {
  const { useShortcuts } = await import('../app/composables/useShortcuts')
  useShortcuts()
}
const focusId = () => (document.activeElement as HTMLElement | null)?.dataset.anchor

describe('keyboardOwner', () => {
  it('tells fields, controls and nothing', async () => {
    const { keyboardOwner } = await import('../app/composables/useShortcuts')
    expect(keyboardOwner(null)).toEqual({ typing: false, onControl: false })
    expect(keyboardOwner(document.querySelector('textarea'))).toEqual({ typing: true, onControl: false })
    expect(keyboardOwner(document.querySelector('button'))).toEqual({ typing: false, onControl: true })
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menuitem')
    expect(keyboardOwner(menu).onControl).toBe(true)
    expect(keyboardOwner(document.createElement('div'))).toEqual({ typing: false, onControl: false })
  })
})

describe('useShortcuts', () => {
  it('moves the focus through notes and columns', async () => {
    await mount()
    press('1')
    expect(focusId()).toBe('n1')
    press('ArrowDown')
    expect(focusId()).toBe('n2')
    press('ArrowDown')
    expect(focusId()).toBe('n2')
    press('ArrowUp')
    expect(focusId()).toBe('n1')
    press('ArrowRight')
    expect(focusId()).toBe('n3')
    press('ArrowRight')
    expect(focusId()).toBe('c3')
    press('ArrowRight')
    press('ArrowLeft')
    expect(focusId()).toBe('n3')
    press('2')
    press('9') // no ninth column and no digit shortcut
    press('3')
    expect(focusId()).toBe('c3')
    press('Escape')
    expect(document.activeElement).toBe(document.body)
    press('ArrowLeft') // nothing focused: the first column
    expect(focusId()).toBe('n1')
  })

  it('starts from the first note, rests on an empty column, and scrolls without animation when motion is reduced', async () => {
    await mount()
    useSettingsStore().s.motion = 'reduced'
    press('ArrowDown') // nothing focused: the first note of the first column
    expect(focusId()).toBe('n1')
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest', behavior: 'auto' })
    press('3')
    press('ArrowDown') // an empty column keeps the focus on itself
    expect(focusId()).toBe('c3')
  })

  it('does nothing without columns, and zooms a note that is not in a cluster', async () => {
    await mount()
    document.querySelector<HTMLElement>('[data-anchor="n2"]')!.focus()
    board.snapshot = { notes: [{ id: 'n2', columnId: 'c1' }], agenda: null, turn: null }
    board.columns = [{ id: 'c1', hidden: false }]
    press('z')
    expect(useUiStore().zoomNoteId).toBe('n2')
    document.body.innerHTML = ''
    for (const key of ['ArrowDown', 'ArrowUp', 'ArrowRight', 'n', '1']) press(key)
    expect(document.activeElement).toBe(document.body)
  })

  it('focuses the first column when the column shortcut carries no digit', async () => {
    await mount()
    resolver.override = { id: 'column.focus' }
    press('x')
    expect(focusId()).toBe('n1')
  })

  it('writes, publishes, filters and opens the dialogs', async () => {
    await mount()
    const ui = useUiStore()
    const drafts = useDraftsStore()
    await drafts.load('r')
    press('p')
    expect(published).toEqual([])
    drafts.add('c1', 'a')
    press('p')
    expect(published).toHaveLength(1)
    press('n')
    expect(document.activeElement?.id).toBe('area-c1')
    press('/')
    expect(ui.filterOpen).toBe(true)
    press('s')
    expect(ui.dialog).toBe('share')
    ui.close()
    press('e')
    expect(ui.dialog).toBe('export')
    ui.close()
    press('?')
    expect(ui.dialog).toBe('help')
    press('s') // a dialog owns the keyboard
    expect(ui.dialog).toBe('help')
    ui.close()
    press('r')
    expect(ui.dialog).toBe('ranking')
    ui.close()
    press('P')
    expect(ui.presenter).toBe(true)
    press('P')
    expect(ui.presenter).toBe(false)
    press('w')
    expect(useLayoutStore().writingHidden).toBe(true)
    press('t')
    press(']')
    expect(estimation.nextPhase).toHaveBeenCalled()
    press('[')
    expect(board.commands.previousPhase).toHaveBeenCalled()
  })

  it('acts on the focused note: edit, vote, zoom, colour', async () => {
    await mount()
    const ui = useUiStore()
    press('Enter')
    press('v')
    press('V')
    press('z')
    press('c')
    expect(board.commands.addVote).not.toHaveBeenCalled()
    document.querySelector<HTMLElement>('[data-anchor="n1"]')!.focus()
    board.snapshot = { notes: [{ id: 'n1', columnId: 'c1' }], agenda: null, turn: null }
    board.columns = [{ id: 'c1', hidden: false }]
    press('Enter')
    expect(ui.editNoteId).toBe('n1')
    press('v')
    press('V')
    expect([board.commands.addVote, board.commands.removeVote].map((f) => f.mock.calls.length)).toEqual([1, 1])
    board.settings = { voteStyle: 'updown' }
    press('v')
    press('V')
    expect(board.commands.setChoice).toHaveBeenCalledWith('note', 'n1', 'up')
    expect(board.commands.setChoice).toHaveBeenCalledWith('note', 'n1', null)
    press('z')
    expect(ui.zoomNoteId).toBe('n1')
    ui.zoomNoteId = null
    document.getElementById('inner')!.focus()
    press('z')
    expect(ui.zoomGroupId).toBe('g1')
    ui.close()
    press('c')
    expect(ui.paletteTarget).toEqual({ kind: 'note', id: 'n1' })
  })

  it('zooms and cycles the density with a toast', async () => {
    await mount()
    const layout = useLayoutStore()
    press('+')
    expect(layout.zoom).toBeGreaterThan(100)
    press('-')
    press('-')
    expect(layout.zoom).toBeLessThan(100)
    press('0')
    expect(layout.zoom).toBe(100)
    const before = layout.density
    press('d')
    expect(layout.density).not.toBe(before)
    expect(useToasts().toasts.value.length).toBeGreaterThan(0)
  })

  it('runs the timer: agenda start, pause, resume, and the countdown', async () => {
    await mount()
    const agenda = (current: number, pausedAt: number | null) => ({ current, pausedAt, phases: [{}, {}] })
    board.snapshot = { agenda: agenda(-1, null) }
    press(' ')
    expect(board.commands.startAgenda).toHaveBeenCalledTimes(1)
    board.snapshot = { agenda: agenda(0, null) }
    press(' ')
    expect(board.commands.pauseAgenda).toHaveBeenCalledTimes(1)
    board.snapshot = { agenda: agenda(0, 5) }
    press(' ')
    expect(board.commands.startAgenda).toHaveBeenCalledTimes(2)
    board.snapshot = { agenda: agenda(2, null) } // ended: the countdown
    press(' ')
    expect(board.commands.startTimer).toHaveBeenCalledTimes(1)
    board.timer = { running: true }
    press(' ')
    expect(board.commands.pauseTimer).toHaveBeenCalledTimes(1)
    board.snapshot = null
    press(' ')
  })

  it('gives the floor through the participants button, and leaves the keys alone when it should', async () => {
    await mount()
    const click = vi.fn()
    document.querySelector('[data-testid="btn-participants"]')!.addEventListener('click', click)
    press('t')
    expect(click).toHaveBeenCalledOnce()
    const ui = useUiStore()
    press('s', { ctrlKey: true })
    press('s', {}, document.querySelector('textarea')!)
    expect(ui.dialog).toBeNull()
    board.access = { canSteer: false }
    press('t')
    press(']')
    expect(click).toHaveBeenCalledOnce()
    useSettingsStore().s.shortcuts = false
    press('s')
    expect(ui.dialog).toBeNull()
    document.body.insertAdjacentHTML('beforeend', '<dialog open></dialog>')
    useSettingsStore().s.shortcuts = true
    press('s')
    expect(ui.dialog).toBeNull()
  })
})
