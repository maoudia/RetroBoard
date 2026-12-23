<script setup lang="ts">
// Import from Jira into a poker room (change jira-estimation-import, ADR-0043): paste what was copied in Jira, or open (or drop) the exported CSV, read the preview
// (what is new, what updates a story the list holds, which rows failed), map the estimate column once, and import. Everything happens in this page: nothing is sent to Jira.
import { decodeUtf8, IMPORT_MAX_INPUT, type ImportedStory, parseJiraInput, parseJiraSite } from '@retroboard/exporters'
import { isJiraSite, MAX_STORIES } from '@retroboard/domain'
import type { StoryView } from '~/poker/client'
import { deckToPropose, type ImportPlan, PREVIEW_ROWS, planImport, siteOf } from '~/poker/import'
import { pt } from '~/poker/strings'

/** What the room is told: the stories plan, and only the settings that change (undefined leaves one alone). */
export interface ImportRequest {
  readonly plan: ImportPlan
  readonly site?: string
  readonly field?: string
  readonly deck?: readonly string[]
}

const props = defineProps<{
  open: boolean
  stories: readonly StoryView[]
  deck: readonly string[]
  jiraSite: string | null
  estimateField: string | null
  /** No card was played yet: the deck proposed by the estimates is switched on by default. */
  fresh: boolean
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; import: [request: ImportRequest] }>()

const text = ref('')
const html = ref('')
const fileName = ref('')
const column = ref<string | null>(null)
const site = ref('')
const useDeck = ref(false)
const dragging = ref(false)

const result = computed(() =>
  text.value.trim()
    ? parseJiraInput(text.value, {
        estimateColumn: column.value ?? props.estimateField,
        ...(html.value ? { html: html.value } : {}),
      })
    : null,
)
const plan = computed(() => (result.value ? planImport(result.value.stories, props.stories) : null))
const proposal = computed(() => (result.value ? deckToPropose(result.value, props.deck) : null))
const siteOk = computed(() => site.value.trim() === '' || isJiraSite(parseJiraSite(site.value.trim())))
const canImport = computed(() => !!plan.value && plan.value.added + plan.value.updated > 0 && siteOk.value)
/** Read only under the preview, so with a plan. */
const shown = computed(() => plan.value!.rows.slice(0, PREVIEW_ROWS))
const deckName = computed(() =>
  // Read only under the deck toggle, so with a proposal.
  proposal.value!.kind === 'custom' ? pt('poker.deck.custom') : pt(`poker.deck.${proposal.value!.kind}`),
)

// The site the room holds, or the one the pasted links name, is offered once; a person's own edit is never overwritten.
watch(
  () => props.open,
  (open) => {
    if (open) site.value = props.jiraSite ?? ''
  },
  { immediate: true },
)
watch(result, (now) => {
  if (!site.value && now) site.value = siteOf(now.stories) ?? ''
  useDeck.value = props.fresh && proposal.value !== null
})

function reset() {
  text.value = ''
  html.value = ''
  fileName.value = ''
  column.value = null
  useDeck.value = false
  dragging.value = false
  site.value = props.jiraSite ?? ''
}
watch(
  () => props.open,
  (open) => {
    if (!open) reset()
  },
)

/** A paste takes the whole content: the plain text, and the table of the rich clipboard when there is one. */
function onPaste(e: ClipboardEvent) {
  const data = e.clipboardData
  if (!data) return
  e.preventDefault()
  text.value = data.getData('text/plain')
  html.value = data.getData('text/html')
  fileName.value = ''
  column.value = null
}
function onType() {
  html.value = ''
  fileName.value = ''
  column.value = null
}

/** A file is read as UTF-8 text, at most one character past the cap (the parser says the input is too large), and shown by its name. */
async function readFile(file: File | undefined) {
  if (!file) return
  const bytes = new Uint8Array(await file.slice(0, IMPORT_MAX_INPUT * 4 + 1).arrayBuffer())
  text.value = decodeUtf8(bytes)
  html.value = ''
  fileName.value = file.name
  column.value = null
}
const onFile = (e: Event) => readFile((e.target as HTMLInputElement).files?.[0])
function onDrop(e: DragEvent) {
  dragging.value = false
  void readFile(e.dataTransfer?.files?.[0])
}

function submit() {
  if (!plan.value || !canImport.value) return
  const wanted = siteOk.value && site.value.trim() ? parseJiraSite(site.value.trim()) : null
  const field = result.value?.estimateColumn ?? null
  emit('import', {
    plan: plan.value,
    ...(wanted && wanted !== props.jiraSite ? { site: wanted } : {}),
    ...(field && field !== props.estimateField ? { field } : {}),
    ...(proposal.value && useDeck.value ? { deck: proposal.value.cards } : {}),
  })
}
/** A row without a title or a key is not planned (see `titleOf`), so one of the two is there. */
const label = (s: ImportedStory) => s.title || s.key!
</script>

<template>
  <BaseDialog
    data-testid="poker-import-sheet"
    :open="open"
    :title="pt('poker.import.title')"
    width="560px"
    @update:open="emit('update:open', $event)"
  >
    <div
      class="import"
      :class="{ dragging }"
      data-testid="poker-import"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <p class="hint">{{ pt('poker.import.lead') }}</p>

      <label class="field-group" for="poker-import-paste">{{ pt('poker.import.paste.label') }}</label>
      <textarea
        id="poker-import-paste"
        v-model="text"
        class="field"
        rows="5"
        spellcheck="false"
        data-testid="poker-import-paste"
        @paste="onPaste"
        @input="onType"
      />
      <p class="hint">{{ pt('poker.import.paste.hint') }}</p>

      <label class="field-group" for="poker-import-file">{{ pt('poker.import.file.label') }}</label>
      <input
        id="poker-import-file"
        class="field"
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain"
        data-testid="poker-import-file"
        @change="onFile"
      />
      <p class="hint">{{ fileName ? fileName : pt('poker.import.drop') }}</p>

      <label class="field-group" for="poker-import-site">{{ pt('poker.import.site.label') }}</label>
      <input
        id="poker-import-site"
        v-model="site"
        class="field"
        type="url"
        inputmode="url"
        autocomplete="off"
        spellcheck="false"
        placeholder="https://team.atlassian.net"
        :aria-invalid="!siteOk"
        :aria-describedby="siteOk ? 'poker-import-site-hint' : 'poker-import-site-error'"
        data-testid="poker-import-site"
      />
      <p id="poker-import-site-hint" class="hint">{{ pt('poker.import.site.hint') }}</p>
      <p v-if="!siteOk" id="poker-import-site-error" class="error" role="alert" data-testid="poker-import-site-error">
        {{ pt('poker.import.site.error') }}
      </p>

      <template v-if="result">
        <p
          v-for="notice in result.notices"
          :key="notice"
          class="callout"
          role="status"
          data-testid="poker-import-notice"
        >
          {{ pt(`poker.import.notice.${notice}`) }}
        </p>

        <template v-if="result.columns.length">
          <label class="field-group" for="poker-import-column">{{ pt('poker.import.column.label') }}</label>
          <select
            id="poker-import-column"
            class="field"
            :value="result.estimateColumn ?? ''"
            data-testid="poker-import-column"
            @change="column = ($event.target as HTMLSelectElement).value"
          >
            <option v-if="result.estimateColumn === null" value="">{{ pt('poker.import.column.none') }}</option>
            <option v-for="name in result.columns.filter((c) => c)" :key="name" :value="name">{{ name }}</option>
          </select>
          <p class="hint">{{ pt('poker.import.column.hint') }}</p>
        </template>

        <section
          v-if="plan && plan.rows.length"
          :aria-label="pt('poker.import.preview')"
          data-testid="poker-import-preview"
        >
          <h3>{{ pt('poker.import.preview') }}</h3>
          <p class="counts" data-testid="poker-import-counts">
            {{ pt('poker.import.counts', { added: plan.added, updated: plan.updated }) }}
          </p>
          <p v-if="plan.over" class="callout" role="status" data-testid="poker-import-over">
            {{ pt('poker.import.over', { over: plan.over, max: MAX_STORIES }) }}
          </p>
          <ol class="rows">
            <li v-for="(row, i) in shown" :key="i" :data-state="row.state" data-testid="poker-import-row">
              <span v-if="row.story.key" class="key">{{ row.story.key }}</span>
              <span class="name">{{ label(row.story) }}</span>
              <span v-if="row.story.type" class="muted">{{ row.story.type }}</span>
              <span v-if="row.story.estimate !== null" class="muted">{{
                pt('poker.stories.prior', { card: row.story.estimate })
              }}</span>
              <span class="tag">{{ pt(`poker.import.state.${row.state}`) }}</span>
            </li>
          </ol>
          <p v-if="plan.rows.length > PREVIEW_ROWS" class="hint">
            {{ pt('poker.import.more', { n: plan.rows.length - PREVIEW_ROWS }) }}
          </p>
        </section>

        <section v-if="result.errors.length" :aria-label="pt('poker.import.errors')" data-testid="poker-import-errors">
          <h3>{{ pt('poker.import.errors') }}</h3>
          <ul class="rows">
            <li v-for="err in result.errors.slice(0, PREVIEW_ROWS)" :key="err.row" data-testid="poker-import-error">
              {{ pt('poker.import.error.row', { row: err.row, reason: pt(`poker.import.reason.${err.reason}`) }) }}
            </li>
          </ul>
          <p v-if="result.errors.length > PREVIEW_ROWS" class="hint">
            {{ pt('poker.import.more', { n: result.errors.length - PREVIEW_ROWS }) }}
          </p>
        </section>

        <ToggleSwitch
          v-if="proposal"
          v-model="useDeck"
          plain
          row-testid="poker-import-deck"
          data-testid="poker-import-deck-use"
          :label="pt('poker.import.deck', { deck: deckName, cards: proposal.cards.join(' ') })"
        />
      </template>

      <div class="row">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="!canImport"
          data-testid="poker-import-go"
          @click="submit"
        >
          <Icon name="lucide:download" /> {{ pt('poker.import.go') }}
        </button>
        <button v-if="text" type="button" class="btn" data-testid="poker-import-clear" @click="reset">
          <Icon name="lucide:eraser" /> {{ pt('poker.import.clear') }}
        </button>
        <button type="button" class="btn" data-testid="poker-import-cancel" @click="emit('update:open', false)">
          <Icon name="lucide:x" /> {{ pt('poker.import.cancel') }}
        </button>
      </div>
    </div>
  </BaseDialog>
</template>

<style scoped>
.import {
  display: grid;
  gap: var(--sp-1);
}
.import.dragging {
  outline: 2px dashed var(--accent);
  outline-offset: var(--sp-1);
}
.field-group {
  font-size: var(--fs-sm);
  font-weight: 600;
  margin-block-start: var(--sp-1);
}
h3 {
  margin: var(--sp-2) 0 0;
  font-size: var(--fs-md);
}
.hint,
.counts {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.error {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--text);
  font-weight: 600;
}
.rows {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-1);
  max-block-size: 16rem;
  overflow-y: auto;
}
.rows li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--sp-1);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  padding: var(--sp-1) var(--sp-2);
}
.rows li[data-state='over'] {
  opacity: 0.6;
}
.key {
  font-weight: 700;
  font-size: var(--fs-sm);
}
.name {
  overflow-wrap: anywhere;
  flex: 1 1 8rem;
  min-inline-size: 0;
}
.muted,
.tag {
  font-size: var(--fs-sm);
  color: var(--muted);
}
.check {
  display: flex;
  gap: var(--sp-2);
  align-items: flex-start;
  min-block-size: var(--tap);
  font-size: var(--fs-sm);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-block-start: var(--sp-2);
}
</style>
