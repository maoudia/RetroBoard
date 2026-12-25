<script setup lang="ts">
import Select from '@retroboard/ui/Select.vue'
import Button from '@retroboard/ui/Button.vue'
// The queue of the estimation phase (change board-estimation-phase, task 2.1): the tickets still to estimate in their order, then the ones taken out.
// Everyone reads it; the facilitator reorders, skips, picks, adds and puts back. Every move is announced politely.
import { addable, queueRows } from '~/estimation/queue-rows'

const { t } = useT()
const board = useBoardStore()
const estimation = useEstimationStore()
const notes = computed(() => board.snapshot?.notes ?? [])
const rows = computed(() => (estimation.state ? queueRows(estimation.state, notes.value) : []))
const queued = computed(() => rows.value.filter((r) => r.state === 'queued'))
/** Read only inside the section, which needs a state. */
const options = computed(() => addable(estimation.state!, notes.value).slice(0, 50))
const facilitator = computed(() => estimation.facilitator)
const said = ref('')
const dragged = ref<string | null>(null)
const chosen = ref('')
/** The row to give the focus back to once the move shows: the browser drops it when the row is re-inserted. */
let refocus: string | null = null
watch(
  () => rows.value.map((r) => r.id).join(),
  () => {
    if (refocus) document.querySelector<HTMLElement>(`[data-ticket="${refocus}"]`)?.focus()
    refocus = null
  },
  { flush: 'post' },
)

function move(id: string, to: number) {
  estimation.command({ t: 'queue.move', item: id, to })
  const row = rows.value.find((r) => r.id === id)
  refocus = id
  said.value = t('estimate.queue.moved', { title: row!.key ?? row!.title, n: to + 1, total: queued.value.length })
}
function drop(to: number) {
  if (dragged.value) move(dragged.value, to)
  dragged.value = null
}
function add() {
  if (!chosen.value) return
  estimation.command({ t: 'queue.add', items: [chosen.value] })
  chosen.value = ''
}
</script>

<template>
  <section v-if="estimation.state" class="queue" aria-labelledby="estimate-queue-title" data-testid="estimate-queue">
    <h3 id="estimate-queue-title">{{ t('estimate.queue.title', { n: queued.length }) }}</h3>
    <p v-if="facilitator" class="hint">{{ t('estimate.queue.hint') }}</p>
    <ul class="list">
      <EstimationQueueRow
        v-for="(row, i) in rows"
        :key="row.id"
        :row="row"
        :index="i"
        :total="queued.length"
        :facilitator="facilitator"
        @move="move(row.id, $event)"
        @skip="estimation.command({ t: 'queue.skip', item: row.id })"
        @pick="estimation.command({ t: 'queue.pick', item: row.id })"
        @back="estimation.command({ t: 'item.flag', item: row.id, flag: null })"
        @lift="dragged = row.id"
        @drop="drop(i)"
      />
    </ul>
    <form v-if="facilitator && options.length" class="add" @submit.prevent="add">
      <Select
        v-model="chosen"
        class="input"
        :label="t('estimate.queue.add')"
        :placeholder="t('estimate.queue.add')"
        :options="options.map((n) => ({ value: n.id, label: n.text.slice(0, 60) }))"
        data-testid="estimate-queue-add-pick"
      />
      <Button type="submit" :disabled="!chosen" data-testid="estimate-queue-add">
        <Icon name="lucide:plus" /> {{ t('estimate.queue.addGo') }}
      </Button>
    </form>
    <p class="sr-only" role="status" data-testid="estimate-queue-said">{{ said }}</p>
    <EstimationSummary />
  </section>
</template>

<style scoped>
.queue {
  display: grid;
  gap: var(--sp-1);
}
h3 {
  margin: 0;
  font-size: var(--fs-md);
}
.hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.list {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
.add {
  display: flex;
  gap: var(--sp-2);
}
.add select {
  flex: 1;
  min-inline-size: 0;
  min-block-size: var(--tap);
}
</style>
