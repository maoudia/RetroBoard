// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { THROW_EMOJI } from '@retroboard/protocol'
import type { SeatView } from '../app/poker/client'
import type { DeckChoice } from '../app/poker/gallery'
import DeckTile from '../app/components/poker/DeckTile.vue'
import ExplainAsk from '../app/components/poker/ExplainAsk.vue'
import PokerGlyph from '../app/components/poker/PokerGlyph.vue'
import PokerMore from '../app/components/poker/PokerMore.vue'
import PokerSeat from '../app/components/poker/PokerSeat.vue'
import PokerTable from '../app/components/poker/PokerTable.vue'
import PokerThrows from '../app/components/poker/PokerThrows.vue'

enableAutoUnmount(afterEach)

const layoutClass = ref('desktop')

vi.mock('../app/components/poker/DeckFan.vue', () => ({
  default: { props: ['cards', 'look', 'size'], template: '<i data-stub="fan" />' },
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const stub = (name: string) => ({
  props: ['variant', 'value', 'state', 'cards'],
  template: `<i data-stub="${name}" />`,
})
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot :close="() => {}" /></div>',
}
const components = {
  Icon,
  Dropdown,
  ConnDot: stub('conn'),
  PokerCard: stub('card'),
  DeckFan: stub('fan'),
}

beforeEach(() => {
  vi.stubGlobal('useT', () => ({ t: (k: string, p?: { n?: number }) => (p?.n ? `${k}:${p.n}` : k) }))
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('useLayoutStore', () => ({ cls: layoutClass.value }))
  vi.stubGlobal('computed', computed)
})

const seat = (over: Partial<SeatView> = {}): SeatView => ({
  key: 'k',
  name: 'Ann',
  me: false,
  moderator: false,
  voter: true,
  voted: false,
  hue: 10,
  presence: 'connected',
  card: null,
  outlier: null,
  ...over,
})
const choice = (over: Partial<DeckChoice> = {}): DeckChoice => ({
  id: 'fibonacci',
  name: 'Fib',
  purpose: 'p',
  cards: ['1', '2'],
  look: 'classic',
  ...over,
})

describe('PokerGlyph', () => {
  it('draws one path per part', () => {
    const w = mount(PokerGlyph, {
      props: {
        parts: [
          { cls: 'line', d: 'M0 0' },
          { cls: 'fill', d: 'M1 1' },
        ],
      },
    })
    expect(w.findAll('path').map((p) => p.attributes('d'))).toEqual(['M0 0', 'M1 1'])
  })
})

describe('ExplainAsk', () => {
  it('asks for its kind', async () => {
    const w = mount(ExplainAsk, { props: { kind: 'lowest' }, global: { components } })
    await w.get('[data-testid="poker-explain-lowest"]').trigger('click')
    expect(w.emitted('ask')).toEqual([['lowest']])
  })
})

describe('DeckTile', () => {
  it('shows a chosen team deck and emits choose on change', async () => {
    const w = mount(DeckTile, {
      props: { choice: choice({ team: true }), chosen: true, group: 'g' },
      global: { components },
    })
    expect(w.find('.check').exists()).toBe(true)
    expect(w.find('.team').exists()).toBe(true)
    await w.get('input').trigger('change')
    expect(w.emitted('choose')).toHaveLength(1)
  })
  it('shows neither badge for a plain unchosen deck', () => {
    const w = mount(DeckTile, { props: { choice: choice(), chosen: false, group: 'g' }, global: { components } })
    expect(w.find('.check').exists()).toBe(false)
    expect(w.find('.team').exists()).toBe(false)
  })
})

describe('PokerMore', () => {
  it('labels the button by the unread count and shows the slot', () => {
    const w = mount(PokerMore, { props: { unread: 3 }, slots: { default: '<b class="in" />' }, global: { components } })
    expect(w.get('[data-testid="poker-more"]').attributes('aria-label')).toBe('toolbar.more.unread:3')
    expect(w.get('.ui-badge').attributes('data-n')).toBe('3')
    expect(w.find('.in').exists()).toBe(true)
  })
  it('has the plain label and no badge without unread', () => {
    const w = mount(PokerMore, { props: { unread: 0 }, global: { components } })
    expect(w.get('[data-testid="poker-more"]').attributes('aria-label')).toBe('toolbar.more')
    expect(w.find('.ui-badge').exists()).toBe(false)
  })
})

describe('PokerThrows', () => {
  it('emits the emoji and says the last thrower', async () => {
    const w = mount(PokerThrows, {
      props: {
        flying: [
          { id: 1, name: 'Ann', emoji: '\u{1F44F}' },
          { id: 2, name: 'Bob', emoji: '\u{1F389}' },
        ],
      },
    })
    await w.get('[data-testid="poker-throw-party"]').trigger('click')
    expect(w.emitted('throw')).toEqual([[THROW_EMOJI[1]]])
    expect(w.findAll('[data-testid="poker-thrown"]')).toHaveLength(2)
    expect(w.get('[role="status"]').text()).toContain('Bob')
  })
  it('says nothing when nothing flies', () => {
    const w = mount(PokerThrows, { props: { flying: [] } })
    expect(w.get('[role="status"]').text()).toBe('')
  })
})

describe('PokerSeat', () => {
  const mountSeat = (s: SeatView, revealed = false, index?: number) =>
    mount(PokerSeat, { props: { seat: s, revealed, index }, global: { components } })
  const state = (w: ReturnType<typeof mountSeat>) => w.get('[data-testid="poker-seat-state"]').text()

  it('watches with an eye and no card', () => {
    const w = mountSeat(seat({ voter: false }))
    expect(w.find('.eye').exists()).toBe(true)
    expect(w.find('.face').exists()).toBe(false)
    expect(w.attributes('data-watching')).toBe('true')
  })
  it('waits, then has voted with a tick and a back', () => {
    const waiting = mountSeat(seat(), false, 2)
    expect(waiting.attributes('style')).toContain('--i: 2')
    expect(waiting.find('.tick').exists()).toBe(false)
    const voted = mountSeat(seat({ voted: true }))
    expect(voted.find('.tick').exists()).toBe(true)
    expect(state(voted)).not.toBe(state(waiting))
  })
  it('says nothing played in a revealed round', () => {
    const none = mountSeat(seat(), true)
    expect(none.find('.tick').exists()).toBe(false)
    expect(state(none)).not.toBe(state(mountSeat(seat(), false)))
  })
  it('shows the card face, the crown, the outlier and the you mark', () => {
    const w = mountSeat(seat({ card: '5', me: true, moderator: true, outlier: 'highest', name: '  ' }), true)
    expect(w.findAll('[data-stub="card"]')).toHaveLength(2)
    expect(w.find('.crown').exists()).toBe(true)
    expect(w.find('[data-testid="poker-outlier"]').attributes('data-icon')).toBe('lucide:arrow-up-to-line')
    expect(w.find('[data-stub="conn"]').exists()).toBe(false)
    expect(w.find('.av').text()).toBe('?')
  })
  it('draws the lowest outlier with the other arrow and a presence dot', () => {
    const w = mountSeat(seat({ card: '1', outlier: 'lowest' }), true)
    expect(w.find('[data-testid="poker-outlier"]').attributes('data-icon')).toBe('lucide:arrow-down-to-line')
    expect(w.find('[data-stub="conn"]').exists()).toBe(true)
    expect(w.find('.av').text()).toBe('A')
  })
})

describe('PokerTable', () => {
  const mountTable = (seats: SeatView[]) =>
    mount(PokerTable, {
      props: { seats, revealed: false },
      slots: { center: '<b class="mid" />' },
      global: { components: { ...components, PokerSeat: stub('seat') } },
    })
  const many = (n: number, meAt = 0) =>
    Array.from({ length: n }, (_, i) => seat({ key: `k${i}`, name: `n${i}`, me: i === meAt }))

  it('invites alone with a ghost seat', async () => {
    const w = mountTable(many(1))
    expect(w.get('[data-testid="poker-stage"]').attributes('data-size')).toBe('l')
    await w.get('[data-testid="poker-ghost"]').trigger('click')
    expect(w.emitted('invite')).toHaveLength(1)
    expect(w.find('.mid').exists()).toBe(true)
  })
  it('sizes the seats by the count and places them from my own', () => {
    const w = mountTable(many(10, 3))
    expect(w.get('[data-testid="poker-stage"]').attributes('data-size')).toBe('m')
    expect(w.find('[data-testid="poker-ghost"]').exists()).toBe(false)
    // The person (seat 3) is at the bottom centre: the last row of the grid.
    const rows = w.findAll('[data-stub="seat"]').map((s) => Number(/grid-row: (\d+)/.exec(s.attributes('style')!)![1]))
    expect(rows[3]).toBe(Math.max(...rows))
    expect(w.get('[data-testid="poker-stage"]').attributes('data-phone')).toBe('false')
  })
  it('uses the smallest size beyond 14 and copes with nobody being me', () => {
    const w = mountTable(many(15, -1))
    expect(w.get('[data-testid="poker-stage"]').attributes('data-size')).toBe('s')
    expect(w.findAll('[data-stub="seat"]')[1]!.attributes('style')).toContain('grid-column')
  })
  it('keeps the large size at up to 8 seats', () => {
    const w = mountTable(many(8))
    expect(w.get('[data-testid="poker-stage"]').attributes('data-size')).toBe('l')
  })
  it('seats a phone on a portrait table of four columns', () => {
    layoutClass.value = 'phone'
    const w = mountTable(many(6))
    expect(w.get('[data-testid="poker-stage"]').attributes('data-phone')).toBe('true')
    expect(w.get('[data-testid="poker-seats"]').attributes('style')).toContain('--cols: 4')
    layoutClass.value = 'desktop'
  })
})
