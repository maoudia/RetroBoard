<script setup lang="ts">
import Badge from '@retroboard/ui/Badge.vue'
import { menuItem } from '~/utils/menu-items'
// The bar of every Scrum Poker page (change poker-design-v2): the application's own bar (`AppBar`, the one of a board) with the poker tools in the place
// the board puts its equivalent: Invite is the first tool, as Share is on a board. A room shows the round with one status line; the start page and the
// name step show the name of the page. Language, theme, settings, help and guide links are in the profile dialog of the avatar, as everywhere.
import { pt } from '~/poker/strings'
import PokerMore from './PokerMore.vue'

const { t } = useT()
const chatStore = useChatStore()
const ui = useUiStore()
const activityStore = useActivityStore()
// On a phone or a tablet (the layout store's screen class, under 1024 px) there is no room for seven tools: the Summary, Export, the people, the activity feed, chat and Deck move behind one More button.
const layout = useLayoutStore()
const phone = computed(() => layout.cls === 'phone' || layout.cls === 'tablet')
/** Draws its content in place; the same tools sit in the More menu on a phone. */
const Plain = (_: unknown, { slots }: { slots: { default?: () => unknown } }) => slots.default?.()
const unread = computed(() => chatStore.unread + activityStore.unread)

/** `status` and `state` make it the bar of a room (the round is the page's heading); without them it is the name of the page. `invite` adds the Invite tool. */
defineProps<{
  title: string
  status?: string
  state?: string
  invite?: boolean
  roles?: boolean
  stories?: boolean
  summary?: boolean
  export?: boolean
  chat?: boolean
  activity?: boolean
  deck?: boolean
  timer?: boolean
  participants?: boolean
}>()
const emit = defineEmits<{
  invite: [event: Event]
  roles: [event: Event]
  stories: [event: Event]
  summary: [event: Event]
  export: [event: Event]
  deck: [event: Event]
}>()
</script>

<template>
  <AppBar data-testid="poker-bar" :tools-label="pt('poker.tools')">
    <template #title>
      <div v-if="status !== undefined" class="titles">
        <h1 data-testid="poker-round">{{ title }}</h1>
        <p class="status" data-testid="poker-status" :data-status="state">{{ status }}</p>
      </div>
      <p v-else class="name" data-testid="poker-name-of-page">{{ title }}</p>
    </template>
    <button
      v-if="invite"
      type="button"
      class="icon-btn"
      :aria-label="pt('poker.invite')"
      :title="pt('poker.invite')"
      data-testid="poker-invite"
      @click="emit('invite', $event)"
    >
      <Icon :name="menuItem('share').icon" class="ico" /><span class="label">{{ pt('poker.invite') }}</span>
    </button>
    <button
      v-if="stories"
      type="button"
      class="icon-btn"
      :aria-label="pt('poker.stories.open')"
      :title="pt('poker.stories.open')"
      data-testid="poker-stories-open"
      @click="emit('stories', $event)"
    >
      <Icon name="lucide:list-checks" class="ico" /><span class="label">{{ pt('poker.stories.open') }}</span>
    </button>
    <TimerWidget v-if="timer && !phone" />
    <component :is="phone ? PokerMore : Plain" :unread="unread">
      <SyncShield v-if="status !== undefined" />
      <button
        v-if="summary"
        type="button"
        class="icon-btn"
        :aria-label="pt('poker.summary.open')"
        :title="pt('poker.summary.open')"
        data-testid="poker-summary-open"
        @click="emit('summary', $event)"
      >
        <Icon name="lucide:sigma" class="ico" /><span class="label">{{ pt('poker.summary.open') }}</span>
      </button>
      <button
        v-if="$props.export"
        type="button"
        class="icon-btn"
        :aria-label="pt('poker.export.open')"
        :title="pt('poker.export.open')"
        data-testid="poker-export-open"
        @click="emit('export', $event)"
      >
        <Icon :name="menuItem('export').icon" class="ico" /><span class="label">{{ pt('poker.export.open') }}</span>
      </button>
      <span v-if="participants" class="people"><ParticipantsMenu /></span>
      <ActivityFeed v-if="activity" />
      <button
        v-if="status !== undefined"
        type="button"
        class="icon-btn"
        :aria-pressed="ui.presenter"
        data-testid="btn-presenter"
        @click="ui.presenter = !ui.presenter"
      >
        <Icon :name="menuItem('presenter').icon" class="ico" /><span class="label">{{
          t(menuItem('presenter').labelKey)
        }}</span>
      </button>
      <button
        v-if="$props.chat"
        type="button"
        class="icon-btn"
        :aria-pressed="chatStore.open"
        :aria-label="chatStore.unread ? t('chat.unread', { n: chatStore.unread }) : t('chat.title')"
        :title="t('chat.title')"
        data-testid="btn-chat"
        @click="chatStore.toggle()"
      >
        <Icon :name="menuItem('chat').icon" class="ico" /><span class="label">{{ t(menuItem('chat').labelKey) }}</span>
        {{ ' ' }}<Badge tone="count" v-if="chatStore.unread" data-testid="chat-unread">{{ chatStore.unread }}</Badge>
      </button>
      <button
        v-if="deck"
        type="button"
        class="icon-btn"
        :aria-label="pt('poker.deck.open')"
        :title="pt('poker.deck.open')"
        data-testid="poker-deck-open"
        @click="emit('deck', $event)"
      >
        <Icon name="lucide:layers" class="ico" /><span class="label">{{ pt('poker.deck.open') }}</span>
      </button>
    </component>
    <button
      v-if="roles"
      type="button"
      class="icon-btn"
      :aria-label="pt('poker.roles.open')"
      :title="pt('poker.roles.open')"
      data-testid="poker-roles"
      @click="emit('roles', $event)"
    >
      <Icon name="lucide:crown" class="ico" /><span class="label">{{ pt('poker.roles.open') }}</span>
    </button>
  </AppBar>
</template>

<style scoped>
.titles {
  display: grid;
  gap: 2px;
  min-inline-size: 0;
}
h1 {
  margin: 0;
  font-size: var(--fs-lg);
  line-height: 1.1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.status {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.name {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: var(--fw-bold);
  line-height: 1.1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
