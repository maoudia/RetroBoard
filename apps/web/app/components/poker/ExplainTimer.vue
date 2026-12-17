<script setup lang="ts">
// The "please explain" timer of the extreme cards (task 3.2): a minute for the people who played the highest and the lowest card to say why.
// It is a local helper of the device that presses it: nothing is sent, so it costs the relay nothing. The time left is a word and a number,
// never a colour or a ring alone, and it is announced once when it is over.
import { clockOf, EXPLAIN_SECONDS } from '~/poker/room-view'
import { pt } from '~/poker/strings'

const left = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined

function stop(): void {
  if (timer !== undefined) clearInterval(timer)
  timer = undefined
  left.value = null
}

function start(): void {
  stop()
  // The time left comes from a deadline, not from counting ticks: a tab that sleeps in the background still shows the true time.
  const deadline = Date.now() + EXPLAIN_SECONDS * 1000
  left.value = EXPLAIN_SECONDS
  timer = setInterval(() => {
    left.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    if (left.value === 0 && timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }, 250)
}

onBeforeUnmount(stop)
defineExpose({ start, stop })
</script>

<template>
  <span class="explain" data-testid="poker-explain">
    <button
      v-if="left === null"
      type="button"
      class="mini"
      :aria-label="pt('poker.explain.start')"
      :title="pt('poker.explain.start')"
      data-testid="poker-explain-start"
      @click="start"
    >
      <Icon name="lucide:timer" /><span class="sr-only">{{ pt('poker.explain.short') }}</span>
    </button>
    <template v-else>
      <span class="clock" role="timer" data-testid="poker-explain-clock">{{
        left === 0 ? pt('poker.explain.over') : pt('poker.explain.left', { clock: clockOf(left) })
      }}</span>
      <button
        type="button"
        class="mini"
        :aria-label="pt('poker.explain.stop')"
        data-testid="poker-explain-stop"
        @click="stop"
      >
        <Icon name="lucide:square" /><span class="sr-only">{{ pt('poker.explain.stop') }}</span>
      </button>
    </template>
  </span>
</template>

<style scoped>
.explain {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
}
/* A target of 24 px at least (WCAG 2.2): the results of a phone have no room for a 44 px line of their own. */
.mini {
  flex: none;
  margin-block: -4px;
  justify-content: center;
  min-inline-size: 24px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-block-size: 24px;
  padding-block: 0;
  padding-inline: var(--sp-1);
  font-size: calc(var(--fs-sm) * var(--scale));
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.clock {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
</style>
