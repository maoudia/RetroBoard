<script setup lang="ts">
// "All decks" and the sheet of a deck (change poker-deck-studio, S6 and S8): every deck as a tile (the team's first), every card of the one in view at full size and
// the meaning of its special cards. A person who may choose gets "Use this deck"; a voter only reads.
import { SPECIAL_CARDS, scaleOf, specialsOf } from '@retroboard/application'
import BaseDialog from '~/components/BaseDialog.vue'
import DeckTile from '~/components/poker/DeckTile.vue'
import PokerCard from '~/components/poker/PokerCard.vue'
import type { DeckChoice } from '~/poker/gallery'
import { cardLabel, pt } from '~/poker/strings'

const props = defineProps<{
  choices: readonly DeckChoice[]
  chosenId: string
  canChoose: boolean
  /** In a room: when the deck chosen applies, `next` once cards are in, `empty` for an open round nobody has voted in, else at once. */
  applies?: 'now' | 'next' | 'empty'
  /** "Save to my team's decks" for whoever views the deck (it writes to this device only). */
  saveable?: boolean
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ use: [choice: DeckChoice, startNew: boolean]; save: [choice: DeckChoice] }>()
const inView = ref(props.chosenId)
watch(open, (on) => {
  if (on) inView.value = props.chosenId
})
const view = computed(() => props.choices.find((c) => c.id === inView.value) ?? props.choices[0]!)
const team = computed(() => props.choices.filter((c) => c.team))
const families = computed(() => props.choices.filter((c) => !c.team))
const meanings = computed(() => SPECIAL_CARDS.filter((s) => specialsOf(view.value.cards).includes(s.token)))
function use(startNew = false) {
  emit('use', view.value, startNew)
  open.value = false
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="pt('poker.gallery.sheet')" width="720px">
    <div data-testid="poker-deck-sheet" class="sheet">
      <template v-if="team.length">
        <h3>{{ pt('poker.gallery.team') }}</h3>
        <fieldset class="tiles">
          <DeckTile
            v-for="c in team"
            :key="c.id"
            :choice="c"
            :chosen="c.id === view.id"
            group="poker-sheet"
            @choose="inView = c.id"
          />
        </fieldset>
      </template>
      <fieldset class="tiles">
        <legend class="sr-only">{{ pt('poker.gallery.legend') }}</legend>
        <DeckTile
          v-for="c in families"
          :key="c.id"
          :choice="c"
          :chosen="c.id === view.id"
          group="poker-sheet"
          @choose="inView = c.id"
        />
      </fieldset>
      <h3>{{ view.name }}</h3>
      <p class="muted">{{ view.purpose }}</p>
      <ul class="cards" :aria-label="pt('poker.gallery.scale')" data-testid="poker-sheet-cards">
        <li v-for="c in scaleOf(view.cards)" :key="c">
          <PokerCard variant="face" :value="c" :look="view.look" :deck="view.cards" />
          <span class="sr-only">{{ c }}</span>
        </li>
      </ul>
      <h3>{{ pt('poker.gallery.special') }}</h3>
      <ul v-if="meanings.length" class="means" data-testid="poker-sheet-specials">
        <li v-for="s in meanings" :key="s.id">
          <PokerCard variant="face" :value="s.token" :look="view.look" :deck="view.cards" />
          <span
            ><strong>{{ cardLabel(s.token) }}</strong> - {{ pt(`poker.gallery.mean.${s.id}`) }}</span
          >
        </li>
      </ul>
      <p v-else class="muted">{{ pt('poker.gallery.noSpecial') }}</p>
    </div>
    <template v-if="canChoose || saveable" #footer>
      <button v-if="saveable" type="button" class="btn" data-testid="poker-sheet-save" @click="emit('save', view)">
        <Icon name="lucide:users" /> {{ pt('poker.builder.team') }}
      </button>
      <template v-if="canChoose">
        <button v-if="applies === 'empty'" type="button" class="btn" data-testid="poker-sheet-new" @click="use(true)">
          <Icon name="lucide:rotate-cw" /> {{ pt('poker.gallery.startNew') }}
        </button>
        <button type="button" class="btn btn-primary" data-testid="poker-sheet-use" @click="use(false)">
          <Icon name="lucide:check" /> {{ applies === 'next' ? pt('poker.gallery.next') : pt('poker.gallery.use') }}
        </button>
      </template>
    </template>
  </BaseDialog>
</template>

<style scoped>
.sheet {
  display: grid;
  gap: var(--sp-3);
}
h3 {
  margin: 0;
  font-size: var(--fs-md);
}
.muted {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
}
.tiles {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin: 0;
  padding: var(--sp-2);
  border: 0;
  min-inline-size: 0;
}
.cards,
.means {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.cards li {
  --poker-card-w: 46px;
}
.means {
  display: grid;
}
.means li {
  --poker-card-w: 46px;
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}
</style>
