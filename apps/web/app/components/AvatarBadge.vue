<script setup lang="ts">
import { faceOf, hueBg } from '~/utils/avatar'

/** One avatar everywhere (change profile-avatars-and-team-space, 3.2): initials on the colour, or a persona icon, never "?". */
const props = defineProps<{
  name: string | null
  hue: number
  /** Anonymous: a neutral badge, no colour of one's own. */
  neutral?: boolean
  persona?: string
  /** A picture of my own (Gravatar, a data URL): shown to me only. */
  src?: string
  /** Speaker ring (change talk-time-v2): share of the turn budget left, 0 to 1; over budget: `over`. */
  ring?: number
  over?: boolean
}>()
const face = computed(() => faceOf(props.name, props.hue, props.persona))
</script>

<template>
  <span
    class="badge-av"
    :class="{ neutral, ringed: ring !== undefined, over }"
    :style="[
      neutral ? undefined : hueBg(hue),
      ring === undefined ? undefined : { '--ring': `${Math.round(Math.max(0, Math.min(1, ring)) * 360)}deg` },
    ]"
    :data-face="src ? 'image' : face.kind"
  >
    <img v-if="src && !neutral" class="pic" :src="src" alt="" />
    <Icon v-else-if="neutral" name="lucide:user-round" aria-hidden="true" />
    <Icon v-else-if="face.kind === 'icon'" :name="face.icon" aria-hidden="true" />
    <template v-else>{{ face.text }}</template>
    <slot />
  </span>
</template>

<style scoped>
.badge-av {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: var(--av, 28px);
  height: var(--av, 28px);
  border-radius: 50%;
  flex: none;
  font-weight: 800;
  font-size: var(--fs-xs);
  color: hsl(0 0% 11%);
  transition: background 0.2s;
}
.pic {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.neutral {
  background: color-mix(in oklab, currentColor 10%, var(--surface, transparent));
  color: var(--muted, currentColor);
}
.ringed::before {
  content: '';
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  background: conic-gradient(var(--accent) var(--ring), var(--border) 0);
  mask: radial-gradient(farthest-side, transparent calc(100% - 3px), black calc(100% - 2px));
}
.ringed.over::before {
  background: var(--danger);
}
</style>
