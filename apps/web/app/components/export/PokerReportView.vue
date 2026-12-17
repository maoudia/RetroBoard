<script setup lang="ts">
import type { PokerSession, SessionStory } from '@retroboard/application'
import { pt } from '~/poker/strings'

/** The estimation report on screen and on paper (change poker-in-retroboard, task 4.3): the content of the HTML file, in the shell of the retro report. */
const props = defineProps<{ session: PokerSession }>()
const name = (x: SessionStory) =>
  `${x.key ? `${x.key} ` : ''}${x.title || pt('poker.summary.item', { n: props.session.stories.indexOf(x) + 1 })}`
const verdict = (x: SessionStory) => (x.verdict ? pt(`poker.verdict.${x.verdict}`) : '-')
const played = computed(() => props.session.stories.filter((x) => x.rounds > 0))
/** Rounds to consensus per story: a bar as long as the rounds it took, the figure the rounds to the first unanimous one. */
const bars = computed(() => {
  const most = Math.max(1, ...played.value.map((x) => x.rounds))
  return played.value.map((x) => ({
    id: `${props.session.stories.indexOf(x)}`,
    label: name(x),
    value: x.roundsToConsensus === null ? pt('poker.export.none') : String(x.roundsToConsensus),
    ratio: x.rounds / most,
    highlight: x.roundsToConsensus === null,
  }))
})
const open = computed(() => props.session.stories.filter((x) => x.status === 'parked' || x.status === 'split'))
</script>

<template>
  <article class="report" data-testid="poker-report">
    <header>
      <h2 class="ttl">{{ session.title }}</h2>
      <p class="muted">{{ pt('poker.report.title') }} - {{ session.date }}</p>
    </header>
    <section>
      <div class="kpis">
        <div class="kpi" data-testid="poker-kpi-participants">
          <b>{{ session.participants }}</b>{{ pt('poker.report.participants') }}
        </div>
        <div class="kpi">
          <b>{{ session.estimated }} / {{ session.stories.length }}</b
          >{{ pt('poker.report.estimated') }}
        </div>
        <div class="kpi">
          <b>{{ session.rounds }}</b>{{ pt('poker.report.rounds') }}
        </div>
        <div class="kpi">
          <b>{{ session.total }}</b>{{ pt('poker.report.total') }}
        </div>
      </div>
    </section>
    <section>
      <h3>{{ pt('poker.report.estimates') }}</h3>
      <p v-if="!session.stories.length" class="muted">{{ pt('poker.summary.empty') }}</p>
      <table v-else data-testid="poker-report-table">
        <thead>
          <tr>
            <th>{{ pt('poker.export.story') }}</th>
            <th>{{ pt('poker.export.estimate') }}</th>
            <th>{{ pt('poker.export.rounds') }}</th>
            <th>{{ pt('poker.export.verdict') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="x in session.stories" :key="session.stories.indexOf(x)">
            <td>{{ name(x) }}</td>
            <td>{{ x.estimate ?? '-' }}</td>
            <td>{{ x.rounds }}</td>
            <td>{{ verdict(x) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
    <section v-if="bars.length" data-testid="poker-report-trend">
      <h3>{{ pt('poker.report.trend') }}</h3>
      <ChartBars :rows="bars" :label="pt('poker.report.trend')" />
    </section>
    <section>
      <h3>{{ pt('poker.report.parked') }}</h3>
      <p v-if="!open.length" class="muted">{{ pt('poker.report.noneParked') }}</p>
      <ul v-else data-testid="poker-report-parked">
        <li v-for="x in open" :key="session.stories.indexOf(x)">
          {{ name(x) }} <span class="v">{{ pt(`poker.export.status.${x.status as 'parked' | 'split'}`) }}</span>
        </li>
      </ul>
    </section>
    <section v-if="session.withVoters">
      <h3>{{ pt('poker.report.cards') }}</h3>
      <template v-for="x in session.stories" :key="session.stories.indexOf(x)">
        <ul v-if="x.history.some((r) => r.cards)">
          <li v-for="r in x.history.filter((h) => h.cards)" :key="r.n">
            {{ name(x) }}, {{ pt('poker.export.round', { n: r.n }) }}:
            {{ r.cards!.map((c) => `${c.voter} ${c.card}`).join(', ') }}
          </li>
        </ul>
      </template>
    </section>
  </article>
</template>

<style scoped>
.report {
  display: grid;
  gap: 1rem;
}
.ttl {
  margin: 0;
}
h3 {
  margin: 0 0 0.5rem;
  font-size: var(--fs-md);
}
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
  gap: 0.5rem;
}
.kpi {
  border: 1px solid var(--border);
  border-radius: var(--r-control);
  padding: 0.5rem 0.7rem;
  font-size: var(--fs-sm);
}
.kpi b {
  display: block;
  font-size: var(--fs-2xl);
}
ul {
  margin: 0;
  padding-left: 1.2rem;
  display: grid;
  gap: 0.15rem;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}
th,
td {
  text-align: left;
  padding: 0.3rem 0.4rem;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.v {
  color: var(--muted);
  white-space: nowrap;
  font-size: var(--fs-sm);
}
</style>
