<script setup lang="ts">
// Board | Estimation (change board-estimation-phase, task 1.3): while the phase runs, each person looks at the notes or at the table, and goes back at will.
const { t } = useT()
const estimation = useEstimationStore()
</script>

<template>
  <div class="tabs seg" role="group" :aria-label="t('estimate.tabs')" data-testid="estimate-tabs">
    <button
      type="button"
      :class="{ on: estimation.tab === 'phase' }"
      :aria-pressed="estimation.tab === 'phase'"
      data-testid="estimate-tab-phase"
      @click="estimation.tab = 'phase'"
    >
      <Icon name="lucide:layers" /> {{ t('estimate.tab.phase') }}
    </button>
    <button
      type="button"
      :class="{ on: estimation.tab === 'board' }"
      :aria-pressed="estimation.tab === 'board'"
      data-testid="estimate-tab-board"
      @click="estimation.tab = 'board'"
    >
      <Icon name="lucide:layout-dashboard" /> {{ t('estimate.tab.board') }}
    </button>
  </div>
</template>

<style scoped>
.tabs {
  display: flex;
  justify-content: center;
  gap: var(--sp-1);
  margin: var(--sp-2) auto;
}
.tabs button {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  min-block-size: 36px;
  padding: 0 var(--sp-3);
  border: 1px solid var(--border);
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--muted);
  font: inherit;
  font-size: var(--fs-sm);
  cursor: pointer;
}
.tabs button.on {
  background: color-mix(in srgb, var(--accent) 18%, var(--surface));
  color: var(--text);
  font-weight: var(--fw-semi);
  border-color: var(--accent);
}
</style>
