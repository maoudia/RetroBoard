<script setup lang="ts">
// The deck decision of the start page (change poker-deck-studio, S6): the hero fan of the chosen deck, one tile a deck, the plus tile that opens the
// builder, and the four special cards as toggles. Choosing is one tap; creating the room is the button of the page.
import { SPECIAL_CARDS } from '@retroboard/application'
import DeckFan from '~/components/poker/DeckFan.vue'
import DeckTile from '~/components/poker/DeckTile.vue'
import { type DeckChoice, factsOf } from '~/poker/gallery'
import { pt } from '~/poker/strings'

const props = defineProps<{ choices: readonly DeckChoice[]; chosenId: string; cards: readonly string[] }>()
const emit = defineEmits<{ choose: [choice: DeckChoice]; make: []; all: []; toggle: [token: string] }>()
const chosen = computed(() => props.choices.find((c) => c.id === props.chosenId) ?? props.choices[0]!)
const ICON = { info: 'circle-help', pass: 'skip-forward', split: 'split', known: 'check-check' } as const
</script>

<template>
  <section class="gallery" data-testid="poker-gallery">
    <div class="hero">
      <DeckFan :key="chosen.id + cards.join()" :cards="cards" :look="chosen.look" size="hero" />
      <h2 class="deck-name" data-testid="poker-deck-name">{{ chosen.name }}</h2>
      <p class="purpose">{{ chosen.purpose }}</p>
      <p class="facts">{{ factsOf(cards) }}</p>
      <button type="button" class="btn btn-sm" data-testid="poker-deck-all" @click="emit('all')">
        <Icon name="lucide:layout-grid" /> {{ pt('poker.gallery.seeCards') }}
      </button>
      <ul class="sr-only" :aria-label="pt('poker.deck.cards')" data-testid="poker-deck-cards">
        <li v-for="card in cards" :key="card">{{ card }}</li>
      </ul>
    </div>
    <div class="pick">
      <fieldset class="tiles">
        <legend class="sr-only">{{ pt('poker.gallery.legend') }}</legend>
        <DeckTile
          v-for="c in choices"
          :key="c.id"
          :choice="c"
          :chosen="c.id === chosen.id"
          group="poker-deck"
          @choose="emit('choose', c)"
        />
      </fieldset>
      <button type="button" class="btn plus" data-testid="poker-deck-make" @click="emit('make')">
        <Icon name="lucide:plus" /> {{ pt('poker.builder.make') }}
      </button>
      <details class="specials">
        <summary>{{ pt('poker.gallery.specials') }}</summary>
        <div class="toggles">
          <button
            v-for="s in SPECIAL_CARDS"
            :key="s.id"
            type="button"
            class="btn btn-sm"
            :aria-pressed="cards.includes(s.token)"
            :data-testid="`poker-gallery-special-${s.id}`"
            @click="emit('toggle', s.token)"
          >
            <Icon :name="`lucide:${ICON[s.id]}`" /> {{ pt(`poker.special.${s.id}`) }}
          </button>
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.gallery {
  display: grid;
  gap: var(--sp-4);
}
.hero {
  display: grid;
  justify-items: center;
  gap: var(--sp-1);
  text-align: center;
}
.deck-name {
  margin: var(--sp-2) 0 0;
  font-size: var(--fs-xl);
}
.purpose,
.facts {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
}
.pick {
  display: grid;
  gap: var(--sp-3);
  min-inline-size: 0;
}
.tiles {
  display: flex;
  gap: var(--sp-2);
  margin: 0;
  padding: var(--sp-2);
  border: 0;
  min-inline-size: 0;
  overflow-x: auto;
  scroll-snap-type: x proximity;
}
.plus {
  justify-self: start;
  border-style: dashed;
}
.specials summary {
  min-block-size: var(--tap);
  display: flex;
  align-items: center;
  cursor: pointer;
  font-size: var(--fs-sm);
}
.toggles {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  padding-block: var(--sp-2);
}
@media (min-width: 600px) {
  .tiles {
    flex-wrap: wrap;
    overflow: visible;
  }
}
@media (min-width: 1024px) {
  .gallery {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    align-items: start;
  }
}
</style>
