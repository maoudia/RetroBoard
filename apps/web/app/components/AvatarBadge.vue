<script setup lang="ts">
import { faceOf, hueBg } from '~/utils/avatar'

/** One avatar everywhere (change profile-avatars-and-team-space, 3.2): initials on the colour, or a persona icon, never "?". */
const props = defineProps<{
  name: string | null
  hue: number
  /** Anonymous: a neutral badge, no colour of one's own. */
  neutral?: boolean
}>()
const face = computed(() => faceOf(props.name, props.hue))
</script>

<template>
  <span class="badge-av" :class="{ neutral }" :style="neutral ? undefined : hueBg(hue)" :data-face="face.kind">
    <Icon v-if="neutral" name="lucide:user-round" aria-hidden="true" />
    <Icon v-else-if="face.kind === 'icon'" :name="face.icon" aria-hidden="true" />
    <template v-else>{{ face.text }}</template>
    <slot />
  </span>
</template>

<style scoped>
.badge-av { position: relative; display: inline-grid; place-items: center; width: var(--av, 28px); height: var(--av, 28px); border-radius: 50%; flex: none; font-weight: 800; font-size: var(--fs-xs); color: hsl(0 0% 11%); transition: background .2s; }
.neutral { background: color-mix(in oklab, currentColor 10%, var(--surface, transparent)); color: var(--muted, currentColor); }
</style>
