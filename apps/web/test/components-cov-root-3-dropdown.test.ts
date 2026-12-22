// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Dropdown from '../app/components/Dropdown.vue'

type Popover = HTMLElement & { __open?: boolean }
const origMatches = Element.prototype.matches
const origQuery = Element.prototype.querySelector
const now = vi.spyOn(performance, 'now')

const setWin = (k: string, v: unknown) =>
  Object.defineProperty(window, k, { value: v, configurable: true, writable: true })

enableAutoUnmount(afterEach)
beforeEach(() => {
  now.mockReturnValue(1000)
  for (const [k, v] of Object.entries({ ref, watch, nextTick, onBeforeUnmount })) vi.stubGlobal(k, v)
  setWin('innerWidth', 1000)
  setWin('innerHeight', 800)
  setWin('visualViewport', undefined)
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => f())
  Object.assign(HTMLElement.prototype, {
    showPopover(this: Popover) {
      this.__open = true
    },
    hidePopover(this: Popover) {
      this.__open = false
    },
  })
  Element.prototype.matches = function (this: Popover, s: string) {
    return s === ':popover-open' ? !!this.__open : origMatches.call(this, s)
  }
  Element.prototype.querySelector = function (this: Element, s: string) {
    if (s !== ':popover-open') return origQuery.call(this, s)
    return ([...this.querySelectorAll('*')] as Popover[]).find((e) => e.__open) ?? null
  }
  delete document.documentElement.dataset.screen
})
afterEach(() => {
  Element.prototype.matches = origMatches
  Element.prototype.querySelector = origQuery
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const rect = (o: Partial<DOMRect>) => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, ...o }) as DOMRect
const trig =
  '<template #trigger="{ toggle, open }"><button class="tb" :data-open="open" @click="toggle">T</button></template>'

function make(props: Record<string, unknown> = {}, body = '<p class="in">body</p>') {
  const w = mount(Dropdown, {
    props,
    attachTo: document.body,
    slots: {
      trigger: trig,
      default: `<template #default="{ close }"><button class="cl" @click="close">x</button>${body}</template>`,
    },
  })
  const panel = w.find('.dd-panel').element as HTMLElement
  const trigger = w.find('.dd').element as HTMLElement
  return { w, panel, trigger }
}
function geom(
  panel: HTMLElement,
  trigger: HTMLElement,
  o: { sh?: number; ch?: number; st?: number; ow?: number; t?: Partial<DOMRect> },
) {
  const def = (k: string, v: number) => Object.defineProperty(panel, k, { value: v, configurable: true })
  def('scrollHeight', o.sh ?? 100)
  def('clientHeight', o.ch ?? 100)
  def('scrollTop', o.st ?? 0)
  def('offsetWidth', o.ow ?? 200)
  trigger.getBoundingClientRect = () => rect({ top: 100, bottom: 130, left: 300, right: 340, ...o.t })
}
const open = async (w: ReturnType<typeof make>['w']) => {
  await w.find('.tb').trigger('click')
  await flushPromises()
}
const bar = (name: string | null, r: Partial<DOMRect>) => {
  const el = document.createElement('div')
  el.setAttribute('data-reserve-bottom', name ?? '')
  el.getBoundingClientRect = () => rect(r)
  document.body.append(el)
}

it('opens below the trigger, aligned to the end, with the width variants and the scroll hints', async () => {
  const a = make({ width: '160px' })
  expect(a.panel.style.minWidth).toBe('160px')
  geom(a.panel, a.trigger, { sh: 300, ch: 100, st: 0 })
  bar('x', { height: 10, top: 790 })
  bar('x', { height: 0, top: 100 })
  bar('x', { height: 10, top: 900 })
  await open(a.w)
  expect(a.w.find('.tb').attributes('data-open')).toBe('true')
  expect(a.panel.style.top).toBe('138px')
  expect(a.panel.style.left).toBe('140px')
  expect(a.panel.hasAttribute('data-more')).toBe(true)
  expect(a.panel.tabIndex).toBe(0)
  expect(a.panel.style.getPropertyValue('--dd-max')).toBe('644px')
  const b = make({ width: '160px', fixed: true, align: 'start', menu: true, tall: true })
  expect(b.panel.style.width).toBe('160px')
  expect(b.panel.getAttribute('role')).toBe('menu')
  geom(b.panel, b.trigger, {})
  await open(b.w)
  expect(b.panel.style.left).toBe('300px')
  expect(b.panel.hasAttribute('data-more')).toBe(false)
  expect(b.panel.tabIndex).toBe(-1)
  expect(make().panel.getAttribute('style')).toBeNull()
})

it('goes above, or fills the height, when below is too short; clamps to the viewport', async () => {
  const a = make()
  geom(a.panel, a.trigger, { sh: 300, t: { top: 700, bottom: 730, left: 0, right: 30 } })
  await open(a.w)
  expect(a.panel.style.top).toBe('392px')
  expect(a.panel.style.left).toBe('8px')
  const b = make()
  geom(b.panel, b.trigger, { sh: 2000, ow: 400, t: { top: 300, bottom: 330, left: 900, right: 1100 } })
  await open(b.w)
  expect(b.panel.style.top).toBe('8px')
  expect(b.panel.style.left).toBe('592px')
  expect(b.panel.style.getPropertyValue('--dd-max')).toBe('784px')
})

it('is a bottom sheet on a phone, above the reserved bars but covering the tab bar', async () => {
  document.documentElement.dataset.screen = 'phone'
  bar('tabs', { height: 50, top: 750 })
  bar('x', { height: 40, top: 700 })
  const a = make()
  geom(a.panel, a.trigger, {})
  a.panel.style.left = '5px'
  a.panel.style.top = '5px'
  setWin('visualViewport', { height: 600, width: 400, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  await open(a.w)
  expect(a.panel.dataset.sheet).toBe('')
  expect(a.panel.style.getPropertyValue('--dd-bottom')).toBe('0px')
  expect(a.panel.style.getPropertyValue('--dd-max')).toBe('450px')
  expect(a.panel.style.left).toBe('')
  setWin('visualViewport', undefined)
  const b = make()
  geom(b.panel, b.trigger, {})
  await open(b.w)
  expect(b.panel.style.getPropertyValue('--dd-bottom')).toBe('100px')
  delete document.documentElement.dataset.screen
  await b.w.find('.cl').trigger('click')
  await flushPromises()
  await open(b.w)
  expect(b.panel.dataset.sheet).toBeUndefined()
})

it('closes on an outside press, keeps a press inside, and reads sheet backdrop presses by position', async () => {
  const a = make()
  geom(a.panel, a.trigger, {})
  await open(a.w)
  a.w.find('.in').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  a.w.find('.tb').element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  a.panel.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)

  document.documentElement.dataset.screen = 'phone'
  const b = make()
  geom(b.panel, b.trigger, {})
  b.panel.getBoundingClientRect = () => rect({ top: 100, bottom: 200, left: 100, right: 300 })
  await open(b.w)
  const press = (x: number, y: number) =>
    b.panel.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }))
  for (const [x, y] of [[150, 150]] as const) press(x, y)
  b.panel.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await flushPromises()
  expect(b.w.find('.in').exists()).toBe(true)
  for (const [x, y] of [
    [150, 50],
    [150, 250],
    [50, 150],
    [350, 150],
  ] as const) {
    press(x, y)
    await flushPromises()
    expect(b.w.find('.in').exists()).toBe(false)
    await open(b.w)
  }
})

it('closes on Escape and gives the focus back, unless a dialog or a sub-popover is open', async () => {
  const a = make({}, '<p class="in"></p><dialog class="dlg"></dialog><div class="sub"></div>')
  geom(a.panel, a.trigger, {})
  await open(a.w)
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
  const dlg = a.w.find('.dlg').element
  dlg.setAttribute('open', '')
  esc()
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  dlg.removeAttribute('open')
  ;(a.w.find('.sub').element as Popover).__open = true
  esc()
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  ;(a.w.find('.sub').element as Popover).__open = false
  esc()
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)
  expect(document.activeElement).toBe(a.w.find('.tb').element)
})

it('closes on a width resize, re-places on a height one, with and without a visual viewport', async () => {
  const vv = { width: 500, height: 600, addEventListener: vi.fn(), removeEventListener: vi.fn() }
  setWin('visualViewport', vv)
  const a = make()
  geom(a.panel, a.trigger, {})
  await open(a.w)
  vv.height = 300
  window.dispatchEvent(new Event('resize'))
  expect(a.panel.style.getPropertyValue('--dd-max')).toBe('154px')
  vv.width = 700
  window.dispatchEvent(new Event('resize'))
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)
  expect(vv.removeEventListener).toHaveBeenCalled()
  setWin('visualViewport', undefined)
  const b = make()
  geom(b.panel, b.trigger, {})
  await open(b.w)
  window.dispatchEvent(new Event('resize'))
  expect(b.w.find('.in').exists()).toBe(true)
  setWin('innerWidth', 1200)
  window.dispatchEvent(new Event('resize'))
  await flushPromises()
  expect(b.w.find('.in').exists()).toBe(false)
})

it('closes on a scroll that moves the trigger, not on the first moments, inside, in a sheet or without a move', async () => {
  const a = make({}, '<p class="in"></p><div class="scr"></div>')
  geom(a.panel, a.trigger, {})
  await open(a.w)
  const scroll = (el: EventTarget) => el.dispatchEvent(new Event('scroll'))
  now.mockReturnValue(1100)
  scroll(document.body)
  expect(a.w.find('.in').exists()).toBe(true)
  now.mockReturnValue(2000)
  scroll(a.w.find('.scr').element)
  expect(a.w.find('.in').exists()).toBe(true)
  scroll(document.body)
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  a.panel.dataset.sheet = ''
  a.trigger.getBoundingClientRect = () => rect({ top: 150, bottom: 180, left: 300, right: 340 })
  scroll(document.body)
  expect(a.w.find('.in').exists()).toBe(true)
  delete a.panel.dataset.sheet
  scroll(document.body)
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)
  await open(a.w)
  a.trigger.getBoundingClientRect = () => rect({ top: 150, bottom: 180, left: 400, right: 440 })
  now.mockReturnValue(5000)
  scroll(document.body)
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)
})

it('stays open behind a dialog, re-places when it grows, and cleans up on unmount and on a quick unmount', async () => {
  const a = make({}, '<p class="in"></p><dialog class="dlg"></dialog>')
  geom(a.panel, a.trigger, {})
  await open(a.w)
  a.w.find('.dlg').element.setAttribute('open', '')
  now.mockReturnValue(9000)
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  a.trigger.getBoundingClientRect = () => rect({ top: 400, bottom: 430, left: 300, right: 340 })
  a.panel.append(document.createElement('i'))
  await flushPromises()
  expect(a.panel.style.top).toBe('438px')
  a.w.unmount()
  const q = make()
  geom(q.panel, q.trigger, {})
  q.w.find('.tb').trigger('click')
  await nextTick()
  q.w.unmount()
  await flushPromises()
})

it('exposes show and close', async () => {
  const a = make()
  geom(a.panel, a.trigger, {})
  ;(a.w.vm as unknown as { show: () => void }).show()
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(true)
  ;(a.w.vm as unknown as { close: () => void }).close()
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)
})

it('copes with a popover the browser already showed or already hid', async () => {
  const a = make()
  geom(a.panel, a.trigger, {})
  ;(a.panel as Popover).__open = true
  await open(a.w)
  expect(a.w.find('.in').exists()).toBe(true)
  ;(a.panel as Popover).__open = false
  await a.w.find('.cl').trigger('click')
  await flushPromises()
  expect(a.w.find('.in').exists()).toBe(false)
  expect((a.panel as Popover).__open).toBe(false)
})
