<script setup lang="ts">
const { toasts, dismiss, pause, resume } = useToasts()
const { t } = useT()
const ICONS = { ok: 'lucide:circle-check', warn: 'lucide:triangle-alert', info: 'lucide:info' } as const
</script>

<template>
  <!-- Floating cards docked under the header: the writing areas live at the bottom of the columns, so nothing
       covers them and the layout never moves (change toast-notifications-v2). -->
  <div class="toasts" data-testid="toasts">
    <TransitionGroup name="toast">
      <div
        v-for="x in toasts"
        :key="x.id"
        class="toast"
        :data-tone="x.tone"
        :role="x.tone === 'warn' ? 'alert' : 'status'"
        :style="{ '--ms': `${x.ms}ms` }"
        @pointerenter="pause(x.id)"
        @pointerleave="resume(x.id)"
        @focusin="pause(x.id)"
        @focusout="resume(x.id)"
      >
        <Icon :name="ICONS[x.tone]" class="ico" />
        <span class="txt">{{ x.text }}</span>
        <button
          v-if="x.action"
          class="act"
          type="button"
          :data-testid="x.action.testid"
          @click="(x.action.run(), dismiss(x.id))"
        >
          {{ x.action.label }}
        </button>
        <button class="x" type="button" :aria-label="t('toast.close')" :title="t('toast.close')" @click="dismiss(x.id)">
          <Icon name="lucide:x" />
        </button>
        <span class="bar" aria-hidden="true" />
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  z-index: var(--z-toast);
  left: 50%;
  translate: -50% 0;
  width: min(440px, calc(100vw - 2rem));
  display: grid;
  gap: var(--sp-2, 0.5rem);
  top: calc(var(--toolbar-actual, var(--toolbar-h, 64px)) + env(safe-area-inset-top, 0px) + 0.5rem);
  pointer-events: none;
}
.toast {
  --tone: var(--accent);
  pointer-events: auto;
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  gap: 0.6rem;
  padding: 0.7rem 0.5rem 0.8rem 0.85rem;
  border-radius: var(--r-card, 14px);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
  line-height: 1.35;
  color: var(--text, inherit);
  background: color-mix(in oklab, var(--surface) 92%, transparent);
  border: 1px solid color-mix(in oklab, var(--tone) 26%, transparent);
  box-shadow: var(--rim), var(--shadow-2);
  backdrop-filter: blur(18px) saturate(1.6);
}
.toast[data-tone='ok'] {
  --tone: var(--success);
}
.toast[data-tone='warn'] {
  --tone: var(--danger);
}
.ico {
  color: var(--tone);
  font-size: var(--fs-xl);
}
.txt {
  min-width: 0;
  overflow-wrap: anywhere;
}
.act,
.x {
  min-height: var(--tap);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font: inherit;
  cursor: pointer;
}
.act {
  padding: 0 0.9rem;
  border-radius: var(--r-pill);
  border: 1px solid var(--tone);
  background: transparent;
  color: var(--tone);
  font-weight: var(--fw-bold);
}
.act:hover {
  background: color-mix(in oklab, var(--tone) 14%, transparent);
}
.x {
  min-width: var(--tap);
  border: 0;
  background: transparent;
  color: var(--muted);
  border-radius: var(--r-pill);
}
.x:hover {
  color: var(--text, inherit);
  background: var(--accent-soft);
}
.bar {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 3px;
  width: 100%;
  background: var(--tone);
  transform-origin: left;
  animation: toast-life var(--ms) linear forwards;
}
.toast:hover .bar,
.toast:focus-within .bar {
  animation-play-state: paused;
}
@keyframes toast-life {
  to {
    transform: scaleX(0);
  }
}
.toast-enter-active {
  animation: toast-in 0.28s var(--ease);
}
.toast-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
  /* It keeps its place while it fades, and takes no tap: above the hand of a poker room it used to drop over the cards. */
  pointer-events: none;
}
.toast-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
@keyframes toast-in {
  from {
    opacity: 0;
    transform: translateY(-12px) scale(0.97);
  }
}
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active {
    animation: none;
    transition: none;
  }
  .bar {
    animation: none;
    display: none;
  }
}
</style>
