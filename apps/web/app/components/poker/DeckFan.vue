<script setup lang="ts">
// A fan of real cards of a deck (change poker-deck-studio, S6): five in the hero, three in a tile, drawn by the same `PokerCard` in the skin of the theme.
// The geometry is CSS (angles by position, 40% overlap); choosing another deck re-deals it, and reduced motion removes the move.
import { type DeckLook, scaleOf } from '@retroboard/application'
import PokerCard from '~/components/poker/PokerCard.vue'
import { fanCards } from '~/poker/fan'

const props = defineProps<{ cards: readonly string[]; look: DeckLook; size: 'hero' | 'tile' }>()
const shown = computed(() => fanCards(scaleOf(props.cards), props.size === 'hero' ? 5 : 3))
</script>

<template>
  <span class="fan" :class="[`is-${size}`, `n${shown.length}`]" aria-hidden="true" data-testid="poker-fan">
    <PokerCard v-for="c in shown" :key="c" variant="face" :value="c" :look="look" :deck="cards" />
  </span>
</template>

<style scoped>
.fan {
  --poker-card-w: 26px;
  display: inline-flex;
  justify-content: center;
  align-items: flex-end;
  padding-block-start: 0.5rem;
}
.fan.is-hero {
  --poker-card-w: 64px;
  padding-block-start: 1.5rem;
}
@media (min-width: 600px) {
  .fan.is-hero {
    --poker-card-w: 80px;
  }
}
@media (min-width: 1024px) {
  .fan.is-hero {
    --poker-card-w: 96px;
  }
}
.fan > :deep(.pcard) {
  margin-inline-start: calc(var(--poker-card-w) * -0.4);
  transform-origin: 50% 220%;
  transform: rotate(var(--a, 0deg));
  animation: deal 280ms ease-out both;
  animation-delay: calc(var(--i, 0) * 10ms);
}
.fan > :deep(.pcard:first-child) {
  margin-inline-start: 0;
}
/* Angles by position: five from -20 to 20, three from -12 to 12; a deck of fewer cards keeps the middle ones. */
.fan.is-hero.n5 > :deep(.pcard:nth-child(1)) {
  --a: -20deg;
  --i: 0;
}
.fan.is-hero.n5 > :deep(.pcard:nth-child(2)) {
  --a: -10deg;
  --i: 1;
}
.fan.is-hero.n5 > :deep(.pcard:nth-child(3)) {
  --a: 0deg;
  --i: 2;
}
.fan.is-hero.n5 > :deep(.pcard:nth-child(4)) {
  --a: 10deg;
  --i: 3;
}
.fan.is-hero.n5 > :deep(.pcard:nth-child(5)) {
  --a: 20deg;
  --i: 4;
}
.fan.n3 > :deep(.pcard:nth-child(1)) {
  --a: -12deg;
  --i: 0;
}
.fan.n3 > :deep(.pcard:nth-child(2)) {
  --a: 0deg;
  --i: 1;
}
.fan.n3 > :deep(.pcard:nth-child(3)) {
  --a: 12deg;
  --i: 2;
}
.fan.n2 > :deep(.pcard:nth-child(1)) {
  --a: -8deg;
}
.fan.n2 > :deep(.pcard:nth-child(2)) {
  --a: 8deg;
}
.fan.is-hero.n4 > :deep(.pcard:nth-child(1)) {
  --a: -15deg;
}
.fan.is-hero.n4 > :deep(.pcard:nth-child(2)) {
  --a: -5deg;
}
.fan.is-hero.n4 > :deep(.pcard:nth-child(3)) {
  --a: 5deg;
}
.fan.is-hero.n4 > :deep(.pcard:nth-child(4)) {
  --a: 15deg;
}
.fan > :deep(.pcard:nth-child(3)) {
  z-index: var(--z-raised);
}
@keyframes deal {
  from {
    transform: rotate(0deg);
  }
}
</style>
