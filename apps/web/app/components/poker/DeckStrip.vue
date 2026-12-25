<script setup lang="ts">
// The strip of the deck builder (change poker-deck-studio, S7): the scale as mini cards in a listbox, one tab stop, then the plus tile that proposes the next card.
import DeckMini from '~/components/poker/DeckMini.vue'
import type { Draft } from '~/poker/deck-draft'
import { canAdd, draftCards } from '~/poker/deck-draft'
import { pt } from '~/poker/strings'

const props = defineProps<{ draft: Draft; at: number; flagged: ReadonlySet<number>; next: string | null }>()
const emit = defineEmits<{ select: [i: number]; move: [to: number]; remove: []; edit: []; add: [] }>()
const root = ref<HTMLElement | null>(null)
const drag = ref(-1)
const total = computed(() => props.draft.scale.length)
const cards = computed(() => draftCards(props.draft))
const cardLabel = (i: number) =>
  `${pt('poker.builder.label', { n: i + 1, total: total.value })}: ${props.draft.scale[i]?.trim() || '-'}`

/** Puts the focus on the mini card of a place, once the strip has been drawn again. */
async function focus(i: number) {
  await nextTick()
  root.value?.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus()
}
defineExpose({ focus })

/** Where a key sends the selected card: arrows one place, Home and End the ends. */
function targetOf(key: string): number | null {
  const step: Record<string, number> = {
    ArrowLeft: props.at - 1,
    ArrowRight: props.at + 1,
    Home: 0,
    End: total.value - 1,
  }
  return step[key] ?? null
}
function onKey(e: KeyboardEvent) {
  const to = targetOf(e.key)
  if (to !== null) {
    e.preventDefault()
    if (e.altKey) return emit('move', to)
    emit('select', to)
    return void focus(Math.max(0, Math.min(total.value - 1, to)))
  }
  if (e.key === 'Delete' || e.key === 'Backspace') emit('remove')
  else if (e.key === 'Enter') emit('edit')
  else return
  e.preventDefault()
}
const lift = (i: number) => {
  drag.value = i
  emit('select', i)
}
function dropOn(i: number) {
  if (drag.value >= 0) emit('move', i)
  drag.value = -1
}
</script>

<template>
  <div class="strip">
    <div
      ref="root"
      class="cards"
      role="listbox"
      aria-orientation="horizontal"
      :aria-label="pt('poker.builder.strip')"
      data-testid="poker-builder-strip"
      @keydown="onKey"
    >
      <DeckMini
        v-for="(c, i) in draft.scale"
        :key="i"
        :value="c.trim()"
        :look="draft.look"
        :deck="cards"
        :label="cardLabel(i)"
        :selected="i === at"
        :invalid="flagged.has(i)"
        :index="i"
        @pick="emit('select', i)"
        @lift="lift(i)"
        @drop="dropOn(i)"
        @end="drag = -1"
      />
    </div>
    <button
      type="button"
      class="plus"
      :disabled="!canAdd(draft)"
      :aria-label="next ? pt('poker.builder.add', { card: next }) : pt('poker.builder.addEmpty')"
      data-testid="poker-builder-add"
      @click="emit('add')"
    >
      <Icon name="lucide:plus" />{{ next ?? '' }}
    </button>
  </div>
</template>

<style scoped>
.strip,
.cards {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.plus {
  display: grid;
  place-items: center;
  align-content: center;
  inline-size: 52px;
  block-size: 70px;
  border: 2px dashed var(--border);
  border-radius: var(--r-card);
  background: none;
  color: var(--muted);
  font-weight: var(--fw-bold);
  cursor: pointer;
}
.plus:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}
</style>
