<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// Start the estimation of a board (change board-estimation-phase, task 1.3): which columns, which deck, then the queue is written and the first ticket opens.
// What is chosen here only becomes a queue and a deck of the board; nothing leaves the room unencrypted.
import {
  buildQueue,
  DEFAULT_PRESET,
  presetCards,
  presetOfId,
  queueCounts,
  scaleOf,
  specialsOf,
} from '@retroboard/application'
import { type DeckLook, MAX_QUEUE } from '@retroboard/domain'
import DeckBuilder from '~/components/poker/DeckBuilder.vue'
import DeckGallery from '~/components/poker/DeckGallery.vue'
import DeckSheet from '~/components/poker/DeckSheet.vue'
import { toggleSpecial } from '~/poker/deck-draft'
import { type DeckChoice, presetChoices } from '~/poker/gallery'
import { pt } from '~/poker/strings'

const { t } = useT()
const ui = useUiStore()
const board = useBoardStore()
const estimation = useEstimationStore()
const open = computed({
  get: () => ui.dialog === 'estimate',
  set: (v) => {
    if (!v && ui.dialog === 'estimate') ui.close()
  },
})

const BUILT = 'built'
const picked = ref<string[] | null>(estimation.column ? [estimation.column] : null)
// The column of the menu is for this opening only.
onBeforeUnmount(() => (estimation.column = null))
const withEstimated = ref(false)
const cards = ref<readonly string[]>(presetCards(DEFAULT_PRESET))
const look = ref<DeckLook>(presetOfId(DEFAULT_PRESET).look)
const chosenId = ref<string>(DEFAULT_PRESET)
const deckName = ref('')
const building = ref(false)
const sheet = ref(false)

const estimated = computed(() => new Set(Object.keys(estimation.estimates)))
const input = computed(() => ({ columns: board.snapshot?.columns ?? [], notes: board.snapshot?.notes ?? [] }))
const counts = computed(() => queueCounts(input.value, estimated.value))
const columns = computed(() => input.value.columns.filter((c) => !c.hidden && counts.value[c.id]!.notes > 0))
/** The columns ticked: those the facilitator chose, else all that have notes (the Tickets column of an import first of all). */
const sources = computed(() => picked.value ?? columns.value.map((c) => c.id))
const plan = computed(() =>
  buildQueue(input.value, { sources: sources.value, withEstimated: withEstimated.value, estimated: estimated.value }),
)
const choices = computed<DeckChoice[]>(() => [
  ...presetChoices(),
  ...(chosenId.value === BUILT
    ? [
        {
          id: BUILT,
          name: deckName.value || pt('poker.gallery.yours'),
          purpose: '',
          cards: cards.value,
          look: look.value,
        },
      ]
    : []),
])
const draft = computed(() => ({
  name: chosenId.value === BUILT ? deckName.value : '',
  look: look.value,
  scale: scaleOf(cards.value),
  specials: specialsOf(cards.value),
}))
function choose(c: DeckChoice) {
  chosenId.value = c.id
  cards.value = c.cards
  look.value = c.look
  deckName.value = ''
}
function useBuilt(deck: { cards: string[]; look: DeckLook; name: string }) {
  chosenId.value = BUILT
  cards.value = deck.cards
  look.value = deck.look
  deckName.value = deck.name
}
function toggle(token: string) {
  const next = toggleSpecial(draft.value, token)
  chosenId.value = BUILT
  cards.value = [...next.scale, ...next.specials]
}
function tick(id: string, on: boolean) {
  const now = new Set(sources.value)
  if (on) now.add(id)
  else now.delete(id)
  picked.value = columns.value.map((c) => c.id).filter((c) => now.has(c))
}
const ready = computed(
  () => estimation.facilitator && estimation.keyed && estimation.enterable && plan.value.items.length > 0,
)
function go() {
  if (!ready.value) return
  if (estimation.begin({ items: plan.value.items, sources: plan.value.sources, deck: cards.value })) {
    estimation.tab = 'phase'
    ui.close()
  }
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('estimate.start.title')" width="640px" data-testid="estimate-start">
    <p class="hint">{{ t('estimate.start.lead') }}</p>
    <p
      v-if="!estimation.facilitator || !estimation.keyed"
      class="notice"
      role="status"
      data-testid="estimate-start-facilitator"
    >
      {{ t('estimate.start.facilitator') }}
    </p>
    <p v-else-if="!estimation.enterable" class="notice" role="status" data-testid="estimate-start-blocked">
      {{ t('estimate.start.blocked') }}
    </p>

    <fieldset class="cols">
      <legend class="field-group">{{ t('estimate.start.columns') }}</legend>
      <ToggleSwitch
        v-for="c in columns"
        :key="c.id"
        plain
        :label="c.title"
        :hint="
          counts[c.id]!.estimated
            ? t('estimate.start.counted', { n: counts[c.id]!.notes, e: counts[c.id]!.estimated })
            : t('estimate.start.count', { n: counts[c.id]!.notes })
        "
        :model-value="sources.includes(c.id)"
        :data-testid="`estimate-col-${c.id}`"
        @update:model-value="(on: boolean) => tick(c.id, on)"
      />
    </fieldset>
    <ToggleSwitch
      v-model="withEstimated"
      plain
      :label="t('estimate.start.withEstimated')"
      data-testid="estimate-with-estimated"
    />

    <p class="field-group">{{ t('estimate.start.deck') }}</p>
    <DeckGallery
      :choices="choices"
      :chosen-id="chosenId"
      :cards="cards"
      @choose="choose"
      @make="building = true"
      @all="sheet = true"
      @toggle="toggle"
    />
    <DeckBuilder v-model:open="building" :initial="draft" @use="useBuilt" />
    <DeckSheet v-model:open="sheet" :choices="choices" :chosen-id="chosenId" can-choose @use="choose($event)" />

    <p v-if="plan.cut" class="hint" data-testid="estimate-cut">
      {{ t('estimate.start.cut', { max: MAX_QUEUE, n: plan.cut }) }}
    </p>
    <p v-if="!plan.items.length" class="hint" data-testid="estimate-none">{{ t('estimate.start.none') }}</p>
    <div class="actions">
      <Button variant="primary" :disabled="!ready" data-testid="estimate-go" @click="go">
        <Icon name="lucide:layers" /> {{ t('estimate.start.go') }}
      </Button>
    </div>
  </BaseDialog>
</template>

<style scoped>
.hint {
  margin: 0 0 var(--sp-2);
  font-size: var(--fs-sm);
  color: var(--muted);
}
.cols {
  border: 0;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-1);
}
.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--sp-3);
}
</style>
