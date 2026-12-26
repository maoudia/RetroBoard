<script setup lang="ts">
/**
 * The "columns" mark of RetroBoard (docs/brand/mark.svg): three bars, the three retro columns. The bars follow the light or
 * dark variant of the page; `tile` draws the app icon instead (Deep tile, dark-variant bars, docs/brand/favicon.svg).
 */
withDefaults(defineProps<{ size?: number; tile?: boolean }>(), { size: 24, tile: false })
</script>

<template>
  <svg
    :viewBox="tile ? '0 0 72 72' : '12 12 48 48'"
    :width="size"
    :height="size"
    class="brand-mark"
    aria-hidden="true"
    focusable="false"
    data-testid="brand-mark"
  >
    <template v-if="tile">
      <rect width="72" height="72" rx="18" fill="#0b1f1d" />
      <rect x="16" y="33" width="11" height="24" rx="4" fill="#2dd4bf" />
      <rect x="30.5" y="15" width="11" height="42" rx="4" fill="#5eead4" />
      <rect x="45" y="25" width="11" height="32" rx="4" fill="#ff8a78" />
    </template>
    <template v-else>
      <g class="on-light">
        <rect x="12" y="30" width="14" height="30" rx="5" fill="#0f766e" />
        <rect x="29" y="12" width="14" height="48" rx="5" fill="#14b8a6" />
        <rect x="46" y="22" width="14" height="38" rx="5" fill="#ff6b57" />
      </g>
      <g class="on-dark">
        <rect x="12" y="30" width="14" height="30" rx="5" fill="#2dd4bf" />
        <rect x="29" y="12" width="14" height="48" rx="5" fill="#5eead4" />
        <rect x="46" y="22" width="14" height="38" rx="5" fill="#ff8a78" />
      </g>
    </template>
  </svg>
</template>

<style>
/* Not scoped: the rules read the variant written on <html>. */
.brand-mark .on-light {
  display: none;
}
html[data-variant='light'] .brand-mark .on-light {
  display: inline;
}
html[data-variant='light'] .brand-mark .on-dark {
  display: none;
}
</style>
