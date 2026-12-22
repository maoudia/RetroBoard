// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INFO_CARD, presetCards, scaleOf, SPLIT_CARD } from '@retroboard/application'
import { nuxtEnv } from './nuxt-env'

const { fresh } = await nuxtEnv()
const useHead = vi.fn()
vi.stubGlobal('useHead', useHead)
const DeckMini = (await import('../app/components/poker/DeckMini.vue')).default
const DeckOptions = (await import('../app/components/poker/DeckOptions.vue')).default
const DeckSheet = (await import('../app/components/poker/DeckSheet.vue')).default
const PokerLanding = (await import('../app/components/poker/PokerLanding.vue')).default
const { FAQ, LANDING } = await import('../app/poker/landing')

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

enableAutoUnmount(afterEach)
beforeEach(() => {
  fresh()
  useHead.mockClear()
})

describe('DeckMini', () => {
  const props = {
    value: '5',
    look: 'spiral' as const,
    deck: presetCards('fibonacci'),
    label: 'Card 5',
    selected: false,
    invalid: false,
    index: 3,
  }
  const mountMini = (extra: Record<string, unknown> = {}) =>
    mount(DeckMini, { props: { ...props, ...extra }, global: { stubs: { Icon } } })

  it('is a listbox option that says whether it is selected or invalid', () => {
    const w = mountMini()
    expect(w.attributes('role')).toBe('option')
    expect(w.attributes('aria-selected')).toBe('false')
    expect(w.attributes('aria-invalid')).toBeUndefined()
    expect(w.attributes('tabindex')).toBe('-1')
    expect(w.attributes('data-index')).toBe('3')
    expect(w.find('.warn').exists()).toBe(false)
    const bad = mountMini({ selected: true, invalid: true, value: '' })
    expect(bad.attributes('aria-invalid')).toBe('true')
    expect(bad.attributes('tabindex')).toBe('0')
    expect(bad.find('.warn').exists()).toBe(true)
  })

  it('picks on click and drops on drop', async () => {
    const w = mountMini()
    await w.trigger('click')
    const over = new Event('dragover', { bubbles: true, cancelable: true })
    w.element.dispatchEvent(over)
    expect(over.defaultPrevented).toBe(true)
    await w.trigger('drop')
    expect(w.emitted('pick')).toHaveLength(1)
    expect(w.emitted('drop')).toHaveLength(1)
  })

  it('lifts a mouse drag, carrying its value, and ends it', async () => {
    const w = mountMini()
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' }
    const start = new Event('dragstart', { bubbles: true, cancelable: true }) as Event & { dataTransfer: unknown }
    start.dataTransfer = dataTransfer
    w.element.dispatchEvent(start)
    expect(w.emitted('lift')).toHaveLength(1)
    expect(dataTransfer.setData).toHaveBeenCalledWith('text/plain', '5')
    expect(dataTransfer.effectAllowed).toBe('move')
    await w.trigger('dragend')
    expect(w.emitted('end')).toHaveLength(1)
  })

  it('lifts a drag that has no data transfer', async () => {
    const w = mountMini()
    await w.trigger('dragstart')
    expect(w.emitted('lift')).toHaveLength(1)
  })

  it('leaves the native drag alone while a finger is down', async () => {
    const w = mountMini()
    await nextTick()
    // A finger down: the press is long enough once the timer ran, but before that `touching` is already true.
    const down = new Event('pointerdown', { bubbles: true }) as Event & Record<string, unknown>
    Object.assign(down, { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 1, clientY: 1 })
    vi.useFakeTimers()
    try {
      w.element.dispatchEvent(down)
      const start = new Event('dragstart', { bubbles: true, cancelable: true })
      w.element.dispatchEvent(start)
      expect(start.defaultPrevented).toBe(true)
      expect(w.emitted('lift')).toBeUndefined()
      vi.advanceTimersByTime(400)
      expect(w.emitted('lift')).toHaveLength(1)
      const up = new Event('pointerup') as Event & Record<string, unknown>
      Object.assign(up, { pointerId: 1, clientX: 1, clientY: 1 })
      window.dispatchEvent(up)
      expect(w.emitted('end')).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('DeckOptions', () => {
  const draft = { name: '', look: 'plain' as const, scale: ['1', '2', '3'], specials: [INFO_CARD] }

  it('toggles the four special cards and chooses a look', async () => {
    const onUpdate = vi.fn()
    const w = mount(DeckOptions, {
      props: { modelValue: draft, 'onUpdate:modelValue': onUpdate },
      global: { stubs: { Icon } },
    })
    expect(w.findAll('button[aria-pressed]')).toHaveLength(4)
    expect((w.get('[data-testid="poker-builder-look-plain"]').element as HTMLInputElement).checked).toBe(true)
    expect(w.get('[data-testid="poker-builder-special-info"]').attributes('aria-pressed')).toBe('true')
    expect(w.get('[data-testid="poker-builder-special-split"]').attributes('aria-pressed')).toBe('false')
    await w.get('[data-testid="poker-builder-special-split"]').trigger('click')
    expect(onUpdate.mock.calls[0]![0].specials).toContain(SPLIT_CARD)
    await w.get('[data-testid="poker-builder-look-spiral"]').setValue(true)
    expect(onUpdate.mock.calls.at(-1)![0].look).toBe('spiral')
  })

  it('samples the middle card of the scale, or 1 when the scale is empty or blank', () => {
    const empty = mount(DeckOptions, {
      props: { modelValue: { ...draft, scale: [], specials: [] } },
      global: { stubs: { Icon } },
    })
    expect(empty.find('.pcard .value').text()).toBe('1')
    const blank = mount(DeckOptions, {
      props: { modelValue: { ...draft, scale: ['  '], specials: [] } },
      global: { stubs: { Icon } },
    })
    expect(blank.find('.pcard .value').text()).toBe('1')
    const odd = mount(DeckOptions, { props: { modelValue: draft }, global: { stubs: { Icon } } })
    expect(odd.find('.pcard .value').text()).toBe('2')
  })
})

describe('DeckSheet', () => {
  const fib = presetCards('fibonacci')
  const choices = [
    { id: 'fibonacci', name: 'Fibonacci', purpose: 'Sizes', cards: fib, look: 'spiral' as const },
    { id: 'tshirt', name: 'T-shirt', purpose: 'Shirts', cards: ['S', 'M', 'L', INFO_CARD], look: 'plain' as const },
    { id: 'mine', name: 'Mine', purpose: 'Team', cards: ['1', '2', '3'], look: 'plain' as const, team: true },
  ]
  const mountSheet = (props: Record<string, unknown> = {}, open = true) =>
    mount(DeckSheet, {
      props: { choices, chosenId: 'fibonacci', canChoose: false, open, ...props },
      global: { stubs: { BaseDialog, Icon } },
    })

  it('shows the deck in view with its scale, and says it has no special card', () => {
    const w = mountSheet({ chosenId: 'mine' })
    expect(w.findAll('[data-testid="poker-sheet-cards"] li')).toHaveLength(3)
    expect(w.find('[data-testid="poker-sheet-specials"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-sheet-use"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-sheet-save"]').exists()).toBe(false)
    expect(mountSheet().findAll('[data-testid="poker-sheet-cards"] li')).toHaveLength(scaleOf(fib).length)
  })

  it('falls back on the first deck when the chosen one is unknown, and shows no team section without a team deck', () => {
    const w = mountSheet({ chosenId: 'gone', choices: choices.slice(0, 2) })
    expect(w.find('h3').text()).not.toBe('')
    expect(w.findAll('h3')).toHaveLength(2)
    expect(w.text()).toContain('Sizes')
  })

  it('switches the deck in view from a tile of the team or of a family, and lists its special cards', async () => {
    const w = mountSheet()
    await w.get('[data-testid="poker-deck-tshirt"]').setValue(true)
    expect(w.text()).toContain('Shirts')
    expect(w.find('[data-testid="poker-sheet-specials"]').exists()).toBe(true)
    await w.get('[data-testid="poker-deck-mine"]').setValue(true)
    expect(w.text()).toContain('Team')
  })

  it('resets the deck in view to the chosen one when it opens again', async () => {
    const w = mountSheet()
    await w.get('[data-testid="poker-deck-tshirt"]').setValue(true)
    expect(w.text()).toContain('Shirts')
    await w.setProps({ open: false })
    await w.setProps({ open: true })
    expect(w.text()).toContain('Sizes')
  })

  it('does not reset the deck in view when it closes', async () => {
    const w = mountSheet()
    await w.get('[data-testid="poker-deck-tshirt"]').setValue(true)
    await w.setProps({ open: false })
    expect(w.find('.dlg').exists()).toBe(false)
  })

  it('closes with the dialog', async () => {
    const w = mountSheet()
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')![0]).toEqual([false])
  })

  it('saves the deck in view to the team', async () => {
    const w = mountSheet({ saveable: true })
    await w.get('[data-testid="poker-sheet-save"]').trigger('click')
    expect(w.emitted('save')![0]).toEqual([choices[0]])
    expect(w.find('[data-testid="poker-sheet-use"]').exists()).toBe(false)
  })

  it('uses the deck in view and closes', async () => {
    const w = mountSheet({ canChoose: true })
    expect(w.find('[data-testid="poker-sheet-new"]').exists()).toBe(false)
    await w.get('[data-testid="poker-sheet-use"]').trigger('click')
    expect(w.emitted('use')![0]).toEqual([choices[0], false])
    expect(w.emitted('update:open')![0]).toEqual([false])
  })

  it('says the choice applies at the next round, and offers a new round for an empty one', async () => {
    const next = mountSheet({ canChoose: true, applies: 'next' })
    const useLabel = next.get('[data-testid="poker-sheet-use"]').text()
    const now = mountSheet({ canChoose: true, applies: 'now' })
    expect(now.get('[data-testid="poker-sheet-use"]').text()).not.toBe(useLabel)
    expect(now.find('[data-testid="poker-sheet-new"]').exists()).toBe(false)
    const empty = mountSheet({ canChoose: true, applies: 'empty' })
    await empty.get('[data-testid="poker-sheet-new"]').trigger('click')
    expect(empty.emitted('use')![0]).toEqual([choices[0], true])
  })
})

describe('PokerLanding', () => {
  const stubs = { NuxtLink, Icon }

  it.each(['fr', 'en'] as const)('shows the page in %s, with its questions and its head', (lang) => {
    const w = mount(PokerLanding, { props: { lang }, global: { stubs } })
    expect(w.get('h1').text()).toContain(LANDING[lang].h1)
    expect(w.findAll('[data-testid="poker-landing-faq"]')).toHaveLength(FAQ.length)
    const other = lang === 'fr' ? 'en' : 'fr'
    const link = w.get('[data-testid="poker-landing-lang"]')
    expect(link.attributes('hreflang')).toBe(other)
    expect(link.attributes('href')).toBe(lang === 'fr' ? '/en/scrum-poker' : '/scrum-poker')
    expect(w.get('[data-testid="poker-landing-start"]').attributes('href')).toBe('/poker')
    const head = useHead.mock.calls[0]![0]
    expect(head.htmlAttrs.lang).toBe(lang)
    expect(head.meta).toContainEqual({ property: 'og:locale', content: lang === 'en' ? 'en_US' : 'fr_FR' })
    const ld = JSON.parse(head.script[0].innerHTML)
    expect(ld['@graph'][1].mainEntity).toHaveLength(FAQ.length)
    expect(ld['@graph'][0].inLanguage).toBe(lang)
  })
})
