<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { FILE_KINDS, type FileKind } from '~/utils/file-kind'
import type { Clip } from '~/utils/export-action'
import type { StagedFile } from '~/utils/file-preview'

/**
 * The one export button (change export-consolidation, task 2.1): a file or a copy. A file is built, sealed under the
 * passphrase when one is given, then shown in the preview (`staged`) or saved at once (`direct`). A native button, so the
 * keyboard path is the same everywhere.
 */
const props = defineProps<{
  kind: FileKind | 'copy'
  label: string
  /** Builds the file or the clip; null: nothing to give (the caller says why). */
  build: () => StagedFile | Clip | null | Promise<StagedFile | Clip | null>
  primary?: boolean
  small?: boolean
  direct?: boolean
  disabled?: boolean
  passphrase?: string
}>()
const emit = defineEmits<{ staged: [file: StagedFile] }>()
const actions = useExportAction()
const busy = ref(false)
const icon = computed(() => (props.kind === 'copy' ? 'lucide:copy' : FILE_KINDS[props.kind].icon))

async function run() {
  if (busy.value) return
  busy.value = true
  try {
    const built = await props.build()
    if (!built) return
    if ('text' in built) {
      await actions.copy(built)
      return
    }
    const file = await actions.protect(built, props.passphrase)
    if (!file) return
    if (props.direct) actions.save(file)
    else emit('staged', file)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Button
    :variant="primary ? 'primary' : 'secondary'"
    :size="small ? 'sm' : 'md'"
    :disabled="disabled || busy"
    :aria-busy="busy || undefined"
    @click="run"
  >
    <Icon :name="icon" /> {{ label }}
  </Button>
</template>
