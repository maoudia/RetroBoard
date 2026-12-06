<script setup lang="ts">
// The summary of the session (change scrum-poker, task 4.2): what the room estimated, item by item, with the total and the rounds each item took to agree.
// Everyone reads it; it is made of the rounds the room already holds, nothing is sent.
import type { SessionSummary } from '@retroboard/application'
import type { StoryView } from '~/poker/client'
import { pt } from '~/poker/strings'

const props = defineProps<{ open: boolean; summary: SessionSummary; stories: readonly StoryView[] }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

/** A story of the list is a line even before a round was played on it; a round without a story of the list is an item. */
const rows = computed(() => {
  const label = (s: StoryView) => (s.key ? `${s.key} ${s.title}` : s.title)
  const known = new Set(props.stories.map((s) => s.id))
  const byStory = props.stories.map((s) => {
    const item = props.summary.items.find((i) => i.story === s.id)
    return { id: s.id, label: label(s), estimate: item?.estimate ?? null, rounds: item?.rounds ?? 0, roundsToConsensus: item?.roundsToConsensus ?? null }
  })
  const loose = props.summary.items.filter((i) => i.story === null || !known.has(i.story))
    .map((i) => ({ id: `item-${i.index}`, label: pt('poker.summary.item', { n: i.index }), estimate: i.estimate, rounds: i.rounds, roundsToConsensus: i.roundsToConsensus }))
  return [...byStory, ...loose]
})
</script>

<template>
  <BaseDialog data-testid="poker-summary-sheet" :open="open" :title="pt('poker.summary.title')" width="520px" @update:open="emit('update:open', $event)">
    <p v-if="!rows.length" class="muted" data-testid="poker-summary-empty">{{ pt('poker.summary.empty') }}</p>
    <template v-else>
      <table class="grid" data-testid="poker-summary">
        <thead>
          <tr>
            <th scope="col">{{ pt('poker.summary.story') }}</th>
            <th scope="col">{{ pt('poker.summary.estimate') }}</th>
            <th scope="col">{{ pt('poker.summary.rounds') }}</th>
            <th scope="col">{{ pt('poker.summary.consensus') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id" data-testid="poker-summary-row">
            <th scope="row" class="story">{{ row.label }}</th>
            <td class="num" data-testid="poker-summary-estimate">{{ row.estimate ?? '-' }}</td>
            <td class="num">{{ row.rounds || '-' }}</td>
            <td class="num">{{ row.roundsToConsensus ?? pt('poker.summary.none') }}</td>
          </tr>
        </tbody>
      </table>
      <p class="total" data-testid="poker-summary-total">{{ pt('poker.summary.total', { total: summary.total }) }}</p>
      <p class="muted count" data-testid="poker-summary-count">{{ pt('poker.summary.count', { estimated: summary.estimated, items: rows.length, rounds: summary.rounds }) }}</p>
    </template>
  </BaseDialog>
</template>

<style scoped>
.grid { inline-size: 100%; border-collapse: collapse; font-size: var(--fs-md); }
.grid th, .grid td { padding: var(--sp-2) var(--sp-3); border-bottom: 1px solid var(--border); text-align: start; }
.grid thead th { font-size: var(--fs-sm); color: var(--muted); font-weight: 600; }
.story { font-weight: 600; overflow-wrap: anywhere; }
.num { font-family: var(--f-mono); font-variant-numeric: tabular-nums; }
.total { margin: var(--sp-3) 0 0; font-weight: 700; }
.count { margin: var(--sp-1) 0 0; font-size: var(--fs-sm); }
</style>
