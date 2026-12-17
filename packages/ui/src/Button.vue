<script setup lang="ts">
/** The labelled button. One `primary` per view (docs/design-system.md); `danger` for destructive actions; `ghost` for quiet ones. */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
    type?: 'button' | 'submit'
    disabled?: boolean
  }>(),
  { variant: 'secondary', type: 'button', disabled: false },
)
</script>

<template>
  <button class="ui-btn" :class="`ui-btn-${variant}`" :type="type" :disabled="disabled"><slot /></button>
</template>

<style scoped>
.ui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  min-block-size: var(--ctl-h);
  padding: 0 var(--ctl-pad-x);
  border: 1px solid var(--ctl-border);
  border-radius: var(--ctl-radius);
  background: var(--ctl-bg);
  color: var(--ctl-ink);
  font: inherit;
  font-size: var(--fs-md);
  cursor: pointer;
  transition:
    background-color var(--dur-fast),
    border-color var(--dur-fast);
}
.ui-btn:hover:not(:disabled) {
  background: var(--ctl-hover);
}
.ui-btn:focus-visible {
  outline: 2px solid var(--ctl-focus);
  outline-offset: 2px;
}
.ui-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.ui-btn-primary {
  background: var(--ctl-on);
  border-color: var(--ctl-on);
  color: var(--ctl-on-ink);
}
.ui-btn-primary:hover:not(:disabled) {
  background: var(--ctl-on);
  filter: brightness(1.06);
}
.ui-btn-ghost {
  background: transparent;
  border-color: transparent;
}
.ui-btn-danger {
  color: var(--danger);
  border-color: color-mix(in oklab, var(--danger) 50%, var(--border));
}
</style>
