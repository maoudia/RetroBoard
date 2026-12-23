<script setup lang="ts">
/** A small floating panel with free content (the default slot) behind a trigger (the `trigger` slot). Escape or a click outside closes it; focus returns to the trigger. */
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
defineProps<{ label: string }>()
</script>

<template>
  <PopoverRoot>
    <PopoverTrigger as-child><slot name="trigger" /></PopoverTrigger>
    <PopoverPortal>
      <PopoverContent class="ui-pop" :aria-label="label" :side-offset="4" align="start"><slot /></PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style scoped>
.ui-pop {
  max-inline-size: 20rem;
  padding: var(--sp-3);
  border: 1px solid var(--ctl-border);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ctl-ink);
  font-size: var(--fs-md);
  box-shadow: var(--shadow-2);
  z-index: var(--z-popover, 60);
}
.ui-pop:focus-visible {
  outline: 2px solid var(--ctl-focus);
  outline-offset: 2px;
}
</style>
