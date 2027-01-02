// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePhoneHeight } from '../app/composables/usePhoneHeight'

const height = () => document.documentElement.style.getPropertyValue('--app-h')
let mounted: () => void
let unmounted: () => void
const setup = (coarse: boolean) => {
  vi.stubGlobal('onMounted', (f: () => void) => (mounted = f))
  vi.stubGlobal('onBeforeUnmount', (f: () => void) => (unmounted = f))
  window.matchMedia = vi.fn(() => ({ matches: coarse })) as never
  usePhoneHeight()
  mounted()
}
const keys = (h: number | null) => {
  const vv = h === null ? null : Object.assign(new EventTarget(), { height: h })
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
}
beforeEach(() => {
  vi.useFakeTimers()
  window.innerHeight = 800
  window.scrollTo = vi.fn() as never
})
afterEach(() => {
  unmounted()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the height of a full screen on a phone (change living-visuals)', () => {
  const body = (h: number) => {
    document.body.getBoundingClientRect = () => ({ height: h }) as DOMRect
  }
  const keyboardGoes = () => {
    document.dispatchEvent(new Event('focusout'))
    vi.advanceTimersByTime(400)
  }

  it('gives the height of the window back to a page that stayed small after the keyboard, and lets go when it is right', () => {
    keys(400)
    body(400)
    setup(true)
    keyboardGoes()
    expect(height()).toBe('') // the keys are still there
    expect(window.scrollTo).not.toHaveBeenCalled()
    keys(800)
    keyboardGoes()
    expect(height()).toBe('800px')
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
    body(800)
    window.dispatchEvent(new Event('resize'))
    vi.advanceTimersByTime(400)
    expect(height()).toBe('')
    body(400)
    keyboardGoes()
    unmounted()
    expect(height()).toBe('')
  })

  it('leaves a computer alone, and lives without a visual viewport', () => {
    body(400)
    keys(800)
    setup(false)
    keyboardGoes()
    expect(height()).toBe('')
    unmounted()
    keys(null)
    setup(true)
    keyboardGoes()
    expect(height()).toBe('800px')
  })
})
