<script setup lang="ts">
import { buildReport, type PokerSession } from '@retroboard/application'
import { MIN_PASSWORD_LENGTH } from '@retroboard/crypto'
import {
  toActionsCsv,
  toAgentsBundle,
  toDocHtml,
  toPlainText,
  toRagJsonl,
  toRagMarkdown,
  toSheetsTsv,
  toSlack,
  toSqlite,
} from '@retroboard/exporters'
import BackupPane from '~/components/export/BackupPane.vue'
import RepoPane from '~/components/export/RepoPane.vue'
import ReportPane from '~/components/export/ReportPane.vue'
import { boardEstimation } from '~/estimation/report'
import { td } from '~/i18n'
import type { ExportDest } from '~/stores/ui'
import { exportLabels, toCsv, toJson, toMarkdown } from '~/utils/export'
import type { PokerExportSource } from '~/utils/poker-export'
import { generatePassphrase } from '~/utils/passphrase'
import { FILE_KINDS, type FileKind, fileName } from '~/utils/file-kind'
import type { StagedFile } from '~/utils/file-preview'
import { isSlackWebhook, postToSlack } from '~/utils/slack-webhook'
import { trendsFor } from '~/utils/trends'
const { t } = useT()
/** A poker room gives its session: the dialog then exports the estimation, not a board (task 4.2). */
const props = defineProps<{ poker?: PokerExportSource }>()
/** "Include who voted what" (poker): off for every export, and off again after each one. */
const voters = ref(false)
const field = ref('')
const isPoker = computed(() => !!props.poker)
/** The poker writers and words load with the first room that opens the dialog: boards and every other page never pay for them. */
const PokerExportExtras = defineAsyncComponent(() => import('~/components/export/PokerExportExtras.vue'))
const PokerReportPane = defineAsyncComponent(() => import('~/components/export/PokerReportPane.vue'))
const kit = shallowRef<typeof import('~/utils/poker-export') | null>(null)
watch(
  () => props.poker,
  async (p) => {
    if (p && !kit.value) kit.value = await import('~/utils/poker-export')
  },
  { immediate: true },
)
const pt = (key: string, params?: Record<string, string | number>): string => kit.value?.pt(key as never, params) ?? ''
const pokerLabels = (key: string, params?: Record<string, string | number>): string =>
  key.startsWith('poker.') ? pt(key, params) : td(key, params)

/**
 * The Export door (changes export-hub and export-consolidation): everything about the board in front of the person, by
 * destination (files, Jira, Confluence / Google Docs, Google Sheets, Slack, AI agents, the report, a repository, a backup),
 * with "actions only" as a filter and an optional passphrase on the files. Everything is computed on this device; nothing
 * goes through the relay.
 */
const ui = useUiStore()
const board = useBoardStore()
const estimation = useEstimationStore()
const team = useTeamStore()
const { push } = useToasts()
const actions = useExportAction()
const open = computed({
  get: () => ui.dialog === 'export',
  set: (v) => {
    if (!v && ui.dialog === 'export') ui.close()
  },
})

const DESTS = [
  { id: 'files', icon: 'lucide:file-down' },
  { id: 'jira', icon: 'lucide:square-kanban' },
  { id: 'docs', icon: 'lucide:file-text' },
  { id: 'sheets', icon: 'lucide:sheet' },
  { id: 'slack', icon: 'lucide:message-square' },
  { id: 'agents', icon: 'lucide:bot' },
  { id: 'estimates', icon: 'lucide:layers' },
  { id: 'report', icon: 'lucide:file-chart-column' },
  { id: 'repo', icon: 'lucide:folder-git-2' },
  { id: 'backup', icon: 'lucide:hard-drive' },
] as const
/** Simple: the files and the report. Advanced: every destination, the filter and the passphrase (change simple-advanced-mode). */
const advanced = computed(() => useSettingsStore().s.uiMode === 'advanced')
const dests = computed(() =>
  DESTS.filter(
    (d) =>
      (!isPoker.value || (d.id !== 'repo' && d.id !== 'backup' && d.id !== 'estimates')) &&
      (d.id !== 'estimates' || Object.keys(estimation.estimates).length > 0) &&
      (advanced.value || d.id === 'files' || d.id === 'report' || d.id === 'estimates'),
  ),
)
const dest = ref<ExportDest>('files')
const passphrase = ref('')
/** A generated passphrase is shown, so that it can be written down before the file is saved. */
const shown = ref(false)
const generate = () => {
  passphrase.value = generatePassphrase()
  shown.value = true
}
watch(advanced, (a) => {
  if (!a && dest.value !== 'report') dest.value = 'files'
})
// A door that leads to one destination ("Save a board file") names it; the dialog otherwise reopens where it was left.
watch(
  open,
  (v) => {
    if (!v) {
      passphrase.value = ''
      shown.value = false
      voters.value = false
      return
    }
    if (ui.exportDest) dest.value = advanced.value || ui.exportDest === 'report' ? ui.exportDest : 'files'
    ui.exportDest = null
  },
  { immediate: true },
)

const only = ref(false)
/** Jira is actions already, and a backup is the whole board. */
const filterable = computed(() =>
  isPoker.value
    ? true
    : advanced.value && dest.value !== 'jira' && dest.value !== 'backup' && dest.value !== 'estimates',
)
const actionsOnly = computed(() => filterable.value && only.value)

/** Docs and Slack only copy: a clipboard is not encrypted, so they offer no passphrase. */
const sealable = computed(
  () => dest.value === 'report' || (advanced.value && dest.value !== 'docs' && dest.value !== 'slack'),
)
const secret = computed(() => (sealable.value ? passphrase.value : ''))

const title = computed(() => props.poker?.title ?? board.settings?.title ?? '')
const report = computed(() =>
  open.value && board.snapshot
    ? buildReport(board.snapshot, new Date(), trendsFor(team.ws, board.roomId ?? '', board.snapshot), estimated.value)
    : null,
)
/** The estimation, with the field name the person typed and "Estimates only" applied. */
const session = computed<PokerSession | null>(() => {
  if (!open.value || !props.poker || !kit.value) return null
  const s = props.poker.build(voters.value)
  const named = { ...s, estimateField: field.value.trim() || s.estimateField }
  return actionsOnly.value ? kit.value.estimatesOnly(named) : named
})
/** A card by person was asked for once: it is not asked for again (the file or the clip already holds it). */
/** A destination's hint and how-to: a room has its own words where the board's talk of actions and a podium. */
const say = (part: 'hint' | 'how', id: string) =>
  (isPoker.value ? kit.value?.say(`${part}.${id}`) : null) ?? td(`exportHub.${id}.${part}`)
const spent = () => {
  voters.value = false
}
const o = computed(() => ({ actionsOnly: actionsOnly.value }))
/** The estimation the board holds, for the formats that carry it (none for a poker room, which has its own). */
const estimated = computed(() => (isPoker.value ? null : boardEstimation(estimation.state, board.snapshot)))
/** The board, or its actions alone for the exporters that read the whole snapshot. */
const subset = computed(() => {
  const s = board.snapshot
  return s && actionsOnly.value ? { ...s, columns: [], notes: [], groups: [] } : s
})
const name = (kind: FileKind, qualifier = '') =>
  fileName(
    title.value,
    kind,
    new Date(),
    [qualifier, actionsOnly.value && qualifier !== 'actions' ? (isPoker.value ? 'estimates' : 'actions') : '']
      .filter(Boolean)
      .join('-'),
  )
const file =
  (kind: FileKind, content: () => string | Uint8Array, qualifier = '') =>
  (): StagedFile => {
    const built = { name: name(kind, qualifier), content: content(), mime: FILE_KINDS[kind].mime }
    spent()
    return built
  }

const markdown = computed(() => {
  if (session.value) return kit.value!.toPokerMarkdown(session.value, pokerLabels)
  const r = report.value! // Read only while the preview is shown, which needs the board.
  const s = board.snapshot!
  return actionsOnly.value
    ? toPlainText(r, td, o.value)
    : toMarkdown(s, { date: new Date(), labels: exportLabels, estimation: estimated.value })
})
const csv = () =>
  session.value
    ? kit.value!.toPokerCsv(session.value, pokerLabels)
    : actionsOnly.value
      ? toActionsCsv(board.snapshot!)
      : toCsv(board.snapshot!, exportLabels, estimated.value)

/** What the selected destination produces, for the preview and the buttons. */
const preview = computed(() => {
  const p = session.value
  if (p) {
    switch (dest.value) {
      case 'jira':
        return kit.value!.toPokerCsv(p, pokerLabels)
      case 'docs':
        return kit.value!.toPokerDocHtml(p, pokerLabels)
      case 'sheets':
        return kit.value!.toPokerTsv(p, pokerLabels)
      case 'slack':
        return kit.value!.toPokerSlack(p, pokerLabels)
      case 'agents':
        return kit.value!.toPokerAgents(p)
      default:
        return markdown.value
    }
  }
  const r = report.value!
  const s = board.snapshot!
  switch (dest.value) {
    case 'jira':
      return toActionsCsv(s)
    case 'docs':
      return toDocHtml(r, td, o.value)
    case 'sheets':
      return toSheetsTsv(r, td, o.value)
    case 'slack':
      return toSlack(r, td, o.value)
    case 'agents':
      return toAgentsBundle(r, o.value)
    default:
      return markdown.value
  }
})

/** What the copy button of a document-like destination puts on the clipboard: Docs gets rich text with a plain twin. */
const clip = () => {
  const p = session.value
  const text = p ? kit.value!.toPokerText(p, pokerLabels) : ''
  const made = p
    ? dest.value === 'docs'
      ? { text, html: preview.value }
      : { text: dest.value === 'files' ? text : preview.value }
    : dest.value === 'docs'
      ? { text: toPlainText(report.value!, td, o.value), html: preview.value }
      : { text: preview.value }
  spent()
  return made
}

// File preview before saving (export-hub, task 2.3): a file button stages the exact file, "Save" writes it.
const staged = ref<StagedFile | null>(null)
function saveStaged() {
  const f = staged.value
  if (f && actions.save(f)) staged.value = null
}
watch([dest, open, actionsOnly, passphrase], () => {
  staged.value = null
})

// Slack webhook (export-hub, task 3.1): optional, typed here, kept in this device's settings only.
const settings = useSettingsStore()
const webhook = ref(settings.s.slackWebhook)
watch(webhook, (v) => settings.patch({ slackWebhook: v.trim() }))
const webhookValid = computed(() => isSlackWebhook(webhook.value))
const posting = ref(false)
async function postSlack() {
  posting.value = true
  const r = await postToSlack(webhook.value, preview.value)
  spent()
  posting.value = false
  push(t(`exportHub.slack.post.${r}`), r === 'sent' ? 'ok' : 'warn')
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('exportHub.title')" width="900px">
    <ModeSwitch />
    <div class="hub">
      <nav class="dests" :aria-label="t('exportHub.destinations')">
        <button
          v-for="d in dests"
          :key="d.id"
          type="button"
          class="dest"
          :aria-pressed="dest === d.id"
          :data-testid="d.id === 'report' ? 'export-report' : `export-dest-${d.id}`"
          @click="dest = d.id"
        >
          <Icon :name="d.icon" /><span
            ><strong>{{
              d.id === 'report' ? (isPoker ? pt('poker.export.reportName') : t('report.open')) : td(`exportHub.${d.id}`)
            }}</strong
            ><small class="muted">{{ say('hint', d.id) }}</small></span
          >
        </button>
      </nav>

      <section class="pane">
        <FilePreview v-if="staged" :file="staged" @save="saveStaged" @back="staged = null" />
        <!-- Kept mounted behind the preview: "Back" finds the chosen format and typed values again. -->
        <div v-show="!staged" class="stack">
          <label v-if="filterable" class="only">
            <CheckPill
              v-model="only"
              :label="isPoker ? pt('poker.export.estimatesOnly') : t('exportHub.actionsOnly')"
              data-testid="export-actions-only"
            />
          </label>
          <PokerExportExtras
            v-if="isPoker && session"
            v-model:voters="voters"
            v-model:field="field"
            :dest="dest"
            :session="session"
            :placeholder="poker!.field"
          />
          <div v-if="sealable" class="pass">
            <label for="export-pass">{{ t('exportHub.passphrase') }}</label>
            <input
              id="export-pass"
              v-model="passphrase"
              class="field"
              :type="shown ? 'text' : 'password'"
              autocomplete="off"
              aria-describedby="export-pass-hint"
              data-testid="export-passphrase"
            />
            <button type="button" class="btn" data-testid="export-passphrase-generate" @click="generate">
              <Icon name="lucide:key-round" /> {{ t('exportHub.passphrase.generate') }}
            </button>
            <p id="export-pass-hint" class="muted small">
              {{ t('exportHub.passphrase.hint', { n: MIN_PASSWORD_LENGTH }) }}
            </p>
          </div>

          <PokerReportPane
            v-if="dest === 'report' && session"
            :session="session"
            :passphrase="secret"
            @staged="staged = $event"
          />
          <ReportPane
            v-else-if="dest === 'report' && report"
            :report="report"
            :actions-only="actionsOnly"
            :passphrase="secret"
            @staged="staged = $event"
          />
          <RepoPane
            v-else-if="dest === 'repo' && subset && !isPoker"
            :title="title"
            :markdown="markdown"
            :json="toJson(subset, actionsOnly ? null : estimated)"
            :actions-only="actionsOnly"
            :passphrase="secret"
            @staged="staged = $event"
          />
          <LazyEstimationExportPane
            v-else-if="dest === 'estimates' && !isPoker"
            :passphrase="secret"
            @staged="staged = $event"
          />
          <BackupPane v-else-if="dest === 'backup' && !isPoker" :passphrase="secret" @staged="staged = $event" />
          <template v-else-if="board.snapshot || session">
            <div class="acts">
              <template v-if="dest === 'files'">
                <ExportAction
                  kind="md"
                  primary
                  :label="t('export.md')"
                  :build="file('md', () => preview)"
                  :passphrase="secret"
                  data-testid="export-md"
                  @staged="staged = $event"
                />
                <ExportAction
                  kind="csv"
                  :label="t('export.csv')"
                  :build="file('csv', csv)"
                  :passphrase="secret"
                  data-testid="export-csv"
                  @staged="staged = $event"
                />
                <ExportAction
                  v-if="advanced"
                  kind="json"
                  :label="t('export.json')"
                  :build="
                    file('json', () =>
                      session ? kit!.toPokerJson(session) : toJson(subset!, actionsOnly ? null : estimated),
                    )
                  "
                  :passphrase="secret"
                  data-testid="export-json"
                  @staged="staged = $event"
                />
                <ExportAction
                  v-if="advanced && !isPoker"
                  kind="sqlite"
                  :label="t('export.sqlite')"
                  :build="file('sqlite', () => toSqlite(subset!, new Date()))"
                  :passphrase="secret"
                  data-testid="export-sqlite"
                  @staged="staged = $event"
                />
                <ExportAction
                  kind="copy"
                  :label="isPoker ? pt('poker.export.copyCard') : t('export.copy')"
                  :build="clip"
                />
              </template>
              <template v-else-if="dest === 'jira'">
                <ExportAction
                  kind="csv"
                  primary
                  :label="t('export.actionsCsv')"
                  :build="file('csv', () => preview, isPoker ? 'jira' : 'actions')"
                  :passphrase="secret"
                  data-testid="export-actions"
                  @staged="staged = $event"
                />
              </template>
              <template v-else>
                <ExportAction
                  kind="copy"
                  primary
                  :label="td(`exportHub.${dest}.copy`)"
                  :build="clip"
                  :data-testid="`export-copy-${dest}`"
                />
                <ExportAction
                  v-if="dest === 'sheets'"
                  kind="tsv"
                  :label="t('exportHub.download')"
                  :build="file('tsv', () => preview)"
                  :passphrase="secret"
                  data-testid="export-sheets-file"
                  @staged="staged = $event"
                />
                <template v-if="dest === 'agents'">
                  <ExportAction
                    kind="md"
                    :label="t('exportHub.download')"
                    :build="file('md', () => preview, 'for-ai')"
                    :passphrase="secret"
                    data-testid="export-agents-file"
                    @staged="staged = $event"
                  />
                  <ExportAction
                    kind="jsonl"
                    :label="t('exportHub.rag.jsonl')"
                    :build="file('jsonl', () => toRagJsonl(subset!, new Date()), 'chunks')"
                    :passphrase="secret"
                    data-testid="export-rag-jsonl"
                    @staged="staged = $event"
                  />
                  <ExportAction
                    kind="md"
                    :label="t('exportHub.rag.md')"
                    :build="file('md', () => toRagMarkdown(subset!, new Date()), 'sections')"
                    :passphrase="secret"
                    data-testid="export-rag-md"
                    @staged="staged = $event"
                  />
                </template>
              </template>
            </div>

            <p class="muted small">{{ say('how', dest) }}</p>
            <!-- The board file moved: said for one release (change export-consolidation), then removed. -->
            <p v-if="advanced && dest === 'files' && !isPoker && board.canUseBoardFile()" class="muted small">
              <button class="link" type="button" data-testid="export-moved-boardfile" @click="dest = 'backup'">
                {{ t('exportHub.moved') }}
              </button>
            </p>
            <!-- Docs preview: the HTML that will be pasted, in a frame without script or same-origin access. -->
            <iframe
              v-if="dest === 'docs'"
              class="preview doc"
              sandbox=""
              referrerpolicy="no-referrer"
              :srcdoc="preview"
              :title="t('exportHub.previewLabel')"
              data-testid="export-preview"
            />
            <pre
              v-else
              class="preview"
              tabindex="0"
              role="region"
              :aria-label="t('exportHub.previewLabel')"
              data-testid="export-preview"
              >{{ preview }}</pre>

            <div v-if="advanced && dest === 'slack'" class="webhook">
              <label for="slack-webhook"
                ><strong>{{ t('exportHub.slack.webhook') }}</strong></label
              >
              <p class="muted small">{{ t('exportHub.slack.webhook.hint') }}</p>
              <input
                id="slack-webhook"
                v-model="webhook"
                class="field"
                type="password"
                autocomplete="off"
                spellcheck="false"
                placeholder="https://hooks.slack.com/services/..."
                :aria-invalid="webhook !== '' && !webhookValid"
                :aria-describedby="webhook !== '' && !webhookValid ? 'slack-webhook-err' : undefined"
                data-testid="slack-webhook"
              />
              <p v-if="webhook !== '' && !webhookValid" id="slack-webhook-err" class="small err" role="alert">
                {{ t('exportHub.slack.webhook.invalid') }}
              </p>
              <span class="acts">
                <button
                  class="btn"
                  type="button"
                  :disabled="!webhookValid || posting"
                  data-testid="slack-post"
                  @click="postSlack"
                >
                  <Icon name="lucide:send" /> {{ t('exportHub.slack.post') }}
                </button>
                <button v-if="webhook" class="btn" type="button" data-testid="slack-forget" @click="webhook = ''">
                  <Icon name="lucide:eraser" /> {{ t('exportHub.slack.forget') }}
                </button>
              </span>
            </div>
          </template>
          <p
            v-if="!isPoker && board.access.role !== 'participant'"
            class="after small muted"
            data-testid="export-after"
          >
            {{ t('destroy.afterExport') }}
            <button class="link" type="button" data-testid="export-destroy" @click="ui.open('destroy')">
              {{ t('options.destroyBtn') }}
            </button>
          </p>
        </div>
      </section>
    </div>
  </BaseDialog>
</template>

<style scoped>
.hub {
  display: grid;
  grid-template-columns: minmax(12rem, 16rem) 1fr;
  gap: 1rem;
  min-height: 0;
}
@media (max-width: 600px) {
  .hub {
    grid-template-columns: 1fr;
  }
}
.dests {
  display: grid;
  gap: 0.3rem;
  align-content: start;
}
.dest {
  display: flex;
  gap: 0.6rem;
  align-items: flex-start;
  padding: 0.55rem 0.65rem;
  text-align: left;
  border: 1px solid var(--border);
  border-radius: var(--r-control);
  background: var(--surface);
  color: inherit;
  cursor: pointer;
  font: inherit;
}
.dest span {
  display: grid;
}
.dest small {
  font-size: var(--fs-xs);
}
.dest[aria-pressed='true'] {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.pane {
  display: grid;
  gap: 0.7rem;
  align-content: start;
  min-width: 0;
}
.only {
  display: inline-flex;
  gap: 0.4rem;
  align-items: center;
  font-weight: 600;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
.preview {
  max-height: 34vh;
  overflow: auto;
  margin: 0;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--border);
  border-radius: var(--r-control);
  background: var(--bg);
  font-size: var(--fs-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.preview.doc {
  width: 100%;
  height: 34vh;
  color-scheme: light;
  background: Canvas;
}
.webhook {
  display: grid;
  gap: 0.4rem;
  padding-top: 0.7rem;
  border-top: 1px solid var(--border);
}
.err {
  color: var(--danger);
}
.after {
  padding-top: 0.6rem;
  border-top: 1px solid var(--border);
}
.link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--accent);
  text-decoration: underline;
  cursor: pointer;
  font: inherit;
  font-weight: 600;
}
.stack {
  display: grid;
  gap: var(--sp-3);
  min-width: 0;
}
.pass {
  display: grid;
  gap: var(--sp-1);
  font-size: var(--fs-sm);
  font-weight: 600;
}
.pass .small {
  font-weight: 400;
}
</style>
