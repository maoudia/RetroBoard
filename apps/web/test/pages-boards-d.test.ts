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
  delete document.documentElement.dataset.presenter
  delete document.documentElement.dataset.focus
})

const open = async () => {
  env.route.hash = hashOf(ring())
  const w = mount(Page, mountOptions(env))
  await flushPromises()
  return w
}
const cols = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, title: `C${i}`, icon: 'pen' }))
const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document) => {
  const e = new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...init })
  target.dispatchEvent(e)
  return e
}
const agenda = (over: Record<string, unknown> = {}) => ({
  chain: true,
  pausedAt: null,
  current: 0,
  startedAt: Date.now() - 5000,
  phases: [
    { kind: 'write', plannedMs: 1000, actualMs: null },
    { kind: 'talk', plannedMs: 1000, actualMs: null },
  ],
  ...over,
})

describe('boards page: presenter mode', () => {
  it('styles the page, tells the room and restores the menus', async () => {
    env.settings.s.presenterHideMenus = true
    await open()
    env.ui.chromeHidden = false
    env.ui.presenter = true
    await flushPromises()
    expect(document.documentElement.dataset.presenter).toBe('')
    expect(env.ui.chromeHidden).toBe(true)
    expect(env.board.commands.setPresenting).toHaveBeenCalledWith(true)
    env.ui.focusColumn = 1
    env.ui.presenter = false
    await flushPromises()
    expect(document.documentElement.dataset.presenter).toBeUndefined()
    expect(env.ui.focusColumn).toBeNull()
    expect(env.ui.chromeHidden).toBe(false)
    expect(env.board.commands.setPresenting).toHaveBeenLastCalledWith(false)
  })

  it('keeps the menus as they were unless asked to hide them, and stays silent before the board is ready', async () => {
    await open()
    env.ui.chromeHidden = true
    env.ui.presenter = true
    await flushPromises()
    expect(env.ui.chromeHidden).toBe(true)
    env.ui.presenter = false
    env.board.ready = false
    await flushPromises()
    expect(env.ui.chromeHidden).toBe(true)
    env.ui.presenter = true
    await flushPromises()
    expect(env.board.commands.setPresenting).toHaveBeenCalledTimes(1)
  })

  it('stops presenting when the page goes away', async () => {
    const w = await open()
    env.ui.presenter = true
    await flushPromises()
    w.unmount()
    expect(env.board.commands.setPresenting).toHaveBeenLastCalledWith(false)
    expect(env.ui.presenter).toBe(false)
    const w2 = await open()
    env.board.ready = false
    env.ui.presenter = true
    env.board.commands.setPresenting.mockClear()
    w2.unmount()
    expect(env.board.commands.setPresenting).not.toHaveBeenCalled()
  })

  it('announces who presents, once per presentation', async () => {
    env.board.snapshot = { presenting: { mine: false, at: 5, name: 'Al' } }
    await open()
    expect(env.push).toHaveBeenCalledWith('presenter.announce{"name":"Al"}', 'info', 9000)
    env.board.snapshot = { presenting: { mine: false, at: 5, name: 'Al' } }
    await flushPromises()
    env.board.snapshot = { presenting: { mine: false, at: 6, name: '' } }
    await flushPromises()
    expect(env.push).toHaveBeenLastCalledWith('presenter.announce.anon', 'info', 9000)
    env.board.snapshot = { presenting: { mine: true, at: 7, name: 'Me' } }
    await flushPromises()
    env.board.snapshot = { presenting: null }
    await flushPromises()
    expect(env.push).toHaveBeenCalledTimes(2)
  })

  it('brings the open column into view on a new turn', async () => {
    await open()
    const el = document.createElement('div')
    el.dataset.testid = 'column-2'
    el.scrollIntoView = vi.fn()
    document.body.append(el)
    env.board.snapshot = { turn: 2 }
    await flushPromises()
    expect(el.scrollIntoView).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(el.scrollIntoView).toHaveBeenCalledWith({ inline: 'center', block: 'nearest', behavior: 'smooth' })
    env.board.snapshot = { turn: 0 }
    await flushPromises()
    vi.advanceTimersByTime(300)
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('scrolls to the focused column: at once, or after the accordion settles', async () => {
    await open()
    const el = document.createElement('div')
    el.className = 'col'
    el.dataset.focused = ''
    el.scrollIntoView = vi.fn()
    document.body.append(el)
    env.ui.focusStyle = 'carousel'
    env.ui.focusColumn = 0
    await flushPromises()
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1)
    env.ui.focusStyle = 'accordion'
    env.ui.focusColumn = 1
    await flushPromises()
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(450)
    expect(el.scrollIntoView).toHaveBeenCalledTimes(2)
    env.ui.focusColumn = null
    await flushPromises()
    vi.advanceTimersByTime(500)
    expect(el.scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('marks the focus layout on the root while presenting a focused column', async () => {
    env.ui.presenter = true
    env.ui.focusColumn = 0
    env.ui.focusStyle = 'carousel'
    await open()
    expect(document.documentElement.dataset.focus).toBe('carousel')
    env.ui.focusColumn = null
    await flushPromises()
    expect(document.documentElement.dataset.focus).toBeUndefined()
  })

  it('shows the presenter tools only while presenting', async () => {
    const w = await open()
    expect(w.find('[data-stub="PresenterFocus"]').exists()).toBe(false)
    env.ui.presenter = true
    await flushPromises()
    for (const n of ['PresenterJoin', 'PresenterFocus', 'PresenterWalk'])
      expect(w.find(`[data-stub="${n}"]`).exists()).toBe(true)
    expect(w.findAllComponents({ name: 'NoteZoom' }).map((n) => n.props('mode'))).toEqual(['presenter', 'zoom'])
  })
})

describe('boards page: keyboard', () => {
  it('Escape leaves the column focus first, then the presenter mode', async () => {
    await open()
    env.ui.presenter = true
    env.ui.focusColumn = 1
    key('Escape')
    expect(env.ui.focusColumn).toBeNull()
    expect(env.ui.presenter).toBe(true)
    key('Escape')
    expect(env.ui.presenter).toBe(false)
  })

  it('leaves Escape alone with a dialog open or outside presenter mode', async () => {
    await open()
    key('Escape')
    env.ui.presenter = true
    env.ui.dialog = 'options'
    key('Escape')
    expect(env.ui.presenter).toBe(true)
  })

  it('arrows move the focus column, wrapping around', async () => {
    env.board.columns = cols(3)
    await open()
    env.ui.presenter = true
    expect(key('ArrowRight').defaultPrevented).toBe(true)
    expect(env.ui.focusColumn).toBe(0)
    key('ArrowLeft')
    expect(env.ui.focusColumn).toBe(2)
    key('ArrowRight')
    expect(env.ui.focusColumn).toBe(0)
    env.ui.focusColumn = null
    key('ArrowLeft')
    expect(env.ui.focusColumn).toBe(2)
  })

  it('arrows do nothing without columns, with a modifier, in a field, outside presenter mode or with a dialog', async () => {
    await open()
    env.ui.presenter = true
    key('ArrowRight')
    expect(env.ui.focusColumn).toBeNull()
    env.board.columns = cols(2)
    for (const mod of ['altKey', 'ctrlKey', 'metaKey']) key('ArrowRight', { [mod]: true })
    key('a')
    expect(env.ui.focusColumn).toBeNull()
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    expect(key('ArrowRight').defaultPrevented).toBe(false)
    expect(env.ui.focusColumn).toBeNull()
    input.blur()
    input.remove()
    env.ui.dialog = 'options'
    key('ArrowRight')
    env.ui.dialog = null
    env.ui.presenter = false
    key('ArrowRight')
    expect(env.ui.focusColumn).toBeNull()
  })

  it('swipes move the focus column', async () => {
    env.board.columns = cols(3)
    const w = await open()
    env.ui.presenter = true
    env.ui.focusColumn = 1
    const main = w.find('main.board').element
    const touch = (type: string, x: number, y = 0, empty = false) => {
      const e = new Event(type)
      const list = empty ? [] : [{ clientX: x, clientY: y }]
      Object.assign(e, { touches: list, changedTouches: list })
      main.dispatchEvent(e)
    }
    touch('touchstart', 200)
    touch('touchend', 100)
    expect(env.ui.focusColumn).toBe(2)
    touch('touchstart', 100)
    touch('touchend', 200)
    expect(env.ui.focusColumn).toBe(1)
    touch('touchstart', 100)
    touch('touchend', 130)
    touch('touchstart', 100)
    touch('touchend', 190, 100)
    expect(env.ui.focusColumn).toBe(1)
    touch('touchend', 300)
    touch('touchstart', 0, 0, true)
    touch('touchend', 300)
    touch('touchstart', 200)
    touch('touchend', 0, 0, true)
    expect(env.ui.focusColumn).toBe(1)
    touch('touchstart', 200)
    env.ui.focusColumn = null
    touch('touchend', 0)
    env.ui.presenter = false
    env.ui.focusColumn = 1
    touch('touchstart', 200)
    touch('touchend', 0)
    expect(env.ui.focusColumn).toBe(1)
  })

  it.each([
    ['z', { ctrlKey: true }, false],
    ['Z', { metaKey: true, shiftKey: true }, true],
    ['y', { ctrlKey: true }, true],
  ])('%s with %j runs undo (redo: %s)', async (k, init, redo) => {
    await open()
    expect(key(k, init).defaultPrevented).toBe(true)
    expect(env.runUndo).toHaveBeenCalledWith(redo)
  })

  it.each([
    ['plain z', 'z', {}],
    ['alt', 'z', { ctrlKey: true, altKey: true }],
    ['another key', 'a', { ctrlKey: true }],
    ['shift y', 'y', { ctrlKey: true, shiftKey: true }],
  ])('does not undo on %s', async (_n, k, init) => {
    await open()
    expect(key(k, init).defaultPrevented).toBe(false)
    expect(env.runUndo).not.toHaveBeenCalled()
  })

  it('leaves undo to a field being typed in', async () => {
    await open()
    const input = document.createElement('input')
    document.body.append(input)
    expect(key('z', { ctrlKey: true }, input).defaultPrevented).toBe(false)
    expect(env.runUndo).not.toHaveBeenCalled()
  })
})

describe('boards page: leaving', () => {
  it('asks the browser before leaving with unpublished drafts only', async () => {
    await open()
    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)
    env.drafts.count = 2
    const dirty = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirty)
    expect(dirty.defaultPrevented).toBe(true)
  })

  it('writes what is pending when the page is hidden, and stops listening after unmount', async () => {
    const w = await open()
    window.dispatchEvent(new Event('pagehide'))
    expect(env.board.flush).toHaveBeenCalledTimes(1)
    w.unmount()
    env.board.flush.mockClear()
    window.dispatchEvent(new Event('pagehide'))
    expect(env.board.flush).not.toHaveBeenCalled()
    key('z', { ctrlKey: true })
    expect(env.runUndo).not.toHaveBeenCalled()
  })
})

describe('boards page: agenda', () => {
  it('hands over to the next phase when the time is over', async () => {
    env.board.snapshot = { settings: {}, agenda: agenda() }
    await open()
    vi.advanceTimersByTime(1000)
    expect(env.board.commands.advanceAgenda).toHaveBeenCalledWith(0)
  })

  it.each([
    ['time remains', { startedAt: Date.now() + 60_000 }],
    ['it is not a chain', { chain: false }],
    ['it is paused', { pausedAt: 1 }],
    ['no phase runs', { current: -1 }],
    ['it is the last phase', { current: 1 }],
  ])('does not hand over when %s', async (_n, over) => {
    env.board.snapshot = { settings: {}, agenda: agenda(over) }
    await open()
    vi.advanceTimersByTime(2000)
    expect(env.board.commands.advanceAgenda).not.toHaveBeenCalled()
  })

  it('does not hand over without the right to steer, or at an open vote, or without agenda', async () => {
    env.board.snapshot = { settings: {}, agenda: agenda() }
    env.board.access.canSteer = false
    await open()
    vi.advanceTimersByTime(1000)
    env.board.access.canSteer = true
    env.estimation.roundOpen = true
    vi.advanceTimersByTime(1000)
    env.board.snapshot = null
    vi.advanceTimersByTime(1000)
    expect(env.board.commands.advanceAgenda).not.toHaveBeenCalled()
  })

  it('stops ticking after unmount', async () => {
    env.board.snapshot = { settings: {}, agenda: agenda() }
    const w = await open()
    w.unmount()
    vi.advanceTimersByTime(3000)
    expect(env.board.commands.advanceAgenda).not.toHaveBeenCalled()
  })

  const moveOn = async (over: Record<string, unknown>, count: number, from = 0, to = 1) => {
    env.drafts.count = count
    env.board.snapshot = { settings: {}, agenda: agenda({ autoPublish: true, ...over, current: from }) }
    await open()
    env.board.snapshot.agenda.current = to
    await flushPromises()
  }
  it('publishes the drafts when the Write phase ends on an auto-publish agenda', async () => {
    await moveOn({}, 2)
    expect(env.publish).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['auto-publish is off', { autoPublish: false }, 2, 0, 1],
    ['the phase was not Write', {}, 2, 1, 2],
    ['there are no drafts', {}, 0, 0, 1],
    ['the agenda goes back', {}, 2, 1, 0],
  ])('does not publish when %s', async (_n, over, count, from, to) => {
    const base = agenda()
    base.phases.push({ kind: 'talk', plannedMs: 1, actualMs: null })
    env.drafts.count = count
    env.board.snapshot = { settings: {}, agenda: { ...base, autoPublish: true, ...over, current: from } }
    await open()
    env.board.snapshot.agenda.current = to
    await flushPromises()
    expect(env.publish).not.toHaveBeenCalled()
  })

  it('ignores an agenda that appears or vanishes', async () => {
    await open()
    env.board.snapshot = { settings: {}, agenda: agenda() }
    await flushPromises()
    env.board.snapshot = { settings: {}, agenda: null }
    await flushPromises()
    expect(env.publish).not.toHaveBeenCalled()
  })

  it('unfolds the writing areas when the Write phase starts', async () => {
    await open()
    env.layout.writingHidden = true
    env.board.snapshot = { settings: {}, agenda: agenda() }
    await flushPromises()
    expect(env.layout.setWritingHidden).toHaveBeenCalledWith(false)
  })

  it('also unfolds areas folded one by one, and only in the Write phase', async () => {
    env.layout.current.writeOff = { a: true }
    env.board.snapshot = { settings: {}, agenda: agenda() }
    await open()
    expect(env.layout.setWritingHidden).toHaveBeenCalledTimes(1)
    env.board.snapshot = { settings: {}, agenda: agenda({ current: 1 }) }
    await flushPromises()
    env.board.snapshot = { settings: {}, agenda: agenda({ current: -1 }) }
    await flushPromises()
    env.layout.current.writeOff = undefined
    env.board.snapshot = { settings: {}, agenda: agenda() }
    await flushPromises()
    expect(env.layout.setWritingHidden).toHaveBeenCalledTimes(1)
  })

  it('keeps the groups and drafts in step with the board', async () => {
    env.board.columns = cols(2)
    await open()
    expect(env.drafts.prune).toHaveBeenCalledTimes(0)
    env.board.columns = cols(3)
    await flushPromises()
    expect(env.drafts.prune).toHaveBeenCalledWith(['c0', 'c1', 'c2'])
    env.board.columns = []
    await flushPromises()
    expect(env.drafts.prune).toHaveBeenCalledTimes(1)
    env.board.snapshot = { groups: [{ id: 'g' }] }
    await flushPromises()
    expect(env.ui.reconcileGroups).toHaveBeenCalledWith(env.board.snapshot.groups)
    env.board.snapshot = null
    await flushPromises()
    expect(env.ui.reconcileGroups).toHaveBeenLastCalledWith([])
  })
})
