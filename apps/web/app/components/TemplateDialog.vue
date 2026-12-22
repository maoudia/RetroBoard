<script setup lang="ts">
import { getTemplate, localizeTemplate } from '@retroboard/domain'
import { templateMapping, votesSetAside } from '@retroboard/application'
const { t, locale } = useT()
const ui = useUiStore()
const board = useBoardStore()
const theme = useThemeStore()
const open = computed({
  get: () => ui.dialog === 'template',
  set: (v) => {
    if (!v && ui.dialog === 'template') ui.close()
  },
})
const picked = ref<string | null>(null)
const confirm = ref(false)
watch(open, (v) => {
  if (v) picked.value = board.settings?.templateId ?? null
})

/** The button is disabled without a pick. */
function apply() {
  if (board.noteCount > 0) {
    confirm.value = true
    return
  }
  send('wipe')
}
function send(mode: 'wipe' | 'migrate') {
  if (!picked.value) return
  board.commands.applyTemplate(picked.value, locale.value, mode)
  confirm.value = false
  ui.close()
}
/** Which old columns land in each new column when the notes are kept. */
const mapping = computed(() => {
  const tpl = picked.value ? getTemplate(picked.value) : undefined
  if (!tpl) return []
  return templateMapping(
    board.columns.map((c) => c.title),
    localizeTemplate(tpl, locale.value).columns.map((c) => c.title),
  )
})
/** Votes the new format would set aside because the new column does not vote. */
const setAside = computed(() => {
  const tpl = picked.value ? getTemplate(picked.value) : undefined
  const snap = board.snapshot
  if (!tpl || !snap) return 0
  return (
    votesSetAside(
      snap,
      tpl.columns.map((c) => c.votable !== false),
    ) ?? 0
  )
})
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('template.title')" width="780px">
    <TemplatePicker v-model="picked" :theme-id="theme.themeId" />
    <template #footer>
      <button class="btn btn-ghost" type="button" @click="ui.close()">
        <Icon name="lucide:x" /> {{ t('common.cancel') }}
      </button>
      <button
        class="btn btn-primary"
        type="button"
        :disabled="!picked || picked === board.settings?.templateId"
        data-testid="template-apply"
        @click="apply"
      >
        <Icon name="lucide:check" /> {{ t('common.apply') }}
      </button>
    </template>
    <BaseDialog v-model:open="confirm" :title="t('template.choice.title')" width="520px">
      <p class="muted">{{ t('template.choice.msg') }}</p>
      <p v-if="setAside > 0" class="muted" role="status" data-testid="template-votes-set-aside">
        {{ t('template.choice.setAside', { n: setAside }) }}
      </p>
      <ul class="map" data-testid="template-mapping" :aria-label="t('template.choice.mapping')">
        <li v-for="r in mapping" :key="r.to">
          <span class="from">{{ r.from.length ? r.from.join(' + ') : t('template.choice.empty') }}</span>
          <Icon name="lucide:arrow-right" aria-hidden="true" />
          <strong>{{ r.to }}</strong>
        </li>
      </ul>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="confirm = false">
          <Icon name="lucide:x" /> {{ t('common.cancel') }}
        </button>
        <button
          class="btn btn-danger"
          type="button"
          data-testid="confirm"
          :title="t('template.confirm.msg')"
          @click="send('wipe')"
        >
          <Icon name="lucide:eraser" /> {{ t('template.confirm.ok') }}
        </button>
        <button class="btn btn-primary" type="button" data-testid="template-migrate" @click="send('migrate')">
          <Icon name="lucide:arrow-right-left" /> {{ t('template.choice.migrate') }}
        </button>
      </template>
    </BaseDialog>
  </BaseDialog>
</template>

<style scoped>
.map {
  display: grid;
  gap: 0.35rem;
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
}
.map li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: var(--surface2);
}
.map .from {
  color: var(--muted);
}
</style>
