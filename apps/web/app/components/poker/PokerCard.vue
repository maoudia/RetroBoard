<script setup lang="ts">
// The one playing card of a poker room (change poker-design-v2, K4): the hand, the seats, the distribution, the gallery and the builder draw the same
// card. It is decoration: whoever places it names it (the radio of the hand, the seat), so it is hidden from assistive technology.
// Change poker-deck-studio gives it two zones, the picture of its place on the scale over its label, and the skin of the theme.
import { type DeckLook, isSpecialCard } from '@retroboard/application'
import PokerGlyph from '~/components/poker/PokerGlyph.vue'
import { type ValueTier, valueTier } from '~/poker/card'
import { CARD_STYLE } from '~/poker/card-style'
import { glyph, placeOf, specialGlyph } from '~/poker/glyphs'
import { usePlainCards } from '~/poker/plain'
import { skinOf } from '~/poker/skins'

const props = defineProps<{
  /** A face shows its value, a back shows the pattern of the theme and no text, a slot is the empty place of a card that is not played yet. */
  variant: 'face' | 'back' | 'slot'
  value?: string
  /** The card of the hand that this person played: lifted, ringed and checked (shape, not only colour). */
  chosen?: boolean
  /** The look and the deck the card belongs to; without them, those the page provides, else the label alone. */
  look?: DeckLook
  deck?: readonly string[]
}>()

const provided = inject(CARD_STYLE, null)
const { plain } = usePlainCards()
const themes = useThemeStore()

const tier = computed<ValueTier>(() => valueTier(props.value ?? ''))
/** A special card is its picture alone, in any look. */
const special = computed(
  () => specialGlyph(props.value!), // read only under the face-with-a-value branch of the template
)
const picture = computed(() => {
  const value = props.value
  if (props.variant !== 'face' || value === undefined || isSpecialCard(value) || plain.value) return []
  const look = props.look ?? provided?.value.look ?? 'plain'
  return glyph(look, value, placeOf(props.deck ?? provided?.value.deck ?? [value], value))
})
const skin = computed(() => skinOf(themes.themeId))
const vars = computed(() => ({
  '--card-corner': skin.value.corner === 'cut' ? 0 : skin.value.corner,
  '--card-tint': `${skin.value.tint}%`,
  '--card-cap': skin.value.stroke,
  '--card-join': skin.value.stroke === 'round' ? 'round' : 'miter',
}))
</script>

<template>
  <span
    class="pcard"
    :class="[
      variant,
      `t-${tier}`,
      `edge-${skin.edge}`,
      `back-${skin.back}`,
      { chosen, cut: skin.corner === 'cut', pictured: picture.length > 0 },
    ]"
    :style="vars"
    aria-hidden="true"
    data-testid="poker-card-art"
    :data-variant="variant"
  >
    <template v-if="variant === 'face' && value !== undefined">
      <PokerGlyph v-if="special" class="solo" :parts="special" />
      <template v-else>
        <span class="corner tl">{{ value }}</span>
        <PokerGlyph v-if="picture.length" class="pic" :parts="picture" />
        <span class="value">{{ value }}</span>
        <span class="corner br">{{ value }}</span>
      </template>
    </template>
    <Icon v-else-if="variant === 'slot'" class="clock" name="lucide:clock" />
    <Icon v-if="chosen" class="check" name="lucide:check" />
  </span>
</template>

<style scoped>
/* Size: the parent sets --poker-card-w (46 px in a hand on a phone, 36 px on a seat); the ratio is 5:7. The radius follows the size, never a pill. */
.pcard {
  --w: var(--poker-card-w, 46px);
  --k: var(--poker-card-k, 0.45);
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  inline-size: var(--w);
  aspect-ratio: 5 / 7;
  container-type: inline-size;
  border: 2px solid var(--muted);
  border-radius: calc(var(--r-card) * var(--k) * var(--card-corner, 1));
  background: color-mix(in oklab, var(--accent) var(--card-tint, 0%), var(--surface));
  color: var(--text);
  font-family: var(--f-display);
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  line-height: 1;
  user-select: none;
  transition: transform var(--dur-fast);
}
.value {
  font-size: var(--fluid-2xl);
  letter-spacing: -0.02em;
}
.t-lg .value {
  font-size: var(--fluid-xl);
}
.t-md .value {
  font-size: var(--fluid-lg);
}
.t-sm .value {
  font-size: var(--fs-xs);
  letter-spacing: -0.06em;
}
.corner {
  position: absolute;
  font-size: var(--fs-xs);
  font-weight: var(--fw-semi);
  letter-spacing: -0.04em;
}
.tl {
  inset: 2px auto auto 3px;
}
.br {
  inset: auto 3px 2px auto;
  transform: rotate(180deg);
}
/* On a card under 41 px wide (a seat on a phone, a label of the distribution) the corners would touch the value: the value alone is enough, sized by the card. */
@container (max-width: 40px) {
  .corner {
    display: none;
  }
  .value {
    font-size: calc(min(var(--fs-lg), 50cqw));
  }
  .t-lg .value {
    font-size: calc(min(var(--fs-md), 40cqw));
  }
  .t-md .value,
  .t-sm .value {
    font-size: calc(min(var(--fs-xs), 30cqw));
  }
}

/* Two zones that never overlap: the picture over the label (S2). Under 30 px (a column of the distribution) the label alone is readable. */
.pictured {
  grid-template-rows: 55% 45%;
}
.pic {
  inline-size: 100%;
  padding: 12% 10% 0;
  box-sizing: border-box;
  min-block-size: 0;
}
.solo {
  inline-size: 76%;
  block-size: auto;
  aspect-ratio: 1;
}
@container (min-width: 56px) {
  .pic {
    padding: 16% 12% 0;
  }
}
@container (max-width: 29px) {
  .pic {
    display: none;
  }
  .value {
    grid-row: 1 / -1;
  }
}
.pictured.t-xl .value {
  font-size: var(--fluid-xl);
}
.pictured.t-lg .value {
  font-size: var(--fluid-lg);
}

/* The edge of the face, by the skin of the theme: two lines, or dashes sewn inside. */
.edge-double.face {
  box-shadow:
    inset 0 0 0 2px var(--surface),
    inset 0 0 0 3px var(--muted);
}
.edge-stitch.face::after {
  content: '';
  position: absolute;
  inset: 2px;
  border: 1px dashed var(--muted);
  border-radius: calc(var(--r-card) * var(--k) * var(--card-corner, 1) * 0.6);
  pointer-events: none;
}
/* Chamfered corners. A clip would cut the ring of the chosen card too, so a chosen card keeps square corners. */
.cut:not(.chosen) {
  clip-path: polygon(12% 0, 88% 0, 100% 8%, 100% 92%, 88% 100%, 12% 100%, 0 92%, 0 8%);
}

/* Back: one pattern per skin, made of the two accents and the surface. No text, no image: it follows the theme like every other surface of the room. */
.back {
  background: var(--surface);
}
.back::before {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: calc(var(--r-card) * var(--k) * var(--card-corner, 1) * 0.6);
  --ink: var(--accent);
  --paper: color-mix(in oklab, var(--accent) 60%, var(--surface));
}
.back-lattice::before {
  background:
    repeating-linear-gradient(45deg, var(--ink) 0 2px, transparent 2px 7px),
    repeating-linear-gradient(-45deg, var(--ink) 0 2px, transparent 2px 7px), var(--paper);
}
.back-grid::before {
  background:
    repeating-linear-gradient(0deg, var(--ink) 0 1px, transparent 1px 6px),
    repeating-linear-gradient(90deg, var(--ink) 0 1px, transparent 1px 6px), var(--paper);
}
.back-hatch::before {
  background: repeating-linear-gradient(45deg, var(--ink) 0 3px, var(--paper) 3px 7px);
}
.back-rules::before {
  background:
    linear-gradient(90deg, transparent 22%, var(--accent2) 22% calc(22% + 2px), transparent calc(22% + 2px)),
    repeating-linear-gradient(0deg, var(--ink) 0 1px, var(--paper) 1px 6px);
}
.back-ring::before {
  background: radial-gradient(circle closest-side, transparent 52%, var(--ink) 54% 72%, transparent 74%), var(--paper);
}
.back-web::before {
  background:
    repeating-radial-gradient(circle at 0 0, var(--ink) 0 1px, transparent 1px 8px),
    repeating-conic-gradient(from 0deg at 0 0, var(--ink) 0 1deg, transparent 1deg 15deg), var(--paper);
}
.back-snow::before {
  background:
    radial-gradient(circle, var(--ink) 0 1.5px, transparent 2px) 0 0 / 9px 9px,
    radial-gradient(circle, var(--accent2) 0 1px, transparent 1.5px) 4.5px 4.5px / 9px 9px,
    var(--paper);
}
.back-circuit::before {
  background:
    radial-gradient(circle, var(--accent2) 0 1.5px, transparent 2px) 0 0 / 11px 11px,
    linear-gradient(var(--ink) 1px, transparent 1px) 0 5px / 11px 11px,
    linear-gradient(90deg, var(--ink) 1px, transparent 1px) 5px 0 / 11px 11px,
    var(--paper);
}
.back-petals::before {
  background:
    radial-gradient(ellipse 3px 2px, var(--accent2) 0 100%, transparent 100%) 0 0 / 10px 8px,
    radial-gradient(ellipse 2px 3px, var(--ink) 0 100%, transparent 100%) 5px 4px / 10px 8px,
    var(--paper);
}
/* Empty slot: a dashed edge and a clock, nothing else. */
.slot {
  border-style: dashed;
  background: transparent;
  color: var(--muted);
}
.clock {
  inline-size: 40%;
  block-size: auto;
  aspect-ratio: 1;
}

/* Chosen: lifted, a ring with a gap, a check badge. The face keeps the colours of a face: the value keeps the contrast of the text on the surface. */
.chosen {
  transform: translateY(-10px);
  box-shadow:
    0 0 0 2px var(--bg),
    0 0 0 5px var(--accent);
}
.check {
  position: absolute;
  inset: -9px -9px auto auto;
  box-sizing: content-box;
  inline-size: 12px;
  block-size: 12px;
  padding: 2px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-ink);
  border: 2px solid var(--bg);
}

@media (prefers-reduced-motion: reduce) {
  .pcard {
    transition: none;
  }
}

/* Forced colours drop gradients and shadows: the edges, the ring of the chosen card and the badge come from system colours. */
@media (forced-colors: active) {
  .pcard {
    border-color: CanvasText;
    forced-color-adjust: none;
    background: Canvas;
    color: CanvasText;
  }
  .back::before {
    background: repeating-linear-gradient(45deg, CanvasText 0 1px, transparent 1px 6px);
  }
  .edge-stitch.face::after {
    border-color: CanvasText;
  }
  .slot {
    border-color: GrayText;
    color: GrayText;
  }
  .chosen {
    box-shadow: none;
    outline: 3px solid Highlight;
    outline-offset: 2px;
    border-color: Highlight;
  }
  .check {
    background: Highlight;
    color: HighlightText;
    border-color: Canvas;
  }
}
</style>
