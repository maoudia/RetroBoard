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
    if (left.value === 0 && timer !== undefined) { clearInterval(timer); timer = undefined }
  }, 250)
}

onBeforeUnmount(stop)
defineExpose({ start, stop })
</script>

<template>
  <div class="explain" data-testid="poker-explain">
    <button v-if="left === null" type="button" class="btn" data-testid="poker-explain-start" @click="start"><Icon name="lucide:timer" /> {{ pt('poker.explain.start') }}</button>
    <template v-else>
      <p class="clock" role="timer" data-testid="poker-explain-clock">
        <Icon name="lucide:timer" /> {{ left === 0 ? pt('poker.explain.over') : pt('poker.explain.left', { clock: clockOf(left) }) }}
      </p>
      <button type="button" class="btn" data-testid="poker-explain-stop" @click="stop"><Icon name="lucide:square" /> {{ pt('poker.explain.stop') }}</button>
    </template>
  </div>
</template>

<style scoped>
.explain { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: var(--sp-2); }
.btn { min-block-size: 44px; }
.clock { margin: 0; display: flex; align-items: center; gap: var(--sp-1); font-size: calc(var(--fs-md) * var(--scale)); font-weight: 700; font-variant-numeric: tabular-nums; }
</style>
