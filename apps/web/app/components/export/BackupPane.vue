<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { toJson } from '@retroboard/exporters'
import { fileName } from '~/utils/file-kind'
import type { StagedFile } from '~/utils/file-preview'

/**
 * Backup (changes export-consolidation 3.1 and export-destinations-v2): a file to keep in any drive folder. The board
 * file restores the board into the same link; the JSON copy is for keeping and reading elsewhere.
 */
const props = defineProps<{ passphrase: string }>()
const emit = defineEmits<{ staged: [file: StagedFile] }>()
const { t } = useT()
const board = useBoardStore()
const { push } = useToasts()

const fileInput = ref<HTMLInputElement | null>(null)
async function boardFile(): Promise<StagedFile | null> {
  const text = await board.exportBoardFile()
  return text
    ? {
        name: fileName(board.settings?.title ?? '', 'retro', new Date()),
        content: text,
        mime: 'application/octet-stream',
        opaque: true,
        encrypted: true,
      }
    : null
}
async function restore(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const added = await board.importBoardFile(await file.text())
  if (added === null) push(t('boardFile.invalid'), 'warn')
  else push(t('boardFile.restored', { n: added }), 'ok')
}
const jsonCopy = (): StagedFile | null =>
  board.snapshot
    ? {
        name: fileName(board.settings?.title ?? '', 'json', new Date(), 'backup'),
        content: toJson(board.snapshot),
        mime: 'application/json',
      }
    : null
</script>

<template>
  <p class="muted small">{{ t('exportHub.backup.how') }}</p>
  <div v-if="board.canUseBoardFile()" class="block">
    <strong><Icon name="lucide:file-lock" /> {{ t('boardFile.export') }}</strong>
    <p class="muted small">{{ t('boardFile.exportHint') }}</p>
    <span class="acts">
      <ExportAction
        kind="retro"
        primary
        :label="t('boardFile.export')"
        :build="boardFile"
        data-testid="export-retro"
        @staged="emit('staged', $event)"
      />
      <Button data-testid="import-retro" @click="fileInput?.click()">
        <Icon name="lucide:file-up" /> {{ t('boardFile.import') }}
      </Button>
    </span>
    <input
      ref="fileInput"
      type="file"
      accept=".retro,application/json"
      class="visually-hidden"
      tabindex="-1"
      aria-hidden="true"
      data-testid="import-retro-input"
      @change="restore"
    />
  </div>
  <div class="block">
    <p class="muted small">{{ t('exportHub.backup.json.hint') }}</p>
    <span class="acts">
      <ExportAction
        kind="json"
        :label="t('exportHub.backup.json')"
        :build="jsonCopy"
        :passphrase="props.passphrase"
        data-testid="export-backup-json"
        @staged="emit('staged', $event)"
      />
    </span>
  </div>
</template>

<style scoped>
.block {
  display: grid;
  gap: var(--sp-2);
  padding-top: var(--sp-3);
  border-top: 1px solid var(--border);
}
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
</style>
