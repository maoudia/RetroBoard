<script setup lang="ts">
/**
 * The bars of every chart (changes voting-results-charts and score-charts), drawn by packages/ui/src/charts.css, no chart library. `up`: columns that
 * stand on their labels. The list text IS the text alternative: label and value are real text, the bar is decorative.
 */
export interface BarRow {
  id: string
  label: string
  value: string
  /** 0..1 */ ratio: number
  /** Ties and leaders keep the full accent, the others step back. */ highlight?: boolean
  hint?: string
  /** Extra attributes of the row (data-*), for a caller whose tests read them. */
  attrs?: Record<string, string | number>
}
defineProps<{ rows: readonly BarRow[]; label: string; up?: boolean }>()
</script>

<template>
  <ol class="bars" :class="{ up }" :aria-label="label">
    <li v-for="r in rows" :key="r.id" :data-testid="`bar-${r.id}`" v-bind="r.attrs">
      <span class="top">
        <span class="lbl"
          ><slot name="label" :row="r">{{ r.label }}</slot
          ><small v-if="r.hint" class="muted"> · {{ r.hint }}</small></span
        >
        <strong class="mono val"
          ><slot name="value" :row="r">{{ r.value }}</slot></strong
        >
      </span>
      <span class="rail" aria-hidden="true"
        ><i :class="{ hl: r.highlight }" :data-none="r.ratio > 0 ? undefined : ''" :style="{ '--v': r.ratio }"
      /></span>
    </li>
  </ol>
</template>
