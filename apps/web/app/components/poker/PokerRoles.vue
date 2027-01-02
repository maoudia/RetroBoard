<script setup lang="ts">
import Select from '@retroboard/ui/Select.vue'
import Button from '@retroboard/ui/Button.vue'
// The roles sheet of a poker room (change scrum-poker, task 2.2): the moderator passes the role on, or lets everyone moderate. Only the moderator sees its button.
import type { SeatView } from '~/poker/client'
import { COUNTDOWN_CHOICES } from '@retroboard/application'
import type { Velocity } from '@retroboard/domain'
import VelocityField from '~/components/poker/VelocityField.vue'
import { pt } from '~/poker/strings'

import { ref } from 'vue'
defineProps<{
  open: boolean
  seats: readonly SeatView[]
  themeId: string
  everyone: boolean
  autoReveal: boolean
  countdown: number
  quick: boolean
  velocity: Velocity
  /** The deck is numeric: the velocity has something to convert. */
  numeric: boolean
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  close: []
  transfer: [key: string]
  rename: [key: string, name: string]
  everyone: [value: boolean]
  deck: []
  theme: [id: string]
  velocity: [value: Velocity]
  rhythm: [value: { autoReveal?: boolean; countdown?: number; quick?: boolean }]
}>()
const renaming = ref<Record<string, string>>({})
</script>

<template>
  <BaseDialog :open="open" :title="pt('poker.roles.title')" width="820px" @update:open="emit('update:open', $event)">
    <div class="roles">
      <div>
        <ToggleSwitch
          plain
          :model-value="everyone"
          data-testid="poker-everyone"
          :label="pt('poker.roles.everyone')"
          @update:model-value="emit('everyone', $event)"
        />
        <p class="hint">{{ pt('poker.roles.everyoneHint') }}</p>
        <fieldset class="rhythm" data-testid="poker-rhythm">
          <legend>{{ pt('poker.rhythm.title') }}</legend>
          <ToggleSwitch
            plain
            :model-value="autoReveal"
            data-testid="poker-auto-reveal"
            :label="pt('poker.rhythm.autoReveal')"
            @update:model-value="emit('rhythm', { autoReveal: $event })"
          />
          <p class="hint">{{ pt('poker.rhythm.autoRevealHint') }}</p>
          <label class="every">
            {{ pt('poker.rhythm.countdown') }}
            <Select
              class="field"
              :model-value="countdown"
              :options="
                COUNTDOWN_CHOICES.map((n) => ({
                  value: n,
                  label: n === 0 ? pt('poker.rhythm.off') : pt('poker.rhythm.seconds', { n }),
                }))
              "
              data-testid="poker-countdown"
              @update:model-value="emit('rhythm', { countdown: $event })"
            />
          </label>
          <p class="hint">{{ pt('poker.rhythm.countdownHint') }}</p>
          <ToggleSwitch
            plain
            :model-value="quick"
            data-testid="poker-quick"
            :label="pt('poker.rhythm.quick')"
            @update:model-value="emit('rhythm', { quick: $event })"
          />
          <p class="hint">{{ pt('poker.rhythm.quickHint') }}</p>
        </fieldset>
      </div>
      <div>
        <VelocityField :model-value="velocity" :numeric="numeric" @update:model-value="emit('velocity', $event)" />
        <ul v-if="seats.length" class="pass" data-testid="poker-pass-list">
          <li v-for="seat in seats" :key="seat.key">
            <Button
              block
              size="touch"
              data-testid="poker-pass"
              :data-name="seat.name"
              @click="(emit('transfer', seat.key), emit('update:open', false))"
            >
              <Icon name="lucide:crown" /> {{ pt('poker.roles.pass', { name: seat.name }) }}
            </Button>
            <form
              class="rename"
              @submit.prevent="
                renaming[seat.key]?.trim() && (emit('rename', seat.key, renaming[seat.key]!), (renaming[seat.key] = ''))
              "
            >
              <input
                v-model="renaming[seat.key]"
                class="field"
                type="text"
                maxlength="24"
                :aria-label="pt('poker.roles.rename', { name: seat.name })"
                data-testid="poker-rename-input"
                :data-name="seat.name"
              />
              <Button size="touch" type="submit" data-testid="poker-rename" :data-name="seat.name">
                <Icon name="lucide:pencil" /> {{ pt('poker.roles.renameSave') }}
              </Button>
            </form>
          </li>
        </ul>
        <p v-else class="hint">{{ pt('poker.roles.none') }}</p>
        <p class="hint">{{ pt('poker.roles.passHint') }}</p>
        <!-- The bar has no room for the Deck tool on a 360 px phone: the moderator reaches it here. -->
        <Button class="deck-open" data-testid="poker-roles-deck" @click="emit('deck')">
          <Icon name="lucide:layers" /> {{ pt('poker.deck.open') }}
        </Button>
        <Button danger data-testid="poker-close-room" @click="emit('close')">
          <Icon name="lucide:trash" /> {{ pt('poker.close.open') }}
        </Button>
      </div>
      <div class="lbl" data-testid="poker-options-theme">
        {{ pt('poker.theme.title') }}
        <ThemePicker :model-value="themeId" @update:model-value="emit('theme', $event)" />
      </div>
    </div>
  </BaseDialog>
</template>

<style scoped>
.every {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap);
  font-weight: var(--fw-semi);
}
.rhythm {
  border: 0;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-1);
}
.rhythm legend {
  padding: 0;
  font-weight: var(--fw-bold);
  margin-block-end: var(--sp-1);
}
.every select {
  margin-inline-start: auto;
  min-block-size: var(--tap);
}
.pass {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-2);
}
.lbl {
  display: grid;
  gap: var(--sp-2);
  font-weight: var(--fw-bold);
}
.rename {
  display: flex;
  gap: var(--sp-2);
  margin-block-start: var(--sp-1);
}
.rename .field {
  flex: 1;
  min-inline-size: 0;
  min-block-size: var(--tap);
}
.hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
</style>
