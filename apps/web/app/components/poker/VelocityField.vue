<script setup lang="ts">
// The velocity of a team (change poker-team-velocity): points per workday and the switch, in the room options and on the start page.
import { isPointsPerDay, type Velocity, VELOCITY_MAX, VELOCITY_MIN } from '@retroboard/domain'
import { pt } from '~/poker/strings'

const props = defineProps<{ modelValue: Velocity; numeric: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: Velocity] }>()
/** Only a number the room accepts is sent; anything else puts the last good value back. */
function rate(e: Event) {
  const input = e.target as HTMLInputElement
  if (isPointsPerDay(input.valueAsNumber))
    emit('update:modelValue', { ...props.modelValue, pointsPerDay: input.valueAsNumber })
  else input.value = String(props.modelValue.pointsPerDay)
}
</script>

<template>
  <div class="velocity" data-testid="poker-velocity">
    <ToggleSwitch
      plain
      :model-value="modelValue.enabled"
      data-testid="poker-velocity-on"
      :label="pt('poker.velocity.show')"
      @update:model-value="emit('update:modelValue', { ...modelValue, enabled: $event })"
    />
    <label class="every">
      {{ pt('poker.velocity.rate') }}
      <input
        class="input"
        type="number"
        step="0.1"
        :value="modelValue.pointsPerDay"
        :min="VELOCITY_MIN"
        :max="VELOCITY_MAX"
        data-testid="poker-velocity-rate"
        @change="rate"
      />
    </label>
    <p v-if="!numeric" class="hint" data-testid="poker-velocity-numeric">{{ pt('poker.velocity.numericOnly') }}</p>
  </div>
</template>

<style scoped>
.velocity {
  display: grid;
  gap: var(--sp-1);
}
.every {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap);
  font-weight: var(--fw-semi);
}
.every .input {
  margin-inline-start: auto;
  inline-size: 6rem;
  min-block-size: var(--tap);
}
.hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
</style>
