<script setup lang="ts">
import IconButton from '@retroboard/ui/IconButton.vue'
import { getTheme } from '@retroboard/themes'
import { lastOpenedLabel } from '~/utils/relative-time'

/**
 * The boards this browser opened recently (change recent-boards-visible). Local only: the list is
 * sealed with the device key, a board is reachable from its link and from here.
 */
const props = withDefaults(defineProps<{ limit?: number; exclude?: string; removable?: boolean; testid?: string }>(), {
  limit: 12,
  exclude: undefined,
  removable: false,
  testid: 'recents-list',
})
const emit = defineEmits<{ open: [] }>()
const { t, locale } = useT()
const recents = useRecentsStore()
const team = useTeamStore()
// The team switcher narrows the list to one team (change team-workspaces).
const inView = (id: string) => !team.view || team.ws.boards[id]?.teamId === team.view
const items = computed(() => recents.items.filter((r) => r.id !== props.exclude && inView(r.id)).slice(0, props.limit))
const now = ref(Date.now())
// With several teams the list becomes one lane per team, newest board first.
const lanes = computed(() => {
  if (team.teams.length < 2) return [{ id: '', label: '', items: items.value }]
  const out = team.teams.map((x) => ({
    id: x.id,
    label: `${x.emoji} ${x.name}`,
    items: items.value.filter((r) => team.ws.boards[r.id]?.teamId === x.id),
  }))
  const known = new Set(team.teams.map((x) => x.id))
  const rest = items.value.filter((r) => !known.has(team.ws.boards[r.id]?.teamId ?? ''))
  return [...out, { id: '__other', label: t('team.rest'), items: rest }].filter((l) => l.items.length)
})
</script>

<template>
  <ul v-if="items.length" class="recent" :data-testid="testid">
    <template v-for="lane in lanes" :key="lane.id">
      <li v-if="lane.label" class="lane" :data-testid="`lane-${lane.id}`">{{ lane.label }}</li>
      <li v-for="r in lane.items" :key="r.id">
        <NuxtLink :to="{ path: '/boards', hash: r.hash }" :data-testid="`recent-${r.id}`" @click="emit('open')">
          <span class="dot" :style="{ background: getTheme(r.themeId).tokens.accent }" aria-hidden="true" />
          <strong>{{ r.title }}</strong>
          <small class="muted">{{ lastOpenedLabel(r.at, now, locale) }}</small>
        </NuxtLink>
        <IconButton
          size="sm"
          v-if="removable"
          :label="t('profile.recents.remove')"
          :data-testid="`recent-remove-${r.id}`"
          @click="recents.remove(r.id)"
        >
          <Icon name="lucide:x" />
        </IconButton>
      </li>
    </template>
  </ul>
</template>

<style scoped>
.recent {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 2px;
}
.recent li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.15rem 0.35rem;
  border-radius: var(--r-sm);
}
.recent .lane {
  padding: 0.5rem 0.35rem 0.15rem;
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.recent li:not(.lane):hover {
  background: var(--accent-soft);
}
.recent a {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 32px;
  color: inherit;
  text-decoration: none;
}
.recent strong {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: var(--fw-semi);
}
.recent small {
  flex: none;
  font-size: var(--fs-xs);
}
.dot {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--border);
}
</style>
