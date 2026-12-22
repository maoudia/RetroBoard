// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Page from '../app/pages/boards.vue'
import { type Env, hashOf, makeEnv, mountOptions, ring } from './pages-boards-env'

enableAutoUnmount(afterEach)
let env: Env
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  env = makeEnv()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const col = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: id.toUpperCase(),
  icon: 'pen',
  ...extra,
})
const phoneBoard = async (columns = [col('a'), col('b')]) => {
  env.phone.matches = true
  env.layout.cls = 'phone'
  env.board.columns = columns
  env.route.hash = hashOf(ring())
  const w = mount(Page, { ...mountOptions(env), attachTo: document.body })
  await flushPromises()
  return w
}
const size = (el: Element, props: Record<string, number>) => {
  for (const [k, v] of Object.entries(props)) Object.defineProperty(el, k, { value: v, configurable: true })
}
const scroll = async (el: Element, top: number) => {
  Object.defineProperty(el, 'scrollTop', { value: top, configurable: true, writable: true })
  el.dispatchEvent(new Event('scroll'))
  await flushPromises()
}

describe('boards page: phone scrolling folds the menus', () => {
  it('folds on scrolling down, shows on scrolling up and ignores the settling scrolls', async () => {
    const w = await phoneBoard()
    const main = w.find('main.board').element
    size(main, { scrollHeight: 1000, clientHeight: 100 })
    await scroll(main, 100)
    expect(env.ui.chromeHidden).toBe(true)
    await scroll(main, 0)
    expect(env.ui.chromeHidden).toBe(true)
    vi.advanceTimersByTime(500)
    await scroll(main, 20)
    expect(env.ui.chromeHidden).toBe(true)
    await scroll(main, 60)
    expect(env.ui.chromeHidden).toBe(true)
    await scroll(main, 10)
    expect(env.ui.chromeHidden).toBe(false)
    vi.advanceTimersByTime(500)
    await scroll(main, 100)
    expect(env.ui.chromeHidden).toBe(true)
    vi.advanceTimersByTime(500)
    await scroll(main, 5)
    expect(env.ui.chromeHidden).toBe(false)
  })

  it('ignores short columns, quiet periods, popovers, other elements and desktops', async () => {
    const w = await phoneBoard()
    const main = w.find('main.board').element
    await scroll(main, 100)
    expect(env.ui.chromeHidden).toBe(false)
    size(main, { scrollHeight: 1000, clientHeight: 100 })
    env.ui.quietScrollUntil = performance.now() + 1000
    await scroll(main, 100)
    expect(env.ui.chromeHidden).toBe(false)
    env.ui.quietScrollUntil = 0
    const pop = document.createElement('div')
    pop.setAttribute('popover', '')
    main.append(pop)
    size(pop, { scrollHeight: 1000, clientHeight: 100 })
    await scroll(pop, 200)
    expect(env.ui.chromeHidden).toBe(false)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    main.append(svg)
    svg.dispatchEvent(new Event('scroll'))
    expect(env.ui.chromeHidden).toBe(false)
    env.phone.matches = false
    await scroll(main, 300)
    expect(env.ui.chromeHidden).toBe(false)
  })

  it('stops listening when the board goes away and unfolds the menus', async () => {
    const w = await phoneBoard()
    const main = w.find('main.board').element
    size(main, { scrollHeight: 1000, clientHeight: 100 })
    env.board.ready = false
    await flushPromises()
    await scroll(main, 200)
    expect(env.ui.chromeHidden).toBe(false)
    env.board.ready = true
    await flushPromises()
    env.ui.chromeHidden = true
    w.unmount()
    expect(env.ui.chromeHidden).toBe(false)
  })
})

describe('boards page: phone column tabs', () => {
  const addCols = (main: Element, lefts: number[]) =>
    lefts.map((x) => {
      const c = document.createElement('div')
      c.className = 'col'
      size(c, { offsetLeft: x })
      c.scrollIntoView = vi.fn()
      main.append(c)
      return c
    })

  it('marks the column in view and keeps its tab in view', async () => {
    const w = await phoneBoard([col('a'), col('b'), col('c', { hidden: true })])
    expect(w.findAll('.col-tabs .tab')).toHaveLength(2)
    expect(w.findAll('[data-stub="BoardColumn"]')).toHaveLength(2)
    const main = w.find('main.board').element as HTMLElement
    const cols = addCols(main, [0, 90, 300])
    const bar = w.find('.col-tabs').element as HTMLElement
    bar.scrollTo = vi.fn() as never
    size(bar, { scrollWidth: 500, clientWidth: 100 })
    main.scrollLeft = 100
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    expect(w.find('[data-testid="col-tab-1"]').attributes('aria-current')).toBe('true')
    expect(w.find('[data-testid="col-tab-0"]').attributes('aria-current')).toBeUndefined()
    expect(bar.scrollTo).toHaveBeenCalledWith({ left: -50, behavior: 'smooth' })
    main.scrollLeft = 300
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    expect(w.find('[data-testid="col-tab-1"]').classes()).toContain('on')
    await w.find('[data-testid="col-tab-0"]').trigger('click')
    expect(cols[0]!.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', inline: 'start', block: 'nearest' })
  })

  it('does not scroll a bar that fits, nor follow a scroll on a desktop', async () => {
    const w = await phoneBoard()
    const main = w.find('main.board').element as HTMLElement
    addCols(main, [0, 100])
    const bar = w.find('.col-tabs').element as HTMLElement
    bar.scrollTo = vi.fn() as never
    main.scrollLeft = 100
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    expect(bar.scrollTo).not.toHaveBeenCalled()
    env.phone.matches = false
    main.scrollLeft = 0
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    expect(w.find('[data-testid="col-tab-1"]').classes()).toContain('on')
  })

  it('clicking a tab with no column to scroll to does nothing', async () => {
    const w = await phoneBoard()
    await w.find('[data-testid="col-tab-1"]').trigger('click')
    expect(w.find('.col-tabs').exists()).toBe(true)
  })

  it('survives a hidden column that leaves a single tab', async () => {
    const w = await phoneBoard()
    const main = w.find('main.board').element as HTMLElement
    addCols(main, [0, 100])
    main.scrollLeft = 100
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    env.board.columns[1].hidden = true
    await flushPromises()
    expect(w.find('.col-tabs').exists()).toBe(false)
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    expect(w.find('[data-testid="compose-open"]').classes()).not.toContain('above-tabs')
  })

  it('flags the tabs whose group is open', async () => {
    env.ui.openGroupIds = { b: true }
    const w = await phoneBoard()
    expect(w.find('[data-testid="col-tab-1"]').attributes('aria-label')).toContain('board.tabGroupOpen')
    expect(w.find('[data-testid="col-tab-open-1"]').exists()).toBe(true)
    expect(w.find('[data-testid="col-tab-0"]').attributes('aria-label')).not.toContain('board.tabGroupOpen')
    expect(w.find('[data-testid="col-tab-open-0"]').exists()).toBe(false)
  })
})

describe('boards page: phone compose button', () => {
  it('opens the composer on the column in view', async () => {
    const w = await phoneBoard()
    const main = w.find('main.board').element as HTMLElement
    const c = document.createElement('div')
    c.className = 'col'
    main.append(c)
    await w.find('[data-testid="compose-open"]').trigger('click')
    expect(env.ui.openCompose).toHaveBeenCalledWith('a')
    expect(w.find('[data-testid="compose-open"]').classes()).toContain('above-tabs')
  })

  it('falls back to the first column and does nothing without columns', async () => {
    const w = await phoneBoard([col('a'), col('b')])
    const main = w.find('main.board').element as HTMLElement
    const cols = [0, 100].map((x) => {
      const c = document.createElement('div')
      c.className = 'col'
      size(c, { offsetLeft: x })
      main.append(c)
    })
    expect(cols).toHaveLength(2)
    main.scrollLeft = 100
    main.dispatchEvent(new Event('scroll'))
    await flushPromises()
    env.board.columns[1].hidden = true
    await flushPromises()
    await w.find('[data-testid="compose-open"]').trigger('click')
    expect(env.ui.openCompose).toHaveBeenCalledWith('a')
    env.board.columns = []
    await flushPromises()
    env.ui.openCompose.mockClear()
    await w.find('[data-testid="compose-open"]').trigger('click')
    expect(env.ui.openCompose).not.toHaveBeenCalled()
  })

  it.each([
    ['presenting', () => (env.ui.presenter = true)],
    ['writing hidden', () => (env.layout.writingHidden = true)],
    ['composer open', () => (env.ui.composeColumn = 'a')],
    ['group open in the column', () => (env.ui.openGroupIds = { a: true })],
    [
      'estimation phase',
      () => {
        env.estimation.running = true
        env.estimation.tab = 'phase'
      },
    ],
  ])('hides the button while %s', async (_n, setup) => {
    setup()
    const w = await phoneBoard()
    expect(w.find('[data-testid="compose-open"]').exists()).toBe(false)
  })

  it('shows the board of a running estimation on its board tab, the estimation on its phase tab', async () => {
    env.estimation.running = true
    env.estimation.tab = 'phase'
    const w = await phoneBoard()
    expect(w.find('[data-testid="estimation"]').exists()).toBe(true)
    expect(w.find('[data-testid="board"]').exists()).toBe(false)
    env.estimation.tab = 'board'
    await flushPromises()
    expect(w.find('[data-testid="board"]').exists()).toBe(true)
  })

  it('gives the focus back to the button when the sheet closes', async () => {
    env.ui.composeColumn = 'a'
    const w = await phoneBoard()
    env.ui.composeColumn = null
    await flushPromises()
    expect(document.activeElement).toBe(w.find('[data-testid="compose-open"]').element)
  })

  it('tolerates a closed sheet with no button to focus', async () => {
    env.layout.cls = 'desktop'
    const w = await phoneBoard()
    env.layout.cls = 'desktop'
    env.ui.composeColumn = 'a'
    await flushPromises()
    env.ui.composeColumn = null
    await flushPromises()
    expect(w.find('[data-testid="compose-open"]').exists()).toBe(false)
  })

  it.each([
    ['the window widens', () => (env.layout.cls = 'desktop'), 1],
    ['the presenter starts', () => (env.ui.presenter = true), 1],
    ['its column is hidden', () => (env.board.columns[0].hidden = true), 1],
    ['another column is hidden', () => (env.board.columns[1].hidden = true), 0],
  ])('closes the sheet when %s', async (_n, change, closed) => {
    const w = await phoneBoard()
    env.ui.composeColumn = 'a'
    await flushPromises()
    change()
    await flushPromises()
    expect(env.ui.closeCompose).toHaveBeenCalledTimes(closed)
    w.unmount()
  })

  it('has nothing to close when no sheet is open', async () => {
    await phoneBoard()
    env.layout.cls = 'desktop'
    await flushPromises()
    expect(env.ui.closeCompose).not.toHaveBeenCalled()
  })
})
