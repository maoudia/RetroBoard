<script setup lang="ts">
// The tile that chooses a deck (change poker-deck-studio, S6): a small fan, the name and the count; a native radio (screen-reader only) keeps the
// arrow keys of a radio group. Chosen is a 3 px ring, a check badge and a lifted fan, never colour alone.
import DeckFan from '~/components/poker/DeckFan.vue'
import { type DeckChoice, tileLabel } from '~/poker/gallery'
import { pt } from '~/poker/strings'

defineProps<{ choice: DeckChoice; chosen: boolean; group: string }>()
const emit = defineEmits<{ choose: [] }>()
</script>

<template>
  <label class="tile" :class="{ chosen }">
    <input
      type="radio"
      class="sr-only"
      :name="group"
      :checked="chosen"
      :aria-label="tileLabel(choice)"
      :data-testid="`poker-deck-${choice.id}`"
      @change="emit('choose')"
    />
    <DeckFan :cards="choice.cards" :look="choice.look" size="tile" />
    <span class="name">{{ choice.name }}</span>
    <span class="count">{{ pt('poker.gallery.cards', { n: choice.cards.length }) }}</span>
    <Icon v-if="chosen" class="check" name="lucide:check" />
    <Icon v-if="choice.team" class="team" name="lucide:users" />
  </label>
</template>

<style scoped>
.tile {
  position: relative;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: var(--sp-1);
  min-inline-size: 96px;
  min-block-size: 104px;
  padding: var(--sp-2);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
  cursor: pointer;
  scroll-snap-align: start;
}
.tile.chosen {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
  box-shadow: var(--shadow-1);
}
.tile:has(input:focus-visible) {
  outline: 3px dashed var(--accent);
  outline-offset: 2px;
}
.tile.chosen .fan,
.tile.chosen :deep(.fan) {
  transform: translateY(-6px);
}
.tile :deep(.fan) {
  transition: transform var(--dur-fast);
}
.name {
  max-inline-size: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}
.count {
  font-size: var(--fs-xs);
  color: var(--muted);
}
.check,
.team {
  position: absolute;
  inset-block-start: var(--sp-1);
  padding: 2px;
  border-radius: 50%;
}
.check {
  inset-inline-end: var(--sp-1);
  background: var(--accent);
  color: var(--accent-ink);
}
.team {
  inset-inline-start: var(--sp-1);
  color: var(--muted);
}
</style>
