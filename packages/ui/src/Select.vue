<script setup lang="ts" generic="T extends string | number">
/**
 * A choice among several options: the native `<select>`, so a phone shows its own picker and the keyboard works as everywhere.
 * The look is `select.field` (controls.css). `placeholder` is a disabled first option; every other attribute goes to the select.
 * Not built on Reka's menu: it costs 34 kB gzip of the bundle budget for a control the platform already provides.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  options: readonly { value: T; label: string }[]
  modelValue: T | ''
  /** The accessible name when no label wraps the select. */
  label?: string
  placeholder?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()
/** The DOM gives the value back as a string: find the option it came from, so a number stays a number. */
const pick = (e: Event) => {
  const raw = (e.target as HTMLSelectElement).value
  emit('update:modelValue', props.options.find((o) => String(o.value) === raw)?.value ?? (raw as T))
}
</script>

<template>
  <select class="field" v-bind="$attrs" :aria-label="label" :value="modelValue" :disabled="disabled" @change="pick">
    <option v-if="placeholder !== undefined" value="" disabled>{{ placeholder }}</option>
    <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
  </select>
</template>
