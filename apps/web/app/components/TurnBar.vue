<script setup lang="ts">
import IconButton from '@retroboard/ui/IconButton.vue'
/**
 * Column turns (change ux-irritants-wave-3): a thin strip that says which column is open for writing.
 * The facilitator moves to the previous or next column or stops the turns; everyone else just reads it.
 */
const { t } = useT()
const board = useBoardStore()
const cols = computed(() => board.columns.filter((c) => !c.hidden))
const at = computed(() => cols.value.findIndex((c) => c.id === board.snapshot?.turn))
const current = computed(() => cols.value[at.value] ?? null)
const go = (i: number) => {
  const c = cols.value[i]
  if (c) board.commands.setTurn(c.id)
}
</script>

<template>
  <div v-if="current" class="turnbar glass" role="status" data-testid="turn-bar" data-reserve-bottom>
    <Icon name="lucide:scan-line" class="ti" />
    <IconButton
      size="sm"
      v-if="board.access.canSteer"
      :disabled="at <= 0"
      :label="t('turn.prev')"
      data-testid="turn-prev"
      @click="go(at - 1)"
    >
      <Icon name="lucide:chevron-left" />
    </IconButton>
    <span class="name"
      ><strong>{{ current.title }}</strong
      ><small class="muted sr-only">{{ t('turn.open.text', { title: current.title }) }}</small></span
    >
    <span class="muted pos" aria-hidden="true">{{ at + 1 }}/{{ cols.length }}</span>
    <IconButton
      size="sm"
      v-if="board.access.canSteer"
      :disabled="at >= cols.length - 1"
      :label="t('turn.next')"
      data-testid="turn-next"
      @click="go(at + 1)"
    >
      <Icon name="lucide:chevron-right" />
    </IconButton>
    <IconButton
      size="sm"
      v-if="board.access.canSteer"
      class="stop"
      :label="t('turn.stop')"
      data-testid="turn-stop"
      @click="board.commands.setTurn(null)"
    >
      <Icon name="lucide:x" />
    </IconButton>
  </div>
</template>

<style scoped>
.turnbar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.2rem 0.75rem;
  border-bottom: 1px solid var(--border);
  background: color-mix(in oklab, var(--accent) 10%, var(--surface));
}
.ti {
  color: var(--accent);
}
.name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pos {
  font-size: var(--fs-sm);
  font-variant-numeric: tabular-nums;
}
.stop {
  color: var(--danger);
}
</style>
