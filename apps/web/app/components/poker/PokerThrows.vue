<script setup lang="ts">
// Emoji thrown at the table (change scrum-poker, task 5.2): a row of a few emoji under the table and the ones that fly for a moment. A throw is a live
// frame, never an event: nothing is kept and a reload loses it. Under reduced motion it does not fly, the emoji appears and goes.
import { THROW_EMOJI } from '@retroboard/protocol'
import { pt } from '~/poker/strings'

defineProps<{ flying: readonly { id: number; name: string; emoji: string }[] }>()
const emit = defineEmits<{ throw: [emoji: string] }>()
const NAMES = ['clap', 'party', 'think', 'laugh', 'heart'] as const
const label = (i: number) => pt(`poker.throw.${NAMES[i]!}` as const)
</script>

<template>
  <div class="throws" data-testid="poker-throws">
    <div class="row" role="group" :aria-label="pt('poker.throw.title')">
      <button
        v-for="(emoji, i) in THROW_EMOJI"
        :key="emoji"
        type="button"
        class="icon-btn"
        :aria-label="label(i)"
        :title="label(i)"
        :data-testid="`poker-throw-${NAMES[i]}`"
        @click="emit('throw', emoji)"
      >
        {{ emoji }}
      </button>
    </div>
    <ul class="air" aria-hidden="true">
      <li v-for="f in flying" :key="f.id" class="fly" data-testid="poker-thrown">
        <span class="e">{{ f.emoji }}</span><span class="n">{{ f.name }}</span>
      </li>
    </ul>
    <p class="sr-only" role="status" aria-live="polite">
      {{ flying.length ? pt('poker.throw.said', { name: flying[flying.length - 1]!.name }) : '' }}
    </p>
  </div>
</template>

<style scoped>
.throws {
  position: relative;
  display: grid;
  justify-items: center;
}
.row {
  display: flex;
  gap: var(--sp-1);
  justify-content: center;
}
.air {
  list-style: none;
  margin: 0;
  padding: 0;
  position: absolute;
  inset-inline: 0;
  bottom: 100%;
  display: flex;
  justify-content: center;
  gap: var(--sp-3);
  pointer-events: none;
}
.fly {
  display: grid;
  justify-items: center;
  font-size: var(--fs-2xl);
  animation: rise 1.8s ease-out forwards;
}
.n {
  font-size: var(--fs-sm);
  color: var(--muted);
}
@keyframes rise {
  from {
    transform: translateY(0);
    opacity: 1;
  }
  to {
    transform: translateY(calc(var(--sp-6) * -2));
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .fly {
    animation: still 1.8s steps(1, end) forwards;
  }
}
@keyframes still {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
</style>
