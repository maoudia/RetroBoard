<script setup lang="ts">
// The page of a step before the room (change poker-design-v2, K10): the start page and the name step share this one look. A bar, a column of
// content and, in a form, one filled button: fixed at the foot of a phone (48 px, above the safe-area inset), at the foot of the screen at every width too (56 px from 600 px).
import PokerBar from '~/components/poker/PokerBar.vue'
import { pt } from '~/poker/strings'

defineProps<{ wide?: boolean }>()
const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <div class="step">
    <PokerBar :title="pt('poker.pageTitle')" />
    <form class="form" @submit.prevent="emit('submit')">
      <div class="body" :class="{ wide }"><slot /></div>
      <div class="foot"><slot name="foot" /></div>
    </form>
  </div>
</template>

<style scoped>
.step {
  min-block-size: 100dvh;
  display: flex;
  flex-direction: column;
}
.form {
  flex: 1;
  display: flex;
  flex-direction: column;
}
.body {
  flex: 1;
  inline-size: 100%;
  max-inline-size: 36rem;
  margin-inline: auto;
  padding: var(--sp-4) var(--sp-4) var(--sp-5);
  display: grid;
  gap: var(--sp-4);
  align-content: start;
  box-sizing: border-box;
}
.foot {
  position: sticky;
  inset-block-end: 0;
  padding: var(--sp-3) var(--sp-4) max(var(--sp-3), env(safe-area-inset-bottom));
  /* The key floats: no strip, only a fade so the text under it stays out of the way. */
  background: linear-gradient(transparent, var(--bg) 45%);
}
.foot :deep(.primary) {
  inline-size: 100%;
  min-block-size: 48px;
  justify-content: center;
  font-size: var(--fs-lg);
}
@media (min-width: 600px) {
  .body {
    flex: none;
    padding-bottom: var(--sp-4);
  }
  /* The bar stays at the foot of the screen at every width (change create-actions-visible); its button keeps the column's width. */
  .foot {
    padding-inline: max(var(--sp-4), calc((100% - 36rem) / 2 + var(--sp-4)));
    background: none;
    padding-bottom: var(--sp-4);
  }
  .foot :deep(.primary) {
    min-block-size: 56px;
  }
}
.body.wide {
  max-inline-size: 36rem;
}
@media (min-width: 1024px) {
  .body.wide {
    max-inline-size: 72rem;
  }
}
</style>
