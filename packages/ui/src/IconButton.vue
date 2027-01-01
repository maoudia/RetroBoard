<script setup lang="ts">
/** A button that only shows an icon (the slot): the accessible name is mandatory. `pressed` makes it a toggle button. */
withDefaults(
  defineProps<{
    label: string
    pressed?: boolean
    /** Looks on without being a toggle (a menu trigger whose setting differs from the default). */ active?: boolean
    size?: 'md' | 'sm'
    disabled?: boolean
  }>(),
  { pressed: undefined, active: false, size: 'md', disabled: false },
)
</script>

<template>
  <button
    class="ui-ibtn"
    :class="[`ui-ibtn-${size}`, { active }]"
    type="button"
    :aria-label="label"
    :title="label"
    :aria-pressed="pressed"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>

<style scoped>
.ui-ibtn {
  display: inline-grid;
  place-items: center;
  position: relative;
  inline-size: var(--ibtn);
  block-size: var(--ibtn);
  padding: 0;
  border: 0;
  border-radius: var(--ctl-radius);
  background: transparent;
  color: var(--ctl-ink);
  font-size: var(--fs-lg);
  cursor: pointer;
  transition: background-color var(--dur-fast);
}
.ui-ibtn:hover:not(:disabled) {
  background: var(--ctl-hover);
}
.ui-ibtn-sm {
  inline-size: var(--ibtn-sm);
  block-size: var(--ibtn-sm);
  color: inherit;
  font-size: var(--fs-md);
}
.ui-ibtn-sm:hover:not(:disabled) {
  background: color-mix(in oklab, currentColor 14%, transparent);
}
.ui-ibtn.active {
  color: var(--accent);
  background: var(--accent-soft);
}
.ui-ibtn[aria-pressed='true'] {
  background: var(--chip-bg, var(--ctl-hover));
  box-shadow: var(--chip-shadow, none);
  color: var(--ctl-on);
}
.ui-ibtn:focus-visible {
  outline: 2px solid var(--ctl-focus);
  outline-offset: 2px;
}
/* Touch screens: the look stays, the hit area grows outwards to --tap (WCAG 2.5.5). */
@media (pointer: coarse) {
  .ui-ibtn::after {
    content: '';
    position: absolute;
    inset-block: calc((100% - max(100%, var(--tap, 44px))) / 2);
    inset-inline: calc((100% - max(100%, var(--tap, 44px))) / 2);
  }
}
.ui-ibtn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
