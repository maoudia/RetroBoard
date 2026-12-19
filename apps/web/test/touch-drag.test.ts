// @vitest-environment happy-dom
import { nextTick, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

let unmount: (() => void) | undefined
let frames: (() => void)[] = []
let under: Element | null = null
beforeAll(async () => {
  await nuxtEnv()
})
beforeEach(() => {
  vi.useFakeTimers()
  frames = []
  under = null
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => (unmount = fn))
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn))
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
  document.elementFromPoint = () => under
  document.body.innerHTML = `
    <div class="board">
      <div class="notes" id="notes">
        <article id="card" data-drop data-testid="card"><span id="label">x</span><button id="vote">+</button></article>
        <article id="other" data-drop></article>
        <article id="plain"></article>
      </div>
    </div>`
})
afterEach(() => {
  unmount?.()
  vi.useRealTimers()
})

const card = () => document.getElementById('card')!
const send = (
  target: EventTarget,
  type: string,
  init: { x?: number; y?: number; id?: number; kind?: string; primary?: boolean } = {},
) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: init.x ?? 100, clientY: init.y ?? 100 })
  Object.defineProperties(e, {
    pointerId: { value: init.id ?? 1 },
    pointerType: { value: init.kind ?? 'touch' },
    isPrimary: { value: init.primary ?? true },
  })
  target.dispatchEvent(e)
  return e
}
const setup = async (enabled = true) => {
  const { useTouchDrag } = await import('../app/composables/useTouchDrag')
  const opts = { enabled: () => enabled, begin: vi.fn(), end: vi.fn() }
  const el = ref<HTMLElement | null>(card())
  const drag = useTouchDrag(el as never, opts)
  await nextTick()
  return { drag, opts, el }
}
const record = (el: Element) => {
  const seen: string[] = []
  for (const t of ['dragover', 'dragleave', 'drop']) el.addEventListener(t, () => seen.push(t))
  return seen
}
const runFrame = () => frames.shift()?.()

describe('useTouchDrag', () => {
  it('lifts the card after a long press, follows the finger and drops on a target', async () => {
    const { drag, opts } = await setup()
    const other = document.getElementById('other')!
    const seen = record(other)
    send(card(), 'pointerdown')
    expect(drag.touching()).toBe(true)
    vi.advanceTimersByTime(400)
    expect(opts.begin).toHaveBeenCalledOnce()
    expect(card().hasAttribute('data-lifted')).toBe(true)
    const ghost = document.querySelector<HTMLElement>('.touch-ghost')!
    expect(ghost.hasAttribute('inert')).toBe(true)
    expect(ghost.querySelector('[data-testid]')).toBeNull()
    under = other
    send(window, 'pointermove', { x: 120, y: 130 })
    runFrame()
    expect(ghost.style.transform).toContain('translate(')
    expect(seen).toEqual(['dragover'])
    send(window, 'pointerup', { x: 120, y: 130 })
    expect(seen).toEqual(['dragover', 'drop'])
    expect(opts.end).toHaveBeenCalledOnce()
    expect(document.querySelector('.touch-ghost')).toBeNull()
    expect(card().hasAttribute('data-lifted')).toBe(false)
    expect(drag.touching()).toBe(false)
    const click = vi.fn()
    document.body.addEventListener('click', click)
    card().dispatchEvent(new MouseEvent('click', { bubbles: true })) // swallowed once
    card().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('changes target while moving and leaves it when cancelled; ignores the card itself', async () => {
    const { opts } = await setup()
    const other = document.getElementById('other')!
    const seen = record(other)
    send(card(), 'pointerdown')
    vi.advanceTimersByTime(400)
    under = card() // over itself: no target
    runFrame()
    expect(seen).toEqual([])
    under = other
    runFrame()
    under = document.getElementById('plain') // no data-drop
    runFrame()
    expect(seen).toEqual(['dragover', 'dragleave'])
    under = other
    runFrame()
    send(window, 'pointercancel')
    expect(seen.at(-1)).toBe('dragleave')
    expect(opts.end).toHaveBeenCalledOnce()
  })

  it('scrolls the board sideways and the column up and down near an edge', async () => {
    await setup()
    const board = document.querySelector('.board') as HTMLElement
    const notes = document.getElementById('notes') as HTMLElement
    notes.getBoundingClientRect = () =>
      ({ top: 0, bottom: 400, left: 0, right: 300, width: 300, height: 400, x: 0, y: 0 }) as DOMRect
    vi.stubGlobal('innerWidth', 1000)
    send(card(), 'pointerdown', { x: 10, y: 200 })
    vi.advanceTimersByTime(400)
    under = notes
    send(window, 'pointermove', { x: 10, y: 10 })
    runFrame()
    expect([board.scrollLeft, notes.scrollTop]).toEqual([-14, -14]) // near the left and top edges
    send(window, 'pointermove', { x: 990, y: 390 })
    runFrame()
    expect([board.scrollLeft, notes.scrollTop]).toEqual([0, 0]) // near the right and bottom edges
    send(window, 'pointermove', { x: 500, y: 200 })
    runFrame()
    expect([board.scrollLeft, notes.scrollTop]).toEqual([0, 0]) // the middle: no scroll
  })

  it('does not start from a mouse, a second finger, a disabled card or an inner button', async () => {
    const { opts, drag } = await setup()
    send(card(), 'pointerdown', { kind: 'mouse' })
    send(card(), 'pointerdown', { primary: false })
    send(document.getElementById('vote')!, 'pointerdown')
    expect(drag.touching()).toBe(false)
    send(document.getElementById('label')!, 'pointerdown')
    expect(drag.touching()).toBe(true)
    send(card(), 'pointerdown', { id: 2 }) // already pressed
    send(window, 'pointermove', { id: 9, x: 500 }) // another pointer
    expect(drag.touching()).toBe(true)
    vi.advanceTimersByTime(400)
    expect(opts.begin).toHaveBeenCalledOnce()
    send(window, 'pointerup')
    const off = await setup(false)
    send(card(), 'pointerdown')
    expect(off.drag.touching()).toBe(false)
  })

  it('treats an early move as a scroll, and a card that is no longer draggable as nothing to lift', async () => {
    let enabled = true
    const { useTouchDrag } = await import('../app/composables/useTouchDrag')
    const opts = { enabled: () => enabled, begin: vi.fn(), end: vi.fn() }
    const el = ref<HTMLElement | null>(card())
    const drag = useTouchDrag(el as never, opts)
    await nextTick()
    send(card(), 'pointerdown')
    send(window, 'pointermove', { x: 100, y: 130 }) // moved far: a scroll
    expect(drag.touching()).toBe(false)
    vi.advanceTimersByTime(400)
    expect(opts.begin).not.toHaveBeenCalled()
    send(card(), 'pointerdown')
    send(window, 'pointermove', { x: 102, y: 101 }) // within the slop: still a press
    expect(drag.touching()).toBe(true)
    enabled = false
    vi.advanceTimersByTime(400)
    expect(opts.begin).not.toHaveBeenCalled()
    expect(drag.touching()).toBe(false)
    el.value = null
    await nextTick()
    send(card(), 'pointerdown')
    expect(drag.touching()).toBe(false)
  })

  it('puts the card back when it unmounts mid-drag', async () => {
    const { opts } = await setup()
    send(card(), 'pointerdown')
    vi.advanceTimersByTime(400)
    unmount?.()
    expect(opts.end).toHaveBeenCalledOnce()
    expect(document.querySelector('.touch-ghost')).toBeNull()
  })
})
