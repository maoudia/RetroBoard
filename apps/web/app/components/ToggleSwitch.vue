<script setup lang="ts">
/**
 * The one on/off control of the app (feedback-wave-4, design-system-components 3.1): the `Toggle` primitive of packages/ui with an
 * optional icon. Attributes such as data-testid land on the switch itself so tests and assistive technologies talk to it.
 */
import Toggle from '@retroboard/ui/Toggle.vue'
defineOptions({ inheritAttrs: false })
defineProps<{
  label: string
  hint?: string
  icon?: string
  disabled?: boolean
  /** In a settings list: no padding or hover, the row layout is the list's. */ plain?: boolean
  /** Class and test id of the row itself (the attributes go to the switch). */ rowClass?: string
  rowTestid?: string
}>()
const model = defineModel<boolean>({ default: false })
</script>

<template>
  <Toggle
    v-bind="$attrs"
    v-model="model"
    :label="label"
    :hint="hint"
    :disabled="disabled"
    :plain="plain"
    :row-class="rowClass"
    :row-testid="rowTestid"
  >
    <template v-if="icon" #icon><Icon :name="icon" /></template>
  </Toggle>
</template>
