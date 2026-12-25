<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { type PairingCode, formatPairingCode, parsePairingCode, PAIRING_HASH } from '@retroboard/application'
import { pairingChannelOpener } from '~/adapters/pairing/pairing-channel'
import {
  type PairingGrant,
  type PairingHandle,
  type PairingProgress,
  joinPairing,
} from '~/adapters/pairing/pairing-flow'
import { createMemoryVaultTarget } from '~/adapters/sync/vault-file'

/**
 * "Another device of mine" (change sync-ux, group 5): type or scan the code shown by the device that has the boards. Typing is
 * a first-class path, for a device with no camera or no QR reader.
 */
const { t } = useT()
const vault = useVaultStore()
const ui = useUiStore()
const config = useRuntimeConfig()

const text = ref('')
const invalid = ref(false)
const progress = ref<PairingProgress | null>(null)
const grant = ref<PairingGrant | null>(null)
let handle: PairingHandle | null = null

const state = computed(() => {
  const p = progress.value
  if (!p) return ''
  if (p.stage === 'failed') return t(`sync.pair.error.${p.problem}` as never)
  if (p.stage === 'transfer' && p.total) return t('sync.pair.state.progress', { done: p.done ?? 0, total: p.total })
  return t(`sync.pair.state.${p.stage}` as never)
})
const busy = computed(
  () => progress.value !== null && progress.value.stage !== 'done' && progress.value.stage !== 'failed',
)
/** A scanned QR holds a link whose fragment is the code. */
const fromScan = (value: string): string | null => {
  const at = value.indexOf(PAIRING_HASH)
  const code = at < 0 ? null : parsePairingCode(value.slice(at + PAIRING_HASH.length))
  return code ? formatPairingCode(code) : null
}

function connect() {
  const code: PairingCode | null = parsePairingCode(text.value)
  invalid.value = !code
  if (!code || busy.value) return
  handle?.close()
  grant.value = null
  const iceServers = String(config.public.iceServers ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }))
  handle = joinPairing({
    code,
    open: pairingChannelOpener({ wsUrl: String(config.public.wsUrl ?? ''), location: window.location, iceServers }),
    staging: createMemoryVaultTarget(),
    adopt: (g, copy) => vault.adoptPaired(copy, g.key, g.vaultId),
    onGrant: (g) => {
      grant.value = g
    },
    onProgress: (p) => {
      progress.value = p
    },
  })
}
function scanned(value: string) {
  text.value = value
  connect()
}
// A code that came by the camera application of the phone, through the QR link.
onMounted(() => {
  if (!ui.pairCode) return
  const code = ui.pairCode
  ui.pairCode = ''
  scanned(code)
})
onBeforeUnmount(() => handle?.close())
</script>

<template>
  <form class="join" data-testid="pair-join" @submit.prevent="connect">
    <p class="muted small">{{ t('sync.pair.join.lead') }}</p>
    <label class="lbl"
      >{{ t('sync.pair.input') }}
      <input
        v-model="text"
        class="field"
        type="text"
        autocomplete="off"
        autocapitalize="none"
        :spellcheck="false"
        :aria-invalid="invalid"
        data-testid="pair-input"
        @input="invalid = false"
      />
    </label>
    <p v-if="invalid" class="warn small" role="alert" data-testid="pair-invalid">{{ t('sync.pair.invalid') }}</p>
    <div class="row">
      <Button variant="primary" type="submit" :disabled="busy || !text.trim()" data-testid="pair-connect">
        <Icon name="lucide:link" /> {{ t('sync.pair.connect') }}
      </Button>
      <JoinScanner
        button-class="btn"
        :parse="fromScan"
        :label="t('sync.pair.scan')"
        :hint="t('sync.pair.scan.hint')"
        :other="t('sync.pair.scan.wrong')"
        @found="scanned"
      />
    </div>
    <p class="state" role="status" aria-live="polite" data-testid="pair-state" :data-stage="progress?.stage">
      {{ state }}
    </p>
    <p v-if="progress?.stage === 'done' && grant" class="muted small" data-testid="pair-carry">
      {{
        t(
          grant.kind === 'folder'
            ? 'sync.pair.carry.folder'
            : grant.kind === 'onedrive'
              ? 'sync.pair.carry.onedrive'
              : 'sync.pair.carry.place',
          { name: grant.name },
        )
      }}
    </p>
  </form>
</template>

<style scoped>
.join {
  display: grid;
  gap: var(--sp-2);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  align-items: center;
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
.warn {
  color: var(--danger);
}
.state {
  margin: 0;
  font-weight: var(--fw-semi);
}
.state:empty {
  display: none;
}
</style>
