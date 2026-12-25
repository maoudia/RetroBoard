<script setup lang="ts">
import Badge from '@retroboard/ui/Badge.vue'
// The overflow of the room's bar on a phone (change poker-in-retroboard, 5.5): the tools that do not fit 360 px, each row with its name.
const { t } = useT()
defineProps<{ unread: number }>()
</script>

<template>
  <span class="more">
    <Dropdown width="240px">
      <template #trigger="{ toggle, open }">
        <button
          class="icon-btn"
          type="button"
          :aria-expanded="open"
          aria-haspopup="dialog"
          :aria-label="unread ? t('toolbar.more.unread', { n: unread }) : t('toolbar.more')"
          data-testid="poker-more"
          @click="toggle"
        >
          <Icon name="lucide:ellipsis" class="ico" /><span>{{ t('toolbar.more') }}</span>
          <Badge tone="count" v-if="unread" class="dot" :data-n="unread" aria-hidden="true"></Badge>
        </button>
      </template>
      <template #default>
        <div class="more-menu" role="region" :aria-label="t('toolbar.more')" data-testid="poker-more-panel">
          <slot />
        </div>
      </template>
    </Dropdown>
  </span>
</template>

<style scoped>
.more-menu {
  display: grid;
  gap: 2px;
}
.more-menu :deep(.dd) {
  display: block;
}
.more-menu :deep(.icon-btn) {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  min-height: var(--tap);
  padding: 0.4rem 0.7rem;
  border-radius: var(--r-sm);
  font-size: var(--fs-sm);
  text-align: left;
}
.more-menu :deep(.icon-btn .ico) {
  font-size: var(--fs-lg);
}
.dot::after {
  /* The count is drawn, not written: the button's name already says it, and a number in its text made it differ from the name. */
  content: attr(data-n);
}
.more-menu :deep(.icon-btn .ui-badge) {
  position: static;
  margin-left: auto;
}
/* The rows show their name: the bar's phone rule hides labels, the menu is not the bar. */
.more-menu :deep(.icon-btn span:not(.ui-badge)) {
  position: static;
  width: auto;
  height: auto;
  clip-path: none;
  overflow: visible;
}
</style>
