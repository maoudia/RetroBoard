<script setup lang="ts">
import { PERSONA_ICONS, hueBg } from '~/utils/avatar'

/** The persona avatars (change profile-avatars-and-team-space, 1.3): bundled icons; only the id is shared with the others. */
defineProps<{ modelValue: string; hue: number; name: string }>()
const emit = defineEmits<{ 'update:modelValue': [persona: string] }>()
const { t } = useT()
</script>

<template>
  <details class="personas" data-testid="persona-picker">
    <summary data-testid="persona-open">{{ t('profile.persona') }}</summary>
    <small class="muted">{{ t('profile.persona.hint') }}</small>
    <div class="grid" role="radiogroup" :aria-label="t('profile.persona')">
      <button
        type="button"
        role="radio"
        class="p auto"
        :aria-checked="modelValue === ''"
        :class="{ on: modelValue === '' }"
        data-testid="persona-auto"
        @click="emit('update:modelValue', '')"
      >
        {{ t('profile.persona.auto') }}
      </button>
      <button
        v-for="(p, i) in PERSONA_ICONS"
        :key="p"
        type="button"
        role="radio"
        class="p"
        :aria-checked="modelValue === p"
        :class="{ on: modelValue === p }"
        :aria-label="t('profile.persona.n', { n: i + 1 })"
        :title="t('profile.persona.n', { n: i + 1 })"
        :style="modelValue === p ? hueBg(hue) : undefined"
        :data-testid="`persona-${p}`"
        @click="emit('update:modelValue', p)"
      >
        <Icon :name="`lucide:${p}`" aria-hidden="true" />
      </button>
    </div>
  </details>
</template>

<style scoped>
.personas summary {
  cursor: pointer;
  min-height: var(--tap);
  display: flex;
  align-items: center;
  font-weight: var(--fw-semi);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
  gap: var(--sp-1);
  margin-top: var(--sp-2);
}
.p {
  display: grid;
  place-items: center;
  min-height: var(--tap);
  border: 2px solid transparent;
  border-radius: var(--r-control);
  background: var(--surface2);
  color: var(--text);
  cursor: pointer;
  font-size: var(--fs-md);
}
.p.on {
  border-color: var(--text);
  color: hsl(0 0% 11%);
}
.auto {
  grid-column: span 2;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}
.auto.on {
  color: var(--text);
}
</style>
