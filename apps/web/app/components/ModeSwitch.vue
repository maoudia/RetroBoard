<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
/**
 * Simple / Advanced (change simple-advanced-mode). One personal preference shared by the creation page,
 * the share dialog, the export dialog and the profile: it only decides which options are shown.
 */
const { t } = useT()
const settings = useSettingsStore()
</script>

<template>
  <Segmented
    class="mode"
    :label="t('mode.label')"
    :model-value="settings.s.uiMode"
    :options="
      segOptions(
        ['simple', 'advanced'] as const,
        (m) => t(`mode.${m}`),
        (m) => `mode-${m}`,
      )
    "
    data-testid="mode-switch"
    @update:model-value="settings.patch({ uiMode: $event })"
  >
    <template #default="{ option }">
      <Icon :name="option.value === 'simple' ? 'lucide:sparkles' : 'lucide:sliders-horizontal'" /> {{ option.label }}
    </template>
  </Segmented>
</template>

<style scoped>
/* Same segmented control as every other choice in the app (pick-seg in base.css): only its placement is local. */
.mode {
  width: fit-content;
  max-width: 100%;
  align-self: center;
  justify-self: center;
  margin-inline: auto;
  margin-block: var(--sp-2);
}
</style>
