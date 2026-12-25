<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// The summary of the phase (change board-estimation-phase, task 5.1): what was estimated, parked and split, the total of the numeric estimates,
// the rounds taken and the longest to agree. Computed from the board on this device; its Export button opens the dialog on the estimates, estimates only.
import { boardEstimation } from '~/estimation/report'

const props = defineProps<{ closing?: boolean }>()
const { t } = useT()
const board = useBoardStore()
const estimation = useEstimationStore()
const ui = useUiStore()
const summary = computed(() => boardEstimation(estimation.state, board.snapshot)?.summary ?? null)
const lines = computed(() => {
  const s = summary.value! // the section renders only with a summary
  return [
    { id: 'estimated', label: t('estimate.summary.estimated'), value: String(s.estimated) },
    { id: 'parked', label: t('estimate.summary.parked'), value: String(s.parked) },
    { id: 'split', label: t('estimate.summary.split'), value: String(s.split) },
    { id: 'total', label: t('estimate.summary.total'), value: String(s.total) },
    { id: 'rounds', label: t('estimate.summary.rounds'), value: String(s.rounds) },
    { id: 'longest', label: t('estimate.summary.longest'), value: String(s.longest) },
  ]
})
const testid = computed(() => (props.closing ? 'estimate-summary-end' : 'estimate-summary'))
</script>

<template>
  <section v-if="summary" class="summary" :aria-label="t('estimate.summary.title')" :data-testid="testid">
    <h3>{{ t('estimate.summary.title') }}</h3>
    <dl class="rows">
      <div v-for="l in lines" :key="l.id" class="row">
        <dt>{{ l.label }}</dt>
        <dd :data-testid="`${testid}-${l.id}`">{{ l.value }}</dd>
      </div>
    </dl>
    <Button
      v-if="estimation.facilitator || closing"
      class="exp"
      :data-testid="`${testid}-export`"
      @click="ui.openExport('estimates')"
    >
      <Icon name="lucide:download" /> {{ t('estimate.summary.export') }}
    </Button>
  </section>
</template>

<style scoped>
.summary {
  display: grid;
  gap: var(--sp-2);
  padding: var(--sp-3);
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: var(--surface);
}
h3 {
  margin: 0;
  font-size: var(--fs-md);
}
.rows {
  display: grid;
  margin: 0;
}
.row {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-2);
  padding-block: var(--sp-1);
  border-block-end: 1px solid var(--border);
  font-size: var(--fs-sm);
}
dt {
  color: var(--text);
}
dd {
  margin: 0;
  font-weight: var(--fw-semi);
}
.exp {
  min-block-size: var(--tap);
}
</style>
