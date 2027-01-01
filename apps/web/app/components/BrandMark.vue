<script setup lang="ts">
/**
 * The mark of RetroBoard (docs/brand/mark.svg): three notes on a board that read as an R, the orange one being the person.
 * `tile` draws the app icon (docs/brand/favicon.svg).
 */
withDefaults(defineProps<{ size?: number; tile?: boolean }>(), { size: 24, tile: false })
</script>

<template>
  <svg
    :viewBox="tile ? '0 0 72 72' : '5 4 38 40'"
    :width="tile ? size : Math.round((size * 38) / 40)"
    :height="size"
    fill="none"
    aria-hidden="true"
    focusable="false"
    data-testid="brand-mark"
  >
    <rect v-if="tile" width="72" height="72" rx="18" fill="#020618" />
    <g :transform="tile ? 'translate(10.8 10.8) scale(1.05)' : undefined">
      <rect x="5" y="4" width="14" height="40" rx="4.5" fill="#2b7fff" />
      <path d="M26 4h5.5a11.5 11.5 0 0 1 0 23H26a4.5 4.5 0 0 1-4.5-4.5v-14A4.5 4.5 0 0 1 26 4z" fill="#ff6900" />
      <path
        d="M26 29.5h5.5A11.5 11.5 0 0 1 43 41a3 3 0 0 1-3 3H26a4.5 4.5 0 0 1-4.5-4.5V34a4.5 4.5 0 0 1 4.5-4.5z"
        fill="#2b7fff"
      />
    </g>
  </svg>
</template>
