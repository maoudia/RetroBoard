// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { computed, defineComponent, h, provide } from 'vue'
import { INFO_CARD, presetCards } from '@retroboard/application'
import { nuxtEnv } from './nuxt-env'

const { fresh } = await nuxtEnv()
const { CARD_STYLE } = await import('../app/poker/card-style')
const PokerCard = (await import('../app/components/poker/PokerCard.vue')).default
const DeckFan = (await import('../app/components/poker/DeckFan.vue')).default
const DeckHead = (await import('../app/components/poker/DeckHead.vue')).default
const PokerStep = (await import('../app/components/poker/PokerStep.vue')).default

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="toggle" :open="true" /><slot /></div>',
  setup: () => ({ toggle: () => document.body.setAttribute('data-toggled', '1') }),
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  fresh()
  document.body.removeAttribute('data-toggled')
})

describe('PokerCard', () => {
  const fib = presetCards('fibonacci')

  it('draws a face with its corners, value and picture', () => {
    const w = mount(PokerCard, {
      props: { variant: 'face', value: '5', look: 'spiral', deck: fib },
      global: { stubs: { Icon } },
    })
    expect(w.attributes('data-variant')).toBe('face')
    expect(w.find('.value').text()).toBe('5')
    expect(w.find('.corner.tl').text()).toBe('5')
    expect(w.classes()).toContain('t-xl')
  })

  it('shows the label alone when the look is plain', () => {
    const w = mount(PokerCard, { props: { variant: 'face', value: '5' }, global: { stubs: { Icon } } })
    expect(w.classes()).not.toContain('pictured')
    expect(w.find('.pic').exists()).toBe(false)
  })

  it('takes the look and the deck the page provides', () => {
    const Host = defineComponent({
      setup() {
        provide(
          CARD_STYLE,
          computed(() => ({ look: 'spiral' as const, deck: fib })),
        )
        return () => h(PokerCard, { variant: 'face', value: '5' })
      },
    })
    const w = mount(Host, { global: { stubs: { Icon } } })
    expect(w.find('.pcard').classes()).toContain('pictured')
  })

  it('draws a special card as its picture alone', () => {
    const w = mount(PokerCard, { props: { variant: 'face', value: INFO_CARD }, global: { stubs: { Icon } } })
    expect(w.find('.solo').exists()).toBe(true)
    expect(w.find('.value').exists()).toBe(false)
    expect(w.classes()).not.toContain('pictured')
  })

  it('draws a face without value as an empty shell', () => {
    const w = mount(PokerCard, { props: { variant: 'face' }, global: { stubs: { Icon } } })
    expect(w.find('.value').exists()).toBe(false)
    expect(w.find('.clock').exists()).toBe(false)
  })

  it('draws the back and the empty slot without text, and the check of a chosen card', () => {
    const back = mount(PokerCard, { props: { variant: 'back', value: '5' }, global: { stubs: { Icon } } })
    expect(back.text()).toBe('')
    expect(back.find('.clock').exists()).toBe(false)
    const slot = mount(PokerCard, { props: { variant: 'slot', chosen: true }, global: { stubs: { Icon } } })
    expect(slot.find('.clock').exists()).toBe(true)
    expect(slot.find('.check').exists()).toBe(true)
    expect(slot.classes()).toContain('chosen')
  })

  it('follows the skin of the theme: chamfered corners and square strokes, rounded otherwise', async () => {
    const themes = (await import('../app/stores/theme')).useThemeStore()
    await themes.use('cyber', false)
    const cut = mount(PokerCard, { props: { variant: 'face', value: '5' }, global: { stubs: { Icon } } })
    expect(cut.classes()).toContain('cut')
    expect(cut.attributes('style')).toContain('--card-corner: 0')
    expect(cut.attributes('style')).toContain('--card-join: miter')
    await themes.use('sakura', false)
    const round = mount(PokerCard, { props: { variant: 'face', value: '5' }, global: { stubs: { Icon } } })
    expect(round.classes()).not.toContain('cut')
    expect(round.attributes('style')).toContain('--card-join: round')
  })

  it('draws no picture when the person asked for plain cards', async () => {
    ;(await import('../app/stores/settings')).useSettingsStore().patch({ plainCards: true })
    const w = mount(PokerCard, {
      props: { variant: 'face', value: '5', look: 'spiral', deck: fib },
      global: { stubs: { Icon } },
    })
    expect(w.classes()).not.toContain('pictured')
  })
})

describe('DeckFan', () => {
  it('shows five cards in the hero and three in a tile', () => {
    const cards = presetCards('fibonacci')
    const hero = mount(DeckFan, { props: { cards, look: 'spiral', size: 'hero' }, global: { stubs: { Icon } } })
    expect(hero.classes()).toEqual(expect.arrayContaining(['is-hero', 'n5']))
    expect(hero.findAll('.pcard')).toHaveLength(5)
    const tile = mount(DeckFan, { props: { cards, look: 'spiral', size: 'tile' }, global: { stubs: { Icon } } })
    expect(tile.classes()).toEqual(expect.arrayContaining(['is-tile', 'n3']))
    expect(tile.findAll('.pcard')).toHaveLength(3)
  })
})

describe('DeckHead', () => {
  it('emits the name typed and the import request', async () => {
    const w = mount(DeckHead, { props: { modelValue: 'Mine' }, global: { stubs: { Icon, Dropdown } } })
    const input = w.get('[data-testid="poker-builder-name"]')
    expect((input.element as HTMLInputElement).value).toBe('Mine')
    await input.setValue('Other')
    expect(w.emitted('update:modelValue')).toEqual([['Other']])
    await w.get('[data-testid="poker-builder-menu"]').trigger('click')
    expect(document.body.getAttribute('data-toggled')).toBe('1')
    expect(w.get('[data-testid="poker-builder-menu"]').attributes('aria-expanded')).toBe('true')
    await w.get('[data-testid="poker-builder-import"]').trigger('click')
    expect(w.emitted('import')).toHaveLength(1)
  })
})

describe('PokerStep', () => {
  it('puts the slots in the page and emits submit with the form', async () => {
    const w = mount(PokerStep, {
      props: { wide: true },
      slots: { default: '<p class="in">body</p>', foot: '<button class="primary" type="submit">go</button>' },
      global: { stubs: { PokerBar: { template: '<header class="bar" />' } } },
    })
    expect(w.find('.body').classes()).toContain('wide')
    expect(w.find('.in').exists()).toBe(true)
    await w.get('form').trigger('submit')
    expect(w.emitted('submit')).toHaveLength(1)
    const plain = mount(PokerStep, { global: { stubs: { PokerBar: true } } })
    expect(plain.find('.body').classes()).not.toContain('wide')
  })
})
