<script setup lang="ts">
import { type RetroTemplate, localizeTemplate } from '@retroboard/domain'

const props = defineProps<{ template: RetroTemplate; selected: boolean; rank?: number; reasons?: string[] }>()
const { t, locale } = useT()
const tpl = computed(() => localizeTemplate(props.template, locale.value))
defineEmits<{ pick: [] }>()
</script>

<template>
  <button
    type="button"
    class="tc"
    :class="{ on: selected }"
    :aria-pressed="selected"
    :data-testid="`template-${template.id}`"
    @click="$emit('pick')"
  >
    <span v-if="rank === 1" class="best"><Icon name="lucide:sparkles" /> {{ t('tp.best') }}</span>
    <span class="name">{{ tpl.name }}</span>
    <span class="desc">{{ tpl.description }}</span>
    <span class="cols">
      <span v-for="(c, i) in tpl.columns" :key="c.title" class="col" :style="{ '--c': `var(--note-${i % 8})` }">
        <Icon :name="`lucide:${c.icon}`" />{{ c.title }}
      </span>
    </span>
    <span v-if="reasons?.length" class="why"><Icon name="lucide:check" /> {{ reasons.join(' · ') }}</span>
  </button>
</template>

<style scoped>
.tc {
  position: relative;
  display: grid;
  gap: 0.5rem;
  width: 100%;
  padding: 0.85rem 1rem;
  text-align: left;
  cursor: pointer;
  border: 1.5px solid color-mix(in oklab, var(--border) 60%, transparent);
  border-radius: var(--r-card);
  background: linear-gradient(180deg, var(--surface), color-mix(in oklab, var(--surface) 50%, var(--surface2)));
  color: var(--text);
  transition:
    transform 0.2s var(--ease),
    border-color 0.2s,
    box-shadow 0.2s;
}
.tc:hover {
  transform: translateY(-2px);
  border-color: color-mix(in oklab, var(--accent) 55%, var(--border));
}
.tc.on {
  border-color: var(--accent);
  box-shadow: var(--ring);
  background: color-mix(in oklab, var(--accent) 8%, var(--surface2));
}
.name {
  font-family: var(--f-display);
  font-size: var(--fs-xl);
  font-weight: var(--fw-semi);
}
.desc {
  color: var(--muted);
  font-size: var(--fs-sm);
}
.cols {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.col {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.6rem;
  border-radius: var(--r-pill);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  background: var(--c);
  color: var(--note-ink);
}
.why {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: color-mix(in oklab, var(--success) 65%, var(--text));
  font-size: var(--fs-xs);
  font-weight: var(--fw-semi);
}
.best {
  position: absolute;
  top: -10px;
  right: 12px;
  display: inline-flex;
  gap: 0.3rem;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--r-pill);
  font-size: var(--fs-xs);
  font-weight: 800;
  background: var(--accent2);
  color: var(--accent-ink);
}
</style>
