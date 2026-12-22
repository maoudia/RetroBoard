// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { INFO_CARD, TYPED_RESET_MS } from '@retroboard/application'
import { nuxtEnv } from './nuxt-env'

await nuxtEnv()
const PokerHand = (await import('../app/components/poker/PokerHand.vue')).default

const PokerCard = { props: ['value', 'chosen'], template: '<i class="card" :data-chosen="chosen">{{ value }}</i>' }
const mountHand = (props: Record<string, unknown>) =>
  mount(PokerHand, { props, global: { stubs: { PokerCard } }, attachTo: document.body })

const deck = ['1', '2', '3', '13', 'XL']
const type = (key: string, init: KeyboardEventInit = {}, target: EventTarget = document.body) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(e)
  return e
}
const pointer = (el: Element, type: string, pointerType = 'mouse') => {
  const e = new Event(type) as Event & { pointerType: string }
  e.pointerType = pointerType
  el.dispatchEvent(e)
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('PokerHand radios and caption', () => {
  it('draws one radio per card, checks mine, and picks on change', async () => {
    const w = mountHand({ deck, mine: 2 })
    const radios = w.findAll('input[type="radio"]')
    expect(radios).toHaveLength(5)
    expect(radios.map((r) => (r.element as HTMLInputElement).checked)).toEqual([false, false, true, false, false])
    expect(w.findAll('.card').map((c) => c.attributes('data-chosen'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
    ])
    await radios[4]!.trigger('change')
    expect(w.emitted('pick')![0]).toEqual([4])
    expect(w.find('.hand').classes()).not.toContain('row')
    expect(w.classes()).not.toContain('rise')
    expect(w.find('[data-testid="poker-caption"]').exists()).toBe(false)
    expect(w.find('.hint.keys').exists()).toBe(true)
  })

  it('rises when the hand comes back after a reveal', () => {
    expect(mountHand({ deck, mine: null, rise: true }).classes()).toContain('rise')
  })

  it('sets the special cards apart, after the scale, with their name as a title', () => {
    const w = mountHand({ deck: ['1', '2', INFO_CARD], mine: null })
    const picks = w.findAll('label.pick')
    expect(picks.map((p) => p.classes().includes('apart'))).toEqual([false, false, true])
    expect(picks[2]!.attributes('title')).toBeTruthy()
    expect(picks[0]!.attributes('title')).toBeUndefined()
  })

  it('sets no card apart for a deck made of special cards only', () => {
    const w = mountHand({ deck: [INFO_CARD], mine: null })
    expect(w.find('.apart').exists()).toBe(false)
  })

  it('names the special card played, pointed at, or focused, and falls back on the keys', async () => {
    const w = mountHand({ deck: ['1', '2', INFO_CARD], mine: 2 })
    const caption = () => w.find('[data-testid="poker-caption"]')
    const played = caption().text()
    expect(played).not.toBe('')
    const picks = w.findAll('label.pick')
    pointer(picks[2]!.element, 'pointerenter', 'touch')
    pointer(picks[0]!.element, 'pointerenter')
    await nextTick()
    expect(caption().text()).toBe(played)
    pointer(picks[2]!.element, 'pointerenter')
    await nextTick()
    expect(caption().text()).not.toBe(played)
    pointer(picks[2]!.element, 'pointerleave')
    await nextTick()
    expect(caption().text()).toBe(played)
    await picks[0]!.trigger('focusin')
    expect(caption().text()).toBe(played)
    await picks[2]!.trigger('focusin')
    expect(caption().text()).not.toBe(played)
    await picks[2]!.trigger('focusout')
    expect(caption().text()).toBe(played)
    await w.setProps({ mine: 0 })
    expect(caption().exists()).toBe(false)
    await w.setProps({ mine: null })
    expect(caption().exists()).toBe(false)
    expect(w.find('.hint.keys').exists()).toBe(true)
  })
})

describe('PokerHand typing a card', () => {
  const picks = (w: ReturnType<typeof mountHand>) => w.emitted('pick')?.map((p) => p[0])

  it('picks a card at once when nothing longer starts with the keys', () => {
    const w = mountHand({ deck, mine: null })
    type('2')
    expect(picks(w)).toEqual([1])
  })

  it('waits for a longer card, then takes the one typed so far when time is up', () => {
    const w = mountHand({ deck, mine: null })
    type('1')
    expect(picks(w)).toBeUndefined()
    vi.advanceTimersByTime(TYPED_RESET_MS)
    expect(picks(w)).toEqual([0])
    vi.advanceTimersByTime(TYPED_RESET_MS * 2)
    expect(picks(w)).toEqual([0])
  })

  it('takes the longer card when its keys come in time', () => {
    const w = mountHand({ deck, mine: null })
    type('1')
    type('3')
    expect(picks(w)).toEqual([3])
  })

  it('starts again from the last key when what was typed matches nothing', () => {
    const w = mountHand({ deck, mine: null })
    type('1')
    type('2')
    expect(picks(w)).toEqual([1])
  })

  it('waits for a card started by the last key, and lets time forget it when no card is typed', () => {
    const w = mountHand({ deck, mine: null })
    type('1')
    type('x')
    expect(picks(w)).toBeUndefined()
    vi.advanceTimersByTime(TYPED_RESET_MS)
    expect(picks(w)).toBeUndefined()
    type('x')
    type('l')
    expect(picks(w)).toEqual([4])
  })

  it('forgets a key that starts no card', () => {
    const w = mountHand({ deck, mine: null })
    type('z')
    type('2')
    expect(picks(w)).toEqual([1])
  })

  it('ignores keys inside a field, a dialog or a menu, and keys already handled or with a modifier', () => {
    const w = mountHand({ deck, mine: null })
    const field = document.createElement('input')
    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    const inner = document.createElement('button')
    dialog.append(inner)
    document.body.append(field, dialog)
    type('2', {}, field)
    type('2', {}, inner)
    type('2', { ctrlKey: true })
    type('Enter')
    const handled = new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true })
    document.body.addEventListener('keydown', (e) => e.preventDefault(), { once: true })
    document.body.dispatchEvent(handled)
    expect(picks(w)).toBeUndefined()
  })

  it('still listens to a radio of the hand, and stops listening and forgets when it unmounts', () => {
    const onPick = vi.fn()
    const w = mountHand({ deck, mine: null, onPick })
    type('2', {}, w.find('input[type="radio"]').element)
    expect(onPick.mock.calls).toEqual([[1]])
    type('1')
    w.unmount()
    vi.advanceTimersByTime(TYPED_RESET_MS * 2)
    type('2')
    expect(onPick.mock.calls).toEqual([[1]])
  })
})

describe('PokerHand long decks', () => {
  const long = Array.from({ length: 15 }, (_, i) => String(i + 1))
  let scrollIntoView: ReturnType<typeof vi.fn>
  beforeEach(() => {
    scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView as unknown as typeof Element.prototype.scrollIntoView
  })

  it('is one row that brings the chosen card to the middle, now and when it changes', async () => {
    const w = mountHand({ deck: long, mine: 12 })
    expect(w.find('.hand').classes()).toContain('row')
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
    expect(scrollIntoView).toHaveBeenCalledWith({ inline: 'center', block: 'nearest' })
    await w.setProps({ mine: 3 })
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2))
  })

  it('has nothing to bring to the middle when no card is chosen any more', async () => {
    const w = mountHand({ deck: long, mine: 12 })
    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
    await w.setProps({ mine: null })
    await nextTick()
    await nextTick()
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('does not scroll a hand that wraps', async () => {
    const w = mountHand({ deck, mine: 1 })
    await w.setProps({ mine: 2 })
    await nextTick()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})
