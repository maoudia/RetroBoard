<script setup lang="ts">
// The roles sheet of a poker room (change scrum-poker, task 2.2): the moderator passes the role on, or lets everyone moderate. Only the moderator sees its button.
import type { SeatView } from '~/poker/client'
import { COUNTDOWN_CHOICES } from '@retroboard/application'
import { pt } from '~/poker/strings'

defineProps<{ open: boolean; seats: readonly SeatView[]; everyone: boolean; autoReveal: boolean; countdown: number; quick: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; transfer: [key: string]; everyone: [value: boolean]; rhythm: [value: { autoReveal?: boolean; countdown?: number; quick?: boolean }] }>()
</script>

<template>
  <BaseDialog :open="open" :title="pt('poker.roles.title')" width="360px" @update:open="emit('update:open', $event)">
    <label class="every">
      <input type="checkbox" :checked="everyone" data-testid="poker-everyone" @change="emit('everyone', ($event.target as HTMLInputElement).checked)">
      {{ pt('poker.roles.everyone') }}
    </label>
    <p class="hint">{{ pt('poker.roles.everyoneHint') }}</p>
    <fieldset class="rhythm" data-testid="poker-rhythm">
      <legend>{{ pt('poker.rhythm.title') }}</legend>
      <label class="every">
        <input type="checkbox" :checked="autoReveal" data-testid="poker-auto-reveal" @change="emit('rhythm', { autoReveal: ($event.target as HTMLInputElement).checked })">
        {{ pt('poker.rhythm.autoReveal') }}
      </label>
      <p class="hint">{{ pt('poker.rhythm.autoRevealHint') }}</p>
      <label class="every">
        {{ pt('poker.rhythm.countdown') }}
        <select :value="countdown" class="input" data-testid="poker-countdown" @change="emit('rhythm', { countdown: Number(($event.target as HTMLSelectElement).value) })">
          <option v-for="n in COUNTDOWN_CHOICES" :key="n" :value="n">{{ n === 0 ? pt('poker.rhythm.off') : pt('poker.rhythm.seconds', { n }) }}</option>
        </select>
      </label>
      <p class="hint">{{ pt('poker.rhythm.countdownHint') }}</p>
      <label class="every">
        <input type="checkbox" :checked="quick" data-testid="poker-quick" @change="emit('rhythm', { quick: ($event.target as HTMLInputElement).checked })">
        {{ pt('poker.rhythm.quick') }}
      </label>
      <p class="hint">{{ pt('poker.rhythm.quickHint') }}</p>
    </fieldset>
    <ul v-if="seats.length" class="pass" data-testid="poker-pass-list">
      <li v-for="seat in seats" :key="seat.key">
        <button type="button" class="btn" data-testid="poker-pass" :data-name="seat.name" @click="emit('transfer', seat.key); emit('update:open', false)">
          <Icon name="lucide:crown" /> {{ pt('poker.roles.pass', { name: seat.name }) }}
        </button>
      </li>
    </ul>
    <p v-else class="hint">{{ pt('poker.roles.none') }}</p>
    <p class="hint">{{ pt('poker.roles.passHint') }}</p>
  </BaseDialog>
</template>

<style scoped>
.every { display: flex; align-items: center; gap: var(--sp-2); min-block-size: 44px; font-weight: 600; }
.rhythm { border: 0; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
.rhythm legend { padding: 0; font-weight: 700; margin-block-end: var(--sp-1); }
.every select { margin-inline-start: auto; min-block-size: 44px; }
.pass { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); }
.pass .btn { inline-size: 100%; min-block-size: 44px; justify-content: flex-start; }
.hint { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
</style>
