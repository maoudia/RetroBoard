<script setup lang="ts">
// One ticket of the queue (change board-estimation-phase, task 2.1): the key and title, its state and the ways to move it that need no drag
// (Earlier / Later buttons, Alt+Arrow, Alt+Home / Alt+End), besides the drag itself, by mouse and, after a long press, by touch.
import type { QueueRow } from '~/estimation/queue-rows'
import { moveTarget } from '~/estimation/queue-rows'

const props = defineProps<{ row: QueueRow; index: number; total: number; facilitator: boolean }>()
const emit = defineEmits<{
  move: [to: number]
  skip: []
  pick: []
  back: []
  lift: []
  drop: []
}>()
const { t } = useT()
const el = ref<HTMLElement | null>(null)
const queued = computed(() => props.row.state === 'queued')
const movable = computed(() => props.facilitator && queued.value)
const touch = useTouchDrag(el, { enabled: () => movable.value, begin: () => emit('lift'), end: () => {} })

function dragstart(e: DragEvent) {
  // A finger that is down has its own drag: the browser's must not start next to it.
  if (touch.touching()) return e.preventDefault()
  e.dataTransfer?.setData('text/plain', props.row.id)
  emit('lift')
}

function key(e: KeyboardEvent) {
  if (!movable.value || !e.altKey) return
  const to = moveTarget(props.index, e.key, props.total)
  if (to === null) return
  e.preventDefault()
  emit('move', to)
}
</script>

<template>
  <li
    ref="el"
    class="row panel-row"
    :class="{ now: row.current && queued }"
    :tabindex="movable ? 0 : undefined"
    :draggable="movable"
    :data-drop="movable ? '' : undefined"
    data-testid="estimate-queue-row"
    :data-ticket="row.id"
    @keydown="key"
    @dragstart="dragstart"
    @dragover.prevent
    @drop.prevent="emit('drop')"
  >
    <span class="meta">{{ queued ? index + 1 : '' }}</span>
    <span class="body">
      <b v-if="row.key">{{ row.key }}</b> {{ row.title }}
      <span v-if="row.state !== 'queued'" class="qstate" :data-state="row.state">
        <Icon :name="row.state === 'parked' ? 'lucide:pause' : 'lucide:split'" />
        {{ t(`estimate.flag.${row.state}`) }}
      </span>
      <span v-else-if="row.current" class="qstate" data-state="now">{{ t('estimate.queue.now') }}</span>
    </span>
    <span v-if="facilitator" class="acts">
      <template v-if="queued">
        <button
          type="button"
          class="btn btn-ghost icon"
          :disabled="index === 0"
          :aria-label="t('estimate.queue.earlier')"
          :title="t('estimate.queue.earlier')"
          data-testid="estimate-queue-earlier"
          @click="emit('move', index - 1)"
        >
          <Icon name="lucide:arrow-up" />
        </button>
        <button
          type="button"
          class="btn btn-ghost icon"
          :disabled="index === total - 1"
          :aria-label="t('estimate.queue.later')"
          :title="t('estimate.queue.later')"
          data-testid="estimate-queue-later"
          @click="emit('move', index + 1)"
        >
          <Icon name="lucide:arrow-down" />
        </button>
        <button
          type="button"
          class="btn btn-ghost icon"
          :aria-label="t('estimate.queue.skip')"
          :title="t('estimate.queue.skip')"
          data-testid="estimate-queue-skip"
          @click="emit('skip')"
        >
          <Icon name="lucide:skip-forward" />
        </button>
        <button
          v-if="!row.current"
          type="button"
          class="btn btn-ghost icon"
          :aria-label="t('estimate.queue.pick')"
          :title="t('estimate.queue.pick')"
          data-testid="estimate-queue-pick"
          @click="emit('pick')"
        >
          <Icon name="lucide:crosshair" />
        </button>
      </template>
      <button v-else type="button" class="btn btn-ghost" data-testid="estimate-queue-back" @click="emit('back')">
        <Icon name="lucide:undo-2" /> {{ t('estimate.queue.back') }}
      </button>
    </span>
  </li>
</template>

<style scoped>
.row {
  border-block-end: 1px solid var(--border);
  align-items: center;
}
.row.now {
  background: var(--accent-soft);
}
.row[data-lifted] {
  opacity: 0.5;
}
.meta {
  min-inline-size: 1.5em;
  text-align: end;
}
.qstate {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  padding: 0 var(--sp-1);
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  font-size: var(--fs-xs);
  color: var(--text);
  background: var(--surface);
}
.acts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.icon {
  min-inline-size: var(--tap);
  min-block-size: var(--tap);
}
</style>
