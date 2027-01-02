<script setup lang="ts">
/**
 * The mark of RetroBoard (docs/brand/mark.svg): three notes on a board that read as an R, the orange one being the person.
 * `tile` draws the app icon (docs/brand/favicon.svg): the notes in white on the blue of the board.
 */
withDefaults(defineProps<{ size?: number; tile?: boolean }>(), { size: 24, tile: false })
/** The gradients belong to this drawing: a page shows several marks, and one that is hidden must not take the colours of the others away. */
const id = useId()
const GRADIENTS = [
  ['a', 5, 4, 19, 44, '#6db3ff', '#1d4ed8'],
  ['b', 22, 4, 43, 27, '#ffc25c', '#ff5f00'],
  ['c', 22, 29, 43, 44, '#38c6f4', '#2563eb'],
  ['t', 0, 0, 72, 72, '#5aa2ff', '#1e3fae'],
] as const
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
    <defs>
      <linearGradient
        v-for="[k, x1, y1, x2, y2, from, to] in GRADIENTS"
        :id="id + k"
        :key="k"
        :x1="x1"
        :y1="y1"
        :x2="x2"
        :y2="y2"
        gradientUnits="userSpaceOnUse"
      >
        <stop :stop-color="from" />
        <stop offset="1" :stop-color="to" />
      </linearGradient>
    </defs>
    <rect v-if="tile" width="72" height="72" rx="18" :fill="`url(#${id}t)`" />
    <g :transform="tile ? 'translate(10.8 10.8) scale(1.05)' : undefined">
      <rect x="5" y="4" width="14" height="40" rx="4.5" :fill="tile ? '#fff' : `url(#${id}a)`" />
      <path
        d="M26 4h5.5a11.5 11.5 0 0 1 0 23H26a4.5 4.5 0 0 1-4.5-4.5v-14A4.5 4.5 0 0 1 26 4z"
        :fill="`url(#${id}b)`"
      />
      <path
        d="M26 29.5h5.5A11.5 11.5 0 0 1 43 41a3 3 0 0 1-3 3H26a4.5 4.5 0 0 1-4.5-4.5V34a4.5 4.5 0 0 1 4.5-4.5z"
        :fill="tile ? '#fff' : `url(#${id}c)`"
      />
    </g>
  </svg>
</template>
