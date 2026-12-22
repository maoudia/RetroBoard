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
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => (unmount = fn))
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  document.elementFromPoint = () => under
  document.body.innerHTML = `<div class="board"><div class="notes"><article id="card"></article></div></div><article id="lone"></article>`
})
afterEach(() => {
  unmount?.()
  vi.useRealTimers()
})

describe('useNoteFit gaps', () => {
  it('does nothing while there is no text element, then unmounts cleanly', async () => {
    const { useNoteFit } = await import('../app/composables/useNoteFit')
    const text = ref('a')
    const { clipped } = useNoteFit(ref(null), () => text.value)
    text.value = 'b'
    await nextTick()
    await nextTick()
    expect(frames).toEqual([])
    expect(clipped.value).toBe(false)
    expect(() => unmount!()).not.toThrow()
  })
})

const send = (target: EventTarget, type: string, x = 100, y = 100) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })
  Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' }, isPrimary: { value: true } })
  target.dispatchEvent(e)
  return e
}
const setup = async (id: string) => {
  const { useTouchDrag } = await import('../app/composables/useTouchDrag')
  const opts = { enabled: () => true, begin: vi.fn(), end: vi.fn() }
  useTouchDrag(ref(document.getElementById(id)) as never, opts)
  await nextTick()
  return opts
}

describe('useTouchDrag gaps', () => {
  it('blocks the browser long-press menu while a finger is down', async () => {
    await setup('card')
    send(document.getElementById('card')!, 'pointerdown')
    const e = new Event('contextmenu', { cancelable: true })
    document.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(true)
  })

  it('lifting before the long press ends is not a drag: a quick release only puts things back', async () => {
    const opts = await setup('card')
    send(document.getElementById('card')!, 'pointerdown')
    send(window, 'pointerup')
    expect(opts.begin).not.toHaveBeenCalled()
    expect(opts.end).not.toHaveBeenCalled()
  })

  it('ignores a frame that runs after the drag ended', async () => {
    await setup('card')
    send(document.getElementById('card')!, 'pointerdown')
    vi.advanceTimersByTime(400)
    const stale = frames[0]!
    send(window, 'pointerup')
    expect(() => stale()).not.toThrow()
    expect(document.querySelector('.touch-ghost')).toBeNull()
  })

  it('drags a card outside any board or column without scrolling anything', async () => {
    await setup('lone')
    send(document.getElementById('lone')!, 'pointerdown')
    vi.advanceTimersByTime(400)
    under = document.getElementById('lone')
    send(window, 'pointermove', 100, 100)
    frames.shift()!()
    expect(document.querySelector('.touch-ghost')).not.toBeNull()
  })
})
