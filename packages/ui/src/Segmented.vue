<script setup lang="ts" generic="T extends string | number">
/**
 * A short exclusive choice shown in full (2 to 4 options): a row of buttons, the current one filled. Without `modelValue` it is a row of
 * plain actions (a zoom stepper). `itemRole` turns the buttons into radios (a radio group) or menu radios (inside a menu).
 * Buttons, not Reka's radio group: the choices are plain buttons with `aria-pressed`, and Reka's group costs 12 kB gzip of the bundle budget.
 */
interface Option<V> {
  value: V
  label?: string
  /** The accessible name when the visible content is an icon. */
  name?: string
  title?: string
  testid?: string
  lang?: string
  disabled?: boolean
  class?: string
}
const props = defineProps<{
  label?: string
  options: readonly Option<T>[]
  modelValue?: T | null
  itemRole?: 'radio' | 'menuitemradio'
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()
const checked = (o: Option<T>) => (props.modelValue === undefined ? undefined : o.value === props.modelValue)
</script>

<template>
  <span class="pick-seg" :role="itemRole === 'radio' ? 'radiogroup' : 'group'" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      :role="itemRole"
      :class="[o.class, { on: checked(o) }]"
      :aria-pressed="itemRole ? undefined : checked(o)"
      :aria-checked="itemRole ? checked(o) : undefined"
      :aria-label="o.name"
      :title="o.title"
      :lang="o.lang"
      :disabled="disabled || o.disabled"
      :data-testid="o.testid"
      @click="emit('update:modelValue', o.value)"
    >
      <slot :option="o">{{ o.label }}</slot>
    </button>
  </span>
</template>
