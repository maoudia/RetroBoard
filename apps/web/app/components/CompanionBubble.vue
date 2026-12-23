<script setup lang="ts">
import type { CompanionMessage } from '~/composables/useCompanion'
const props = defineProps<{ message: CompanionMessage }>()
const emit = defineEmits<{ close: []; share: [] }>()
const { t } = useT()
const board = useBoardStore()

/**
 * The companion's line (changes local-ai-companion and funny-local-companion): a small status note at a corner, never
 * a dialog, never focus. It hides itself after a while unless the pointer is on it; the facilitator may share the line
 * with the room (it then goes to the chat, a normal message from the facilitator).
 */
const AUTO_HIDE_MS = 12_000
let timer: ReturnType<typeof setTimeout> | undefined
const arm = () => {
  clearTimeout(timer)
  timer = setTimeout(() => emit('close'), AUTO_HIDE_MS)
}
const hold = () => clearTimeout(timer)
onMounted(arm)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <aside
    class="companion"
    role="status"
    :aria-label="t('companion.aria')"
    :data-persona="props.message.persona"
    :data-source="props.message.source"
    data-testid="companion"
    @pointerenter="hold"
    @pointerleave="arm"
  >
    <Icon name="lucide:smile" class="face" aria-hidden="true" />
    <div class="txt">
      <p class="who">{{ t(`companion.${props.message.persona}.name` as never) }}</p>
      <p class="line" data-testid="companion-line">{{ props.message.text }}</p>
    </div>
    <div class="row">
      <button
        v-if="board.access.canSteer"
        class="btn btn-sm"
        type="button"
        data-testid="companion-share"
        @click="emit('share')"
      >
        <Icon name="lucide:share-2" /> {{ t('companion.share') }}
      </button>
      <button class="btn btn-sm" type="button" data-testid="companion-close" @click="emit('close')">
        <Icon name="lucide:x" /> {{ t('companion.close') }}
      </button>
    </div>
  </aside>
</template>

<style scoped>
.companion.companion {
  position: fixed;
  z-index: var(--z-popover);
  left: var(--sp-4, 16px);
  bottom: var(--sp-4, 16px);
  width: min(22rem, calc(100vw - 32px));
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.3rem 0.7rem;
  align-items: start;
  padding: 0.7rem 0.9rem;
  border-radius: var(--r-card, 12px);
  background: var(--surface2);
  color: var(--text);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-2);
}
.face {
  font-size: var(--fs-2xl);
  color: var(--accent);
}
.who {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.line {
  margin: 0;
}
.row {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: flex-end;
}
@media (prefers-reduced-motion: no-preference) {
  .companion.companion {
    animation: rise 0.25s ease-out;
  }
}
@keyframes rise {
  from {
    opacity: 0;
    translate: 0 12px;
  }
}
</style>
