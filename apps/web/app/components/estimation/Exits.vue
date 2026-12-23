<script setup lang="ts">
// What the facilitator may do after a reveal (change board-estimation-phase, task 2.2): vote again, keep the suggested card anyway, park the ticket or
// mark it to split. A majority of special cards says which one is the main action. Nothing here creates a ticket: it only moves this one.
import { primaryOf } from '~/poker/room-view'

const { t } = useT()
const estimation = useEstimationStore()
const view = computed(() => estimation.view)
const item = computed(() => view.value?.item ?? null)
const special = computed(() => view.value?.special ?? null)
const primary = computed(() => primaryOf(view.value?.verdict ?? null, special.value))
const suggested = computed(() =>
  special.value === 'split' || special.value === 'known' ? null : (view.value?.stats?.suggestion ?? null),
)
const decided = computed(() => view.value?.round?.decided != null)
const flag = (f: 'parked' | 'split') => item.value && estimation.command({ t: 'item.flag', item: item.value, flag: f })
</script>

<template>
  <div v-if="item" class="exits" data-testid="estimate-exits">
    <p v-if="special === 'split'" class="said" data-testid="estimate-most">{{ t('estimate.exit.mostSplit') }}</p>
    <p v-else-if="special === 'known'" class="said" data-testid="estimate-most">{{ t('estimate.exit.mostKnown') }}</p>
    <div class="acts">
      <button
        v-if="special === 'split'"
        type="button"
        class="btn btn-primary act"
        data-testid="estimate-split"
        @click="flag('split')"
      >
        <Icon name="lucide:split" /> {{ t('estimate.exit.split') }}
      </button>
      <button
        v-else-if="special === 'known'"
        type="button"
        class="btn btn-primary act"
        data-testid="estimate-close"
        @click="flag('parked')"
      >
        <Icon name="lucide:check" /> {{ t('estimate.exit.close') }}
      </button>
      <button
        type="button"
        class="btn act"
        :class="{ 'btn-primary': primary === 'revote' && special !== 'split' }"
        data-testid="estimate-revote"
        @click="estimation.startRound(item, true)"
      >
        <Icon name="lucide:rotate-ccw" /> {{ t('estimate.ticket.revote') }}
      </button>
      <Dropdown menu>
        <template #trigger="{ toggle, open }">
          <button
            type="button"
            class="btn act"
            aria-haspopup="menu"
            :aria-expanded="open"
            data-testid="estimate-exit-menu"
            @click="toggle"
          >
            <Icon name="lucide:list-x" /> {{ t('estimate.exit.menu') }}
          </button>
        </template>
        <template #default="{ close }">
          <button
            v-if="suggested !== null && !decided"
            type="button"
            role="menuitem"
            class="dd-item"
            data-testid="estimate-exit-use"
            @click="(estimation.decide(suggested), close())"
          >
            {{ t('estimate.exit.use', { card: suggested }) }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="dd-item"
            data-testid="estimate-exit-park"
            @click="(flag('parked'), close())"
          >
            <Icon name="lucide:pause" /> {{ t('estimate.exit.park') }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="dd-item"
            data-testid="estimate-exit-split"
            @click="(flag('split'), close())"
          >
            <Icon name="lucide:split" /> {{ t('estimate.exit.split') }}
          </button>
        </template>
      </Dropdown>
    </div>
  </div>
</template>

<style scoped>
.exits {
  display: grid;
  gap: var(--sp-1);
  justify-items: center;
}
.said {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.acts {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--sp-2);
}
.act {
  min-block-size: var(--tap);
}
</style>
