<script setup lang="ts">
/** A short exclusive choice shown in full (2 to 4 options): a radio group drawn as a row of segments. The current one is filled. */
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
defineProps<{ label: string; options: readonly { value: string; label: string }[] }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <RadioGroupRoot v-model="model" class="ui-seg" :aria-label="label" orientation="horizontal">
    <RadioGroupItem v-for="o in options" :key="o.value" :value="o.value" class="ui-seg-item">{{
      o.label
    }}</RadioGroupItem>
  </RadioGroupRoot>
</template>

<style scoped>
.ui-seg {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border: 1px solid var(--ctl-border);
  border-radius: var(--ctl-radius);
  background: var(--surface2);
}
.ui-seg-item {
  min-block-size: calc(var(--ctl-h) - 8px);
  padding: 0 var(--ctl-pad-x);
  border: 0;
  border-radius: var(--ctl-radius);
  background: transparent;
  color: var(--ctl-ink);
  font: inherit;
  font-size: var(--fs-sm);
  cursor: pointer;
}
.ui-seg-item:hover {
  background: var(--ctl-hover);
}
.ui-seg-item[data-state='checked'] {
  background: var(--ctl-on);
  color: var(--ctl-on-ink);
}
.ui-seg-item:focus-visible {
  outline: 2px solid var(--ctl-focus);
  outline-offset: 2px;
}
</style>
