<script setup lang="ts">
import { VAULT_FILE_MAX_BYTES } from '@retroboard/sync'
import { lastOpenedLabel } from '~/utils/relative-time'

/**
 * The sealed vault file (change sync-ux, group 4). `path` is the "A file I save myself" choice of the sheet; `panel` is the part of
 * Preferences > Sync that saves the vault as one `.rbv` file (share sheet or download), shows when the last one was saved (a hint,
 * never an error) and opens one: pick the file, type the password or the recovery key, and the boards are merged into this device.
 */
const props = defineProps<{ variant: 'path' | 'panel' }>()
const { t, locale } = useT()
const vault = useVaultStore()
const { push } = useToasts()

const input = ref<HTMLInputElement | null>(null)
const secret = ref('')
const useKey = ref(false)
const lastLine = computed(() =>
  vault.lastBackup
    ? t('sync.file.last', { time: lastOpenedLabel(vault.lastBackup, Date.now(), locale.value) })
    : t('sync.file.never'),
)

function pick() {
  input.value?.click()
}
async function picked(event: Event) {
  const el = event.target as HTMLInputElement
  const file = el.files?.[0]
  el.value = ''
  if (!file) return
  if (file.size > VAULT_FILE_MAX_BYTES) {
    vault.error = 'sync.error.file.large'
    return
  }
  await vault.chooseFile(new Uint8Array(await file.arrayBuffer()))
}
async function save() {
  const outcome = await vault.exportFile()
  if (outcome && outcome !== 'cancelled') push(t('sync.file.saved'), 'ok')
}
async function open() {
  const value = secret.value.trim()
  if (!value || vault.busy) return
  if (await vault.openFile(useKey.value ? { recoveryKey: value } : { password: value })) {
    secret.value = ''
    push(t('sync.file.opened'), 'ok')
  }
}
function cancel() {
  secret.value = ''
  vault.cancelFile()
}
</script>

<template>
  <template v-if="props.variant === 'path'">
    <button class="path" type="button" :disabled="vault.busy" data-testid="sync-path-file" @click="pick">
      <Icon name="lucide:file-lock" /><span
        ><strong>{{ t('sync.path.file.title') }}</strong
        ><small>{{ t('sync.path.file.why') }}</small></span
      >
    </button>
    <input
      ref="input"
      class="visually-hidden"
      type="file"
      tabindex="-1"
      aria-hidden="true"
      data-testid="sync-file-input"
      @change="picked"
    />
  </template>

  <section v-else class="stack" data-testid="sync-file">
    <h4>{{ t('sync.file.title') }}</h4>
    <p class="muted small">{{ t('sync.file.lead') }}</p>

    <form v-if="vault.fileReady" class="stack" data-testid="sync-file-form" @submit.prevent="open">
      <label class="lbl"
        >{{ useKey ? t('sync.recoveryKey') : t('sync.password') }}
        <input
          v-model="secret"
          class="field"
          :type="useKey ? 'text' : 'password'"
          :autocomplete="useKey ? 'off' : 'current-password'"
          :spellcheck="false"
          data-testid="sync-file-secret"
        />
      </label>
      <div class="row">
        <button
          class="btn btn-primary btn-sm"
          type="submit"
          :disabled="vault.busy || !secret.trim()"
          data-testid="sync-file-open"
        >
          <Icon name="lucide:lock-open" /> {{ t('sync.file.open.button') }}
        </button>
        <button
          class="btn btn-ghost btn-sm"
          type="button"
          data-testid="sync-file-switch"
          @click="
            useKey = !useKey
            secret = ''
          "
        >
          <Icon name="lucide:key-round" /> {{ useKey ? t('sync.unlock.password') : t('sync.unlock.recovery') }}
        </button>
        <button class="btn btn-ghost btn-sm" type="button" data-testid="sync-file-cancel" @click="cancel">
          <Icon name="lucide:x" /> {{ t('common.cancel') }}
        </button>
      </div>
    </form>

    <template v-else>
      <div class="row">
        <button
          v-if="vault.connected"
          class="btn btn-sm"
          type="button"
          :disabled="vault.busy"
          data-testid="sync-file-save"
          @click="save"
        >
          <Icon name="lucide:file-down" /> {{ t('sync.file.save') }}
        </button>
        <button class="btn btn-sm" type="button" :disabled="vault.busy" data-testid="sync-file-pick" @click="pick">
          <Icon name="lucide:file-up" /> {{ t('sync.file.pick') }}
        </button>
      </div>
      <input
        ref="input"
        class="visually-hidden"
        type="file"
        tabindex="-1"
        aria-hidden="true"
        data-testid="sync-file-input"
        @change="picked"
      />
      <p v-if="vault.connected" class="muted small" data-testid="sync-file-last">{{ lastLine }}</p>
    </template>
  </section>
</template>

<style scoped>
.stack {
  display: grid;
  gap: var(--sp-2);
}
h4 {
  font-size: var(--fs-md);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.small {
  font-size: var(--fs-sm);
}
.warn {
  color: var(--danger);
}
.path {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  inline-size: 100%;
  min-block-size: 44px;
  padding: var(--sp-3);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface2);
  color: var(--text);
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.path:hover:not(:disabled) {
  background: var(--accent-soft);
  border-color: var(--accent);
}
.path:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.path :deep(svg) {
  flex: none;
  font-size: var(--fs-2xl);
  color: var(--accent);
}
.path span {
  display: grid;
  gap: 2px;
}
.path small {
  color: var(--muted);
  font-size: var(--fs-sm);
}
</style>
