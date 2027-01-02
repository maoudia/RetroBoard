<script setup lang="ts">
/** Half-circle gauge in SVG (look: packages/ui/src/charts.css): share 0..1 with a centre text. Text alternative = the caption below. */
const props = defineProps<{ share: number; centre: string }>()
const R = 40
const half = Math.PI * R
const part = computed(() => Math.max(0, Math.min(1, props.share)))
const dash = computed(() => `${half * part.value} ${half * 2}`)
</script>

<template>
  <svg viewBox="2 2 96 56" class="gauge" aria-hidden="true">
    <path class="track" d="M10 50 A40 40 0 0 1 90 50" />
    <path class="fill" d="M10 50 A40 40 0 0 1 90 50" :stroke-dasharray="dash" />
    <circle class="bead" cx="10" cy="50" r="6" :transform="`rotate(${part * 180} 50 50)`" />
    <text x="50" y="48" text-anchor="middle">{{ centre }}</text>
  </svg>
</template>
