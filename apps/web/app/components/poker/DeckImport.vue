<script setup lang="ts">
// "Import a list" of the deck builder (change poker-deck-studio, S7): the one place where a text defines cards. It is parsed in memory, shown as cards with
// their problems, and changes nothing until a button is pressed.
import { parseCardList, SPECIAL_CARDS, specialsOf, validateDeck } from '@retroboard/application'
import { DECK_MAX } from '@retroboard/domain'
import { pt } from '~/poker/strings'
import { problemSentences } from '~/poker/deck-problems'

const open = defineModel<boolean>('open', { required: true })
/** The cards read: `?` and the `~` words that name a special card switch it on, every other card is the scale. */
const emit = defineEmits<{ replace: [cards: string[]]; add: [cards: string[]] }>()
const isSpecial = (c: string) => SPECIAL_CARDS.some((s) => s.token === c)
const text = ref('')
const parsed = computed(() => parseCardList(text.value))
const cards = computed(() => (parsed.value.ok ? parsed.value.cards : []))
const scale = computed(() => cards.value.filter((c) => !isSpecial(c)))
const shown = computed(() => [...scale.value, ...specialsOf(cards.value).filter(isSpecial)])
const problems = computed(() => validateDeck(scale.value, specialsOf(cards.value).filter(isSpecial)))
const sentences = computed(() => problemSentences(scale.value, problems.value))
const flagged = computed(() => new Set(problems.value.flatMap((p) => p.cards)))
const over = computed(() =>
  parsed.value.ok ? '' : pt('poker.builder.import.over', { found: parsed.value.found, max: DECK_MAX }),
)
/** A deck of at most 24 cards that the domain accepts is the only thing a button takes. */
const ready = computed(() => cards.value.length > 0 && problems.value.length === 0)
const take = (kind: 'replace' | 'add') => {
  if (!ready.value) return
  if (kind === 'replace') emit('replace', shown.value)
  else emit('add', shown.value)
  text.value = ''
  open.value = false
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="pt('poker.builder.import.title')" width="560px">
    <label for="poker-import-text">{{ pt('poker.builder.import.label') }}</label>
    <textarea
      id="poker-import-text"
      v-model="text"
      class="field"
      rows="6"
      spellcheck="false"
      autocomplete="off"
      data-testid="poker-deck-import-text"
    />
    <ul
      v-if="shown.length"
      class="parsed"
      :aria-label="pt('poker.builder.import.parsed')"
      data-testid="poker-deck-import-cards"
    >
      <li v-for="(c, i) in shown" :key="i" class="chip-card" :class="{ bad: flagged.has(i) }">
        <Icon v-if="flagged.has(i)" name="lucide:circle-alert" />{{ c }}
      </li>
    </ul>
    <p v-else-if="text.trim() && !over" class="muted">{{ pt('poker.builder.import.none') }}</p>
    <p v-if="over" class="problem" role="alert" data-testid="poker-deck-import-problem">{{ over }}</p>
    <ul v-if="sentences.length" class="problem-list" role="alert">
      <li v-for="s in sentences" :key="s" class="problem" data-testid="poker-deck-import-problem">{{ s }}</li>
    </ul>
    <template #footer>
      <button type="button" class="btn" :disabled="!ready" data-testid="poker-deck-import-add" @click="take('add')">
        <Icon name="lucide:plus" /> {{ pt('poker.builder.import.add') }}
      </button>
      <button
        type="button"
        class="btn btn-primary"
        :disabled="!ready"
        data-testid="poker-deck-import-replace"
        @click="take('replace')"
      >
        <Icon name="lucide:replace" /> {{ pt('poker.builder.import.replace') }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.parsed,
.problem-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.problem-list {
  display: grid;
}
.chip-card {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  min-block-size: 2.5rem;
  padding: 0 var(--sp-3);
  border: 2px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
  font-weight: 700;
}
.chip-card.bad {
  border-color: var(--danger);
}
.problem {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--danger);
}
.muted {
  margin: 0;
  color: var(--muted);
}
</style>
