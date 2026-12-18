<script setup lang="ts">
// The estimate of a ticket on its note (change board-estimation-phase, task 1.3): the card that was kept, small, in the footer. The card art is
// hidden from assistive technology, so the pill says it in words: "Estimate: 5".
import PokerCard from '~/components/poker/PokerCard.vue'

defineProps<{ card: string; id: string; was?: boolean }>()
const { t } = useT()
const estimation = useEstimationStore()
</script>

<template>
  <span
    class="est"
    :class="{ was }"
    role="img"
    :aria-label="t(was ? 'estimate.badge.was' : 'estimate.badge', { card })"
    :data-testid="`estimate-${id}`"
  >
    <span v-if="was" class="word" aria-hidden="true">{{ t('estimate.badge.wasWord') }}</span>
    <PokerCard variant="face" :value="card" :look="estimation.state?.poker.look" :deck="estimation.state?.poker.deck" />
  </span>
</template>

<style scoped>
.est {
  --poker-card-w: 1.35rem;
  display: inline-flex;
  align-items: center;
  padding: 0.1rem 0.3rem;
  border-radius: var(--r-pill);
  gap: 0.2rem;
  background: color-mix(in oklab, var(--note-ink) 10%, transparent);
}
/* An imported estimate no round has decided yet: the same pill, dashed and with the word, so it is not read as agreed. */
.est.was {
  border: 1px dashed var(--note-ink);
  background: transparent;
}
.word {
  font-size: var(--fs-xs);
  color: var(--note-ink);
}
</style>
