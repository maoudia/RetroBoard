<script setup lang="ts">
// "Please explain" (change poker-in-retroboard, task 6.2): the moderator gives the floor to the people who played the highest or the lowest card.
// The turn is the room's speaking turn (`talk.assign`): everybody sees the banner with its clock, nothing is kept on a device.
import { pt } from '~/poker/strings'

defineProps<{ kind: 'highest' | 'lowest' }>()
const emit = defineEmits<{ ask: [kind: 'highest' | 'lowest'] }>()
</script>

<template>
  <button
    type="button"
    class="mini"
    :aria-label="pt('poker.explain.start')"
    :title="pt('poker.explain.start')"
    :data-testid="`poker-explain-${kind}`"
    @click="emit('ask', kind)"
  >
    <Icon name="lucide:message-square-quote" /><span class="sr-only">{{ pt('poker.explain.short') }}</span>
  </button>
</template>

<style scoped>
/* A target of 24 px at least (WCAG 2.2): the results of a phone have no room for a 44 px line of their own. */
.mini {
  flex: none;
  margin-block: -4px;
  justify-content: center;
  min-inline-size: 24px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-block-size: 24px;
  padding-block: 0;
  padding-inline: var(--sp-1);
  font-size: calc(var(--fs-sm) * var(--scale));
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
</style>
