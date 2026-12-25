<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import type { Report } from '@retroboard/application'
import { toEncryptedReportHtml, toReportHtml } from '@retroboard/exporters'
import { acceptablePassword } from '@retroboard/crypto'
import { td } from '~/i18n'
import { fileName } from '~/utils/file-kind'
import type { StagedFile } from '~/utils/file-preview'

/**
 * The retro report as a destination of the Export dialog (change export-consolidation, task 3.1). Computed on this
 * device from the board; nothing is sent anywhere.
 */
const props = defineProps<{ report: Report; actionsOnly: boolean; passphrase: string }>()
const emit = defineEmits<{ staged: [file: StagedFile] }>()
const { t } = useT()
const board = useBoardStore()

/** With a passphrase the file decrypts itself in any browser; without one it is the plain report. */
async function file(): Promise<StagedFile | null> {
  const name = fileName(
    board.settings?.title ?? '',
    'html',
    new Date(),
    [props.actionsOnly ? 'actions' : '', 'report'].filter(Boolean).join('-'),
  )
  const o = { actionsOnly: props.actionsOnly }
  if (!props.passphrase) return { name, content: toReportHtml(props.report, td, o), mime: 'text/html' }
  // A short passphrase is refused by the shared action: hand it the plain file to refuse.
  if (!acceptablePassword(props.passphrase)) return { name, content: '', mime: 'text/html' }
  return {
    name: name.replace(/\.html$/, '-encrypted.html'),
    content: await toEncryptedReportHtml(props.report, td, props.passphrase, undefined, o),
    mime: 'text/html',
    opaque: true,
    encrypted: true,
  }
}

/** Prints only the report: a copy outside the dialog, the rest of the page hidden by print CSS. */
const printing = ref(false)
async function print() {
  printing.value = true
  document.documentElement.dataset.print = 'report'
  await nextTick()
  window.print()
  delete document.documentElement.dataset.print
  printing.value = false
}
</script>

<template>
  <div class="acts">
    <ExportAction
      kind="html"
      primary
      :label="t('report.download')"
      :build="file"
      :passphrase="passphrase"
      data-testid="report-download"
      @staged="emit('staged', $event)"
    />
    <Button data-testid="report-print" @click="print"> <Icon name="lucide:printer" /> {{ t('report.print') }} </Button>
  </div>
  <RotiVote v-if="!actionsOnly" />
  <ReportView :report="report" :actions-only="actionsOnly" />
  <Teleport to="body">
    <div v-if="printing" class="report-print"><ReportView :report="report" :actions-only="actionsOnly" /></div>
  </Teleport>
</template>

<style scoped>
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
</style>
