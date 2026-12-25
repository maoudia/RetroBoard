<script setup lang="ts">
/** The labelled button. One `primary` per view (docs/design-system.md); `ghost` for quiet ones, `danger` for destructive actions. The look is `.btn` in controls.css. */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'ghost'
    /** A destructive action: the label and the border turn danger; combines with `ghost`. */
    danger?: boolean
    /** `sm` for a dense row, `touch` for a 44 px target. */
    size?: 'md' | 'sm' | 'touch'
    /** Fills the row, label at the start. */
    block?: boolean
    type?: 'button' | 'submit'
    disabled?: boolean
  }>(),
  { variant: 'secondary', danger: false, size: 'md', block: false, type: 'button', disabled: false },
)
</script>

<template>
  <button
    class="btn"
    :class="[
      variant !== 'secondary' && `btn-${variant}`,
      danger && 'btn-danger',
      size !== 'md' && `btn-${size}`,
      block && 'btn-block',
    ]"
    :type="type"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>
