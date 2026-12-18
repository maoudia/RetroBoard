<script setup lang="ts">
import {
  AGENDA_PRESETS,
  capabilityOn,
  type Capability,
  LIMITS,
  normalizePolicy,
  type PhaseInput,
  presetPhases,
} from '@retroboard/domain'
import { PLAN_CAPABILITIES } from '~/utils/phase-plan'
const { t } = useT()
/** The per-phase switches are advanced only (change phase-controls); simple mode keeps the recommended presets. */
const advanced = computed(() => useSettingsStore().s.uiMode === 'advanced')

export interface AgendaDraft {
  enabled: boolean
  phases: PhaseInput[]
  rules: boolean
  autoPublish: boolean
  autoStart?: boolean
  chain?: boolean
  /** The phase bar under the toolbar; absent means shown (change column-defaults-and-collapse). */ progressBar?: boolean
}

/** Board creation: the time-boxed agenda (presets 30/45/60/90, reorder, durations, rules). */
const model = defineModel<AgendaDraft>({ required: true })
const PRESETS = Object.keys(AGENDA_PRESETS).map(Number) as (keyof typeof AGENDA_PRESETS)[]
const total = computed(() => model.value.phases.reduce((n, p) => n + p.minutes, 0))
const phaseName = (kind: string) => t(`agenda.phase.${kind}` as never)

const patch = (p: Partial<AgendaDraft>) => {
  model.value = { ...model.value, ...p }
}
const usePreset = (n: keyof typeof AGENDA_PRESETS) => patch({ phases: presetPhases(n) })
function setMinutes(i: number, raw: string) {
  const m = Math.min(LIMITS.maxPhaseMinutes, Math.max(1, Math.round(Number(raw) || 1)))
  patch({ phases: model.value.phases.map((p, k) => (k === i ? { ...p, minutes: m } : p)) })
}
function move(i: number, by: -1 | 1) {
  const list = [...model.value.phases]
  const j = i + by
  if (j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  patch({ phases: list })
}
/** One switch of a phase: only what differs from the preset is kept, so a switch back to the preset leaves no policy. */
function setCapability(i: number, capability: Capability, on: boolean) {
  const phases = model.value.phases.map((p, k) => {
    if (k !== i) return p
    const { policy: _old, ...rest } = p
    const policy = normalizePolicy(p.kind, { ...p.policy, [capability]: on })
    return policy ? { ...rest, policy } : rest
  })
  patch({ phases })
}
const resetPolicy = (i: number) =>
  patch({
    phases: model.value.phases.map((p, k) => {
      if (k !== i) return p
      const { policy: _old, ...rest } = p
      return rest
    }),
  })
const remove = (i: number) => patch({ phases: model.value.phases.filter((_, k) => k !== i) })
</script>

<template>
  <section class="agenda" data-testid="agenda-editor">
    <ToggleSwitch
      plain
      row-class="head"
      :label="t('agenda.use')"
      :hint="t('agenda.use.hint')"
      :model-value="model.enabled"
      data-testid="agenda-enabled"
      @update:model-value="(on: boolean) => patch({ enabled: on })"
    />
    <template v-if="model.enabled">
      <ToggleSwitch
        plain
        :label="t('agenda.progressBar')"
        :hint="t('agenda.progressBar.hint')"
        :model-value="model.progressBar !== false"
        data-testid="agenda-progress-bar"
        @update:model-value="(on: boolean) => patch({ progressBar: on })"
      />
      <div class="presets" role="group" :aria-label="t('agenda.title')">
        <button
          v-for="n in PRESETS"
          :key="n"
          type="button"
          class="btn btn-sm"
          :class="{ on: total === n && model.phases.length === 8 }"
          :data-testid="`agenda-preset-${n}`"
          @click="usePreset(n)"
        >
          {{ t('agenda.preset', { n }) }}
        </button>
      </div>
      <ol class="list">
        <li v-for="(p, i) in model.phases" :key="`${p.kind}-${i}`" :data-testid="`agenda-row-${i}`">
          <span class="nm">{{ phaseName(p.kind) }}</span>
          <input
            class="field mins"
            type="number"
            min="1"
            :max="LIMITS.maxPhaseMinutes"
            :value="p.minutes"
            :aria-label="t('agenda.minutes', { phase: phaseName(p.kind) })"
            :data-testid="`agenda-minutes-${i}`"
            @change="setMinutes(i, ($event.target as HTMLInputElement).value)"
          />
          <button
            class="mini-btn"
            type="button"
            :disabled="i === 0"
            :aria-label="t('agenda.up', { phase: phaseName(p.kind) })"
            @click="move(i, -1)"
          >
            <Icon name="lucide:arrow-up" />
          </button>
          <button
            class="mini-btn"
            type="button"
            :disabled="i === model.phases.length - 1"
            :aria-label="t('agenda.down', { phase: phaseName(p.kind) })"
            @click="move(i, 1)"
          >
            <Icon name="lucide:arrow-down" />
          </button>
          <button
            class="mini-btn"
            type="button"
            :disabled="model.phases.length <= 1"
            :aria-label="t('agenda.remove', { phase: phaseName(p.kind) })"
            @click="remove(i)"
          >
            <Icon name="lucide:x" />
          </button>
          <details v-if="advanced" class="pol" :data-testid="`agenda-policy-${i}`">
            <summary>
              {{ t('agenda.policy.summary', { phase: phaseName(p.kind) })
              }}<span v-if="p.policy" class="badge">{{ t('phases.custom') }}</span>
            </summary>
            <ToggleSwitch
              v-for="c in PLAN_CAPABILITIES"
              :key="c"
              plain
              :label="t(`phases.cap.${c}`)"
              :hint="c === 'freeze' ? t('phases.cap.freeze.hint') : undefined"
              :model-value="capabilityOn(p, c)"
              :data-testid="`agenda-policy-${i}-${c}`"
              @update:model-value="(on: boolean) => setCapability(i, c, on)"
            />
            <button
              v-if="p.policy"
              type="button"
              class="btn btn-sm"
              :data-testid="`agenda-policy-reset-${i}`"
              @click="resetPolicy(i)"
            >
              <Icon name="lucide:rotate-ccw" /> {{ t('phases.reset') }}
            </button>
          </details>
        </li>
      </ol>
      <button
        v-if="!model.phases.some((p) => p.kind === 'estimate')"
        type="button"
        class="btn btn-sm"
        data-testid="agenda-add-estimate"
        @click="patch({ phases: [...model.phases, { kind: 'estimate', minutes: 40 }] })"
      >
        <Icon name="lucide:plus" /> {{ t('agenda.addEstimate') }}
      </button>
      <p class="muted" data-testid="agenda-total">{{ t('agenda.totalPlanned', { n: total }) }}</p>
      <CheckPill
        :model-value="model.rules"
        :label="t('agenda.rules')"
        data-testid="agenda-rules"
        @change="patch({ rules: ($event.target as HTMLInputElement).checked })"
      />
      <p class="muted small" data-testid="agenda-rules-hint">{{ t('agenda.rules.hint') }}</p>
      <CheckPill
        :model-value="model.autoPublish"
        :label="t('agenda.autoPublish')"
        data-testid="agenda-autopublish"
        @change="patch({ autoPublish: ($event.target as HTMLInputElement).checked })"
      />
      <CheckPill
        :model-value="model.chain !== false"
        :label="t('agenda.chain')"
        data-testid="agenda-chain"
        @change="patch({ chain: ($event.target as HTMLInputElement).checked })"
      />
      <CheckPill
        :model-value="!!model.autoStart"
        :label="t('agenda.autoStart')"
        data-testid="agenda-autostart"
        @change="patch({ autoStart: ($event.target as HTMLInputElement).checked })"
      />
    </template>
  </section>
</template>

<style scoped>
.agenda {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6rem;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}
.head > span {
  display: grid;
}
.presets {
  display: flex;
  gap: 0.35rem;
  flex-wrap: wrap;
}
.presets .on {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
  font-weight: 700;
} /* accent on its own tint is under 4.5:1 in some themes */
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.25rem;
}
li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 5.5rem auto auto auto;
  gap: 0.35rem;
  align-items: center;
}
.nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
} /* a long phase name never pushes the buttons off a phone */
.mins {
  padding: 0.3rem 0.5rem;
}
.pol {
  grid-column: 1 / -1;
  display: grid;
  gap: 0.45rem;
  padding: 0.3rem 0 0.5rem;
}
.pol > summary {
  cursor: pointer;
  font-size: var(--fs-sm);
}
.pol .btn {
  justify-self: start;
}
.badge {
  margin-inline-start: 0.5rem;
  font-size: var(--fs-sm);
  padding: 0 0.5rem;
  border-radius: var(--r-pill);
  background: var(--accent-soft);
}
.opt {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
</style>
