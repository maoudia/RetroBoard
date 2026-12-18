<script setup lang="ts">
// The deck builder (change poker-deck-studio, S7): a copy of a deck edited card by card, in a dialog. Nothing changes until "Use this deck".
// Reorder by mouse drag, long press, Alt+arrows or the Earlier and Later buttons; problems are said in words and drawn on the cards.
import { type DeckLook, SPECIAL_CARDS } from '@retroboard/application'
import BaseDialog from '~/components/BaseDialog.vue'
import DeckHead from '~/components/poker/DeckHead.vue'
import DeckImport from '~/components/poker/DeckImport.vue'
import DeckOptions from '~/components/poker/DeckOptions.vue'
import DeckStrip from '~/components/poker/DeckStrip.vue'
import PokerCard from '~/components/poker/PokerCard.vue'
import {
  addCard,
  canAdd,
  canRemove,
  type Draft,
  draftCards,
  moveCard,
  problemsOf,
  proposal,
  removeCard,
  setLabel,
} from '~/poker/deck-draft'
import { saveDeckToTeam } from '~/poker/save-deck'
import { problemSentences } from '~/poker/deck-problems'
import { pt } from '~/poker/strings'

const props = defineProps<{ initial: Draft }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ use: [deck: { cards: string[]; look: DeckLook; name: string }] }>()

const draft = ref<Draft>(props.initial)
const at = ref(0)
const view = ref<'face' | 'back'>('face')
const importing = ref(false)
const saveToTeam = ref(false)
/** What the last move or removal said, for the polite region; the removed card waits 8 seconds for an undo. */
const said = ref('')
const undo = ref<{ draft: Draft; card: string } | null>(null)
let undoTimer: ReturnType<typeof setTimeout> | undefined
const strip = ref<InstanceType<typeof DeckStrip> | null>(null)
const label = ref<HTMLInputElement | null>(null)

// A fresh copy each time the dialog opens: closing changes nothing.
watch(open, (on) => {
  if (!on) return
  draft.value = props.initial
  at.value = 0
  view.value = 'face'
  undo.value = null
  said.value = ''
  saveToTeam.value = false
})
onBeforeUnmount(() => clearTimeout(undoTimer))

const name = computed({
  get: () => draft.value.name,
  set: (v: string) => (draft.value = { ...draft.value, name: v }),
})
const scale = computed(() => draft.value.scale)
const total = computed(() => scale.value.length)
const cards = computed(() => draftCards(draft.value))
const problems = computed(() => problemsOf(draft.value))
const sentences = computed(() => problemSentences(scale.value, problems.value, cards.value.length))
const flagged = computed(() => new Set(problems.value.flatMap((p) => p.cards)))
const next = computed(() => proposal(draft.value))
const current = computed(() => scale.value[at.value] ?? '')

const focusCard = async (i: number) => {
  await nextTick()
  strip.value?.focus(i)
}
function select(i: number) {
  at.value = Math.max(0, Math.min(total.value - 1, i))
}
function move(to: number) {
  const from = at.value
  const after = moveCard(draft.value, from, to)
  if (after === draft.value) return
  draft.value = after
  at.value = Math.max(0, Math.min(total.value - 1, to))
  said.value = pt('poker.builder.moved', { card: scale.value[at.value] ?? '', n: at.value + 1, total: total.value })
  void focusCard(at.value)
}
async function add() {
  if (!canAdd(draft.value)) return
  draft.value = addCard(draft.value)
  at.value = total.value - 1
  await nextTick()
  label.value?.focus()
  label.value?.select()
}
function remove() {
  if (!canRemove(draft.value)) return
  const card = current.value
  undo.value = { draft: draft.value, card }
  draft.value = removeCard(draft.value, at.value)
  select(Math.min(at.value, total.value - 1))
  said.value = pt('poker.builder.removed', { card })
  clearTimeout(undoTimer)
  undoTimer = setTimeout(() => (undo.value = null), 8000)
  void focusCard(at.value)
}
function restore() {
  if (!undo.value) return
  draft.value = undo.value.draft
  undo.value = null
  said.value = ''
}
function onLabelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    e.preventDefault()
    void focusCard(at.value)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    select(at.value + 1)
    void focusCard(at.value)
  }
}
async function use() {
  if (problems.value.length) {
    const first = problems.value[0]!.cards[0]
    if (first !== undefined) {
      select(first)
      await focusCard(first)
    } else document.querySelector<HTMLElement>('[data-testid="poker-builder-add"]')?.focus()
    return
  }
  const deck = { cards: cards.value, look: draft.value.look, name: draft.value.name.trim() }
  if (saveToTeam.value) saveDeckToTeam(deck)
  emit('use', deck)
  open.value = false
}

/** The cards of an import: the special ones switch their toggle on, the others are the scale. */
function importCards(list: string[], replace: boolean) {
  const words = SPECIAL_CARDS.map((x) => x.token).filter((t) => list.includes(t))
  const keep = replace ? [] : scale.value
  const specials = replace
    ? words
    : SPECIAL_CARDS.map((x) => x.token).filter((t) => words.includes(t) || draft.value.specials.includes(t))
  draft.value = { ...draft.value, scale: [...keep, ...list.filter((c) => !words.includes(c))], specials }
  at.value = 0
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="pt('poker.builder.title')" width="720px">
    <DeckHead v-model="name" @import="importing = true" />
    <p class="sr-only" role="status" aria-live="polite" data-testid="poker-builder-live">{{ said }}</p>

    <div class="stage">
      <div class="preview" data-testid="poker-builder-preview">
        <PokerCard :variant="view" :value="current || ' '" :look="draft.look" :deck="cards" />
        <div class="face-back" role="group" :aria-label="pt('poker.builder.view')">
          <button type="button" class="btn btn-sm" :aria-pressed="view === 'face'" @click="view = 'face'">
            <Icon name="lucide:eye" /> {{ pt('poker.builder.face') }}
          </button>
          <button type="button" class="btn btn-sm" :aria-pressed="view === 'back'" @click="view = 'back'">
            <Icon name="lucide:layers" /> {{ pt('poker.builder.back') }}
          </button>
        </div>
      </div>
      <div class="tools">
        <input
          ref="label"
          :value="current"
          class="field value"
          maxlength="6"
          autocomplete="off"
          :aria-label="pt('poker.builder.label', { n: at + 1, total })"
          :aria-invalid="flagged.has(at) || undefined"
          data-testid="poker-builder-label"
          @input="draft = setLabel(draft, at, ($event.target as HTMLInputElement).value)"
          @keydown="onLabelKey"
        />
        <div class="row">
          <button
            type="button"
            class="btn btn-sm"
            :disabled="at === 0"
            data-testid="poker-builder-earlier"
            @click="move(at - 1)"
          >
            <Icon name="lucide:arrow-left" /> {{ pt('poker.builder.earlier') }}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :disabled="at >= total - 1"
            data-testid="poker-builder-later"
            @click="move(at + 1)"
          >
            {{ pt('poker.builder.later') }} <Icon name="lucide:arrow-right" />
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :aria-disabled="!canRemove(draft)"
            data-testid="poker-builder-remove"
            @click="remove"
          >
            <Icon name="lucide:trash-2" /> {{ pt('poker.builder.remove') }}
          </button>
        </div>
        <p v-if="!canRemove(draft)" class="hint">{{ pt('poker.builder.removeMin') }}</p>
      </div>
    </div>

    <div class="strip-wrap">
      <DeckStrip
        ref="strip"
        :draft="draft"
        :at="at"
        :flagged="flagged"
        :next="next"
        @select="select"
        @move="move"
        @remove="remove"
        @edit="label?.focus()"
        @add="add"
      />
      <p v-if="undo" class="undo" data-testid="poker-builder-undo">
        {{ pt('poker.builder.removed', { card: undo.card }) }}
        <button type="button" class="btn btn-sm" @click="restore">
          <Icon name="lucide:undo-2" /> {{ pt('poker.builder.undo') }}
        </button>
      </p>
      <p class="hint">{{ pt('poker.builder.hint') }}</p>
    </div>

    <DeckOptions v-model="draft" />

    <div v-if="sentences.length" class="problems" role="alert" data-testid="poker-builder-problems">
      <p v-for="s in sentences" :key="s" class="problem"><Icon name="lucide:circle-alert" /> {{ s }}</p>
    </div>

    <template #footer>
      <div class="foot">
        <ToggleSwitch v-model="saveToTeam" plain :label="pt('poker.builder.team')" data-testid="poker-builder-team" />
        <button type="button" class="btn btn-primary use" data-testid="poker-builder-use" @click="use">
          <Icon name="lucide:check" /> {{ pt('poker.builder.use') }}
        </button>
      </div>
    </template>
    <DeckImport v-model:open="importing" @replace="importCards($event, true)" @add="importCards($event, false)" />
  </BaseDialog>
</template>

<style scoped>
.stage {
  display: grid;
  gap: var(--sp-4);
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
}
.preview {
  --poker-card-w: 96px;
  display: grid;
  gap: var(--sp-2);
  justify-items: center;
}
.tools,
.problems {
  display: grid;
  gap: var(--sp-2);
}
.value {
  inline-size: 8ch;
  text-align: center;
  font-weight: 700;
}
.row,
.face-back {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.hint {
  margin: var(--sp-1) 0 0;
  font-size: var(--fs-xs);
  color: var(--muted);
}
.undo {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  font-size: var(--fs-sm);
}
.problem {
  display: flex;
  gap: var(--sp-2);
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--danger);
}
.foot {
  display: grid;
  gap: var(--sp-3);
  inline-size: 100%;
}
.use {
  min-block-size: 48px;
  white-space: nowrap;
}
@media (min-width: 600px) {
  .foot {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
  }
}
@media (max-width: 599px) {
  .stage {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
  }
}
</style>
