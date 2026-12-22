<script setup lang="ts">
// Import tickets onto the board (change board-estimation-phase, S4): the paste, the file and the preview with row errors of the Jira import, with a board
// as the target. Everything happens in this page: nothing is sent to Jira, and what is imported is content, never logged.
import { decodeUtf8, IMPORT_MAX_INPUT, parseJiraInput } from '@retroboard/exporters'
import { DEFAULT_NOTE_MAX_LENGTH, LIMITS } from '@retroboard/domain'
import { parseStoryList, planTickets, TICKETS_COLUMN } from '@retroboard/application'
import { stashEstimates } from '~/estimation/ticket-estimates'

const { t } = useT()
const ui = useUiStore()
const board = useBoardStore()
const open = computed({
  get: () => ui.dialog === 'tickets',
  set: (v) => {
    if (!v && ui.dialog === 'tickets') ui.close()
  },
})

const PREVIEW_ROWS = 50
const text = ref('')
const html = ref('')
const fileName = ref('')
const column = ref<string | null>(null)
const dragging = ref(false)
const busy = ref(false)
const done = ref<{ added: number; updated: number } | null>(null)
const failure = ref<'full' | 'failed' | null>(null)

/**
 * The Jira parsers read a list copied from Jira, a CSV and links or keys. A list typed one ticket a line ("PAY-1 Pay by card", "Fix the build") is read
 * by the story-list parser, which keeps the titles the key parser leaves out.
 */
const read = computed(() => {
  if (!text.value.trim()) return null
  const result = parseJiraInput(text.value, {
    estimateColumn: column.value,
    ...(html.value ? { html: html.value } : {}),
  })
  const lines = result.source === 'keys' ? parseStoryList(text.value) : []
  const titled = lines.some((l) => l.title !== l.key) && !/https?:\/\//i.test(text.value)
  if (lines.length && (!result.stories.length || titled))
    return {
      ...result,
      stories: lines.map((l) => ({ key: l.key ?? null, title: l.title, estimate: null })),
      notices: [],
      lines: true,
    }
  return { ...result, lines: false }
})
const noteMax = computed(() => board.settings?.noteMaxLength ?? DEFAULT_NOTE_MAX_LENGTH)
const plan = computed(() =>
  read.value
    ? planTickets(
        read.value.stories,
        (board.snapshot?.notes ?? []).map((n) => ({ id: n.id, text: n.text })),
        board.noteCount,
        noteMax.value,
      )
    : null,
)
const rows = computed(() => {
  // Read only with a plan (see the template).
  return [
    ...plan.value!.add.map((text) => ({ text, state: 'new' as const })),
    ...plan.value!.edit.map((e) => ({ text: e.text, state: 'update' as const })),
  ].slice(0, PREVIEW_ROWS)
})
const total = computed(() => (plan.value ? plan.value.add.length + plan.value.edit.length : 0))
const canImport = computed(() => total.value > 0 && !busy.value && board.access.canSteer)

function reset() {
  text.value = ''
  html.value = ''
  fileName.value = ''
  column.value = null
  dragging.value = false
  done.value = null
  failure.value = null
}
watch(open, (now) => {
  if (!now) reset()
})

/** A paste takes the whole content: the plain text, and the table of the rich clipboard when there is one. */
function onPaste(e: ClipboardEvent) {
  const data = e.clipboardData
  if (!data) return
  e.preventDefault()
  text.value = data.getData('text/plain')
  html.value = data.getData('text/html')
  fileName.value = ''
  column.value = null
  done.value = null
}
function onType() {
  html.value = ''
  fileName.value = ''
  column.value = null
  done.value = null
}
/** A file is read as UTF-8 text, at most one character past the cap (the parser says the input is too large). */
async function readFile(file: File | undefined) {
  if (!file) return
  const bytes = new Uint8Array(await file.slice(0, IMPORT_MAX_INPUT * 4 + 1).arrayBuffer())
  text.value = decodeUtf8(bytes)
  html.value = ''
  fileName.value = file.name
  column.value = null
  done.value = null
}
const onFile = (e: Event) => readFile((e.target as HTMLInputElement).files?.[0])
function onDrop(e: DragEvent) {
  dragging.value = false
  void readFile(e.dataTransfer?.files?.[0])
}

/** The column the tickets land in, made when the board has none (it needs one of the 8 places). */
async function ticketsColumn(): Promise<string | null> {
  const find = () => board.columns.find((c) => c.title === TICKETS_COLUMN)?.id ?? null
  const have = find()
  if (have) return have
  const made = board.commands.addColumn({ title: TICKETS_COLUMN, subtitle: '', icon: 'target' })
  if (!made.ok) {
    failure.value = made.error === 'limit-reached' ? 'full' : 'failed'
    return null
  }
  // The column exists once the event is folded: wait for the board to show it (at most a few seconds).
  for (let i = 0; i < 50 && !find(); i++) await new Promise((r) => setTimeout(r, 100))
  return find()
}

async function run() {
  const p = plan.value
  if (!p || !canImport.value) return
  busy.value = true
  failure.value = null
  try {
    const id = p.add.length ? await ticketsColumn() : null
    if (p.add.length && !id) return
    if (id && !board.commands.publish(p.add.map((text) => ({ columnId: id, text }))).ok) {
      failure.value = 'failed'
      return
    }
    for (const e of p.edit) board.commands.editNote(e.id, e.text)
    if (board.roomId) stashEstimates(board.roomId, p.estimates)
    done.value = { added: p.add.length, updated: p.edit.length }
    text.value = ''
    html.value = ''
    fileName.value = ''
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('tickets.title')" width="560px" data-testid="tickets-dialog">
    <div
      class="import"
      :class="{ dragging }"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <p class="hint">{{ t('tickets.lead') }}</p>

      <label class="field-group" for="tickets-paste">{{ t('tickets.paste.label') }}</label>
      <textarea
        id="tickets-paste"
        v-model="text"
        class="field"
        rows="5"
        spellcheck="false"
        data-testid="tickets-paste"
        @paste="onPaste"
        @input="onType"
      />

      <label class="field-group" for="tickets-file">{{ t('tickets.file.label') }}</label>
      <input
        id="tickets-file"
        class="field"
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain"
        data-testid="tickets-file"
        @change="onFile"
      />
      <p class="hint">{{ fileName || t('tickets.file.drop') }}</p>

      <template v-if="read">
        <p v-if="read.lines" class="hint" data-testid="tickets-lines">{{ t('tickets.lines') }}</p>
        <p v-for="notice in read.notices" :key="notice" class="notice" role="status" data-testid="tickets-notice">
          {{ t(`tickets.notice.${notice}`) }}
        </p>

        <section
          v-if="plan && (rows.length || plan.same)"
          :aria-label="t('tickets.preview')"
          data-testid="tickets-preview"
        >
          <h3>{{ t('tickets.preview') }}</h3>
          <p class="hint" data-testid="tickets-counts">
            {{ t('tickets.counts', { added: plan.add.length, updated: plan.edit.length, same: plan.same }) }}
          </p>
          <p v-if="plan.over" class="notice" role="status" data-testid="tickets-over">
            {{ t('tickets.over', { over: plan.over, max: LIMITS.maxNotes }) }}
          </p>
          <p v-if="plan.cut" class="hint" data-testid="tickets-cut">{{ t('tickets.cut', { n: plan.cut }) }}</p>
          <ol class="rows" tabindex="0" :aria-label="t('tickets.preview')">
            <li v-for="(row, i) in rows" :key="i" :data-state="row.state" data-testid="tickets-row">
              <span class="name">{{ row.text }}</span>
              <span class="tag">{{ t(`tickets.row.${row.state}`) }}</span>
            </li>
          </ol>
          <p v-if="total > PREVIEW_ROWS" class="hint">{{ t('tickets.more', { n: total - PREVIEW_ROWS }) }}</p>
        </section>

        <section v-if="read.errors.length" :aria-label="t('tickets.errors')" data-testid="tickets-errors">
          <h3>{{ t('tickets.errors') }}</h3>
          <ul class="rows" tabindex="0" :aria-label="t('tickets.errors')">
            <li v-for="err in read.errors.slice(0, PREVIEW_ROWS)" :key="err.row" data-testid="tickets-error">
              {{ t('tickets.error.row', { row: err.row, reason: t(`tickets.reason.${err.reason}`) }) }}
            </li>
          </ul>
        </section>
      </template>

      <p v-if="done" class="notice" role="status" data-testid="tickets-done">
        {{ t('tickets.done', done) }}
      </p>
      <p v-if="failure" class="error" role="alert" data-testid="tickets-failure">
        {{ failure === 'full' ? t('tickets.column.full', { max: LIMITS.maxColumns }) : t('tickets.failed') }}
      </p>
    </div>
    <template #footer>
      <button class="btn btn-ghost" type="button" data-testid="tickets-cancel" @click="ui.close()">
        <Icon name="lucide:x" /> {{ t('common.close') }}
      </button>
      <button v-if="text" class="btn" type="button" data-testid="tickets-clear" @click="reset">
        <Icon name="lucide:eraser" /> {{ t('tickets.clear') }}
      </button>
      <button class="btn btn-primary" type="button" :disabled="!canImport" data-testid="tickets-go" @click="run">
        <Icon name="lucide:download" /> {{ t('tickets.go') }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
/* A list of rows (the preview, the errors) scrolls on its own after 16 rem, so a long import never pushes the buttons away. */
.import {
  display: grid;
  gap: var(--sp-1);
  outline-offset: var(--sp-1);
}
.import.dragging {
  outline: 2px dashed var(--accent);
}
.field-group,
.error {
  font-size: var(--fs-sm);
  font-weight: 600;
}
.field-group {
  margin-block-start: var(--sp-1);
}
h3 {
  margin: var(--sp-2) 0 0;
  font-size: var(--fs-md);
}
.hint,
.tag,
.error,
.notice {
  margin: 0;
  font-size: var(--fs-sm);
}
.hint,
.tag {
  color: var(--muted);
}
.notice {
  padding: var(--sp-1) var(--sp-2);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
}
.rows,
.rows li {
  display: flex;
  gap: var(--sp-1);
}
.rows {
  flex-direction: column;
  list-style: none;
  margin: 0;
  padding: 0;
  max-block-size: 16rem;
  overflow-y: auto;
}
.rows li {
  flex: none;
  flex-wrap: wrap;
  align-items: baseline;
  padding: var(--sp-1) var(--sp-2);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
}
.name {
  flex: 1 1 8rem;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}
</style>
