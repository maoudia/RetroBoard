<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { type PairingCode, formatPairingCode, newPairingCode, pairingHash } from '@retroboard/application'
import { randomBytes } from '@retroboard/crypto'
import { pairingChannelOpener } from '~/adapters/pairing/pairing-channel'
import { type PairingHandle, type PairingProgress, hostPairing } from '~/adapters/pairing/pairing-flow'

/**
 * "Add another device" (change sync-ux, group 5): a code shown as a QR and as words, then the exchange with the device that
 * typed it. The code works once, for two minutes; the vault key leaves this device only sealed to that device.
 */
const { t } = useT()
const vault = useVaultStore()
const config = useRuntimeConfig()

const code = ref<PairingCode | null>(null)
const progress = ref<PairingProgress | null>(null)
let handle: PairingHandle | null = null

const link = computed(() => (code.value ? `${window.location.origin}/boards${pairingHash(code.value)}` : ''))
const state = computed(() => {
  const p = progress.value
  if (!p) return ''
  if (p.stage === 'failed') return t(`sync.pair.error.${p.problem}` as never)
  if (p.stage === 'transfer' && p.total) return t('sync.pair.state.progress', { done: p.done ?? 0, total: p.total })
  return t(`sync.pair.state.${p.stage}` as never)
})
const over = computed(() => progress.value?.stage === 'done' || progress.value?.stage === 'failed')

function stop() {
  handle?.close()
  handle = null
}
function cancel() {
  stop()
  code.value = null
  progress.value = null
}
async function start() {
  cancel()
  const host = await vault.pairingHost()
  if (!host) return
  const next = newPairingCode(randomBytes)
  code.value = next
  const iceServers = String(config.public.iceServers ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }))
  handle = hostPairing({
    code: next,
    open: pairingChannelOpener({ wsUrl: String(config.public.wsUrl ?? ''), location: window.location, iceServers }),
    ...host,
    onProgress: (p) => {
      progress.value = p
    },
  })
}
onBeforeUnmount(stop)
</script>

<template>
  <section class="pair" data-testid="pair-host">
    <h4>{{ t('sync.pair.title') }}</h4>
    <div v-if="!code">
      <Button size="sm" data-testid="pair-add" @click="start">
        <Icon name="lucide:smartphone" /> {{ t('sync.pair.add') }}
      </Button>
    </div>
    <template v-else>
      <template v-if="progress?.stage === 'waiting'">
        <p class="muted small">{{ t('sync.pair.host.lead') }}</p>
        <QrCode :value="link" :label="t('sync.pair.qr')" :size="160" />
        <p class="code" data-testid="pair-code">{{ formatPairingCode(code) }}</p>
        <p class="muted small">{{ t('sync.pair.once') }}</p>
      </template>
      <p class="state" role="status" aria-live="polite" data-testid="pair-state" :data-stage="progress?.stage">
        {{ state }}
      </p>
      <div class="row">
        <Button size="sm" v-if="over" data-testid="pair-again" @click="start">
          <Icon name="lucide:refresh-cw" /> {{ t('sync.pair.again') }}
        </Button>
        <Button variant="ghost" size="sm" data-testid="pair-cancel" @click="cancel">
          <Icon name="lucide:x" /> {{ t(over ? 'common.close' : 'common.cancel') }}
        </Button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.pair {
  display: grid;
  gap: var(--sp-2);
  justify-items: start;
}
h4 {
  font-size: var(--fs-md);
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
.code {
  margin: 0;
  font-family: var(--f-mono);
  font-size: var(--fs-lg);
  font-weight: var(--fw-bold);
  user-select: all;
}
.state {
  margin: 0;
  font-weight: var(--fw-semi);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
</style>
