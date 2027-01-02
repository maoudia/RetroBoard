// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

enableAutoUnmount(afterEach)

vi.mock('@fontsource-variable/mona-sans/index.css', () => ({}))

const globals: Record<string, unknown> = {
  computed,
  reactive,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
  useT: () => ({ t: (k: string) => k, locale: ref('en') }),
  useHead: vi.fn(),
  useShareText: vi.fn(),
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => reactive({ hash: '' }),
  useRecentsStore: () => reactive({ items: [] }),
  useSetupAgentTools: vi.fn(),
  useLandingTheme: vi.fn(),
  useJoinByCode: () => ({ state: ref('idle'), number: ref(''), join: vi.fn(), cancel: vi.fn() }),
  useIdentityStore: () => ({ name: '', load: vi.fn() }),
  cursorsEnabled: () => true,
}
const mocks = { cursorsEnabled: () => true }
const stubs = { Icon: true, NuxtLink: { template: '<a><slot /></a>' } }

type Observer = {
  cb: (e: Partial<IntersectionObserverEntry>[]) => void
  observed: Element[]
  unobserve: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
}
let observers: Observer[] = []
class FakeIO {
  o: Observer
  constructor(cb: Observer['cb']) {
    this.o = { cb, observed: [], unobserve: vi.fn(), disconnect: vi.fn() }
    observers.push(this.o)
  }
  observe(e: Element) {
    this.o.observed.push(e)
  }
  unobserve(e: Element) {
    this.o.unobserve(e)
  }
  disconnect() {
    this.o.disconnect()
  }
}

const mountPage = async () => mount((await import('../app/pages/index.vue')).default, { global: { stubs, mocks } })
const reduced = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches })),
  )

const setScroll = (y: number) => Object.defineProperty(window, 'scrollY', { value: y, configurable: true })

beforeEach(() => {
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
  observers = []
  reduced(false)
  vi.stubGlobal('IntersectionObserver', FakeIO)
  Object.defineProperty(window, 'IntersectionObserver', { value: FakeIO, configurable: true, writable: true })
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(window, 'IntersectionObserver')
  setScroll(0)
})

describe('landing scroll and reveal', () => {
  it('marks the nav scrolled past 12px and stops listening on unmount', async () => {
    const w = await mountPage()
    expect(w.get('header').classes()).not.toContain('scrolled')
    setScroll(50)
    window.dispatchEvent(new Event('scroll'))
    await w.vm.$nextTick()
    expect(w.get('header').classes()).toContain('scrolled')
    const spy = vi.spyOn(window, 'removeEventListener')
    w.unmount()
    expect(spy).toHaveBeenCalledWith('scroll', expect.any(Function))
  })

  it('reveals blocks below the fold when they intersect and disconnects on unmount', async () => {
    const w = await mountPage()
    const els = [...document.querySelectorAll('.lp [data-reveal]')]
    expect(els.length).toBe(0)
    w.unmount()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const w2 = mount((await import('../app/pages/index.vue')).default, {
      global: { stubs, mocks },
      attachTo: host,
    })
    // happy-dom reports rect.top 0 and innerHeight > 0: nothing is below the fold, so nothing waits
    expect(observers.at(-1)?.observed.length).toBe(0)
    w2.unmount()
    expect(observers.at(-1)?.disconnect).toHaveBeenCalled()
  })

  it('observes blocks under the fold, then reveals them once intersecting', async () => {
    window.innerHeight = -1
    const host = document.createElement('div')
    document.body.appendChild(host)
    const w = mount((await import('../app/pages/index.vue')).default, { global: { stubs, mocks }, attachTo: host })
    const o = observers.at(-1) as Observer
    expect(o.observed.length).toBeGreaterThan(0)
    const first = o.observed[0] as HTMLElement
    expect(first.classList.contains('wait')).toBe(true)
    const other = o.observed[1] as HTMLElement
    o.cb([
      { isIntersecting: false, target: other },
      { isIntersecting: true, target: first },
    ])
    expect(first.classList.contains('in')).toBe(true)
    expect(other.classList.contains('in')).toBe(false)
    expect(o.unobserve).toHaveBeenCalledWith(first)
    w.unmount()
    window.innerHeight = 768
  })

  it('marks the part of the page on screen in the bar', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const w = mount((await import('../app/pages/index.vue')).default, { global: { stubs, mocks }, attachTo: host })
    const seen = observers[0]!
    seen.cb([
      { isIntersecting: false, target: document.getElementById('how')! },
      { isIntersecting: true, target: document.getElementById('themes')! },
    ])
    await nextTick()
    expect(w.findAll('.links a[aria-current]').map((a) => a.attributes('href'))).toEqual(['#themes'])
    w.unmount()
    host.remove()
  })

  it('skips the reveal without IntersectionObserver', async () => {
    Reflect.deleteProperty(window, 'IntersectionObserver')
    await mountPage()
    expect(observers.length).toBe(0)
    expect(document.querySelectorAll('.wait')).toHaveLength(0)
  })

  it('skips the reveal under reduced motion', async () => {
    reduced(true)
    await mountPage()
    // One observer stays: the part of the page on screen, marked in the bar.
    expect(observers.length).toBe(1)
    expect(document.querySelectorAll('.wait')).toHaveLength(0)
  })
})
