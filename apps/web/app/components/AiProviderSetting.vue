<script setup lang="ts">
import { isLocalUrl, LOCAL_URL_DEFAULT } from '@retroboard/application'

/**
 * Consent for a local AI provider (change local-ai-companion): off by default, the person picks Chrome's on-device
 * model or a server on this machine. The panel says where board content goes; it never names a remote service.
 */
const { t } = useT()
const settings = useSettingsStore()
const { port } = useLlm()
const IDS = ['', 'chrome', 'local'] as const
const status = ref<'idle' | 'checking' | 'ok' | 'no'>('idle')
const urlOk = computed(() => !settings.s.aiUrl.trim() || isLocalUrl(settings.s.aiUrl.trim()))

async function check() {
  status.value = 'checking'
  status.value = port.value && (await port.value.available().catch(() => false)) ? 'ok' : 'no'
}
function pick(id: (typeof IDS)[number]) {
  settings.patch({ aiProvider: id })
  status.value = 'idle'
  if (id) void check()
}
</script>

<template>
  <div class="ai" data-testid="ai-setting">
    <div class="line">
      <span
        ><strong>{{ t('profile.ai') }}</strong
        ><small class="muted">{{ t('profile.ai.hint') }}</small></span
      >
      <span class="pick-seg" role="group" :aria-label="t('profile.ai')">
        <button
          v-for="id in IDS"
          :key="id"
          type="button"
          :class="{ on: settings.s.aiProvider === id }"
          :aria-pressed="settings.s.aiProvider === id"
          :data-testid="`ai-${id || 'off'}`"
          @click="pick(id)"
        >
          {{ t(`profile.ai.${id || 'off'}` as never) }}
        </button>
      </span>
    </div>
    <label v-if="settings.s.aiProvider === 'local'" class="line url">
      <span
        ><strong>{{ t('profile.ai.url') }}</strong
        ><small class="muted">{{ t('profile.ai.url.hint') }}</small></span
      >
      <input
        class="field"
        type="url"
        :value="settings.s.aiUrl"
        :placeholder="LOCAL_URL_DEFAULT"
        :aria-invalid="!urlOk"
        data-testid="ai-url"
        @change="
          settings.patch({ aiUrl: ($event.target as HTMLInputElement).value.trim() })
          check()
        "
      />
    </label>
    <p v-if="!urlOk" class="warn" role="alert" data-testid="ai-url-error">{{ t('profile.ai.url.invalid') }}</p>
    <p v-else-if="status !== 'idle'" class="muted status" role="status" data-testid="ai-status">
      {{ t(`profile.ai.status.${status}` as never) }}
    </p>
  </div>
</template>

<style scoped>
.status,
.warn {
  margin: 0;
  font-size: var(--fs-sm);
}
.warn {
  color: var(--danger, currentColor);
}
</style>
