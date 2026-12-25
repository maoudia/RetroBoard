<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// The summary of the session (change scrum-poker, task 4.2): what the room estimated, item by item, with the total and the rounds each item took to agree.
// Everyone reads it; it is made of the rounds the room already holds, nothing is sent.
import type { SessionSummary } from '@retroboard/application'
import {
  type PokerSummaryInput,
  type PokerWords,
  pokerToCsv,
  pokerToJson,
  pokerToMarkdown,
  pokerToText,
} from '@retroboard/exporters'
import type { StoryView } from '~/poker/client'
import { pt } from '~/poker/strings'
import { fileName } from '~/utils/file-kind'

const props = defineProps<{ open: boolean; summary: SessionSummary; stories: readonly StoryView[] }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; export: [] }>()

/** A story of the list is a line even before a round was played on it; a round without a story of the list is an item. */
const rows = computed(() => {
  const label = (s: StoryView) => (s.key ? `${s.key} ${s.title}` : s.title)
  const known = new Set(props.stories.map((s) => s.id))
  const byStory = props.stories.map((s) => {
    const item = props.summary.items.find((i) => i.story === s.id)
    return {
      id: s.id,
      key: s.key,
      title: s.title,
      label: label(s),
      estimate: item?.estimate ?? null,
      rounds: item?.rounds ?? 0,
      roundsToConsensus: item?.roundsToConsensus ?? null,
    }
  })
  const loose = props.summary.items
    .filter((i) => i.story === null || !known.has(i.story))
    .map((i) => ({
      id: `item-${i.index}`,
      key: null,
      title: pt('poker.summary.item', { n: i.index }),
      label: pt('poker.summary.item', { n: i.index }),
      estimate: i.estimate,
      rounds: i.rounds,
      roundsToConsensus: i.roundsToConsensus,
    }))
  return [...byStory, ...loose]
})

// Export (task 6.1): the doors of the other pages (a saved file, a copy), fed by the rows the sheet shows.
const words = (): PokerWords => ({
  story: pt('poker.summary.story'),
  estimate: pt('poker.summary.estimate'),
  rounds: pt('poker.summary.rounds'),
  consensus: pt('poker.summary.consensus'),
  total: pt('poker.summary.totalLabel'),
  none: pt('poker.summary.none'),
  field: pt('poker.summary.field'),
})
const input = (): PokerSummaryInput => ({
  title: pt('poker.summary.title'),
  date: new Date(),
  total: props.summary.total,
  rows: rows.value.map((r) => ({
    key: r.key,
    title: r.title,
    estimate: r.estimate,
    rounds: r.rounds,
    roundsToConsensus: r.roundsToConsensus,
  })),
})
const file = (kind: 'md' | 'csv' | 'json', content: string, mime: string) => ({
  name: fileName('poker-summary', kind, new Date()),
  content,
  mime,
})
const asMd = () => file('md', pokerToMarkdown(input(), words()), 'text/markdown')
const asCsv = () => file('csv', pokerToCsv(input(), words()), 'text/csv')
const asJson = () => file('json', pokerToJson(input()), 'application/json')
const asText = () => ({ text: pokerToText(input(), words()), done: pt('poker.summary.copied') })
</script>

<template>
  <BaseDialog
    data-testid="poker-summary-sheet"
    :open="open"
    :title="pt('poker.summary.title')"
    width="520px"
    @update:open="emit('update:open', $event)"
  >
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
      <p class="muted count" data-testid="poker-summary-count">
        {{ pt('poker.summary.count', { estimated: summary.estimated, items: rows.length, rounds: summary.rounds }) }}
      </p>
      <div class="row" data-testid="poker-summary-export" role="group" :aria-label="pt('poker.summary.export')">
        <ExportAction kind="md" direct :label="pt('poker.summary.md')" :build="asMd" data-testid="poker-summary-md" />
        <ExportAction
          kind="csv"
          direct
          :label="pt('poker.summary.csv')"
          :build="asCsv"
          data-testid="poker-summary-csv"
        />
        <ExportAction
          kind="json"
          direct
          :label="pt('poker.summary.json')"
          :build="asJson"
          data-testid="poker-summary-json"
        />
        <ExportAction kind="copy" :label="pt('poker.summary.copy')" :build="asText" data-testid="poker-summary-copy" />
        <Button data-testid="poker-summary-export-open" @click="emit('export')">
          <Icon name="lucide:download" /> {{ pt('poker.export.open') }}
        </Button>
      </div>
    </template>
  </BaseDialog>
</template>

<style scoped>
.grid {
  inline-size: 100%;
  border-collapse: collapse;
  font-size: var(--fs-md);
}
.grid th,
.grid td {
  padding: var(--sp-2) var(--sp-3);
  border-bottom: 1px solid var(--border);
  text-align: start;
}
.grid thead th {
  font-size: var(--fs-sm);
  color: var(--muted);
  font-weight: var(--fw-semi);
}
.story {
  font-weight: var(--fw-semi);
  overflow-wrap: anywhere;
}
.num {
  font-family: var(--f-mono);
  font-variant-numeric: tabular-nums;
}
.total {
  margin: var(--sp-3) 0 0;
  font-weight: var(--fw-bold);
}
.count {
  margin: var(--sp-1) 0 0;
  font-size: var(--fs-sm);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
}
</style>
