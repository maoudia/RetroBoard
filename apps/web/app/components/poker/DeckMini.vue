<script setup lang="ts">
// One mini card of the builder's strip (change poker-deck-studio, S7): a listbox option that can be dragged (mouse) or lifted by a long press (touch).
// The order is always editable without a drag too (Alt+arrows, the Earlier and Later buttons), WCAG 2.5.7.
import type { DeckLook } from '@retroboard/application'
import PokerCard from '~/components/poker/PokerCard.vue'

const props = defineProps<{
  value: string
  look: DeckLook
  deck: readonly string[]
  label: string
  selected: boolean
  invalid: boolean
  index: number
}>()
const emit = defineEmits<{ pick: []; lift: []; drop: []; end: [] }>()
const el = ref<HTMLElement | null>(null)
const touch = useTouchDrag(el, { enabled: () => true, begin: () => emit('lift'), end: () => emit('end') })
function onDragStart(e: DragEvent) {
  if (touch.touching()) return e.preventDefault()
  emit('lift')
  e.dataTransfer?.setData('text/plain', props.value)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
</script>

<template>
  <button
    ref="el"
    type="button"
    role="option"
    class="mini"
    :class="{ selected, invalid }"
    :aria-selected="selected"
    :aria-invalid="invalid || undefined"
    :aria-label="label"
    :tabindex="selected ? 0 : -1"
    draggable="true"
    data-drop
    data-testid="poker-builder-card"
    :data-index="index"
    @click="emit('pick')"
    @dragstart="onDragStart"
    @dragend="emit('end')"
    @dragover.prevent
    @drop.prevent="emit('drop')"
  >
    <PokerCard variant="face" :value="value || ' '" :look="look" :deck="deck" />
    <Icon v-if="invalid" class="warn" name="lucide:circle-alert" />
  </button>
</template>

<style scoped>
.mini {
  --poker-card-w: 44px;
  position: relative;
  display: grid;
  padding: var(--sp-1);
  border: 2px solid transparent;
  border-radius: var(--r-card);
  background: none;
  color: inherit;
  cursor: grab;
}
.mini.selected {
  border-color: var(--accent);
}
.mini.invalid {
  border-color: var(--danger);
}
.mini:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}
.mini[data-lifted] {
  opacity: 0.4;
}
.warn {
  position: absolute;
  inset: -6px -6px auto auto;
  color: var(--danger);
  background: var(--surface);
  border-radius: 50%;
}
</style>
