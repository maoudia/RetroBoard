// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INFO_CARD, SPLIT_CARD } from '@retroboard/application'
import type { Draft } from '../app/poker/deck-draft'
import BaseDialog from '../app/components/BaseDialog.vue'
import DeckBuilder from '../app/components/poker/DeckBuilder.vue'
import DeckHead from '../app/components/poker/DeckHead.vue'
import DeckImport from '../app/components/poker/DeckImport.vue'
import DeckOptions from '../app/components/poker/DeckOptions.vue'
import DeckStrip from '../app/components/poker/DeckStrip.vue'

enableAutoUnmount(afterEach)

const saveDeckToTeam = vi.hoisted(() => vi.fn())
const stripFocus = vi.hoisted(() => vi.fn())
vi.mock('../app/poker/save-deck', () => ({ saveDeckToTeam }))
vi.mock('../app/components/BaseDialog.vue', () => ({
  default: {
    props: ['open', 'title'],
    emits: ['update:open'],
    template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
  },
}))
vi.mock('../app/components/poker/PokerCard.vue', () => ({
  default: {
    props: ['variant', 'value', 'look', 'deck'],
    template: '<i class="card" :data-variant="variant" :data-value="value" />',
  },
}))
vi.mock('../app/components/poker/DeckHead.vue', () => ({
  default: { props: ['modelValue'], emits: ['update:modelValue', 'import'], template: '<i class="head" />' },
}))
vi.mock('../app/components/poker/DeckOptions.vue', () => ({
  default: { props: ['modelValue'], emits: ['update:modelValue'], template: '<i class="options" />' },
}))
vi.mock('../app/components/poker/DeckImport.vue', () => ({
  default: { props: ['open'], emits: ['update:open', 'replace', 'add'], template: '<i class="import" />' },
}))
vi.mock('../app/components/poker/DeckStrip.vue', () => ({
  default: {
    props: ['draft', 'at', 'flagged', 'next'],
    emits: ['select', 'move', 'remove', 'edit', 'add'],
    setup(_: unknown, { expose }: { expose: (e: object) => void }) {
      expose({ focus: stripFocus })
      return {}
    },
    template: '<i class="strip" />',
  },
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const ToggleSwitch = {
  props: ['modelValue', 'label'],
  emits: ['update:modelValue'],
  template:
    '<input class="team" type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />',
}
const components = { Icon, ToggleSwitch }

const draftOf = (scale: string[], specials: string[] = []): Draft => ({
  name: ' Mine ',
  look: 'spiral',
  scale,
  specials,
})

beforeEach(() => {
  for (const [k, v] of Object.entries({ ref, computed, watch, nextTick, onBeforeUnmount })) vi.stubGlobal(k, v)
  saveDeckToTeam.mockClear()
  stripFocus.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const mountBuilder = (initial: Draft = draftOf(['1', '2', '3'])) => {
  const w = mount(DeckBuilder, {
    props: { initial, open: true, 'onUpdate:open': (v: boolean) => void w.setProps({ open: v }) },
    global: { components },
    attachTo: document.body,
  })
  return w
}
type W = ReturnType<typeof mountBuilder>
const t = (w: W, id: string) => w.get(`[data-testid="${id}"]`)
const strip = (w: W) => w.findComponent(DeckStrip)
const options = (w: W) => w.findComponent(DeckOptions)
const draftIn = (w: W) => strip(w).props('draft') as Draft
const label = (w: W) => t(w, 'poker-builder-label').element as HTMLInputElement

describe('DeckBuilder editing', () => {
  it('shows the card of the selected place in its face or back', async () => {
    const w = mountBuilder()
    expect(w.get('.card').attributes('data-variant')).toBe('face')
    expect(w.get('.card').attributes('data-value')).toBe('1')
    const [face, back] = w.findAll('.face-back button')
    await back!.trigger('click')
    expect(w.get('.card').attributes('data-variant')).toBe('back')
    await face!.trigger('click')
    expect(w.get('.card').attributes('data-variant')).toBe('face')
  })
  it('uses a blank value for an empty scale', async () => {
    const w = mountBuilder(draftOf([], [INFO_CARD, SPLIT_CARD]))
    expect(w.get('.card').attributes('data-value')).toBe(' ')
  })
  it('names the deck and opens the import from its head', async () => {
    const w = mountBuilder()
    w.findComponent(DeckHead).vm.$emit('update:modelValue', 'Fresh')
    await nextTick()
    expect(draftIn(w).name).toBe('Fresh')
    w.findComponent(DeckHead).vm.$emit('import')
    await nextTick()
    expect(w.findComponent(DeckImport).props('open')).toBe(true)
    w.findComponent(DeckImport).vm.$emit('update:open', false)
    await nextTick()
    expect(w.findComponent(DeckImport).props('open')).toBe(false)
  })
  it('edits the options through the strip draft', async () => {
    const w = mountBuilder()
    options(w).vm.$emit('update:modelValue', { ...draftIn(w), look: 'cairn' })
    await nextTick()
    expect(draftIn(w).look).toBe('cairn')
  })
  it('edits the label of the card and selects with the strip', async () => {
    const w = mountBuilder()
    await t(w, 'poker-builder-label').setValue('9')
    expect(draftIn(w).scale).toEqual(['9', '2', '3'])
    strip(w).vm.$emit('select', 99)
    await nextTick()
    expect(strip(w).props('at')).toBe(2)
    strip(w).vm.$emit('select', -4)
    await nextTick()
    expect(strip(w).props('at')).toBe(0)
  })
  it('flags the card in error on the label', async () => {
    const w = mountBuilder(draftOf(['1', '1', '3']))
    expect(t(w, 'poker-builder-label').attributes('aria-invalid')).toBe('true')
    expect(w.findAll('.problem')).toHaveLength(1)
    strip(w).vm.$emit('select', 2)
    await nextTick()
    expect(t(w, 'poker-builder-label').attributes('aria-invalid')).toBeUndefined()
  })
  it('moves with Earlier and Later, and says where it went', async () => {
    const w = mountBuilder()
    expect(t(w, 'poker-builder-earlier').attributes('disabled')).toBeDefined()
    await t(w, 'poker-builder-later').trigger('click')
    await nextTick()
    expect(draftIn(w).scale).toEqual(['2', '1', '3'])
    expect(strip(w).props('at')).toBe(1)
    expect(t(w, 'poker-builder-live').text()).not.toBe('')
    expect(stripFocus).toHaveBeenCalledWith(1)
    await t(w, 'poker-builder-earlier').trigger('click')
    expect(draftIn(w).scale).toEqual(['1', '2', '3'])
    strip(w).vm.$emit('select', 2)
    await nextTick()
    expect(t(w, 'poker-builder-later').attributes('disabled')).toBeDefined()
  })
  it('ignores a move that changes nothing', async () => {
    const w = mountBuilder()
    strip(w).vm.$emit('move', 0)
    await nextTick()
    expect(t(w, 'poker-builder-live').text()).toBe('')
    expect(stripFocus).not.toHaveBeenCalled()
    strip(w).vm.$emit('move', 7)
    await nextTick()
    expect(draftIn(w).scale).toEqual(['2', '3', '1'])
    expect(strip(w).props('at')).toBe(2)
  })
  it('moves a card whose label is empty without breaking the words', async () => {
    const w = mountBuilder(draftOf(['', '2', '3']))
    strip(w).vm.$emit('move', 1)
    await nextTick()
    expect(draftIn(w).scale).toEqual(['2', '', '3'])
  })
})

describe('DeckBuilder keys of the label', () => {
  const press = async (w: W, key: string) => {
    const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    label(w).dispatchEvent(ev)
    await nextTick()
    return ev
  }
  it('Escape goes back to the strip without closing the dialog', async () => {
    const w = mountBuilder()
    const ev = await press(w, 'Escape')
    expect(ev.defaultPrevented).toBe(true)
    expect(stripFocus).toHaveBeenCalledWith(0)
  })
  it('Enter goes to the next card', async () => {
    const w = mountBuilder()
    const ev = await press(w, 'Enter')
    expect(ev.defaultPrevented).toBe(true)
    expect(strip(w).props('at')).toBe(1)
    expect(stripFocus).toHaveBeenCalledWith(1)
  })
  it('lets other keys through', async () => {
    const w = mountBuilder()
    const ev = await press(w, 'a')
    expect(ev.defaultPrevented).toBe(false)
    expect(stripFocus).not.toHaveBeenCalled()
  })
  it('the strip sends the focus to the label on Enter', async () => {
    const w = mountBuilder()
    const focus = vi.spyOn(label(w), 'focus')
    strip(w).vm.$emit('edit')
    expect(focus).toHaveBeenCalled()
  })
})

describe('DeckBuilder add and remove', () => {
  it('adds a card at the end and puts the focus on its label', async () => {
    const w = mountBuilder()
    const focus = vi.spyOn(label(w), 'focus')
    strip(w).vm.$emit('add')
    await nextTick()
    await nextTick()
    expect(draftIn(w).scale).toHaveLength(4)
    expect(strip(w).props('at')).toBe(3)
    expect(focus).toHaveBeenCalled()
  })
  it('does not add beyond the limit', async () => {
    const w = mountBuilder(draftOf(Array.from({ length: 24 }, (_, i) => String(i))))
    strip(w).vm.$emit('add')
    await nextTick()
    expect(draftIn(w).scale).toHaveLength(24)
  })
  it('removes the card, offers an undo for 8 seconds and restores it', async () => {
    vi.useFakeTimers()
    const w = mountBuilder()
    strip(w).vm.$emit('select', 2)
    await nextTick()
    await t(w, 'poker-builder-remove').trigger('click')
    expect(draftIn(w).scale).toEqual(['1', '2'])
    expect(strip(w).props('at')).toBe(1)
    expect(t(w, 'poker-builder-undo').exists()).toBe(true)
    expect(t(w, 'poker-builder-live').text()).not.toBe('')
    expect(w.get('.hint').exists()).toBe(true)
    await w.get('[data-testid="poker-builder-undo"] button').trigger('click')
    expect(draftIn(w).scale).toEqual(['1', '2', '3'])
    expect(w.find('[data-testid="poker-builder-undo"]').exists()).toBe(false)
    expect(t(w, 'poker-builder-live').text()).toBe('')
  })
  it('lets the undo run out, even after a second removal restarted the clock', async () => {
    vi.useFakeTimers()
    const w = mountBuilder(draftOf(['1', '2', '3', '4']))
    await t(w, 'poker-builder-remove').trigger('click')
    await vi.advanceTimersByTimeAsync(5000)
    await t(w, 'poker-builder-remove').trigger('click')
    await vi.advanceTimersByTimeAsync(5000)
    expect(w.find('[data-testid="poker-builder-undo"]').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(3001)
    expect(w.find('[data-testid="poker-builder-undo"]').exists()).toBe(false)
  })
  it('refuses to remove below the minimum and says so', async () => {
    const w = mountBuilder(draftOf(['1', '2']))
    expect(t(w, 'poker-builder-remove').attributes('aria-disabled')).toBe('true')
    expect(w.findAll('.hint').length).toBe(2)
    await t(w, 'poker-builder-remove').trigger('click')
    expect(draftIn(w).scale).toEqual(['1', '2'])
    expect(w.find('[data-testid="poker-builder-undo"]').exists()).toBe(false)
  })
  it('restores nothing when there is nothing to restore, and the strip can remove', async () => {
    const w = mountBuilder()
    ;(w.vm as unknown as { restore: () => void }).restore()
    expect(draftIn(w).scale).toEqual(['1', '2', '3'])
    strip(w).vm.$emit('remove')
    await nextTick()
    expect(draftIn(w).scale).toEqual(['2', '3'])
  })
})

describe('DeckBuilder use and import', () => {
  it('emits the deck with a trimmed name, saves it for the team when asked and closes', async () => {
    const w = mountBuilder()
    await w.get('.team').setValue(true)
    await t(w, 'poker-builder-use').trigger('click')
    await nextTick()
    const deck = { cards: ['1', '2', '3'], look: 'spiral', name: 'Mine' }
    expect(w.emitted('use')).toEqual([[deck]])
    expect(saveDeckToTeam).toHaveBeenCalledWith(deck)
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('does not save for the team unless asked', async () => {
    const w = mountBuilder()
    await t(w, 'poker-builder-use').trigger('click')
    expect(saveDeckToTeam).not.toHaveBeenCalled()
    expect(w.emitted('use')).toHaveLength(1)
  })
  it('goes to the first card in error instead of using the deck', async () => {
    const w = mountBuilder(draftOf(['1', '1', '3']))
    await t(w, 'poker-builder-use').trigger('click')
    await nextTick()
    await nextTick()
    expect(w.emitted('use')).toBeUndefined()
    expect(strip(w).props('at')).toBe(0)
    expect(stripFocus).toHaveBeenCalledWith(0)
  })
  it('puts the focus on the plus tile when the problem is on no card', async () => {
    const plus = document.createElement('button')
    plus.dataset.testid = 'poker-builder-add'
    document.body.append(plus)
    const w = mountBuilder(draftOf(['1']))
    await t(w, 'poker-builder-use').trigger('click')
    expect(document.activeElement).toBe(plus)
    expect(w.emitted('use')).toBeUndefined()
    plus.remove()
  })
  it('survives a missing plus tile', async () => {
    const w = mountBuilder(draftOf(['1']))
    await t(w, 'poker-builder-use').trigger('click')
    expect(w.emitted('use')).toBeUndefined()
  })
  const importer = (w: W) => w.findComponent(DeckImport)
  it('replaces the deck with an import, special cards switched on', async () => {
    const w = mountBuilder(draftOf(['1', '2', '3'], [SPLIT_CARD]))
    strip(w).vm.$emit('select', 2)
    importer(w).vm.$emit('replace', ['5', '8', INFO_CARD])
    await nextTick()
    expect(draftIn(w).scale).toEqual(['5', '8'])
    expect(draftIn(w).specials).toEqual([INFO_CARD])
    expect(strip(w).props('at')).toBe(0)
  })
  it('adds an import after the scale and keeps the special cards that were on', async () => {
    const w = mountBuilder(draftOf(['1', '2', '3'], [SPLIT_CARD]))
    importer(w).vm.$emit('add', ['5', INFO_CARD])
    await nextTick()
    expect(draftIn(w).scale).toEqual(['1', '2', '3', '5'])
    expect(draftIn(w).specials).toEqual([INFO_CARD, SPLIT_CARD])
  })
})

describe('DeckBuilder reopening', () => {
  it('starts again from the initial deck each time the dialog opens', async () => {
    const w = mountBuilder()
    strip(w).vm.$emit('select', 2)
    await t(w, 'poker-builder-remove').trigger('click')
    await w.get('.team').setValue(true)
    await w.setProps({ open: false })
    expect(w.find('.dlg').exists()).toBe(false)
    await w.setProps({ open: true })
    expect(draftIn(w).scale).toEqual(['1', '2', '3'])
    expect(strip(w).props('at')).toBe(0)
    expect(w.find('[data-testid="poker-builder-undo"]').exists()).toBe(false)
    expect((w.get('.team').element as HTMLInputElement).checked).toBe(false)
  })
  it('closes when the dialog asks to', async () => {
    const w = mountBuilder()
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('clears its undo timer when it goes away', async () => {
    vi.useFakeTimers()
    const w = mountBuilder()
    await t(w, 'poker-builder-remove').trigger('click')
    w.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
