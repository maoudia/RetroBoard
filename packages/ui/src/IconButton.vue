<script setup lang="ts">
/** A button that only shows an icon (the slot): the accessible name is mandatory. `pressed` makes it a toggle button. */
withDefaults(defineProps<{ label: string; pressed?: boolean; disabled?: boolean }>(), { pressed: undefined, disabled: false })
</script>

<template>
  <button class="ui-ibtn" type="button" :aria-label="label" :title="label" :aria-pressed="pressed" :disabled="disabled"><slot /></button>
</template>

<style scoped>
.ui-ibtn { display: inline-grid; place-items: center; inline-size: var(--ctl-h); block-size: var(--ctl-h); padding: 0; border: 0; border-radius: var(--ctl-radius); background: transparent; color: var(--ctl-ink); font-size: var(--fs-lg); cursor: pointer; transition: background-color var(--dur-fast); }
.ui-ibtn:hover:not(:disabled) { background: var(--ctl-hover); }
.ui-ibtn[aria-pressed="true"] { background: var(--ctl-hover); box-shadow: inset 0 -3px 0 var(--ctl-on); }
.ui-ibtn:focus-visible { outline: 2px solid var(--ctl-focus); outline-offset: 2px; }
.ui-ibtn:disabled { opacity: .5; cursor: not-allowed; }
</style>
