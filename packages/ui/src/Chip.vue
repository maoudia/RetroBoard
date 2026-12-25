<script setup lang="ts">
/** A small pill button: a filter, a suggestion, a scope. `on` marks the chosen one (aria-pressed); without it the chip is a plain action. The look is `.chip` in controls.css. */
withDefaults(defineProps<{ on?: boolean }>(), { on: undefined })
</script>

<template>
  <button type="button" class="chip" :class="{ on }" :aria-pressed="on"><slot /></button>
</template>
