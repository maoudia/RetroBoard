<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import IconButton from '@retroboard/ui/IconButton.vue'
import type { Column } from '@retroboard/domain'
import { filterItems, SORT_MODES, type SortMode } from '@retroboard/application'
import { COLUMN_SIZES } from '~/stores/ui'
const { t } = useT()

const props = defineProps<{ column: Column; index: number; total: number }>()
const board = useBoardStore()
const ui = useUiStore()
const live = useLiveStore()
const theme = useThemeStore()
const sort = ref<SortMode>('time')
const size = computed(() => ui.columnSizes[props.column.id] ?? 'normal')
/** Width set by dragging the column edge (change board-layout-v2); a preset clears it. */
const dragW = ref<number | null>(null)
const customW = computed(() => dragW.value ?? ui.columnWidths[props.column.id] ?? null)
const layoutStore = useLayoutStore()
const colEl = ref<HTMLElement | null>(null)
/** Accordion presenter: a click on a folded spine unfolds that column (change presenter-accordion-motion). */
function unfold() {
  if (ui.presenter && ui.focusStyle === 'accordion' && ui.focusColumn !== null && ui.focusColumn !== props.index)
    ui.focusColumn = props.index
}
/** The facilitator's display for the room: post-it width and text size (change board-layout-v2). */
const NOTE_W = { small: '120px', normal: '150px', large: '230px' } as const
const NOTE_FS = { small: '.85em', normal: '1em', large: '1.25em' } as const
/** TV and meeting-room screens (2200 px and more) read from afar: the chosen display is scaled up so the room reads it (change board-layout-v2). */
const WALL = 1.5
const wall = computed(() => layoutStore.cls === 'wall')
const turnState = computed(() => {
  const t = board.snapshot?.turn ?? null
  return t === null ? undefined : t === props.column.id ? 'on' : 'off'
})
const display = computed(() => {
  const w = parseFloat(NOTE_W[board.settings?.noteSize ?? 'normal'])
  const f = parseFloat(NOTE_FS[board.settings?.noteText ?? 'normal'])
  // The grid turns these into its column width and text size with the personal zoom and density (base.css, change postit-visual-system).
  const fs = { '--note-fs': `${wall.value ? +(f * WALL).toFixed(2) : f}` }
  // In presentation the width comes from the stylesheet (wide notes that grow with the screen): an inline value on the grid would win over it.
  return ui.presenter ? fs : { '--note-w': `${Math.round(wall.value ? w * WALL : w)}px`, ...fs }
})
function startResize(e: PointerEvent) {
  const grip = e.currentTarget as HTMLElement
  const start = colEl.value!.getBoundingClientRect().width
  const x0 = e.clientX
  grip.setPointerCapture(e.pointerId)
  const move = (ev: PointerEvent) => {
    dragW.value = Math.max(200, Math.min(1400, start + ev.clientX - x0))
  }
  const up = () => {
    grip.removeEventListener('pointermove', move)
    if (dragW.value !== null) ui.setColumnWidth(board.roomId, props.column.id, dragW.value)
    dragW.value = null
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('pointerup', up, { once: true })
  grip.addEventListener('pointercancel', up, { once: true })
}
function resizeKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  const now = customW.value ?? colEl.value!.getBoundingClientRect().width
  ui.setColumnWidth(board.roomId, props.column.id, now + (e.key === 'ArrowRight' ? 32 : -32))
}
onMounted(() => {
  if (props.index === 0) ui.loadColumnSizes(board.roomId)
})
const onSizeKey = (e: KeyboardEvent) => {
  if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
  e.preventDefault()
  const i = COLUMN_SIZES.indexOf(size.value) + (e.key === 'ArrowRight' ? 1 : -1)
  const next = COLUMN_SIZES[Math.min(COLUMN_SIZES.length - 1, Math.max(0, i))]!
  ui.setColumnSize(board.roomId, props.column.id, next)
}
const isPhone = computed(() => layoutStore.cls === 'phone')
/** The skip link: the field, or the handle that brings the folded zone back. */
function goWrite() {
  const root = colEl.value
  const target =
    root?.querySelector<HTMLElement>(`[data-testid="draft-${props.column.id}"]`) ??
    root?.querySelector<HTMLElement>(`[data-testid="write-handle-${props.column.id}"]`)
  target?.focus()
}
const { over, bind } = useColumnDrop(() => props.column.id)

const items = computed(() =>
  filterItems(
    board.itemsFor(props.column.id, board.countsHidden && sort.value === 'votes' ? 'time' : sort.value),
    ui.filter,
  ),
)
/** Agent ideas sit in their own lane under the others, which each person can fold (change retro-mcp-and-agent-sessions). */
const lanes = computed(() => {
  const agent = items.value.filter((i) => i.kind === 'note' && i.note.agent)
  return { people: items.value.filter((i) => !(i.kind === 'note' && i.note.agent)), agent }
})
const agentsOpen = ref(true)
const noteCount = computed(() => board.snapshot?.notes.filter((n) => n.columnId === props.column.id).length ?? 0)
const openGroup = computed(
  () =>
    items.value.find((i) => i.kind === 'group' && i.group.id === ui.openGroupIds[props.column.id]) as
      Extract<(typeof items.value)[number], { kind: 'group' }> | undefined,
)
const colorIndex = computed(() => props.column.color ?? props.index % 8)
const hasClusters = computed(() => items.value.some((i) => i.kind === 'group'))
const appSettings = useSettingsStore()
/** In presentation mode the ideas of every group show by default (a preference, on); the toggle then collapses instead (change feedback-wave-7). */
const expanded = computed(() =>
  ui.presenter && appSettings.s.presentGroups
    ? !ui.expandedColumns.has(props.column.id)
    : ui.expandedColumns.has(props.column.id),
)
</script>

<template>
  <section
    ref="colEl"
    tabindex="-1"
    class="col"
    data-drop
    :class="{ over }"
    :data-focused="ui.presenter && ui.focusColumn === index ? '' : undefined"
    :data-turn="turnState"
    :style="{ '--col': `var(--note-${colorIndex})`, ...(customW ? { '--w': `${customW}px` } : {}) }"
    :data-testid="`column-${column.id}`"
    :data-anchor="column.id"
    data-anchor-kind="column"
    :aria-label="column.title"
    :data-size="customW ? 'custom' : size"
    v-bind="bind"
    @keydown="onSizeKey"
    @click="unfold"
  >
    <header>
      <span class="badge-ico"><Icon :name="`lucide:${column.icon}`" /></span>
      <div class="titles">
        <h2 :title="column.title" data-testid="column-title">{{ column.title }}</h2>
        <p v-if="column.subtitle" class="muted">{{ column.subtitle }}</p>
      </div>
      <LiveMarkers :peers="live.inColumn.get(column.id)" :testid="`live-column-${column.id}`" />
      <span class="count mono" :title="t('column.count', { n: noteCount })">{{ noteCount }}</span>
      <Dropdown menu>
        <template #trigger="{ toggle, open }">
          <IconButton
            size="sm"
            :active="sort !== 'time'"
            aria-haspopup="menu"
            :aria-expanded="open"
            :label="t('column.sort')"
            :data-testid="`col-sort-${column.id}`"
            @click="toggle"
          >
            <Icon name="lucide:arrow-up-down" />
          </IconButton>
        </template>
        <template #default="{ close }">
          <button
            v-for="m in SORT_MODES"
            :key="m"
            class="dd-item"
            type="button"
            role="menuitemradio"
            :aria-checked="sort === m"
            :disabled="m === 'votes' && board.countsHidden"
            :title="m === 'votes' && board.countsHidden ? t('column.sortUnavailable') : undefined"
            :data-testid="`sort-${m}-${column.id}`"
            @click="((sort = m), close())"
          >
            <Icon :name="sort === m ? 'lucide:check' : 'lucide:minus'" /> {{ t(`column.sort.${m}` as never) }}
          </button>
        </template>
      </Dropdown>
      <IconButton
        v-if="hasClusters && appSettings.s.collapseButtons"
        size="sm"
        :pressed="expanded"
        :data-testid="`expand-${column.id}`"
        :label="expanded ? t('cluster.collapseAll') : t('cluster.expandAll')"
        @click="ui.toggleExpanded(column.id)"
      >
        <Icon :name="expanded ? 'lucide:fold-vertical' : 'lucide:unfold-vertical'" />
      </IconButton>
      <Dropdown menu width="0px">
        <template #trigger="{ toggle, open }">
          <IconButton
            size="sm"
            :active="size !== 'normal' || !!customW"
            aria-haspopup="menu"
            :aria-expanded="open"
            :label="t('column.size')"
            :data-testid="`col-size-${column.id}`"
            @click="toggle"
          >
            <Icon name="lucide:move-horizontal" />
          </IconButton>
        </template>
        <template #default="{ close }">
          <!-- One shared size control with the writing area (change hotfix-ux-wave8). No words: four outlined bars of growing width, same look as the writing-size control (change feedback-wave-6). -->
          <SizePicker
            class="width-seg"
            menu
            :model-value="size"
            :options="COLUMN_SIZES"
            :label="t('column.size')"
            :option-label="(z) => t(`column.size.${z}` as never)"
            :testid="(z) => `size-${z}-${column.id}`"
            @update:model-value="
              (z) => {
                ui.setColumnSize(board.roomId, column.id, z)
                close()
              }
            "
          />
        </template>
      </Dropdown>
      <ColumnMenu :column="column" :index="index" :count="total" :note-count="noteCount" />
    </header>

    <!-- Skip link: the writing zone is the last block of the column, a keyboard user does not tab through every note to reach it (change writing-zone-at-column-bottom). -->
    <button
      v-if="!ui.presenter && !isPhone"
      class="skip-write"
      type="button"
      :data-testid="`skip-write-${column.id}`"
      @click="goWrite"
    >
      {{ t('private.skip') }}
    </button>

    <div class="notes">
      <TransitionGroup
        name="note"
        tag="div"
        class="grid"
        :style="display"
        :data-note-size="board.settings?.noteSize ?? 'normal'"
      >
        <template v-for="it in lanes.people" :key="it.key">
          <NoteCard v-if="it.kind === 'note'" :note="it.note" />
          <GroupCard v-else :item="it" :secret="board.countsHidden" :expanded="expanded" />
        </template>
      </TransitionGroup>
      <section v-if="lanes.agent.length" class="agents-lane" :data-testid="`agents-lane-${column.id}`">
        <Button
          size="sm"
          :aria-expanded="agentsOpen"
          :data-testid="`agents-toggle-${column.id}`"
          @click.stop="agentsOpen = !agentsOpen"
        >
          <Icon :name="agentsOpen ? 'lucide:chevron-down' : 'lucide:chevron-right'" aria-hidden="true" />
          <Icon name="lucide:bot" aria-hidden="true" /> {{ t('agents.lane', { n: lanes.agent.length }) }}
        </Button>
        <TransitionGroup
          v-if="agentsOpen"
          name="note"
          tag="div"
          class="grid"
          :style="display"
          :data-note-size="board.settings?.noteSize ?? 'normal'"
        >
          <template v-for="it in lanes.agent" :key="it.key">
            <NoteCard v-if="it.kind === 'note'" :note="it.note" />
          </template>
        </TransitionGroup>
      </section>
      <p v-if="!items.length" class="empty muted">{{ themeText(theme.theme).emptyColumn }}</p>
    </div>

    <!-- The composer sits at the foot of the column, under the notes that scroll above it; the drafts tray stacks above its field (change writing-zone-at-column-bottom).
         Presenter mode is shown to the room: my private drafts stay off screen. -->
    <PrivateSection v-show="!ui.presenter" :column="column" :color-index="colorIndex" />

    <LazyGroupPanel v-if="openGroup" :key="openGroup.group.id" :item="openGroup" />
    <span
      class="col-grip"
      role="separator"
      aria-orientation="vertical"
      tabindex="0"
      :aria-label="t('column.resize', { title: column.title })"
      :aria-valuenow="Math.round(customW ?? colEl?.getBoundingClientRect().width ?? 340)"
      aria-valuemin="200"
      aria-valuemax="1400"
      :data-testid="`col-grip-${column.id}`"
      @pointerdown.prevent="startResize"
      @keydown="resizeKey"
    />
  </section>
</template>

<style scoped>
/* Column turns (change ux-irritants-wave-3): the open column zooms and glows, the others get a light hatch mask and a dead writing area. */
.col.col[data-turn='on'] {
  flex: 1.5 1 470px;
  min-width: min(470px, 92vw);
  outline: 2px solid var(--accent);
  outline-offset: -2px;
  box-shadow: var(--shadow-2);
  z-index: var(--z-lifted);
}
.col.col[data-turn='off'] {
  flex: 1 1 270px;
  min-width: min(270px, 86vw);
  opacity: 0.82;
}
.col.col[data-turn='off'] :deep(.priv-wrap) {
  position: relative;
  pointer-events: none;
  filter: saturate(0.35);
  opacity: 0.6;
}
.col.col[data-turn='off'] :deep(.priv-wrap)::after {
  content: '';
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    135deg,
    transparent 0 8px,
    color-mix(in oklab, var(--text) 7%, transparent) 8px 16px
  );
}
.col.col {
  transition:
    flex-grow 0.35s var(--ease),
    max-width 0.35s var(--ease),
    opacity 0.3s,
    outline-color 0.3s;
}
@media (prefers-reduced-motion: reduce) {
  .col.col {
    transition: none;
  }
}

.col {
  --note-w: 150px;
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  flex: 1 1 340px;
  min-width: min(340px, 86vw);
  max-width: none; /* use the whole width: no empty strip at the right of the board (change feedback-wave-7) */
  background: color-mix(in oklab, var(--surface) 88%, transparent);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  box-shadow: var(--shadow-1);
  border-top: 3px solid var(--col);
  transition:
    border-color 0.2s,
    box-shadow 0.2s,
    background 0.2s;
}
.col[data-size='narrow'] {
  flex-basis: 240px;
  min-width: min(240px, 86vw);
  max-width: 300px;
}
.col[data-size='wide'] {
  flex: 2 1 560px;
  min-width: min(560px, 92vw);
  max-width: none;
}
.col[data-size='full'] {
  flex: 0 0 100%;
  min-width: 0;
  max-width: none;
}
.col[data-size='custom'] {
  flex: 0 0 var(--w);
  min-width: min(var(--w), 92vw);
  max-width: none;
}
/* Drag the right edge to set the width (mouse, touch, keyboard arrows). */
.col-grip {
  position: absolute;
  top: 12px;
  bottom: 12px;
  right: -13px;
  width: 10px;
  z-index: var(--z-float);
  cursor: col-resize;
  touch-action: none;
  border-radius: var(--r-pill);
}
/* Touch screens and phones: no drag handle on the edge (a swipe there resized the column to full width); the size menu does it. */
@media (pointer: coarse), (max-width: 600px) {
  .col-grip {
    display: none;
  }
}
.col-grip::after {
  content: '';
  position: absolute;
  inset: 30% 3px;
  border-radius: var(--r-pill);
  background: var(--border);
  opacity: 0;
  transition: opacity var(--dur-fast);
}
.col:hover .col-grip::after,
.col-grip:focus-visible::after,
.col-grip:active::after {
  opacity: 1;
  background: var(--accent);
}
.col.over {
  border-color: var(--accent);
  box-shadow:
    0 0 0 3px var(--accent-soft),
    var(--shadow-1);
  background: color-mix(in oklab, var(--accent) 6%, var(--surface));
}
header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.8rem 0.8rem 0.5rem;
}
/* Phones: five controls share the header with the title, which was cut to two letters. */
@media (max-width: 600px) {
  header {
    gap: 0.3rem;
    padding-inline: 0.6rem;
  }
}
.badge-ico {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  flex: none;
  font-size: var(--fs-xl);
  border-radius: var(--r-card);
  background: var(--col);
  color: var(--note-ink);
}
.titles {
  flex: 1;
  min-width: 0;
  display: grid;
}
h2 {
  font-size: var(--fs-xl);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.titles p {
  font-size: var(--fs-xs);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.count {
  padding: 0.1rem 0.55rem;
  border-radius: var(--r-pill);
  background: var(--surface2);
  border: 1px solid var(--border);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
}
.notes {
  position: relative;
  flex: 1;
  min-height: 120px;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0.6rem 0.8rem 1rem;
  scrollbar-width: thin;
}
/* Masonry (change postit-visual-system, task 1.2): notes of different heights pack into columns without the holes a row grid leaves.
   Width, text size and spacing come from the facilitator's display, the personal zoom and the density (base.css). */
.grid {
  --col-w: max(6.5rem, calc(var(--note-w) * var(--zoom) * var(--dens-w)));
  position: relative;
  display: block;
  column-width: var(--col-w);
  column-gap: var(--dens-gap);
  font-size: calc(1em * var(--note-fs, 1) * var(--zoom) * var(--dens-fs));
}
.grid > :deep(*) {
  break-inside: avoid;
  margin-bottom: var(--dens-gap);
}
.agents-lane {
  display: grid;
  gap: var(--sp-2);
  justify-items: stretch;
}
.agents-lane > .btn {
  justify-self: start;
}
.empty {
  text-align: center;
  padding: 1.5rem 0.5rem;
  font-style: italic;
}
.width-seg {
  margin: 0.2rem;
}
/* Visually hidden until it takes the focus (WCAG 2.4.1): first stop after the column title. */
.skip-write {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.skip-write:focus-visible {
  position: static;
  width: auto;
  height: auto;
  margin: 0 0.8rem 0.4rem;
  padding: 0.35rem 0.75rem;
  clip-path: none;
  align-self: flex-start;
  border: 1px solid var(--accent);
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--accent);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}
</style>
