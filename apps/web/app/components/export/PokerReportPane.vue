<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import type { PokerSession } from '@retroboard/application'
import { acceptablePassword } from '@retroboard/crypto'
import { toEncryptedPokerReportHtml, toPokerReportHtml } from '@retroboard/exporters/poker'
import PokerReportView from '~/components/export/PokerReportView.vue'
import { pt } from '~/poker/strings'
import { fileName } from '~/utils/file-kind'
import type { StagedFile } from '~/utils/file-preview'
import { pokerLabels } from '~/utils/poker-export'

/** The estimation report as a destination of the Export dialog (change poker-in-retroboard, task 4.3), saved plain or sealed under a passphrase. Computed on this device. */
const props = defineProps<{ session: PokerSession; passphrase: string }>()
const emit = defineEmits<{ staged: [file: StagedFile] }>()
const { t } = useT()

async function file(): Promise<StagedFile | null> {
  const name = fileName(props.session.title, 'html', new Date(), 'report')
  if (!props.passphrase) return { name, content: toPokerReportHtml(props.session, pokerLabels), mime: 'text/html' }
  // A short passphrase is refused by the shared action: hand it the plain file to refuse.
  if (!acceptablePassword(props.passphrase)) return { name, content: '', mime: 'text/html' }
  return {
    name: name.replace(/\.html$/, '-encrypted.html'),
    content: await toEncryptedPokerReportHtml(props.session, pokerLabels, props.passphrase),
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
  <p class="muted small">{{ pt('poker.report.title') }}</p>
  <PokerReportView :session="session" />
  <Teleport to="body">
    <div v-if="printing" class="report-print"><PokerReportView :session="session" /></div>
  </Teleport>
</template>

<style scoped>
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
</style>
