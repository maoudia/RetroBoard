<script setup lang="ts">
// The estimation phase of a board (change board-estimation-phase, task 1.3): the ticket on the table as its note, the poker table, the hand and the
// results of the poker room, used as they are. The facilitator opens the vote of a ticket, reveals and keeps a card; everyone else plays a card.
import PokerHand from '~/components/poker/PokerHand.vue'
import PokerDock from '~/components/poker/PokerDock.vue'
import PokerResults from '~/components/poker/PokerResults.vue'
import PokerTable from '~/components/poker/PokerTable.vue'
import { dockOf, hintOf, primaryOf, type Say, statusOf } from '~/poker/room-view'
import { pt } from '~/poker/strings'

const { t } = useT()
const board = useBoardStore()
const estimation = useEstimationStore()
const view = computed(() => estimation.view)
const round = computed(() => view.value?.round ?? null)
const note = computed(() => board.snapshot?.notes.find((n) => n.id === view.value?.item))
const say = (line: Say) => pt(line.key, line.params)
const status = computed(() => (view.value ? (statusOf(view.value) ? say(statusOf(view.value)!) : '') : ''))
const hint = computed(() => {
  const line = view.value ? hintOf(view.value, say) : null
  return line ? say(line) : ''
})
const dock = computed(() => (view.value ? dockOf(view.value) : 'none'))
const primary = computed(() => primaryOf(view.value?.verdict ?? null, view.value?.special ?? null))
/** The facilitator may open the vote when no round is open on the ticket on the table. */
const canOpen = computed(() => !!view.value?.moderator && !!view.value.item && !view.value.onTable)
const canReveal = computed(
  () => !!view.value?.canReveal && !!round.value && !round.value.revealed && round.value.voted > 0,
)
const position = computed(() => {
  const e = estimation.state
  if (!e) return 0
  return Object.keys(e.estimates).length + 1
})
</script>

<template>
  <section v-if="view" class="phase" data-testid="estimate-phase">
    <div class="region" tabindex="0">
      <p v-if="view.item" class="of muted" data-testid="estimate-position">
        {{ t('estimate.ticket.of', { n: position, total: position - 1 + view.left }) }}
      </p>
      <p v-else class="of muted" data-testid="estimate-empty">{{ t('estimate.ticket.none') }}</p>
      <div v-if="note" class="ticket" data-testid="estimate-ticket"><NoteCard :note="note" /></div>

      <PokerTable v-if="view.seats.length" :seats="view.seats" :revealed="!!round?.revealed">
        <template #center>
          <p class="muted">{{ status }}</p>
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
      </PokerTable>
      <p v-if="hint && dock !== 'revealed'" class="muted" data-testid="poker-hint">{{ hint }}</p>

      <PokerResults
        v-if="view.stats && view.onTable"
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
    <PokerDock v-if="dock !== 'none' && round && view.onTable">
      <PokerHand v-if="dock === 'hand'" :deck="round.deck" :mine="view.mine" @pick="estimation.vote($event)" />
      <div v-else-if="view.moderator" class="acts">
        <button
          type="button"
          class="btn act"
          :class="{ 'btn-primary': primary === 'revote' }"
          data-testid="estimate-revote"
          @click="estimation.startRound(view.item!, true)"
        >
          <Icon name="lucide:rotate-ccw" /> {{ t('estimate.ticket.revote') }}
        </button>
      </div>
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
.acts {
  display: flex;
  justify-content: center;
}
</style>
