<script setup lang="ts">
/**
 * The secondary tools of the simple toolbar (change simple-mode-ux-pass, 6.2): redo, history, filter, writing areas,
 * activity, boards and light or dark, each with its name. Advanced mode keeps them all in view and has no More menu.
 */
const { t } = useT()
const runUndo = useUndo()
const board = useBoardStore()
const ui = useUiStore()
const layout = useLayoutStore()
const activity = useActivityStore()
const root = ref<HTMLElement | null>(null)

/** A row that closes the menu gives the focus back to More: the row it was on is gone. */
function done(close: () => void) {
  close()
  requestAnimationFrame(() => root.value?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }))
}
function filter(close: () => void) {
  if (ui.filterOpen) {
    ui.resetFilter()
    ui.filterOpen = false
  } else ui.filterOpen = true
  done(close)
}
</script>

<template>
  <span ref="root" class="more">
    <Dropdown width="240px">
      <template #trigger="{ toggle, open }">
        <button
          class="icon-btn"
          type="button"
          :aria-expanded="open"
          aria-haspopup="dialog"
          :aria-label="activity.unread ? t('toolbar.more.unread', { n: activity.unread }) : t('toolbar.more')"
          data-testid="btn-more"
          @click="toggle"
        >
          <Icon name="lucide:ellipsis" class="ico" /><span>{{ t('toolbar.more') }}</span>
          <span v-if="activity.unread" class="badge" data-testid="more-unread">{{ activity.unread }}</span>
        </button>
      </template>
      <template #default="{ close }">
        <div class="more-menu" role="region" :aria-label="t('toolbar.more')" data-testid="more-panel">
          <button
            class="icon-btn"
            type="button"
            :disabled="!board.redoDepth"
            data-testid="btn-redo"
            @click="
              runUndo(true)
              done(close)
            "
          >
            <Icon name="lucide:redo-2" class="ico" /><span>{{ t('redo.title') }}</span>
          </button>
          <HistoryPanel v-if="board.access.canSteer" />
          <button
            class="icon-btn"
            type="button"
            :aria-pressed="ui.filterOpen"
            data-testid="btn-filter"
            @click="filter(close)"
          >
            <Icon name="lucide:search" class="ico" /><span>{{ t('toolbar.filter') }}</span
            ><KeyCap k="/" />
          </button>
          <button
            class="icon-btn"
            type="button"
            :aria-pressed="!layout.writingHidden"
            data-testid="btn-writing"
            @click="
              layout.setWritingHidden(!layout.writingHidden)
              done(close)
            "
          >
            <Icon :name="layout.writingHidden ? 'lucide:pencil' : 'lucide:pencil-off'" class="ico" /><span>{{
              t(layout.writingHidden ? 'toolbar.writing.show' : 'toolbar.writing.hide')
            }}</span
            ><KeyCap k="W" />
          </button>
          <ActivityFeed />
          <BoardsMenu row />
          <VariantToggle labelled />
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
  min-height: 44px;
  padding: 0.4rem 0.7rem;
  border-radius: var(--r-sm);
  font-size: var(--fs-sm);
  text-align: left;
}
.more-menu :deep(.icon-btn .ico) {
  font-size: var(--fs-lg);
}
.more-menu :deep(.icon-btn:disabled) {
  color: var(--muted);
  cursor: default;
}
.more-menu :deep(.icon-btn .badge) {
  position: static;
  margin-left: auto;
}
.more-menu :deep(.keycap) {
  position: static;
  margin-left: auto;
}
</style>
