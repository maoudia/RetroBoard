<script setup lang="ts">
// The estimation phase of a board (change board-estimation-phase, task 1.3): the ticket on the table as its note, the poker table, the hand and the
// results of the poker room, used as they are. The facilitator opens the vote of a ticket, reveals and keeps a card; everyone else plays a card.
import PokerHand from '~/components/poker/PokerHand.vue'
import PokerDock from '~/components/poker/PokerDock.vue'
import PokerResults from '~/components/poker/PokerResults.vue'
import PokerTable from '~/components/poker/PokerTable.vue'
import { dockOf, hintOf, type Say, statusOf } from '~/poker/room-view'
import { pt } from '~/poker/strings'

const { t } = useT()
const board = useBoardStore()
const estimation = useEstimationStore()
const view = computed(() => estimation.view)
const round = computed(() => view.value?.round ?? null)
const note = computed(() => board.snapshot?.notes.find((n) => n.id === view.value?.item))
const layout = useLayoutStore()
/** A laptop or a wall shows the queue beside the ticket; a phone and a tablet keep it in a sheet (the button under the ticket). */
const wide = computed(() => layout.cls === 'desktop' || layout.cls === 'wall')
const sheet = ref(false)
const say = (line: Say) => pt(line.key, line.params)
const status = computed(() => (view.value ? (statusOf(view.value) ? say(statusOf(view.value)!) : '') : ''))
const hint = computed(() => {
  const line = view.value ? hintOf(view.value, say) : null
  return line ? say(line) : ''
})
const dock = computed(() => (view.value ? dockOf(view.value) : 'none'))
/** The facilitator may open the vote when no round is open on the ticket on the table. */
const canOpen = computed(() => !!view.value?.moderator && !!view.value.item && !view.value.onTable)
const canReveal = computed(
  () => !!view.value?.canReveal && !!round.value && !round.value.revealed && round.value.voted > 0,
)
</script>

<template>
  <section v-if="view" class="phase" data-testid="estimate-phase">
    <div class="region" :class="{ wide }" tabindex="0">
      <aside v-if="wide" class="side" :aria-label="t('estimate.queue.label')"><EstimationQueue /></aside>
      <div class="mid">
        <p v-if="view.item" class="of muted" data-testid="estimate-position">
          {{ t('estimate.ticket.of', estimation.progress ?? { n: 1, total: 1 }) }}
        </p>
        <template v-else>
          <p class="of muted" data-testid="estimate-empty">{{ t('estimate.ticket.none') }}</p>
          <EstimationSummary closing />
        </template>
        <div v-if="note" class="ticket" data-testid="estimate-ticket"><NoteCard :note="note" /></div>
        <button
          v-if="!wide"
          type="button"
          class="btn btn-ghost sheet-btn"
          data-testid="estimate-queue-open"
          @click="sheet = true"
        >
          <Icon name="lucide:list-ordered" /> {{ t('estimate.queue.open') }}
        </button>

        <PokerTable v-if="view.seats.length" :seats="view.seats" :revealed="!!round?.revealed">
          <template #center>
            <p class="muted">{{ status }}</p>
            <template v-if="wide">
              <button
                v-if="canOpen"
                type="button"
                class="btn btn-primary act"
                data-testid="estimate-open"
                @click="estimation.startRound(view.item!)"
              >
                <Icon name="lucide:play" /> {{ t('estimate.ticket.open') }}
              </button>
              <button
                v-else-if="canReveal"
                type="button"
                class="btn btn-primary act"
                data-testid="poker-reveal"
                @click="estimation.reveal()"
              >
                <Icon name="lucide:eye" /> {{ pt('poker.reveal') }}
              </button>
            </template>
          </template>
        </PokerTable>

        <p v-if="hint && dock !== 'revealed'" class="muted" data-testid="poker-hint">{{ hint }}</p>
      </div>
      <div v-if="view.stats && view.onTable" class="res">
        <PokerResults
          :stats="view.stats"
          :verdict="view.verdict"
          :outliers="view.outliers"
          :special="view.special"
          :signals="view.signals"
          :unreadable="view.unreadable"
          :decided="round?.decided ?? null"
          :moderator="view.moderator"
          @use="estimation.decide($event)"
        />
      </div>
    </div>
    <div v-if="!wide && (canOpen || canReveal)" class="bar" data-testid="estimate-bar">
      <button
        v-if="canOpen"
        type="button"
        class="btn btn-primary act"
        data-testid="estimate-open"
        @click="estimation.startRound(view.item!)"
      >
        <Icon name="lucide:play" /> {{ t('estimate.ticket.open') }}
      </button>
      <button
        v-if="canReveal"
        type="button"
        class="btn btn-primary act"
        data-testid="poker-reveal"
        @click="estimation.reveal()"
      >
        <Icon name="lucide:eye" /> {{ pt('poker.reveal') }}
      </button>
    </div>
    <BaseDialog v-if="!wide" v-model:open="sheet" :title="t('estimate.queue.label')" width="480px">
      <EstimationQueue v-if="sheet" />
    </BaseDialog>
    <PokerDock v-if="dock !== 'none' && round && view.onTable">
      <PokerHand v-if="dock === 'hand'" :deck="round.deck" :mine="view.mine" @pick="estimation.vote($event)" />
      <EstimationExits v-else-if="view.moderator" />
    </PokerDock>
  </section>
</template>

<style scoped>
.phase {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-block-size: 0;
}
.region {
  display: grid;
  gap: var(--sp-2);
  align-content: start;
  padding: var(--sp-2) max(var(--sp-3), calc((100% - 44rem) / 2));
  overflow-y: auto;
}
.region.wide {
  grid-template-columns: minmax(14rem, 20rem) minmax(0, 1fr) minmax(14rem, 22rem);
  align-items: start;
  padding-inline: var(--sp-3);
}
.mid {
  display: grid;
  gap: var(--sp-2);
  align-content: start;
  min-inline-size: 0;
}
.side,
.res {
  min-inline-size: 0;
}
.bar {
  display: flex;
  justify-content: center;
  padding: var(--sp-1) var(--sp-3);
}
.sheet-btn {
  justify-self: center;
  min-block-size: 44px;
}
.of {
  margin: 0;
  text-align: center;
}
.muted {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
  text-align: center;
}
.ticket {
  justify-self: center;
  inline-size: min(100%, 28rem);
}
.act {
  min-block-size: 44px;
}
</style>
