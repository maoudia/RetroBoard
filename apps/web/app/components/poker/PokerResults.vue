<script setup lang="ts">
// The results of a revealed round (change poker-design-v2, K7): the average and the median as two large numbers, the consensus meter with its
// words, the distribution, the outliers as lines with an icon and words, and the suggested card, an action for the moderator ("Use 5").
// Every figure is a word and a number: nothing is told by colour alone, and no number appears twice.
import type { ConsensusLevel, Outliers, RoundDigest, SpecialVerdict, Statistics } from '@retroboard/application'
import CardDistribution from '~/components/poker/CardDistribution.vue'
import ConsensusMeter from '~/components/poker/ConsensusMeter.vue'
import ExplainTimer from '~/components/poker/ExplainTimer.vue'
import { digestFigures, figure } from '~/poker/room-view'
import type { SpecialPlay } from '~/poker/client'
import { pt } from '~/poker/strings'

const props = defineProps<{
  stats: Statistics
  verdict: ConsensusLevel | null
  outliers: Outliers | null
  unreadable: number
  /** What the special cards say when they carry the round, and who played each of them. */
  special?: SpecialVerdict | null
  signals?: readonly SpecialPlay[]
  /** The estimate the moderator kept, shown to everybody. */
  decided: string | null
  /** The moderator can keep the suggestion; a voter reads it as text. */
  moderator: boolean
  /** The revealed rounds before this one on the same item, oldest first. */
  history?: readonly RoundDigest[]
}>()
const emit = defineEmits<{ use: [card: string] }>()

const share = computed(() => Math.round(props.stats.consensus * 100))
/** An ordinal deck has no average: its median is a card, the one the room suggests. */
const median = computed(() =>
  props.stats.median !== null ? figure(props.stats.median) : props.stats.ordinal ? props.stats.suggestion : null,
)
/** A story to split or already known has no estimate to keep. */
const suggested = computed(() =>
  props.special === 'split' || props.special === 'known' ? null : props.stats.suggestion,
)
const icons = {
  info: 'lucide:circle-help',
  pass: 'lucide:corner-up-right',
  split: 'lucide:scissors',
  known: 'lucide:badge-check',
} as const
const signalLine = (p: SpecialPlay) =>
  p.id === 'pass'
    ? pt('poker.results.passed', { names: p.names.join(', ') })
    : pt('poker.results.signal', { card: pt(`poker.special.${p.id}`), names: p.names.join(', ') })
/** The one timer sits on the first extreme card of the list: the people of both are asked in turn. */
const firstFar = computed(() => (props.outliers?.highest ? 'highest' : 'lowest'))
const far = computed(
  () =>
    [
      {
        kind: 'highest',
        icon: 'lucide:arrow-up-to-line',
        key: 'poker.results.highest',
        found: props.outliers?.highest,
      },
      { kind: 'lowest', icon: 'lucide:arrow-down-to-line', key: 'poker.results.lowest', found: props.outliers?.lowest },
    ] as const,
)
</script>

<template>
  <section class="results" :aria-label="pt('poker.results.title')" data-testid="poker-results">
    <dl v-if="stats.counted > 0" class="numbers">
      <div v-if="stats.average !== null">
        <dt>{{ pt('poker.results.average') }}</dt>
        <dd data-testid="poker-average">{{ figure(stats.average) }}</dd>
      </div>
      <div v-if="median !== null">
        <dt>{{ pt('poker.results.median') }}</dt>
        <dd data-testid="poker-median">{{ median }}</dd>
      </div>
    </dl>
    <p v-else class="muted" data-testid="poker-no-numbers">{{ pt('poker.results.noNumbers') }}</p>
    <ConsensusMeter
      v-if="verdict"
      :level="verdict"
      :headline="special ? pt(`poker.verdict.${special}`) : null"
      :share="share"
    />
    <CardDistribution class="distribution" :counts="stats.counts" />
    <ul v-if="outliers && (outliers.highest || outliers.lowest)" class="far">
      <template v-for="o in far" :key="o.kind">
        <li v-if="o.found">
          <Icon :name="o.icon" />
          <span :data-testid="`poker-outlier-${o.kind}`">{{
            pt(o.key, { card: o.found.card, names: o.found.voters.join(', ') })
          }}</span><ExplainTimer v-if="o.kind === firstFar" />
        </li>
      </template>
    </ul>
    <ul v-if="signals?.length" class="far">
      <li v-for="p in signals" :key="p.id" :class="{ quiet: p.id === 'pass' }">
        <Icon :name="icons[p.id]" /> <span :data-testid="`poker-signal-${p.id}`">{{ signalLine(p) }}</span>
      </li>
    </ul>
    <details v-if="history?.length" class="history" data-testid="poker-history">
      <summary>{{ pt('poker.history.title') }} ({{ history.length }})</summary>
      <ol>
        <li v-for="d in history" :key="d.n">
          {{
            pt('poker.history.line', {
              n: d.n,
              figures: digestFigures(d, (l) => pt(l.key, l.params)),
              verdict: d.verdict ? pt(`poker.verdict.${d.verdict}`) : '',
            })
          }}
        </li>
      </ol>
    </details>
    <p v-if="decided !== null" class="estimate" data-testid="poker-estimate">
      <Icon name="lucide:check" /> {{ pt('poker.results.estimate', { card: decided }) }}
    </p>
    <template v-else-if="suggested">
      <button v-if="moderator" type="button" class="btn use" data-testid="poker-use" @click="emit('use', suggested)">
        <Icon name="lucide:check" /> {{ pt('poker.results.use', { card: suggested }) }}
      </button>
      <p v-else class="muted" data-testid="poker-suggestion">
        {{ pt('poker.results.suggested', { card: suggested }) }}
      </p>
    </template>
    <p v-if="unreadable > 0" class="muted" role="status" data-testid="poker-unreadable">
      {{ pt('poker.results.unreadable') }}
    </p>
  </section>
</template>

<style scoped>
/* The sizes of the content grow with the type scale of a wide screen and a TV (1.125, 1.5); the buttons keep their size. */
.results {
  --scale: var(--type-scale, 1);
  display: grid;
  gap: var(--sp-2);
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: var(--shadow-1);
}
.numbers {
  margin: 0;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: var(--sp-3);
  text-align: center;
}
.numbers div {
  display: grid;
  gap: 0;
}
dt {
  font-size: calc(var(--fs-sm) * var(--scale));
  color: var(--muted);
  line-height: 1.2;
}
dd {
  margin: 0;
  font-family: var(--f-display);
  font-size: var(--fluid-3xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.far {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 2px;
  font-size: calc(var(--fs-sm) * var(--scale));
}
.far li {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  min-inline-size: 0;
  overflow-wrap: anywhere;
}
.quiet {
  color: var(--muted);
}
.estimate {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-1);
  min-block-size: 44px;
  font-size: calc(var(--fs-md) * var(--scale));
  font-weight: 700;
}
.use {
  justify-self: center;
  min-block-size: 44px;
}
.history {
  font-size: calc(var(--fs-sm) * var(--scale));
}
.history summary {
  cursor: pointer;
  min-block-size: 24px;
}
.history ol {
  margin: 0;
  padding-inline-start: var(--sp-4);
  display: grid;
  gap: 2px;
}
.muted {
  margin: 0;
  font-size: calc(var(--fs-sm) * var(--scale));
  color: var(--muted);
  text-align: center;
}
/* A tablet in portrait: the results sit under the table in two columns, the numbers, the meter and the outliers at the left, the distribution at the right. */
@media (min-width: 600px) and (max-width: 1023px) {
  .results {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap: var(--sp-4);
    align-items: center;
    padding: var(--sp-3) var(--sp-4);
  }
  .results > * {
    grid-column: 1;
  }
  .results > .distribution {
    grid-column: 2;
    grid-row: 1 / span 4;
    align-self: center;
  }
}
/* A short phone: the line of the special cards fits by tightening the rows. */
@media (max-height: 700px) {
  .results {
    gap: var(--sp-1);
  }
}
@media (forced-colors: active) {
  .results {
    border-color: CanvasText;
  }
}
</style>
