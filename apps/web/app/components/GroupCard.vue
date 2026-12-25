<script setup lang="ts">
import type { ColumnItem } from '@retroboard/application'
import { prefersReducedMotion } from '~/utils/fx'
const { t } = useT()

const props = defineProps<{ item: Extract<ColumnItem, { kind: 'group' }>; secret: boolean; expanded?: boolean }>()
const board = useBoardStore()
const ui = useUiStore()
const over = ref(false)
const fromHere = computed(() => board.actionsBySource.get(props.item.group.id)?.length ?? 0)
const dock = computed(
  () => !props.expanded && (fromHere.value > 0 || (!!props.item.group.votable && board.votingEnabled)),
)
const columnVotes = computed(() => board.columns.find((c) => c.id === props.item.group.columnId)?.votable !== false)
const top = computed(() => props.item.notes[0]!)
// Snap (change postit-visual-system, task 3.1): a note joining the cluster makes the stack click into place; reduced motion skips the class.
const snapped = ref(false)
watch(
  () => props.item.notes.length,
  (now, before) => {
    if (now <= before || prefersReducedMotion()) return
    snapped.value = true
  },
)

function onDrop() {
  over.value = false
  // A cluster dropped on this one merges into it (this one keeps its title).
  const gid = ui.dragGroupId
  ui.dragGroupId = null
  if (gid) {
    if (gid !== props.item.group.id) board.commands.mergeGroups(gid, props.item.group.id)
    return
  }
  const id = ui.dragNoteId
  ui.dragNoteId = null
  if (id && !props.item.notes.some((n) => n.id === id)) board.commands.groupNotes(id, top.value.id)
}
function onDragStart(e: DragEvent) {
  if (touch.touching()) return e.preventDefault()
  ui.dragGroupId = props.item.group.id
  e.dataTransfer?.setData('text/plain', props.item.group.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
const open = () => {
  cancelPeek()
  ui.openGroup(props.item.group.columnId, props.item.group.id)
}

// Peek (change cluster-reveal-motion): resting a mouse or pen on the stack for 300 ms lists its notes.
// Touch never peeks (a tap opens the cluster); keyboard users open it with Enter.
const PEEK_DELAY_MS = 300
/** Eight lines fit the spread; a longer cluster ends with "+N more" (it used to clip after five, change hotfix-ux-wave8). */
const PEEK_MAX = 8
const PEEK_ROW = 34
const peekAt = ref<{ left: number; top: number; width: number } | null>(null)
const stackEl = ref<HTMLElement | null>(null)
let peekTimer: ReturnType<typeof setTimeout> | undefined
function cancelPeek() {
  clearTimeout(peekTimer)
  peekAt.value = null
  document.removeEventListener('keydown', onPeekKey)
}
const onPeekKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') cancelPeek()
}
function schedulePeek(e: PointerEvent) {
  if (e.pointerType === 'touch' || ui.dragNoteId || ui.dragGroupId) return
  clearTimeout(peekTimer)
  peekTimer = setTimeout(() => {
    const r = stackEl.value?.getBoundingClientRect()
    if (!r || ui.dragNoteId || ui.dragGroupId) return
    const width = Math.min(Math.max(r.width, 240), window.innerWidth - 16)
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8)
    const height =
      (Math.min(props.item.notes.length, PEEK_MAX) + (props.item.notes.length > PEEK_MAX ? 1 : 0)) * PEEK_ROW + 16
    const below = r.bottom + 6
    const top = below + height > window.innerHeight ? Math.max(8, r.top - 6 - height) : below
    peekAt.value = { left, top, width }
    document.addEventListener('keydown', onPeekKey)
  }, PEEK_DELAY_MS)
}
onBeforeUnmount(cancelPeek)
// A long press with a finger lifts the cluster (change responsive-and-i18n-hardening, task 3.2); a mouse uses the native drag.
// A double tap or double click on the stack zooms its first idea and steps through the cluster (change note-zoom-on-double-tap); the first tap still opens the cluster, nothing waits.
const { openZoom } = useNoteZoom()
useNoteZoomGesture(stackEl, {
  follow: true,
  enabled: () => !props.expanded && !ui.dragGroupId,
  zoom: () => {
    if (openZoom(top.value.id, props.item.group.id)) {
      cancelPeek()
      ui.closeGroup(props.item.group.columnId)
    }
  },
})
const touch = useTouchDrag(stackEl, {
  enabled: () => !props.expanded && !board.locked,
  begin: () => {
    cancelPeek()
    ui.dragGroupId = props.item.group.id
  },
  end: () => {
    ui.dragGroupId = null
    over.value = false
  },
})
</script>

<template>
  <div class="cluster" :class="{ expanded }">
    <section
      v-if="expanded"
      class="inline"
      :class="{ over }"
      tabindex="-1"
      data-drop
      :data-source-id="item.group.id"
      :data-testid="`cluster-inline-${item.group.id}`"
      @dragover.prevent="over = !!(ui.dragNoteId || ui.dragGroupId)"
      @dragleave="over = false"
      @drop.prevent.stop="onDrop"
    >
      <div class="ibar">
        <button
          class="ihead"
          type="button"
          :aria-label="t('group.label', { title: item.title, n: item.notes.length })"
          @click="open"
        >
          <Icon name="lucide:layers" /> <strong>{{ item.title }}</strong>
          <span class="muted">{{ item.notes.length }}</span>
        </button>
        <!-- The expanded cluster keeps its vote inside its frame (#272). -->
        <VoteControl
          v-if="item.group.votable && board.votingEnabled"
          :id="item.group.id"
          kind="cluster"
          :votes="item.group.votes"
          :ups="item.group.ups"
          :downs="item.group.downs"
          :my-choice="item.group.myChoice"
          :my-votes="item.group.myVotes"
          :label="item.title"
        />
      </div>
      <div class="inotes">
        <NoteCard v-for="n in item.notes" :key="n.id" :note="n" in-group />
      </div>
    </section>
    <button
      v-else
      ref="stackEl"
      type="button"
      class="stack"
      data-drop
      :class="{ over, docked: dock, snap: snapped }"
      :data-testid="`group-${item.group.id}`"
      :data-source-id="item.group.id"
      :aria-label="t('group.label', { title: item.title, n: item.notes.length })"
      :style="{ '--c': `var(--note-${top.color})`, '--c2': `var(--note-${item.notes[1]?.color ?? top.color})` }"
      draggable="true"
      @animationend="snapped = false"
      @dragstart="(cancelPeek(), onDragStart($event))"
      @dragend="ui.dragGroupId = null"
      @pointerenter="schedulePeek"
      @pointerleave="cancelPeek"
      @click="open"
      @dragover.prevent="over = !!(ui.dragNoteId || ui.dragGroupId)"
      @dragleave="over = false"
      @drop.prevent.stop="onDrop"
    >
      <span class="layer l2" aria-hidden="true" />
      <span class="layer l1" aria-hidden="true" />
      <span class="face">
        <span class="fold" aria-hidden="true" />
        <span class="text">{{ item.title }}</span>
        <span class="meta">
          <span class="count"><Icon name="lucide:layers" /> {{ item.notes.length }}</span>
          <span v-if="item.group.pinned" class="count pin" :data-testid="`pinned-${item.group.id}`"
            ><Icon name="lucide:pin" /> {{ t('note.pinned') }}</span
          >
          <span
            v-if="item.group.frozen"
            class="count"
            :title="t('error.frozen')"
            :data-testid="`frozen-${item.group.id}`"
            ><Icon name="lucide:snowflake" /> {{ t('note.frozen') }}</span
          >
          <span v-if="!secret && !item.group.votable && columnVotes" class="votes mono"
            ><Icon name="lucide:thumbs-up" /> {{ item.votes }}</span
          >
        </span>
      </span>
    </button>
    <LazyGroupMenu v-if="!expanded" :item="item" />
    <Teleport to="body">
      <!-- Pointer-only preview: keyboard and screen reader users open the cluster itself. -->
      <ul
        v-if="peekAt"
        class="peek"
        aria-hidden="true"
        :style="{ left: `${peekAt.left}px`, top: `${peekAt.top}px`, width: `${peekAt.width}px` }"
        :data-testid="`peek-${item.group.id}`"
      >
        <li v-for="n in item.notes.slice(0, PEEK_MAX)" :key="n.id" :style="{ '--c': `var(--note-${n.color})` }">
          {{ n.text }}
        </li>
        <li v-if="item.notes.length > PEEK_MAX" class="more">
          {{ t('group.peek.more', { n: item.notes.length - PEEK_MAX }) }}
        </li>
      </ul>
    </Teleport>
    <!-- Outside the stack button (no nested buttons). One band inside the face: badges wrap, nothing leaves the card (change feedback-wave-6). -->
    <div v-if="dock" class="dock" :data-testid="`dock-${item.group.id}`">
      <button
        v-if="fromHere"
        class="abadge"
        type="button"
        :aria-label="t('actions.countLabel', { n: fromHere })"
        :data-testid="`action-badge-${item.group.id}`"
        @click.stop="ui.openActionsFor(item.group.id)"
      >
        <Icon name="lucide:list-checks" aria-hidden="true" /> {{ t('actions.count', { n: fromHere }) }}
      </button>
      <!-- A cluster is voted as one idea. -->
      <VoteControl
        v-if="item.group.votable && !expanded && board.votingEnabled"
        :id="item.group.id"
        class="gvote"
        kind="cluster"
        :votes="item.group.votes"
        :ups="item.group.ups"
        :downs="item.group.downs"
        :my-choice="item.group.myChoice"
        :my-votes="item.group.myVotes"
        :label="item.title"
      />
    </div>
  </div>
</template>

<style scoped>
/* start: the card is as tall as its face, so the vote (absolute) never lands below it in a stretched grid row (#272) */
.cluster {
  position: relative;
  min-width: 0;
  align-self: start;
}
.cluster.expanded {
  column-span: all;
} /* the column is a multi-column masonry (change postit-visual-system): an open cluster takes the whole width */
.inline {
  display: grid;
  gap: 0.5rem;
  padding: 0.5rem;
  border: 2px dashed color-mix(in oklab, var(--accent) 45%, transparent);
  border-radius: var(--r-card);
}
.inline.over {
  border-style: solid;
  border-color: var(--accent);
}
.ibar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.ihead {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--text);
  cursor: pointer;
  font: inherit;
  text-align: left;
}
.inotes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--note-w, 150px)), 1fr));
  grid-auto-rows: min-content;
  align-items: start;
  gap: 0.6rem;
  min-width: 0;
}
.inotes > :deep(.note) {
  height: auto;
  overflow: visible;
}
.dock {
  position: absolute;
  left: 0.55rem;
  right: 0.55rem;
  bottom: 0.45rem;
  z-index: var(--z-lifted);
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.3rem;
  min-width: 0;
  pointer-events: none;
}
.dock > * {
  pointer-events: auto;
  max-width: 100%;
  min-width: 0;
}
.stack.docked .face {
  padding-bottom: 2.9rem;
  min-height: 128px;
}
.abadge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.12rem 0.5rem;
  border-radius: var(--r-pill);
  border: 1.5px solid color-mix(in oklab, var(--note-ink) 35%, transparent);
  background: color-mix(in oklab, var(--c, var(--surface)) 85%, transparent);
  color: var(--note-ink);
  font: inherit;
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  cursor: pointer;
}
.gvote {
  margin-left: auto;
  color: var(--note-ink);
}
.stack {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  touch-action: manipulation;
  text-align: left;
  min-height: 112px;
  color: var(--note-ink);
  transition: transform var(--dur-base) var(--ease);
  min-width: 0;
}
.stack:hover {
  transform: translateY(-3px) scale(1.015);
}
.stack.over {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
  border-radius: var(--r-xs);
}
.layer {
  position: absolute;
  inset: 0;
  border-radius: calc(var(--r-card) / 3 + 2px);
  box-shadow: var(--shadow-1);
}
.l2 {
  background: var(--c2);
  transform: translate(7px, -7px) rotate(2.2deg);
  filter: brightness(0.94);
}
.l1 {
  background: var(--c);
  transform: translate(3px, -3px) rotate(-1.4deg);
  filter: brightness(0.97);
}
.face {
  position: relative;
  display: grid;
  gap: 0.5rem;
  align-content: space-between;
  min-height: 112px;
  padding: 0.75rem 0.8rem 0.6rem;
  background: var(--c);
  border-radius: calc(var(--r-card) / 3 + 2px);
  box-shadow: var(--shadow-1);
}
.fold {
  position: absolute;
  top: 0;
  right: 0;
  width: 26px;
  height: 26px;
  border-top-right-radius: calc(var(--r-card) / 3 + 2px);
  background: linear-gradient(225deg, var(--bg) 0 50%, color-mix(in oklab, var(--c) 70%, #000) 50%);
}
.text {
  overflow-wrap: anywhere;
  font-weight: var(--fw-semi);
  line-height: 1.25;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  padding-right: 34px;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  justify-content: space-between;
  align-items: center;
  font-size: var(--fs-xs);
  font-weight: 800;
}
.count,
.votes {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.1rem 0.5rem;
  border-radius: var(--r-pill);
  background: color-mix(in oklab, var(--note-ink) 12%, transparent);
}
.pin {
  background: var(--accent);
  color: var(--accent-ink);
}
</style>

<style>
.peek {
  position: fixed;
  z-index: var(--z-popover);
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0.5rem;
  list-style: none;
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: var(--shadow-2, 0 8px 24px rgb(0 0 0 / 0.25));
  pointer-events: none;
  max-height: 80vh;
  overflow: hidden;
  animation: peek-in 0.15s ease-out;
}
.peek li {
  padding: 0.3rem 0.5rem;
  border-radius: var(--r-xs);
  background: var(--c, var(--surface2));
  color: var(--note-ink);
  font-size: var(--fs-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.peek li.more {
  background: none;
  color: var(--muted);
}
@keyframes peek-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .peek {
    animation: none;
  }
}
</style>
