// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INFO_CARD, presetCards, SPECIAL_CARDS } from '@retroboard/application'
import type { PokerView } from '../app/poker/client'
import type { Draft } from '../app/poker/deck-draft'
import type { DeckChoice } from '../app/poker/gallery'
import DeckGallery from '../app/components/poker/DeckGallery.vue'
import DeckMini from '../app/components/poker/DeckMini.vue'
import DeckImport from '../app/components/poker/DeckImport.vue'
import DeckStrip from '../app/components/poker/DeckStrip.vue'
import PokerDeckSwitch from '../app/components/poker/PokerDeckSwitch.vue'

enableAutoUnmount(afterEach)

const saveDeckToTeam = vi.hoisted(() => vi.fn())
vi.mock('../app/poker/save-deck', () => ({ saveDeckToTeam }))
vi.mock('../app/components/poker/DeckFan.vue', () => ({
  default: { props: ['cards', 'look', 'size'], template: '<i data-stub="fan" />' },
}))
vi.mock('../app/components/poker/DeckTile.vue', () => ({
  default: {
    props: ['choice', 'chosen', 'group'],
    emits: ['choose'],
    template: '<button class="tile" :data-chosen="chosen" @click="$emit(\'choose\')">{{ choice.id }}</button>',
  },
}))
vi.mock('../app/components/poker/DeckMini.vue', () => ({
  default: {
    props: ['value', 'look', 'deck', 'label', 'selected', 'invalid', 'index'],
    emits: ['pick', 'lift', 'drop', 'end'],
    template:
      '<button class="mini" :data-index="index" :data-invalid="invalid" :aria-label="label" @click="$emit(\'pick\')" />',
  },
}))
vi.mock('../app/components/poker/DeckSheet.vue', () => ({
  default: {
    props: ['open', 'choices', 'chosenId', 'canChoose', 'applies', 'saveable'],
    emits: ['update:open', 'use', 'save'],
    template: '<div data-stub="sheet" />',
  },
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
const components = { Icon, BaseDialog }

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('nextTick', nextTick)
  saveDeckToTeam.mockClear()
})

const choice = (id: string, over: Partial<DeckChoice> = {}): DeckChoice => ({
  id,
  name: `name-${id}`,
  purpose: `purpose-${id}`,
  cards: ['1', '2'],
  look: 'spiral',
  ...over,
})

describe('DeckGallery', () => {
  const choices = [choice('a'), choice('b')]
  const mountGallery = (chosenId: string, cards: string[] = ['1', '2']) =>
    mount(DeckGallery, { props: { choices, chosenId, cards }, global: { components } })

  it('shows the chosen deck and relays every action', async () => {
    const w = mountGallery('b', ['1', INFO_CARD])
    expect(w.get('[data-testid="poker-deck-name"]').text()).toBe('name-b')
    expect(w.findAll('.tile').map((t) => t.attributes('data-chosen'))).toEqual(['false', 'true'])
    expect(w.findAll('[data-testid="poker-deck-cards"] li')).toHaveLength(2)
    await w.get('[data-testid="poker-deck-all"]').trigger('click')
    await w.get('[data-testid="poker-deck-make"]').trigger('click')
    await w.findAll('.tile')[0]!.trigger('click')
    const token = SPECIAL_CARDS[0]!
    const toggle = w.get(`[data-testid="poker-gallery-special-${token.id}"]`)
    expect(toggle.attributes('aria-pressed')).toBe('true')
    await toggle.trigger('click')
    expect(w.emitted('all')).toHaveLength(1)
    expect(w.emitted('make')).toHaveLength(1)
    expect(w.emitted('choose')).toEqual([[choices[0]]])
    expect(w.emitted('toggle')).toEqual([[token.token]])
    expect(w.get(`[data-testid="poker-gallery-special-${SPECIAL_CARDS[1]!.id}"]`).attributes('aria-pressed')).toBe(
      'false',
    )
  })
  it('falls back to the first choice when the chosen id is unknown', () => {
    const w = mountGallery('zzz')
    expect(w.get('[data-testid="poker-deck-name"]').text()).toBe('name-a')
  })
})

describe('DeckImport', () => {
  const mountImport = () =>
    mount(DeckImport, {
      props: { open: true, 'onUpdate:open': (v: boolean) => void w.setProps({ open: v }) },
      global: { components },
    })
  let w: ReturnType<typeof mountImport>
  const type = (text: string) => w.get('textarea').setValue(text)
  const addBtn = () => w.get('[data-testid="poker-deck-import-add"]')
  const replaceBtn = () => w.get('[data-testid="poker-deck-import-replace"]')

  it('is empty and disabled before any text, and ignores a take', async () => {
    w = mountImport()
    expect(w.find('[data-testid="poker-deck-import-cards"]').exists()).toBe(false)
    expect(w.find('.muted').exists()).toBe(false)
    expect(addBtn().attributes('disabled')).toBeDefined()
    ;(w.vm as unknown as { take: (k: 'add') => void }).take('add')
    expect(w.emitted('add')).toBeUndefined()
    await type('   ')
    expect(w.find('.muted').exists()).toBe(false)
  })
  it('says when a text holds no card', async () => {
    w = mountImport()
    await type(';')
    expect(w.get('.muted').exists()).toBe(true)
  })
  it('adds the cards read, then clears and closes', async () => {
    w = mountImport()
    await type('1\n2\n3')
    expect(w.findAll('[data-testid="poker-deck-import-cards"] li')).toHaveLength(3)
    await addBtn().trigger('click')
    expect(w.emitted('add')).toEqual([[['1', '2', '3']]])
    expect(w.emitted('update:open')).toEqual([[false]])
    expect(w.find('.dlg').exists()).toBe(false)
  })
  it('replaces with the special card read after the scale', async () => {
    w = mountImport()
    await type(`${INFO_CARD}\n1\n2`)
    await replaceBtn().trigger('click')
    expect(w.emitted('replace')).toEqual([[['1', '2', INFO_CARD]]])
  })
  it('closes when the dialog asks to', async () => {
    w = mountImport()
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    await nextTick()
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('flags duplicates in words and on the chips, and takes nothing', async () => {
    w = mountImport()
    await type('1\n1\n2')
    expect(w.findAll('.chip-card.bad')).toHaveLength(2)
    expect(w.findAll('.chip-card')[2]!.classes()).not.toContain('bad')
    expect(w.findAll('li.problem')).toHaveLength(1)
    expect(replaceBtn().attributes('disabled')).toBeDefined()
    ;(w.vm as unknown as { take: (k: 'replace') => void }).take('replace')
    expect(w.emitted('replace')).toBeUndefined()
  })
  it('refuses a list longer than a deck with the count found', async () => {
    w = mountImport()
    await type(Array.from({ length: 30 }, (_, i) => String(i)).join('\n'))
    expect(w.get('[role="alert"][data-testid="poker-deck-import-problem"]').text()).toContain('30')
    expect(w.find('.muted').exists()).toBe(false)
    expect(w.find('[data-testid="poker-deck-import-cards"]').exists()).toBe(false)
  })
})

describe('DeckStrip', () => {
  const draft = (scale: string[], specials: string[] = []): Draft => ({ name: '', look: 'spiral', scale, specials })
  const mountStrip = (over: Record<string, unknown> = {}) =>
    mount(DeckStrip, {
      props: { draft: draft(['1', ' ', '3']), at: 1, flagged: new Set([2]), next: '5', ...over },
      global: { components },
      attachTo: document.body,
    })
  const key = (w: ReturnType<typeof mountStrip>, k: string, altKey = false) => {
    const ev = new KeyboardEvent('keydown', { key: k, altKey, bubbles: true, cancelable: true })
    w.get('[role="listbox"]').element.dispatchEvent(ev)
    return ev
  }

  it('labels the cards, flags the invalid one and offers the next card', async () => {
    const w = mountStrip()
    expect(w.findAll('.mini').map((m) => m.attributes('aria-label')?.split(': ')[1])).toEqual(['1', '-', '3'])
    expect(w.findAll('.mini').map((m) => m.attributes('data-invalid'))).toEqual(['false', 'false', 'true'])
    const plus = w.get('[data-testid="poker-builder-add"]')
    expect(plus.text()).toBe('5')
    await plus.trigger('click')
    expect(w.emitted('add')).toHaveLength(1)
    await w.findAll('.mini')[0]!.trigger('click')
    expect(w.emitted('select')).toEqual([[0]])
  })
  it('has a plain plus when nothing is proposed, disabled when the deck is full', () => {
    const w = mountStrip({ next: null, draft: draft(Array.from({ length: 24 }, (_, i) => String(i))) })
    expect(w.get('[data-testid="poker-builder-add"]').attributes('disabled')).toBeDefined()
    expect(w.get('[data-testid="poker-builder-add"]').text()).toBe('')
  })
  it('selects with the arrows and focuses the mini card', async () => {
    const w = mountStrip()
    key(w, 'ArrowRight')
    await nextTick()
    await nextTick()
    expect(w.emitted('select')).toEqual([[2]])
    expect(document.activeElement?.getAttribute('data-index')).toBe('2')
    key(w, 'End')
    expect(w.emitted('select')?.at(-1)).toEqual([2])
    key(w, 'Home')
    expect(w.emitted('select')?.at(-1)).toEqual([0])
    key(w, 'ArrowLeft')
    expect(w.emitted('select')?.at(-1)).toEqual([0])
  })
  it('keeps the focus inside the strip when the arrow goes past the ends', async () => {
    const w = mountStrip({ at: 0 })
    key(w, 'ArrowLeft')
    await nextTick()
    await nextTick()
    expect(w.emitted('select')).toEqual([[-1]])
    expect(document.activeElement?.getAttribute('data-index')).toBe('0')
    const last = mountStrip({ at: 2 })
    key(last, 'ArrowRight')
    await nextTick()
    await nextTick()
    expect(document.activeElement?.getAttribute('data-index')).toBe('2')
  })
  it('moves with Alt and arrows and does not select', () => {
    const w = mountStrip()
    const ev = key(w, 'ArrowLeft', true)
    expect(ev.defaultPrevented).toBe(true)
    expect(w.emitted('move')).toEqual([[0]])
    expect(w.emitted('select')).toBeUndefined()
  })
  it('removes with Delete and Backspace, edits with Enter, ignores other keys', () => {
    const w = mountStrip()
    expect(key(w, 'Delete').defaultPrevented).toBe(true)
    expect(key(w, 'Backspace').defaultPrevented).toBe(true)
    expect(key(w, 'Enter').defaultPrevented).toBe(true)
    expect(key(w, 'a').defaultPrevented).toBe(false)
    expect(w.emitted('remove')).toHaveLength(2)
    expect(w.emitted('edit')).toHaveLength(1)
  })
  it('drags a card onto another and forgets the drag at the end', async () => {
    const w = mountStrip()
    const emitFrom = async (i: number, ev: string) => {
      w.findAllComponents(DeckMini)[i]!.vm.$emit(ev)
      await nextTick()
    }
    await emitFrom(0, 'drop')
    expect(w.emitted('move')).toBeUndefined()
    await emitFrom(0, 'lift')
    expect(w.emitted('select')).toEqual([[0]])
    await emitFrom(2, 'drop')
    expect(w.emitted('move')).toEqual([[2]])
    await emitFrom(2, 'drop')
    expect(w.emitted('move')).toHaveLength(1)
    await emitFrom(1, 'lift')
    await emitFrom(1, 'end')
    await emitFrom(2, 'drop')
    expect(w.emitted('move')).toHaveLength(1)
  })
  it('does nothing when asked to focus after it is gone or for an unknown place', async () => {
    const w = mountStrip()
    const { focus } = w.vm as unknown as { focus: (i: number) => Promise<void> }
    await focus(99)
    const gone = mountStrip()
    const f = (gone.vm as unknown as { focus: (i: number) => Promise<void> }).focus
    gone.unmount()
    await f(0)
    expect(document.activeElement?.getAttribute('data-index')).not.toBe('99')
  })
})

describe('PokerDeckSwitch', () => {
  const viewOf = (over: Partial<PokerView> = {}): PokerView =>
    ({
      deck: presetCards('fibonacci'),
      look: 'spiral',
      deckName: null,
      steerer: true,
      round: null,
      ...over,
    }) as unknown as PokerView
  const teams = {
    current: null as null | { id: string },
    ws: { teams: [] as unknown[] },
  }
  beforeEach(() => {
    teams.current = null
    teams.ws = { teams: [] }
    vi.stubGlobal('useTeamStore', () => teams)
  })
  const mountSwitch = (view: PokerView) =>
    mount(PokerDeckSwitch, { props: { view, open: true }, global: { components } })
  const sheet = (w: ReturnType<typeof mountSwitch>) =>
    w.findComponent('[data-stub="sheet"]' as never) as unknown as ReturnType<typeof w.findComponent>

  it('marks a preset as chosen and adds no deck of the room', () => {
    const w = mountSwitch(viewOf())
    const props = sheet(w).props() as { choices: DeckChoice[]; chosenId: string; applies: string; canChoose: boolean }
    expect(props.choices.some((c) => c.id === 'room')).toBe(false)
    expect(props.chosenId).toBe('fibonacci')
    expect(props.applies).toBe('now')
    expect(props.canChoose).toBe(true)
  })
  it('adds the deck of the room as a tile, named or not', () => {
    const named = sheet(mountSwitch(viewOf({ deck: ['1', '2'], deckName: 'Mine' }))).props() as {
      choices: DeckChoice[]
      chosenId: string
    }
    expect(named.chosenId).toBe('room')
    expect(named.choices.at(-1)!.name).toBe('Mine')
    const unnamed = sheet(mountSwitch(viewOf({ deck: ['1', '2'] }))).props() as { choices: DeckChoice[] }
    expect(unnamed.choices.at(-1)!.name).not.toBe('Mine')
  })
  it('lists the decks of the current team', () => {
    teams.current = { id: 't1' }
    teams.ws = {
      teams: [{ id: 't1', decks: [{ id: 'd1', name: 'Ours', look: 'spiral', cards: ['3', '4'], at: 1 }] }],
    }
    const p = sheet(mountSwitch(viewOf({ deck: ['3', '4'] }))).props() as { choices: DeckChoice[]; chosenId: string }
    expect(p.choices.find((c) => c.id === 'd1')?.team).toBe(true)
    expect(p.chosenId).toBe('d1')
  })
  it('says when a new deck applies by the state of the round', () => {
    const round = (r: unknown) => viewOf({ round: r as PokerView['round'] })
    const applies = (v: PokerView) => (sheet(mountSwitch(v)).props() as { applies: string }).applies
    expect(applies(round({ revealed: true, voted: 3 }))).toBe('now')
    expect(applies(round({ revealed: false, voted: 2 }))).toBe('next')
    expect(applies(round({ revealed: false, voted: 0 }))).toBe('empty')
  })
  it('relays use and saves a deck to the team', () => {
    const w = mountSwitch(viewOf())
    sheet(w).vm.$emit('update:open', false)
    expect(w.emitted('update:open')).toEqual([[false]])
    const c = choice('x')
    sheet(w).vm.$emit('use', c, true)
    expect(w.emitted('use')).toEqual([[c, true]])
    sheet(w).vm.$emit('save', { cards: ['1', '2'], look: 'spiral', name: 'N' })
    expect(saveDeckToTeam).toHaveBeenCalledWith({ cards: ['1', '2'], look: 'spiral', name: 'N' })
  })
})
