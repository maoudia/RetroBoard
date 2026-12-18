<script setup lang="ts">
/** The "note-loop" mark of RetroBoard (docs/brand/mark-mono.svg), drawn inline in `currentColor` (change brand-identity). */
withDefaults(defineProps<{ size?: number }>(), { size: 24 })
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
    data-testid="brand-mark"
  >
    <path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
    <path d="M15 3v4h4" />
    <path d="M16 14.5a4 4 0 1 1-1.17-2.83" />
    <path d="M14.8 9v2.7h-2.7" />
  </svg>
</template>
