<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
import { acceptablePassword } from '@retroboard/crypto'
import { toRepoSnippet } from '@retroboard/exporters'
import { FILE_KINDS, fileName } from '~/utils/file-kind'
import type { StagedFile } from '~/utils/file-preview'

/**
 * Repository export (change export-destinations-v2): a Markdown or JSON file to commit, and the commands that commit it.
 * The page pushes nothing and holds no token.
 */
const props = defineProps<{ title: string; markdown: string; json: string; actionsOnly: boolean; passphrase: string }>()
const emit = defineEmits<{ staged: [file: StagedFile] }>()
const { t } = useT()

const format = ref<'md' | 'json'>('md')
const content = computed(() => (format.value === 'md' ? props.markdown : props.json))
const name = computed(() => fileName(props.title, format.value, new Date(), props.actionsOnly ? 'actions' : ''))
/** The name the file is saved under: a passphrase seals it. */
const savedName = computed(() =>
  acceptablePassword(props.passphrase) ? `${name.value}.${FILE_KINDS.sealed.ext}` : name.value,
)
const snippet = computed(() => toRepoSnippet(savedName.value))
const file = (): StagedFile => ({ name: name.value, content: content.value, mime: FILE_KINDS[format.value].mime })
</script>

<template>
  <Segmented
    :label="t('exportHub.repo.format')"
    :model-value="format"
    :options="
      segOptions(
        ['md', 'json'] as const,
        (v) => (v === 'md' ? 'Markdown' : 'JSON'),
        (v) => `repo-format-${v}`,
      )
    "
    @update:model-value="format = $event"
  />
  <div class="acts">
    <ExportAction
      :kind="format"
      primary
      :label="t('exportHub.repo.save')"
      :build="file"
      :passphrase="passphrase"
      data-testid="export-repo"
      @staged="emit('staged', $event)"
    />
  </div>
  <p class="muted small">{{ t('exportHub.repo.how') }}</p>
  <pre
    class="preview"
    tabindex="0"
    role="region"
    :aria-label="t('exportHub.previewLabel')"
    data-testid="export-preview"
    >{{ content }}</pre>
  <p class="muted small">{{ t('exportHub.repo.snippet') }}</p>
  <pre
    class="preview snippet"
    tabindex="0"
    role="region"
    :aria-label="t('exportHub.repo.snippet')"
    data-testid="repo-snippet"
    >{{ snippet }}</pre>
  <div class="acts">
    <ExportAction
      kind="copy"
      :label="t('exportHub.repo.copy')"
      :build="() => ({ text: snippet })"
      data-testid="repo-snippet-copy"
    />
  </div>
</template>

<style scoped>
.pick-seg {
  justify-self: start;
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
.preview {
  max-height: 24vh;
  overflow: auto;
  margin: 0;
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--border);
  border-radius: var(--r-control);
  background: var(--bg);
  font-size: var(--fs-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.snippet {
  max-height: none;
}
</style>
