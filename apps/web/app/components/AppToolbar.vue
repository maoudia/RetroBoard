<script setup lang="ts">
import Badge from '@retroboard/ui/Badge.vue'
import IconButton from '@retroboard/ui/IconButton.vue'
import { menuItem } from '~/utils/menu-items'
const { t } = useT()
const runUndo = useUndo()
const board = useBoardStore()
const ui = useUiStore()
const chat = useChatStore()
const layout = useLayoutStore()
/** The size every writing area shares, or null when columns differ (some have their own). */
const theme = useThemeStore()
const drafts = useDraftsStore()
const { publish } = usePublish()
/** Publishing is closed by the phase for me (facilitators are never blocked): the button says so instead of failing (#275). */
const publishGate = computed(() => board.availability('note.addMany'))
const publishClosed = computed(() => !publishGate.value.allowed && !!publishGate.value.closedBy)
const publishOffTitle = computed(() =>
  publishClosed.value
    ? t('gated.publish.closed', { phase: t(`agenda.phase.${publishGate.value.closedBy}` as never) })
    : undefined,
)

// The toolbar can wrap on narrow screens: keep the scroll padding (WCAG 2.4.11) equal to its real height.
const el = useTemplateRef<HTMLElement>('toolbarEl')
const toolsEl = useTemplateRef<HTMLElement>('toolsEl')
/** Room kept for the logo, a few letters of the board title, the shield and the board switch when the tools sit next to them. */
const MIN_BRAND_PX = 170
/** Under this width the board title is hidden: too few letters to read and too small to press. */
const MIN_TITLE_PX = 48
/** The toolbar padding (2 x 1rem) and its three column gaps (1rem each). */
const BAR_SPACING_PX = 32 + 48
const stacked = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 1024px)')
/**
 * Labels show while they fit; when they do not, the buttons turn icon-only (`data-compact`) and keep their name as tooltip
 * (the accessible name never leaves: the label is visually hidden, not removed). Measured with the labels on and in one
 * frame, so nothing flashes (change responsive-and-i18n-hardening).
 */
function fit() {
  const bar = el.value
  const tools = toolsEl.value
  if (!bar || !tools) return
  bar.removeAttribute('data-compact')
  // The board title keeps its place while it can show a few letters; a squeezed button is no target (WCAG 2.5.8): it yields to the two shields and the clock, and Options still renames.
  bar.removeAttribute('data-notitle')
  const title = bar.querySelector<HTMLElement>('.title')
  if (title && title.offsetWidth < MIN_TITLE_PX) bar.setAttribute('data-notitle', '')
  // At 1024 px and under the tools have their own row; above, they share the row with the brand and the clock.
  const room = stacked?.matches
    ? tools.clientWidth
    : bar.clientWidth -
      BAR_SPACING_PX -
      (bar.querySelector<HTMLElement>('.timer-slot')?.offsetWidth ?? 0) -
      bar.querySelector<HTMLElement>('.chrome-toggle')!.offsetWidth -
      MIN_BRAND_PX
  const compact = tools.scrollWidth > room + 1
  bar.toggleAttribute('data-compact', compact)
  for (const b of tools.querySelectorAll<HTMLElement>('.icon-btn')) {
    if (b.closest('.more-menu')) continue // rows of the More menu always show their name
    if (compact && !b.title) {
      b.title = b.querySelector(':scope > span:not(.ui-badge)')?.textContent?.trim() ?? ''
      b.dataset.fitTitle = ''
    } else if (!compact && 'fitTitle' in b.dataset) {
      b.removeAttribute('title')
      delete b.dataset.fitTitle
    }
  }
}
let observer: ResizeObserver | undefined
let content: MutationObserver | undefined
let fitFrame = 0
const fitSoon = () => {
  cancelAnimationFrame(fitFrame)
  fitFrame = requestAnimationFrame(fit)
}
onMounted(() => {
  if (!el.value || typeof ResizeObserver === 'undefined') return
  const root = document.documentElement
  observer = new ResizeObserver(() => {
    root.style.setProperty('--toolbar-actual', `${Math.ceil(el.value?.getBoundingClientRect().height ?? 0)}px`)
    fitSoon()
  })
  observer.observe(el.value)
  // Buttons come and go (undo, publish all) and labels change with the language: measure again.
  content = new MutationObserver(fitSoon)
  content.observe(toolsEl.value!, { childList: true, subtree: true, characterData: true })
  fit()
})
/** Simple keeps nine tools in view and tucks the rest behind More; advanced shows every button (change simple-mode-ux-pass, 6.2). */
const advanced = computed(() => useSettingsStore().s.uiMode === 'advanced')
onBeforeUnmount(() => {
  observer?.disconnect()
  content?.disconnect()
  cancelAnimationFrame(fitFrame)
  document.documentElement.style.removeProperty('--toolbar-actual')
})
</script>

<template>
  <header ref="toolbarEl" class="toolbar glass" data-avoid-chat :data-folded="ui.chromeHidden ? '' : undefined">
    <div class="brand">
      <BrandLogo />
      <button
        class="title"
        type="button"
        :title="t('toolbar.rename')"
        data-testid="board-title"
        @click="ui.open('options')"
      >
        <strong>{{ board.settings?.title }}</strong>
        <small class="muted">{{ theme.theme.name }}</small>
      </button>
      <EncryptionBadge />
      <SyncShield />
      <!-- Switch board: the recent boards of this device, one click away (change recent-boards-visible). -->
      <BoardsMenu v-if="advanced" />
    </div>

    <!-- With an agenda, the phase ring is the shared countdown; otherwise the plain timer. -->
    <AgendaRing v-if="board.snapshot?.agenda" class="timer-slot" />
    <TimerWidget v-else class="timer-slot" />

    <nav ref="toolsEl" class="tools" :aria-label="t('toolbar.tools')">
      <!-- Order by importance (docs/design-system.md, menus): invite, people, actions, find, present, export, activity, settings. -->
      <button class="icon-btn" type="button" data-testid="btn-share" @click="ui.open('share')">
        <Icon :name="menuItem('share').icon" class="ico" /><span>{{ t(menuItem('share').labelKey) }}</span
        ><KeyCap k="S" />
      </button>
      <ParticipantsMenu />
      <!-- Undo and redo of my own latest actions: they appear once there is something to take back (change board-undo-rewind). -->
      <span
        v-if="advanced && (board.undoDepth || board.redoDepth)"
        class="undo-pair"
        role="group"
        :aria-label="t('undo.title')"
      >
        <button
          class="icon-btn"
          type="button"
          :disabled="!board.undoDepth"
          :aria-label="t('undo.title')"
          :title="t('undo.title')"
          data-testid="btn-undo"
          @click="runUndo(false)"
        >
          <Icon name="lucide:undo-2" class="ico" />
        </button>
        <button
          class="icon-btn"
          type="button"
          :disabled="!board.redoDepth"
          :aria-label="t('redo.title')"
          :title="t('redo.title')"
          data-testid="btn-redo"
          @click="runUndo(true)"
        >
          <Icon name="lucide:redo-2" class="ico" />
        </button>
      </span>
      <button
        v-else-if="board.undoDepth || board.redoDepth"
        class="icon-btn"
        type="button"
        :disabled="!board.undoDepth"
        data-testid="btn-undo"
        :aria-label="t('undo.title')"
        :title="t('undo.title')"
        @click="runUndo(false)"
      >
        <Icon name="lucide:undo-2" class="ico" /><span>{{ t('toolbar.undo') }}</span>
      </button>
      <HistoryPanel v-if="advanced && board.access.canSteer" />
      <button class="icon-btn" type="button" data-testid="btn-actions" @click="ui.open('actions')">
        <Icon name="lucide:list-checks" class="ico" /><span>{{ t('toolbar.actions') }}</span>
        <Badge tone="count" v-if="board.openActions" data-testid="actions-count">{{ board.openActions }}</Badge>
      </button>
      <button
        class="icon-btn"
        type="button"
        :aria-pressed="chat.open"
        :aria-label="chat.unread ? t('chat.unread', { n: chat.unread }) : t('chat.title')"
        data-testid="btn-chat"
        @click="chat.toggle()"
      >
        <Icon :name="menuItem('chat').icon" class="ico" /><span>{{ t(menuItem('chat').labelKey) }}</span>
        <Badge tone="count" v-if="chat.unread" data-testid="chat-unread">{{ chat.unread }}</Badge>
      </button>
      <button
        v-if="advanced"
        class="icon-btn"
        type="button"
        data-testid="btn-filter"
        :aria-pressed="ui.filterOpen"
        @click="ui.filterOpen ? (ui.resetFilter(), (ui.filterOpen = false)) : (ui.filterOpen = true)"
      >
        <Icon name="lucide:search" class="ico" /><span>{{ t('toolbar.filter') }}</span
        ><KeyCap k="/" />
      </button>
      <button
        class="icon-btn"
        type="button"
        data-testid="btn-presenter"
        :aria-pressed="ui.presenter"
        @click="ui.presenter = !ui.presenter"
      >
        <Icon :name="menuItem('presenter').icon" class="ico" /><span>{{ t(menuItem('presenter').labelKey) }}</span
        ><KeyCap k="P" />
      </button>
      <!-- Write only shows or hides the writing areas; their size is set on the area itself (change feedback-wave-4). -->
      <button
        v-if="advanced"
        class="icon-btn"
        type="button"
        data-testid="btn-writing"
        :aria-pressed="!layout.writingHidden"
        @click="layout.setWritingHidden(!layout.writingHidden)"
      >
        <Icon :name="layout.writingHidden ? 'lucide:pencil' : 'lucide:pencil-off'" class="ico" /><span>{{
          t(layout.writingHidden ? 'toolbar.writing.show' : 'toolbar.writing.hide')
        }}</span
        ><KeyCap k="W" />
      </button>
      <!-- Publish every draft at once: lives with the writing controls, shown only while there is something to publish. -->
      <button
        v-if="drafts.count"
        class="icon-btn publish-all"
        type="button"
        :disabled="board.locked || publishClosed"
        :title="publishOffTitle ?? t('toolbar.publishAllN', { n: drafts.count })"
        :aria-label="t('toolbar.publishAllN', { n: drafts.count })"
        data-testid="publish-all"
        @click="publish()"
      >
        <Icon
          name="lucide:send"
          class="ico"
        /><!-- The trailing space keeps the visible text ("Tout publier 3") inside the accessible name (WCAG 2.5.3, axe label-content-name-mismatch): Vue drops the whitespace between the two spans. --><span
          >{{ t('toolbar.publishAll') + ' ' }}</span
        ><Badge tone="count" data-testid="draft-count">{{ drafts.count }}</Badge>
      </button>
      <ExportMenu />
      <ActivityFeed v-if="advanced" />
      <button class="icon-btn" type="button" data-testid="btn-options" @click="ui.open('options')">
        <Icon name="lucide:settings" class="ico" /><span>{{ t('toolbar.options') }}</span>
      </button>
      <MoreMenu v-if="!advanced" />
      <VariantToggle v-if="advanced" />
      <DndIndicator />
      <ProfileButton class="me" />
    </nav>
    <!-- The menus slide away and a chevron stays to bring them back: by hand, on scroll on phones, and by default in
      presenter mode (changes mobile-board-space and ux-irritants-wave-2). -->
    <IconButton
      size="sm"
      class="chrome-toggle"
      :aria-expanded="!ui.chromeHidden"
      :label="t(ui.chromeHidden ? 'toolbar.showMenus' : 'toolbar.hideMenus')"
      :data-testid="ui.chromeHidden ? 'chrome-show' : 'chrome-hide'"
      @click="ui.chromeHidden = !ui.chromeHidden"
    >
      <Icon :name="ui.chromeHidden ? 'lucide:chevrons-down' : 'lucide:chevrons-up'" />
    </IconButton>
  </header>
</template>

<style scoped>
.undo-pair {
  display: inline-flex;
  gap: 2px;
}
.toolbar {
  position: sticky;
  top: 0;
  z-index: var(--z-bar);
  display: grid;
  grid-template-columns: 1fr auto 1fr auto;
  align-items: center;
  gap: 1rem;
  min-height: var(--toolbar-h);
  padding: 0.35rem 1rem;
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}
.title {
  display: grid;
  min-width: 0;
  padding: 0.15rem 0.5rem;
  text-align: left;
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  cursor: pointer;
}
.title:hover {
  background: var(--accent-soft);
}
.title strong {
  font-family: var(--f-display);
  font-size: var(--fs-xl);
  line-height: 1.1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tools {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.1rem;
}
/* Buttons never shrink below their content: the row slides sideways instead (labels stay centred). */
.tools > *,
.tools :deep(.icon-btn) {
  flex: none;
}
.me {
  margin-left: 0.5rem;
}
/* Next to the tools the clock keeps its width: squeezed, it spilled under them and fit() measured it too narrow. */
@media (min-width: 1024px) {
  .timer-slot {
    min-width: max-content;
  }
}
@media (max-width: 1024px) {
  .toolbar {
    grid-template-columns: 1fr auto auto;
  }
  .timer-slot {
    grid-column: 2;
    grid-row: 1;
  }
  .chrome-toggle {
    grid-column: 3;
    grid-row: 1;
  }
  /* One row that slides sideways instead of wrapping: the columns keep their space (change toolbar-mobile-scroll). */
  .tools {
    grid-column: 1 / -1;
    justify-content: flex-start;
    flex-wrap: nowrap;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    padding-inline: 1rem;
    margin-inline: -1rem;
    mask-image: linear-gradient(to right, transparent 0, #000 0.9rem, #000 calc(100% - 0.9rem), transparent 100%);
  }
  .tools::-webkit-scrollbar {
    display: none;
  }
  .tools > * {
    flex: none;
    scroll-snap-align: center;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .tools {
    scroll-behavior: smooth;
  }
}
/* Labels stay in the accessibility tree on phones: visually hidden, not display:none (axe button-name). */
@media (max-width: 600px) {
  .icon-btn span:not(.ui-badge) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .icon-btn {
    position: relative;
    min-width: var(--tap);
  }
  .toolbar {
    padding-inline: 1rem;
    row-gap: 0.15rem;
  }
}
/* Icon-only when the labels do not fit (measured in fit()): same visually hidden labels; the shortcut hints stay (they take no room) and tuck into the corner. */
.toolbar[data-compact] :deep(.icon-btn:not(.more-menu *) > span:not(.ui-badge)) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.toolbar[data-compact] :deep(.icon-btn:not(.more-menu *)) {
  min-width: var(--tap);
}
.toolbar[data-compact] :deep(.icon-btn:not(.more-menu *) .keycap) {
  top: -2px;
  right: -2px;
  min-width: 14px;
  padding: 0 3px;
}
/* Phone: the board title (not its theme line) and the shield share the first row with the compact clock; the board switcher stays in the profile and on the home page. */
@media (max-width: 600px) {
  .toolbar {
    gap: 0.5rem;
  }
  .brand {
    gap: 0.35rem;
  }
  .title {
    padding-inline: 0.25rem;
  }
  .title small {
    display: none;
  }
  .brand :deep(.boards-btn) {
    display: none;
  }
}
.toolbar[data-notitle] .title {
  display: none;
}
.toolbar[data-folded] {
  row-gap: 0;
}
/* The chevron sits next to the board switch and stays when the menus are away. */
.chrome-toggle {
  flex: none;
  align-self: center;
  justify-self: end;
}
</style>
