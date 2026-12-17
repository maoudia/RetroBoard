<script setup lang="ts">
import type { PokerSession } from '@retroboard/application'
import { pt, unkeyed } from '~/utils/poker-export'

/** The poker parts of the Export dialog that are not the shared ones (change poker-in-retroboard, task 4.2): the card-by-person switch, the Jira field name and the notes. Lazy with the room. */
defineProps<{ dest: string; session: PokerSession; placeholder: string }>()
const voters = defineModel<boolean>('voters', { required: true })
const field = defineModel<string>('field', { required: true })
</script>

<template>
  <div class="extras">
    <CheckPill v-model="voters" :label="pt('poker.export.voters')" data-testid="export-poker-voters" />
    <p class="muted small">{{ pt('poker.export.voters.hint') }}</p>
    <div v-if="dest === 'jira'" class="field-name">
      <label for="export-poker-field"
        ><strong>{{ pt('poker.export.field') }}</strong></label
      >
      <input
        id="export-poker-field"
        v-model="field"
        class="field"
        type="text"
        maxlength="60"
        autocomplete="off"
        :placeholder="placeholder"
        data-testid="export-poker-field"
      />
      <p class="muted small">{{ pt('poker.export.field.hint') }}</p>
      <p v-if="unkeyed(session) > 0" class="muted small" data-testid="export-poker-unkeyed">
        {{ pt('poker.export.unkeyed', { n: unkeyed(session) }) }}
      </p>
    </div>
    <p v-if="!session.stories.length" class="muted small" data-testid="export-poker-empty">
      {{ pt('poker.export.empty') }}
    </p>
  </div>
</template>

<style scoped>
.extras,
.field-name {
  display: grid;
  gap: var(--sp-1);
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
</style>
