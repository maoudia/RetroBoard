<script setup lang="ts">
// The estimates of the board as a destination of the Export dialog (change board-estimation-phase, task 1.4): "Estimates for Jira" (a CSV keyed by
// issue key, the estimate under the field name asked once), the table to paste, and a Markdown table. Computed on this device; nothing is sent anywhere.
import { jiraRows, ticketRows } from '@retroboard/application'
import { toEstimatesMarkdown, toJiraCsv, toJiraTable } from '@retroboard/exporters'
import { fileName } from '~/utils/file-kind'
import type { Clip } from '~/utils/export-action'
import type { StagedFile } from '~/utils/file-preview'
import { safeStorage } from '~/utils/storage'

const emit = defineEmits<{ staged: [file: StagedFile] }>()
const props = defineProps<{ passphrase: string }>()
const { t } = useT()
const board = useBoardStore()
const estimation = useEstimationStore()

const FIELD_KEY = 'retroboard:estimate-field'
const field = ref(safeStorage.get<string>(FIELD_KEY, 'Story Points'))
watch(field, (v) => safeStorage.set(FIELD_KEY, v.trim()))
// The summary's Export button leads here to hand over the decided tickets: "Estimates only" starts on.
const only = ref(true)

const rows = computed(() => {
  const e = estimation.state
  const s = board.snapshot
  return s && e
    ? ticketRows({ columns: s.columns, notes: s.notes, estimates: e.estimates, flags: e.flags, queue: e.queue })
    : []
})
const jira = computed(() => jiraRows(rows.value))
const name = computed(() => field.value.trim() || 'Story Points')
const csv = computed(() => toJiraCsv(jira.value.stories, name.value))
const markdown = computed(() =>
  toEstimatesMarkdown(
    rows.value,
    {
      ticket: t('estimate.export.col.ticket'),
      title: t('estimate.export.col.title'),
      estimate: t('estimate.export.col.estimate'),
      state: (s) => t(`estimate.state.${s}` as 'estimate.state.open'),
    },
    only.value,
  ),
)
const staged = (kind: 'csv' | 'md', content: string, qualifier: string) => (): StagedFile => ({
  name: fileName(board.settings?.title ?? '', kind, new Date(), qualifier),
  content,
  mime: kind === 'csv' ? 'text/csv' : 'text/markdown',
})
const table = (): Clip => {
  const { html, text } = toJiraTable(jira.value.stories, name.value)
  return { html, text }
}
const count = computed(() => rows.value.filter((r) => r.estimate !== null).length)
</script>

<template>
  <div class="est-export" data-testid="export-estimates">
    <p v-if="!count" class="muted" data-testid="estimates-none">{{ t('estimate.export.none') }}</p>
    <template v-else>
      <p class="muted" data-testid="estimates-counts">{{ t('estimate.export.counts', { n: count }) }}</p>
      <p v-if="jira.withoutKey" class="muted" role="status" data-testid="estimates-nokey">
        {{ t('estimate.export.nokey', { n: jira.withoutKey }) }}
      </p>
      <p v-if="jira.nonNumeric.length" class="muted" role="status" data-testid="estimates-nonnumeric">
        {{ t('estimate.export.nonnumeric', { cards: jira.nonNumeric.join(', ') }) }}
      </p>
      <label class="field-group" for="estimate-field">{{ t('estimate.export.field') }}</label>
      <input id="estimate-field" v-model="field" class="field" maxlength="80" data-testid="estimates-field" />
      <div class="acts">
        <ExportAction
          kind="csv"
          primary
          :label="t('estimate.export.csv')"
          :build="staged('csv', csv, 'estimates')"
          :passphrase="props.passphrase"
          data-testid="export-estimates-csv"
          @staged="emit('staged', $event)"
        />
        <ExportAction
          kind="copy"
          :label="t('estimate.export.copyTable')"
          :build="table"
          data-testid="export-estimates-copy"
        />
      </div>
      <ToggleSwitch v-model="only" plain :label="t('estimate.export.onlyEstimated')" data-testid="estimates-only" />
      <div class="acts">
        <ExportAction
          kind="md"
          :label="t('estimate.export.md')"
          :build="staged('md', markdown, 'estimates')"
          :passphrase="props.passphrase"
          data-testid="export-estimates-md"
          @staged="emit('staged', $event)"
        />
      </div>
      <pre class="preview" tabindex="0" :aria-label="t('estimate.export.csv')" data-testid="estimates-preview">{{
        csv
      }}</pre>
    </template>
  </div>
</template>

<style scoped>
.est-export {
  display: grid;
  gap: var(--sp-2);
}
.muted {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.preview {
  margin: 0;
  max-block-size: 14rem;
  overflow: auto;
  padding: var(--sp-2);
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: var(--surface);
  font-size: var(--fs-xs);
  white-space: pre;
}
</style>
