<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// The special cards and the looks of the deck builder (change poker-deck-studio, S7): four toggles after the scale, eight looks as radios.
import { DECK_LOOKS, SPECIAL_CARDS } from '@retroboard/application'
import PokerCard from '~/components/poker/PokerCard.vue'
import { type Draft, draftCards, toggleSpecial } from '~/poker/deck-draft'
import { pt } from '~/poker/strings'

const draft = defineModel<Draft>({ required: true })
/** The look tiles draw a card of the deck itself, the middle one of the scale. */
const cards = computed(() => draftCards(draft.value))
const sample = computed(() => draft.value.scale[Math.floor(draft.value.scale.length / 2)]?.trim() || '1')
const ICON = { info: 'circle-help', pass: 'skip-forward', split: 'split', known: 'check-check' } as const
</script>

<template>
  <fieldset class="group">
    <legend>{{ pt('poker.builder.specials') }}</legend>
    <Button
      size="sm"
      v-for="s in SPECIAL_CARDS"
      :key="s.id"
      :aria-pressed="draft.specials.includes(s.token)"
      :data-testid="`poker-builder-special-${s.id}`"
      @click="draft = toggleSpecial(draft, s.token)"
    >
      <Icon :name="`lucide:${ICON[s.id]}`" /> {{ pt(`poker.special.${s.id}`) }}
    </Button>
  </fieldset>
  <fieldset class="group">
    <legend>{{ pt('poker.builder.looks') }}</legend>
    <label v-for="l in DECK_LOOKS" :key="l" class="chip">
      <input
        type="radio"
        name="poker-builder-look"
        :checked="draft.look === l"
        :data-testid="`poker-builder-look-${l}`"
        @change="draft = { ...draft, look: l }"
      />
      <PokerCard variant="face" :value="sample" :look="l" :deck="cards" />
      {{ pt(`poker.builder.look.${l}`) }}
    </label>
  </fieldset>
</template>

<style scoped>
.chip {
  --poker-card-w: 28px;
  min-block-size: 56px;
}
/* The checked look keeps the text colour: the accent on its soft tint is 4.4:1 in some themes. The ring says which is chosen. */
.chip:has(input:checked) {
  color: var(--text);
  box-shadow: 0 0 0 2px var(--accent);
}
.group {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.group legend {
  font-size: var(--fs-sm);
  color: var(--muted);
  margin-block-end: var(--sp-2);
}
</style>
