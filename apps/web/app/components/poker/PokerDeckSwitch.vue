<script setup lang="ts">
// The deck of a room (change poker-deck-studio, S8): "Deck" in the bar opens the sheet for everybody; the moderator can switch it between rounds
// (it applies from the next round), anybody can keep it for their own team on this device. Nothing about a deck is sent when it is only saved.
import { decksOf } from '@retroboard/application'
import DeckSheet from '~/components/poker/DeckSheet.vue'
import type { PokerView } from '~/poker/client'
import { type DeckChoice, presetChoices } from '~/poker/gallery'
import { saveDeckToTeam } from '~/poker/save-deck'
import { pt } from '~/poker/strings'

const props = defineProps<{ view: PokerView }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ use: [choice: DeckChoice, startNew: boolean] }>()
const teams = useTeamStore()
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c === b[i])
const saved = computed<DeckChoice[]>(() =>
  decksOf(teams.ws, teams.current?.id ?? '').map((d) => ({
    id: d.id,
    name: d.name,
    purpose: pt('poker.gallery.team'),
    cards: d.cards,
    look: d.look,
    team: true,
  })),
)
/** The deck the room plays now is a tile too, so that it reads as chosen: a family, a saved deck, or the deck the moderator made. */
const choices = computed<DeckChoice[]>(() => {
  const all = [...presetChoices(), ...saved.value]
  const now = all.find((c) => same(c.cards, props.view.deck))
  return now
    ? all
    : [
        ...all,
        {
          id: 'room',
          name: props.view.deckName ?? pt('poker.gallery.yours'),
          purpose: '',
          cards: props.view.deck,
          look: props.view.look,
        },
      ]
})
const chosenId = computed(() => (choices.value.find((c) => same(c.cards, props.view.deck)) ?? choices.value[0]!).id)
const round = computed(() => props.view.round)
/** Cards in: the new deck waits for the next round. Nobody has voted in the open round: it can start again at once. */
const applies = computed(() =>
  !round.value || round.value.revealed ? 'now' : round.value.voted > 0 ? 'next' : 'empty',
)
</script>

<template>
  <DeckSheet
    v-model:open="open"
    :choices="choices"
    :chosen-id="chosenId"
    :can-choose="view.steerer"
    :applies="applies"
    saveable
    @use="(c, startNew) => emit('use', c, startNew)"
    @save="saveDeckToTeam({ cards: [...$event.cards], look: $event.look, name: $event.name })"
  />
</template>
