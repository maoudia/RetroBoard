<script setup lang="ts" generic="T extends string">
import Segmented from '@retroboard/ui/Segmented.vue'
/**
 * One size control for the app (change hotfix-ux-wave8): the writing area (S, M, L) and the column width (narrow to full)
 * share this component, so both look and behave the same. Outlined rectangles, the selected one filled, equal cells.
 */
defineProps<{
  modelValue: T
  options: readonly T[]
  label: string
  optionLabel: (o: T) => string
  testid: (o: T) => string
  /** Inside a menu (the column popover): radio semantics instead of pressed buttons. */
  menu?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()
</script>

<template>
  <Segmented
    class="seg-rects size-pick"
    :label="label"
    :item-role="menu ? 'menuitemradio' : undefined"
    :model-value="modelValue"
    :options="options.map((o) => ({ value: o, name: optionLabel(o), title: optionLabel(o), testid: testid(o) }))"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #default="{ option }"><i class="rect" :class="option.value" aria-hidden="true" /></template>
  </Segmented>
</template>
