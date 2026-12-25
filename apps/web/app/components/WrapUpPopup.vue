<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { wrapUpChecklist } from '@retroboard/application'
const emit = defineEmits<{ close: [] }>()
const { t } = useT()

/**
 * Wrap-up checklist (change local-ai-companion): offered to the facilitator when the agenda ends, with the
 * report one click away. The ticks come from the board, nothing here is clicked. Floating like the phase-end
 * alert: it never takes the focus out of a field being typed in.
 */
const board = useBoardStore()
const ui = useUiStore()
const slot = usePopupSlot()
const ID = 'wrap-up'
const primary = ref<InstanceType<typeof Button> | null>(null)
const items = computed(() => (board.snapshot ? wrapUpChecklist(board.snapshot) : []))

onMounted(async () => {
  slot.take(ID)
  await nextTick()
  const el = document.activeElement as HTMLElement | null
  if (!(el && el.matches('input, textarea, select, [contenteditable="true"]')))
    primary.value?.$el.focus({ preventScroll: true })
})
onBeforeUnmount(() => slot.release(ID))
function report() {
  ui.openExport('report')
  emit('close')
}
</script>

<template>
  <aside
    class="wrap"
    role="alertdialog"
    aria-labelledby="wrap-up-title"
    data-testid="wrap-up"
    @keydown.esc="emit('close')"
  >
    <Icon name="lucide:list-checks" class="mega" aria-hidden="true" />
    <p id="wrap-up-title" class="title">{{ t('wrapUp.title') }}</p>
    <ul class="list">
      <li v-for="i in items" :key="i.id" :data-testid="`wrap-up-${i.id}`" :data-done="i.done">
        <Icon :name="i.done ? 'lucide:circle-check' : 'lucide:circle'" aria-hidden="true" />
        <span>{{ t(`wrapUp.${i.id}` as never) }}</span>
        <span v-if="i.done" class="sr-only">{{ t('wrapUp.done') }}</span>
      </li>
    </ul>
    <div class="row">
      <Button ref="primary" size="sm" variant="primary" data-testid="wrap-up-report" @click="report">
        <Icon name="lucide:file-text" /> {{ t('wrapUp.report') }}
      </Button>
      <Button size="sm" data-testid="wrap-up-later" @click="emit('close')">
        <Icon name="lucide:clock" /> {{ t('wrapUp.later') }}
      </Button>
    </div>
  </aside>
</template>

<style scoped>
.wrap.wrap {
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
.list {
  grid-column: 1 / -1;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 0.3rem;
}
.list li {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
.list li[data-done='true'] {
  color: var(--muted);
}
.row {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: flex-end;
}
@media (prefers-reduced-motion: no-preference) {
  .wrap.wrap {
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
