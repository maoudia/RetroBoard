<script setup lang="ts">
import Chip from '@retroboard/ui/Chip.vue'
/** Picks the team whose boards the lists show and whose way of starting a board the next one follows (change team-workspaces). */
const { t } = useT()
const team = useTeamStore()
</script>

<template>
  <div
    v-if="team.teams.length >= 2"
    class="switcher"
    role="group"
    :aria-label="t('team.switcher')"
    data-testid="team-switcher"
  >
    <Chip :on="!team.view" data-testid="team-switch-all" @click="team.view = ''">{{ t('team.all') }}</Chip>
    <Chip
      v-for="x in team.teams"
      :key="x.id"
      :on="team.view === x.id"
      :data-testid="`team-switch-${x.id}`"
      @click="team.switchTo(x.id)"
    >
      <span aria-hidden="true">{{ x.emoji }}</span> {{ x.name }}
    </Chip>
  </div>
</template>

<style scoped>
.switcher {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
</style>
