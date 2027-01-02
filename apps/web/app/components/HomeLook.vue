<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import Dial from '@retroboard/ui/Dial.vue'
import IconButton from '@retroboard/ui/IconButton.vue'
import Segmented from '@retroboard/ui/Segmented.vue'
import { MATERIALS, clock, isNight } from '~/utils/look'
import { segOptions } from '~/utils/segments'

/** The knobs of the home page (change home-look): the hour, the colour and the depth of the pages of the brand, on this device only. */
const { t } = useT()
const { look, set, reset } = useLook()
const surprise = () =>
  set({
    material: MATERIALS[Math.floor(Math.random() * MATERIALS.length)]!,
    hour: Math.round(Math.random() * 96) / 4,
    hue: Math.round(Math.random() * 72) * 5,
    depth: 0.2 + Math.round(Math.random() * 16) / 20,
  })
</script>

<template>
  <Dropdown align="end">
    <template #trigger="{ toggle, open }">
      <IconButton
        :label="t('look.title')"
        aria-haspopup="true"
        :aria-expanded="open"
        data-testid="btn-look"
        @click="toggle"
      >
        <Icon name="lucide:sliders-horizontal" />
      </IconButton>
    </template>
    <div class="look" role="group" :aria-label="t('look.title')" data-testid="look-panel">
      <strong>{{ t('look.title') }}</strong>
      <Segmented
        :label="t('look.material')"
        :model-value="look.material"
        :options="
          segOptions(
            MATERIALS,
            (m) => t(`look.material.${m}`),
            (m) => `look-${m}`,
          )
        "
        @update:model-value="set({ material: $event })"
      />
      <div class="look-dials">
        <Dial
          :model-value="look.hour"
          endless
          :max="24"
          :step="0.25"
          :label="t('look.hour')"
          :value="clock(look.hour)"
          tone="oklch(0.76 0.16 68)"
          data-testid="look-hour"
          @update:model-value="set({ hour: $event })"
          ><Icon :name="isNight(look.hour) ? 'lucide:moon' : 'lucide:sun'"
        /></Dial>
        <Dial
          :model-value="look.hue"
          endless
          :max="360"
          :step="5"
          :label="t('look.hue')"
          :value="`${look.hue}°`"
          :tone="`oklch(0.66 0.18 ${(258 + look.hue) % 360})`"
          data-testid="look-hue"
          @update:model-value="set({ hue: $event })"
          ><Icon name="lucide:palette"
        /></Dial>
        <Dial
          :model-value="look.depth"
          :max="1"
          :step="0.05"
          :label="t('look.depth')"
          :value="`${Math.round(look.depth * 100)} %`"
          data-testid="look-depth"
          @update:model-value="set({ depth: $event })"
          ><Icon name="lucide:layers-2"
        /></Dial>
      </div>
      <LocaleSwitch named test-prefix="look-" />
      <div class="look-acts">
        <Button size="sm" data-testid="look-surprise" @click="surprise"
          ><Icon name="lucide:dices" /> {{ t('look.surprise') }}</Button
        >
        <Button size="sm" variant="ghost" data-testid="look-reset" @click="reset"
          ><Icon name="lucide:rotate-ccw" /> {{ t('look.reset') }}</Button
        >
      </div>
      <small>{{ t('look.hint') }}</small>
    </div>
  </Dropdown>
</template>
