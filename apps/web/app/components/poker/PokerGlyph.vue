<script setup lang="ts">
// The picture of a card (change poker-deck-studio, S2 to S4): the paths of a glyph, painted with theme tokens by their class names. Decoration only:
// the card's label or the special card's name says everything.
import type { GlyphPart } from '~/poker/glyphs'

defineProps<{ parts: readonly GlyphPart[] }>()
</script>

<template>
  <svg class="glyph" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <path v-for="(part, i) in parts" :key="i" :class="part.cls" :d="part.d" vector-effect="non-scaling-stroke" />
  </svg>
</template>

<style scoped>
/* The card that holds the picture says how its lines end (--card-cap, --card-join, from the skin of the theme). */
.glyph {
  display: block;
  inline-size: 100%;
  block-size: 100%;
  min-block-size: 0;
  fill: none;
  stroke-linecap: var(--card-cap, round);
  stroke-linejoin: var(--card-join, round);
}
.line {
  stroke: var(--text);
  stroke-width: 1.25px;
}
.accent {
  stroke: var(--accent);
  stroke-width: 1.75px;
}
.empty {
  stroke: var(--muted);
  stroke-width: 1px;
}
.soft {
  fill: color-mix(in oklab, var(--accent) 22%, var(--surface));
}
.tint {
  fill: color-mix(in oklab, var(--accent) 60%, var(--surface));
}
.paper {
  fill: var(--surface);
}
.fill {
  fill: var(--accent);
}
.bold {
  stroke-width: 2.5px;
}
.dashed {
  stroke-dasharray: 3 3;
}
/* Small cards drop the detail and draw the simpler stand-in (S3, the last column of the table). The card is the size container. */
.detail {
  display: none;
}
@container (min-width: 56px) {
  .detail {
    display: inline;
  }
  .compact {
    display: none;
  }
}
@media (forced-colors: active) {
  .line,
  .accent,
  .empty {
    stroke: CanvasText;
  }
  .soft,
  .tint,
  .paper {
    fill: Canvas;
  }
  .fill {
    fill: CanvasText;
  }
}
</style>
