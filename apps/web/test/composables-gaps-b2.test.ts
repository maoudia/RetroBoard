// @vitest-environment happy-dom
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
let unmount: (() => void) | undefined
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, { peers: [], columns: [], sendCursor: vi.fn(), sendFocus: vi.fn() })
  vi.useFakeTimers()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('cursorsEnabled', () => true)
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => (unmount = fn))
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML = `
    <div id="board">
      <section data-anchor-kind="column" data-anchor="c1"><article data-anchor-kind="note" data-anchor="n1"></article></section>
      <section data-anchor-kind="column" data-anchor="c2"><input id="i"></section>
    </div>`
})
afterEach(() => {
  unmount?.()
  vi.useRealTimers()
})

const boardEl = () => document.getElementById('board') as HTMLElement
const mount = async () => {
  const { useLiveShare } = await import('../app/composables/useLiveShare')
  useLiveShare(ref<HTMLElement | null>(boardEl()) as never)
  await nextTick()
}
const move = (target: Element) => {
  const e = new MouseEvent('pointermove', { bubbles: true, clientX: 1, clientY: 2 })
  Object.defineProperty(e, 'pointerType', { value: 'mouse' })
  target.dispatchEvent(e)
}

describe('useLiveShare gaps', () => {
  it('ignores a pointer event with no element target', async () => {
    const add = vi.spyOn(boardEl(), 'addEventListener')
    await mount()
    const onMove = add.mock.calls.find((c) => c[0] === 'pointermove')![1] as (e: unknown) => void
    onMove({ pointerType: 'mouse', target: null, clientX: 0, clientY: 0 })
    expect(board.sendCursor).not.toHaveBeenCalled()
  })

  it('drops a queued pointer when sharing is turned off, so the late timer sends nothing', async () => {
    await mount()
    move(document.querySelector('[data-anchor="n1"]')!)
    move(document.querySelector('[data-anchor="n1"]')!) // queued
    useSettingsStore().s.shareCursor = false
    await nextTick()
    const sent = board.sendCursor.mock.calls.length
    vi.advanceTimersByTime(2000)
    expect(board.sendCursor.mock.calls.length).toBe(sent)
  })

  it('shares the column of an input typed outside any note, with no note', async () => {
    await mount()
    document.getElementById('i')!.focus()
    boardEl().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    vi.advanceTimersByTime(10)
    expect(board.sendFocus.mock.calls.at(-1)[0]).toEqual({ column: 'c2', note: null, typing: true })
  })
})
