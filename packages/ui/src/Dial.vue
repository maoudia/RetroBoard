<script setup lang="ts">
/** A knob (change home-look): a native range input brings the keyboard and screen readers, the ring brings the hand, which turns it. */
const props = withDefaults(
  defineProps<{ label: string; value: string; max: number; step: number; endless?: boolean; tone?: string }>(),
  { endless: false, tone: 'var(--accent)' },
)
const model = defineModel<number>({ required: true })
/** An endless knob turns in full, as a clock; the others stop at both ends and leave the foot of the ring open. */
const sweep = computed(() => (props.endless ? 360 : 280))
const share = computed(() => model.value / props.max)
/** Written on the element, never as a style attribute (strict CSP). */
const el = ref<HTMLElement | null>(null)
const look = computed(() => ({
  '--at': `${share.value * sweep.value - (props.endless ? 0 : 140)}deg`,
  '--arc': `${share.value * sweep.value}`,
  '--tone': props.tone,
}))
watch(
  [look, el],
  () => {
    for (const [k, v] of Object.entries(look.value)) el.value?.style.setProperty(k, v)
  },
  { flush: 'post', immediate: true },
)
const angle = (e: PointerEvent) => {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  return (Math.atan2(e.clientY - r.y - r.height / 2, e.clientX - r.x - r.width / 2) * 180) / Math.PI
}
let last: number | null = null
/** Between two steps the hand keeps what it turned. */
let raw = 0
function grab(e: PointerEvent) {
  const ring = e.currentTarget as HTMLElement
  ring.setPointerCapture(e.pointerId)
  ring.querySelector('input')!.focus({ preventScroll: true })
  last = angle(e)
  raw = model.value
}
function turn(e: PointerEvent) {
  if (last === null) return
  const now = angle(e)
  raw += ((((now - last + 540) % 360) - 180) / sweep.value) * props.max
  last = now
  raw = props.endless ? (raw + props.max) % props.max : Math.min(props.max, Math.max(0, raw))
  model.value = Number((Math.round(raw / props.step) * props.step).toFixed(4))
}
</script>

<template>
  <div ref="el" class="ui-dial">
    <div
      class="ui-dial-ring"
      :data-endless="endless || undefined"
      @pointerdown="grab"
      @pointermove="turn"
      @pointerup="last = null"
      @pointercancel="last = null"
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="ui-dial-rail" cx="50" cy="50" r="45" pathLength="360" />
        <circle class="ui-dial-fill" cx="50" cy="50" r="45" pathLength="360" />
      </svg>
      <span class="ui-dial-cap" aria-hidden="true"><slot /></span>
      <span class="ui-dial-bead" aria-hidden="true" />
      <input
        v-model.number="model"
        type="range"
        min="0"
        :max="max"
        :step="step"
        :aria-label="label"
        :aria-valuetext="value"
      />
    </div>
    <strong aria-hidden="true">{{ label }}</strong>
    <small aria-hidden="true">{{ value }}</small>
  </div>
</template>

<style scoped>
.ui-dial {
  display: grid;
  justify-items: center;
  gap: 2px;
  font-size: var(--fs-sm);
  user-select: none;
}
.ui-dial small {
  color: var(--muted);
  font-size: var(--fs-xs);
  font-variant-numeric: tabular-nums;
}
.ui-dial-ring {
  position: relative;
  display: grid;
  place-items: center;
  inline-size: 5.25rem;
  aspect-ratio: 1;
  border-radius: 50%;
  cursor: grab;
  touch-action: none;
}
.ui-dial-ring:active {
  cursor: grabbing;
}
.ui-dial-ring:has(:focus-visible) {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
svg {
  position: absolute;
  inset: 0;
  rotate: 130deg;
}
[data-endless] svg {
  rotate: -90deg;
}
circle {
  fill: none;
  stroke-width: 4;
  stroke-linecap: round;
}
.ui-dial-rail {
  stroke: color-mix(in oklab, var(--text) 14%, transparent);
  stroke-dasharray: 280 80;
}
[data-endless] .ui-dial-rail {
  stroke-dasharray: none;
}
.ui-dial-fill {
  stroke: var(--tone);
  stroke-dasharray: var(--arc) 360;
}
.ui-dial-cap {
  display: grid;
  place-items: center;
  inline-size: 72%;
  aspect-ratio: 1;
  border-radius: 50%;
  color: var(--text);
  font-size: var(--fs-xl);
  background: radial-gradient(
    circle at 35% 25%,
    var(--surface),
    color-mix(in oklab, var(--tone) 26%, var(--surface)) 78%
  );
  box-shadow: var(--rim), var(--shadow-1);
}
.ui-dial-bead {
  position: absolute;
  inset: 0;
  rotate: var(--at);
  pointer-events: none;
}
.ui-dial-bead::after {
  content: '';
  position: absolute;
  inset: -1px auto auto 50%;
  inline-size: 0.8rem;
  aspect-ratio: 1;
  translate: -50% 0;
  border-radius: 50%;
  background: var(--tone);
  box-shadow: 0 0 0 2px var(--surface);
}
input {
  position: absolute;
  inset: 0;
  inline-size: 100%;
  block-size: 100%;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}
</style>
