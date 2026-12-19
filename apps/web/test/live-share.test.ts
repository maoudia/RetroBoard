// @vitest-environment happy-dom
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
let cursorsOn = true
const board = reactive({}) as Record<string, Loose>
let unmount: (() => void) | undefined
const observers: { cb: (e: Loose[]) => void; observed: Element[]; disconnect: () => void }[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  cursorsOn = true
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, { peers: [], columns: [], sendCursor: vi.fn(), sendFocus: vi.fn() })
  observers.length = 0
  vi.useFakeTimers()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('cursorsEnabled', () => cursorsOn)
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => (unmount = fn))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observed: Element[] = []
      constructor(public cb: (e: Loose[]) => void) {
        observers.push(this)
      }
      observe(el: Element) {
        this.observed.push(el)
      }
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML = `
    <div id="board">
      <section data-anchor-kind="column" data-anchor="c1"><article data-anchor-kind="note" data-anchor="n1"><textarea id="t"></textarea></article></section>
      <section data-anchor-kind="column" data-anchor="c2"></section>
      <p id="plain">no anchor</p>
    </div>`
})
afterEach(() => {
  unmount?.()
  vi.useRealTimers()
})

const boardEl = () => document.getElementById('board') as HTMLElement
const mount = async () => {
  const { useLiveShare } = await import('../app/composables/useLiveShare')
  const el = ref<HTMLElement | null>(boardEl())
  useLiveShare(el as never)
  await nextTick()
  return el
}
const pointer = (type: string, target: Element, init: Loose = {}) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 20, ...init }))
const withType = (type: string, target: Element, pointerType: string) => {
  const e = new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 20 })
  Object.defineProperty(e, 'pointerType', { value: pointerType })
  target.dispatchEvent(e)
}
const n1 = () => document.querySelector('[data-anchor="n1"]')!

describe('useLiveShare pointer', () => {
  it('shares a mouse pointer over an anchor, at a limited rate, and the laser', async () => {
    await mount()
    withType('pointermove', n1(), 'mouse')
    expect(board.sendCursor).toHaveBeenCalledTimes(1)
    expect(board.sendCursor.mock.calls[0][0]).toMatchObject({ anchor: 'n1', drag: false })
    withType('pointermove', n1(), 'mouse') // too soon: queued for later
    withType('pointermove', n1(), 'mouse')
    expect(board.sendCursor).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(2000)
    expect(board.sendCursor).toHaveBeenCalledTimes(2)
    withType('pointermove', document.getElementById('plain')!, 'mouse') // no anchor
    vi.advanceTimersByTime(2000)
    expect(board.sendCursor).toHaveBeenCalledTimes(2)
    useUiStore().laser = true
    vi.advanceTimersByTime(2000)
    withType('pointermove', n1(), 'mouse')
    expect(board.sendCursor.mock.calls.at(-1)[0]).toMatchObject({ laser: true })
  })

  it('shares a touch only while dragging, and a drag over', async () => {
    const ui = useUiStore()
    await mount()
    withType('pointermove', n1(), 'touch')
    expect(board.sendCursor).not.toHaveBeenCalled()
    ui.dragNoteId = 'n1'
    withType('pointermove', n1(), 'touch')
    expect(board.sendCursor.mock.calls[0][0]).toMatchObject({ drag: true })
    vi.advanceTimersByTime(2000)
    pointer('dragover', n1())
    vi.advanceTimersByTime(2000)
    expect(board.sendCursor.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('tells the others when the pointer leaves, unless sharing is off', async () => {
    const settings = useSettingsStore()
    await mount()
    withType('pointerleave', boardEl(), 'mouse')
    expect(board.sendCursor.mock.calls.at(-1)[0]).toMatchObject({ anchor: null })
    vi.advanceTimersByTime(2000)
    const sent = board.sendCursor.mock.calls.length
    withType('pointerleave', boardEl(), 'touch')
    settings.s.shareCursor = false
    await nextTick()
    withType('pointerleave', boardEl(), 'mouse')
    withType('pointermove', n1(), 'mouse')
    vi.advanceTimersByTime(2000)
    expect(board.sendCursor.mock.calls.length).toBe(sent + 1) // only the "turned off" message
    expect(board.sendCursor.mock.calls.at(-1)[0]).toEqual({ anchor: null, x: 0, y: 0, drag: false })
  })

  it('samples no pointer at all while cursors are paused, but still shares focus', async () => {
    cursorsOn = false
    await mount()
    withType('pointermove', n1(), 'mouse')
    expect(board.sendCursor).not.toHaveBeenCalled()
    document.getElementById('t')!.focus()
    boardEl().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(10)
    expect(board.sendFocus).toHaveBeenCalled()
  })
})

describe('useLiveShare focus', () => {
  it('shares the typing column and note, an edited idea, and repeats a non-idle focus', async () => {
    const ui = useUiStore()
    await mount()
    document.getElementById('t')!.focus()
    boardEl().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(10)
    expect(board.sendFocus.mock.calls.at(-1)[0]).toEqual({ column: 'c1', note: 'n1', typing: true })
    const calls = board.sendFocus.mock.calls.length
    boardEl().dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    vi.advanceTimersByTime(10)
    expect(board.sendFocus.mock.calls.length).toBe(calls) // unchanged: not sent again
    ui.editInComposer('n9', 'c2')
    await nextTick()
    expect(board.sendFocus.mock.calls.at(-1)[0]).toMatchObject({ note: 'n9', editing: true })
    ui.stopComposerEdit()
    ui.dragNoteId = 'n2'
    await nextTick()
    expect(board.sendFocus.mock.calls.at(-1)[0]).toMatchObject({ note: 'n2' })
    const before = board.sendFocus.mock.calls.length
    vi.advanceTimersByTime(15_000)
    expect(board.sendFocus.mock.calls.length).toBeGreaterThan(before) // the 15 s repeat
    board.peers = [{}, {}]
    await nextTick()
    expect(board.sendFocus.mock.calls.length).toBeGreaterThan(before)
  })

  it('follows the most visible column on a phone, and lets go on unmount', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const el = await mount()
    expect(observers).toHaveLength(1)
    const [c1, c2] = [...document.querySelectorAll('[data-anchor-kind="column"]')]
    expect(observers[0]!.observed).toHaveLength(2)
    observers[0]!.cb([
      { target: c1, intersectionRatio: 0.2 },
      { target: c2, intersectionRatio: 0.9 },
      { target: document.getElementById('plain'), intersectionRatio: 1 },
    ])
    expect(board.sendFocus.mock.calls.at(-1)[0]).toMatchObject({ column: 'c2', typing: false })
    observers[0]!.cb([{ target: c2, intersectionRatio: 0.1 }])
    expect(board.sendFocus.mock.calls.at(-1)[0]).toMatchObject({ column: null })
    board.columns = [{ id: 'c3' }]
    await nextTick()
    await nextTick()
    expect(observers.length).toBeGreaterThan(1)
    el.value = null
    await nextTick()
    unmount?.()
  })

  it('moves its listeners when the board element changes', async () => {
    const el = await mount()
    const other = document.createElement('div')
    document.body.appendChild(other)
    el.value = other
    await nextTick()
    withType('pointermove', n1(), 'mouse') // the old board no longer listens
    expect(board.sendCursor).not.toHaveBeenCalled()
    el.value = null
    await nextTick()
  })
})
