<script setup lang="ts">
const { t } = useT()
const board = useBoardStore()

/** Raise-hand queue (change talk-time-v2): anyone raises a hand, the facilitator passes the mic in order. */
const talk = computed(() => ((board.settings?.talkMode ?? 'off') === 'off' ? null : (board.snapshot?.talk ?? null)))
const queue = computed(() => talk.value?.queue ?? [])
const speaking = computed(() => !!talk.value?.active && talk.value.active.speaker === board.myKey)
const raised = computed(() => queue.value.some((q) => q.speaker === board.myKey))
const toggle = () => (raised.value ? board.commands.lowerHand() : board.commands.raiseHand())
</script>

<template>
  <div v-if="talk && (!speaking || queue.length)" class="talkq glass float" data-testid="talk-queue">
    <ol v-if="queue.length" class="hands" data-testid="talk-hands">
      <li v-for="(q, i) in queue" :key="q.speaker">
        <span class="n mono">{{ i + 1 }}</span> <span class="who">{{ q.label ?? t('common.anonymous') }}</span>
      </li>
    </ol>
    <div class="row">
      <button
        v-if="!speaking"
        class="btn raise"
        :class="{ 'btn-primary': !raised }"
        type="button"
        :aria-pressed="raised"
        data-testid="talk-raise"
        @click="toggle"
      >
        <Icon name="lucide:arrow-up" /> {{ t('talk.raise') }}
      </button>
      <button
        v-if="board.access.canSteer && queue.length"
        class="btn"
        type="button"
        data-testid="talk-pass"
        @click="board.commands.passMic()"
      >
        <Icon name="lucide:mic" /> {{ t('talk.pass') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.talkq {
  box-sizing: border-box;
  position: fixed;
  z-index: calc(var(--z-live) - 1);
  left: 1rem;
  bottom: 4.6rem;
  display: grid;
  gap: 0.4rem;
  padding: 0.5rem;
  border-radius: var(--r-card);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-2);
  max-width: calc(100vw - 2rem);
}
.hands {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 2px;
  font-size: var(--fs-sm);
}
.hands li {
  display: flex;
  gap: 0.4rem;
  align-items: baseline;
  min-width: 0;
}
.n {
  color: var(--muted);
}
.who {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
}
/* Phone: the raise-hand button is big and full width, easy to hit with a thumb. */
@media (max-width: 600px) {
  .talkq {
    left: 8px;
    right: 8px;
    max-width: none;
  }
  .row .btn {
    flex: 1;
    min-height: 3rem;
    justify-content: center;
  }
}
</style>
