<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import type { PhaseEnded } from '~/composables/usePhaseEnd'
const props = defineProps<{ ended: PhaseEnded }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useT()

/**
 * Time is up (change phase-end-notifications): a floating alert dialog, not a modal. It never
 * pulls the focus out of a field being typed in; with nothing being edited the primary button
 * gets the focus so keyboard users reach it at once.
 */
const board = useBoardStore()
const slot = usePopupSlot()
const ID = 'phase-end'
const primary = ref<InstanceType<typeof Button> | null>(null)

const name = (kind: string | null) => (kind ? t(`agenda.phase.${kind}` as never) : '')
const title = computed(() =>
  props.ended.source === 'agenda' ? t('phaseEnd.title', { phase: name(props.ended.phase) }) : t('phaseEnd.timer'),
)
const following = computed(() => {
  if (props.ended.source !== 'agenda') return ''
  return props.ended.next ? t('phaseEnd.next', { phase: name(props.ended.next) }) : t('phaseEnd.last')
})
const steer = computed(() => board.access.canSteer && props.ended.source === 'agenda')

function typing(): boolean {
  const el = document.activeElement as HTMLElement | null
  return !!el && el.matches('input, textarea, select, [contenteditable="true"]')
}
onMounted(async () => {
  slot.take(ID)
  await nextTick()
  if (!typing()) primary.value?.$el.focus({ preventScroll: true })
})
/** Hidden by itself after 20 s (change board-activity-feed), unless the pointer is on it (the primary button takes the focus at once, so focus cannot pause it). */
const AUTO_HIDE_MS = 20_000
let hideTimer: ReturnType<typeof setTimeout> | undefined
const arm = () => {
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => emit('close'), AUTO_HIDE_MS)
}
const hold = () => clearTimeout(hideTimer)
onMounted(arm)
onBeforeUnmount(() => {
  clearTimeout(hideTimer)
  slot.release(ID)
})

function next() {
  useEstimationStore().nextPhase()
  emit('close')
}
function more() {
  board.commands.extendPhase(2, true)
  emit('close')
}
</script>

<template>
  <aside
    class="end"
    role="alertdialog"
    aria-labelledby="phase-end-title"
    aria-describedby="phase-end-next"
    data-testid="phase-end"
    @keydown.esc="emit('close')"
    @pointerenter="hold"
    @pointerleave="arm"
  >
    <Icon name="lucide:megaphone" class="mega" aria-hidden="true" />
    <div class="txt">
      <p id="phase-end-title" class="title">{{ title }}</p>
      <p id="phase-end-next" class="sub">{{ following }}</p>
    </div>
    <div class="row">
      <Button
        v-if="steer && ended.next"
        ref="primary"
        size="sm"
        variant="primary"
        data-testid="phase-end-next"
        @click="next"
      >
        <Icon name="lucide:skip-forward" /> {{ t('phaseEnd.nextPhase') }}
      </Button>
      <Button size="sm" v-if="steer" data-testid="phase-end-more" @click="more">
        <Icon name="lucide:clock-plus" /> {{ t('phaseEnd.plus2') }}
      </Button>
      <Button
        size="sm"
        :ref="
          (el) => {
            if (!(steer && ended.next)) primary = el as InstanceType<typeof Button>
          }
        "
        data-testid="phase-end-ok"
        @click="emit('close')"
      >
        <Icon name="lucide:check" /> {{ t('phaseEnd.ok') }}
      </Button>
    </div>
  </aside>
</template>

<style scoped>
/* Doubled: board.vue's `.page > :not(.ambient)` would otherwise make it position: relative (below the columns, off screen). */
.end.end {
  position: fixed;
  z-index: calc(var(--z-popup) + 5);
  left: 50%;
  top: 84px;
  translate: -50% 0;
  width: min(30rem, calc(100vw - 32px));
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.4rem 0.8rem;
  align-items: center;
  padding: 0.9rem 1rem;
  max-height: calc(100dvh - 100px);
  overflow: auto;
  border-radius: var(--r-card, 12px);
  background: var(--surface2);
  color: var(--text);
  border: 2px solid var(--accent);
  box-shadow: var(--shadow-2);
}
.mega {
  font-size: var(--fs-2xl);
  color: var(--accent);
}
.title {
  margin: 0;
  font-weight: var(--fw-bold);
}
.sub {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
}
.row {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: flex-end;
}
@media (prefers-reduced-motion: no-preference) {
  .end.end {
    animation: drop 0.25s ease-out;
  }
}
@keyframes drop {
  from {
    opacity: 0;
    translate: -50% -12px;
  }
}
</style>
