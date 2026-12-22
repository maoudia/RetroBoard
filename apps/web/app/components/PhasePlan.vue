<script setup lang="ts">
/**
 * Advanced options "Phases" (change phase-controls, group 3.1): one row per phase of the agenda with one switch per
 * capability, a reset per phase and for the whole board, and a sentence on what the running phase lets people do.
 * Only the capabilities that differ from the recommended preset are stored (a reset deletes them).
 */
import { agendaRunning, capabilityOn, type Capability, type Phase } from '@retroboard/domain'
import { customPhaseIds, doableIn, hasCustomPlan, neverAllowed, PLAN_CAPABILITIES } from '~/utils/phase-plan'
const { t } = useT()
const board = useBoardStore()
const agenda = computed(() => board.snapshot?.agenda ?? null)
/** Read only under `v-if="agenda"`. */
const phases = computed<Phase[]>(() => agenda.value!.phases)
const label = (p: Phase) => t(`agenda.phase.${p.kind}`)
const custom = computed(() => hasCustomPlan(phases.value))
const trapped = computed(() => neverAllowed(phases.value))
const summary = computed(() => {
  const a = agenda.value!
  if (!a.rules) return t('phases.summary.rulesOff')
  if (!agendaRunning(a)) return ''
  const phase = a.phases[a.current]!
  const can = doableIn(phase)
  if (capabilityOn(phase, 'freeze')) return t('phases.summary.frozen', { phase: label(phase) })
  return can.length
    ? t('phases.summary.some', { phase: label(phase), list: can.map((c) => t(`phases.can.${c}`)).join(', ') })
    : t('phases.summary.none', { phase: label(phase) })
})
const toggle = (p: Phase, c: Capability, on: boolean) => board.commands.setPhasePolicy(p.id, { [c]: on })
const resetAll = () => {
  for (const id of customPhaseIds(phases.value)) board.commands.resetPhasePolicy(id)
}
</script>

<template>
  <section v-if="agenda" class="grp plan" data-advanced data-testid="opt-phases">
    <h3>{{ t('phases.title') }}</h3>
    <p class="muted small">{{ t('phases.intro') }}</p>
    <p v-if="summary" class="sum" role="status" data-testid="phases-summary">{{ summary }}</p>
    <p v-if="trapped.length" class="warn" role="note" data-testid="phases-warn">
      <Icon name="lucide:triangle-alert" />
      {{ t('phases.warn', { list: trapped.map((c) => t(`phases.can.${c}`)).join(', ') }) }}
    </p>
    <div v-for="p in phases" :key="p.id" class="ph" :data-testid="`phase-${p.id}`" :data-kind="p.kind">
      <div class="ph-head">
        <strong>{{ label(p) }}</strong>
        <span v-if="p.policy" class="badge" data-testid="phase-custom">{{ t('phases.custom') }}</span>
        <button
          v-if="p.policy"
          type="button"
          class="btn btn-sm"
          :data-testid="`phase-reset-${p.id}`"
          @click="board.commands.resetPhasePolicy(p.id)"
        >
          <Icon name="lucide:rotate-ccw" /> {{ t('phases.reset') }}
        </button>
      </div>
      <ToggleSwitch
        v-for="c in PLAN_CAPABILITIES"
        :key="c"
        plain
        :label="t(`phases.cap.${c}`)"
        :hint="c === 'freeze' ? t('phases.cap.freeze.hint') : undefined"
        :model-value="capabilityOn(p, c)"
        :data-testid="`phase-${p.id}-${c}`"
        @update:model-value="(on: boolean) => toggle(p, c, on)"
      />
    </div>
    <div v-if="custom" class="line-end">
      <button type="button" class="btn btn-sm" data-testid="phases-reset-all" @click="resetAll">
        <Icon name="lucide:rotate-ccw" /> {{ t('phases.resetAll') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.plan {
  gap: 0.6rem;
}
.sum {
  margin: 0;
  font-weight: 600;
}
.warn {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  margin: 0;
  padding: 0.5rem 0.7rem;
  border-radius: var(--r-control);
  background: var(--surface2);
}
.ph {
  display: grid;
  gap: 0.5rem;
  padding: 0.7rem;
  border: 1px solid var(--border);
  border-radius: var(--r-control);
}
.ph-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.ph-head .btn {
  margin-inline-start: auto;
}
.badge {
  font-size: var(--fs-sm);
  padding: 0 0.5rem;
  border-radius: var(--r-pill);
  background: var(--accent-soft);
}
.line-end {
  display: flex;
  justify-content: flex-end;
}
</style>
