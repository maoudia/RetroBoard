<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import IconButton from '@retroboard/ui/IconButton.vue'
import type { SnapshotNote } from '@retroboard/domain'
const { t } = useT()

const props = defineProps<{ note: SnapshotNote; inGroup?: boolean }>()
const board = useBoardStore()
const ui = useUiStore()
const rights = useNoteRights()
const unpublish = useUnpublish()
const editRight = computed(() => rights.edit(props.note))
const unpublishRight = computed(() => rights.unpublish(props.note))
/** "Edit" opens the idea in the writing zone of its column, where it is changed and saved. */
function openEdit() {
  ui.editInComposer(props.note.id, props.note.columnId)
}
/** Keyboard and touch alternative to dragging a note onto another idea (WCAG 2.5.7). */
const targets = computed(() =>
  board.itemsFor(props.note.columnId, 'time').flatMap((i) => {
    if (i.kind === 'note')
      return i.note.id === props.note.id ? [] : [{ key: i.note.id, onto: i.note.id, label: i.note.text }]
    if (i.notes.some((n) => n.id === props.note.id)) return []
    return [{ key: i.group.id, onto: i.notes[0]!.id, label: t('note.groupWithGroup', { title: i.title }) }]
  }),
)
const groupOpen = ref(false)
const goBtn = ref<InstanceType<typeof Button> | null>(null)
/** Opening the list brings its button into view: the panel may scroll, and the button sits under the list. */
watch(groupOpen, async (open) => {
  if (!open) return
  await nextTick()
  const panel = (goBtn.value?.$el as HTMLElement | undefined)?.closest<HTMLElement>('.dd-panel')
  if (panel) panel.scrollTop = panel.scrollHeight // to the very end: the bottom fade of the panel goes with it
})
const picks = ref(new Set<string>())
function togglePick(key: string) {
  const next = new Set(picks.value)
  if (!next.delete(key)) next.add(key)
  picks.value = next
}
/** This idea joins the first ticked target (a cluster or an idea); every other ticked idea joins the resulting cluster. */
function groupPicked() {
  const chosen = targets.value.filter((g) => picks.value.has(g.key))
  const [first, ...rest] = chosen
  if (!first) return
  board.commands.groupNotes(props.note.id, first.onto)
  for (const g of rest) board.commands.groupNotes(g.onto, props.note.id)
  picks.value = new Set()
}
const delAsk = ref(false)
/** A pinned note is on the shared spotlight: ask before removing it (change ux-irritants-wave-2). */
function askDelete() {
  if (props.note.pinned || !props.note.mine) delAsk.value = true
  else board.commands.deleteNote(props.note.id)
}
const clip = (s: string) => (s.length > 48 ? `${s.slice(0, 48)}...` : s)
const gate = computed(() => board.availability('action.add'))
function toAction() {
  ui.openActionFrom({ sourceId: props.note.id, text: props.note.text, owner: props.note.author ?? '' })
}
const { zoomable, openZoom } = useNoteZoom()
const entry = useEstimateEntry()
const others = computed(() => board.columns.filter((c) => c.id !== props.note.columnId))
</script>

<template>
  <Dropdown width="210px" menu>
    <template #trigger="{ toggle, open }">
      <IconButton
        size="sm"
        :label="t('note.options')"
        aria-haspopup="menu"
        :aria-expanded="open"
        :data-testid="`note-menu-${note.id}`"
        @click.stop="toggle"
      >
        <Icon name="lucide:ellipsis-vertical" />
      </IconButton>
    </template>
    <template #default="{ close }">
      <ColorPicker
        menu
        :current="note.color"
        :more-testid="`palette-open-${note.id}`"
        @pick="(board.commands.recolorNote(note.id, $event), close())"
        @more="(ui.openPalette(note.id), close())"
      />
      <button
        class="dd-item"
        type="button"
        role="menuitem"
        :disabled="!gate.allowed"
        :title="
          gate.allowed
            ? undefined
            : t('gated.actions.closed', { phase: gate.closedBy ? t(`agenda.phase.${gate.closedBy}` as never) : '' })
        "
        :data-testid="`create-action-${note.id}`"
        @click="(toAction(), close())"
      >
        <Icon name="lucide:list-checks" /> {{ t('note.toAction') }}
      </button>
      <button
        v-if="board.access.canSteer"
        class="dd-item"
        type="button"
        role="menuitem"
        :data-testid="`freeze-${note.id}`"
        @click="(note.frozen ? board.commands.unfreeze(note.id) : board.commands.freeze(note.id), close())"
      >
        <Icon :name="note.frozen ? 'lucide:flame' : 'lucide:snowflake'" />
        {{ note.frozen ? t('note.unfreeze') : t('note.freeze') }}
      </button>
      <button
        v-if="board.access.canSteer && !inGroup && !note.groupId"
        class="dd-item"
        type="button"
        role="menuitem"
        :data-testid="`pin-${note.id}`"
        @click="(note.pinned ? board.commands.unpin(note.id) : board.commands.pin(note.id), close())"
      >
        <Icon :name="note.pinned ? 'lucide:pin-off' : 'lucide:pin'" />
        {{ note.pinned ? t('note.unpin') : t('note.pin') }}
      </button>
      <button
        v-if="zoomable(note.id)"
        class="dd-item"
        type="button"
        role="menuitem"
        :data-testid="`zoom-${note.id}`"
        @click="(openZoom(note.id, note.groupId ?? null), close())"
      >
        <Icon name="lucide:zoom-in" /> {{ t('note.zoom') }}
      </button>
      <button
        v-if="entry.canStart.value"
        class="dd-item"
        type="button"
        role="menuitem"
        :data-testid="`estimate-${note.id}`"
        @click="(entry.estimate(note.id, note.columnId), close())"
      >
        <Icon name="lucide:spade" /> {{ t('estimate.entry.phase') }}
      </button>
      <button
        class="dd-item"
        type="button"
        role="menuitem"
        :data-testid="`estimate-room-${note.id}`"
        @click="(entry.inRoom(note.text), close())"
      >
        <Icon name="lucide:door-open" /> {{ t('estimate.entry.room') }}
      </button>
      <div class="dd-sep" />
      <button
        v-if="inGroup || note.groupId"
        class="dd-item"
        type="button"
        role="menuitem"
        :data-testid="`ungroup-${note.id}`"
        @click="(board.commands.ungroupNote(note.id), close())"
      >
        <Icon name="lucide:ungroup" /> {{ t('note.ungroup') }}
      </button>
      <template v-if="targets.length && !board.locked">
        <button
          class="dd-item"
          type="button"
          role="menuitem"
          aria-haspopup="true"
          :aria-expanded="groupOpen"
          :data-testid="`group-with-${note.id}`"
          @click.stop="groupOpen = !groupOpen"
        >
          <Icon name="lucide:group" /> {{ t('note.groupWith') }}
        </button>
        <div v-if="groupOpen" class="gw-list" role="group" :aria-label="t('note.groupWithList')">
          <!-- Tick several ideas, then group them all at once (change feedback-wave-6). The rows scroll, the button stays below them (change fix-group-with-menu-layout). -->
          <div class="gw-rows">
            <button
              v-for="g in targets"
              :key="g.key"
              class="dd-item gw-pick"
              type="button"
              role="menuitemcheckbox"
              :aria-checked="picks.has(g.key)"
              :data-testid="`group-onto-${g.key}`"
              @click.stop="togglePick(g.key)"
            >
              <Icon :name="picks.has(g.key) ? 'lucide:square-check' : 'lucide:square'" />
              <span>{{ clip(g.label) }}</span>
            </button>
          </div>
          <Button
            ref="goBtn"
            size="sm"
            variant="primary"
            class="gw-go"
            role="menuitem"
            :disabled="!picks.size"
            data-testid="group-bulk-go"
            @click.stop="(groupPicked(), close())"
          >
            <Icon name="lucide:group" /> {{ t('note.groupN', { n: picks.size + 1 }) }}
          </Button>
        </div>
      </template>
      <template v-if="others.length">
        <span class="lbl-sm muted">{{ t('note.moveTo') }}</span>
        <button
          v-for="c in others"
          :key="c.id"
          class="dd-item"
          type="button"
          role="menuitem"
          @click="(board.commands.moveNote(note.id, c.id), close())"
        >
          <Icon :name="`lucide:${c.icon}`" /> {{ c.title }}
        </button>
      </template>
      <template v-if="editRight.shown">
        <div class="dd-sep" />
        <!-- The author edits their idea in the writing zone; facilitators edit any idea (changes edit-published-notes and note-edit-and-unpublish). Disabled, with the reason as tooltip, when the board would refuse. -->
        <button
          class="dd-item"
          type="button"
          role="menuitem"
          :disabled="!!editRight.reason"
          :title="rights.reasonText(editRight.reason)"
          :data-testid="`edit-${note.id}`"
          @click="(openEdit(), close())"
        >
          <Icon name="lucide:pencil" /> {{ t('note.edit') }}
        </button>
        <button
          v-if="unpublishRight.shown"
          class="dd-item"
          type="button"
          role="menuitem"
          :disabled="!!unpublishRight.reason"
          :title="rights.reasonText(unpublishRight.reason)"
          :data-testid="`unpublish-${note.id}`"
          @click="(unpublish.request(note.id), close())"
        >
          <Icon name="lucide:undo-2" /> {{ t(note.mine ? 'note.unpublish' : 'note.unpublish.others') }}
        </button>
        <button
          v-if="!note.frozen"
          class="dd-item danger"
          type="button"
          role="menuitem"
          :data-testid="`delete-${note.id}`"
          @click="(askDelete(), close())"
        >
          <Icon name="lucide:trash" /> {{ t('note.delete') }}
        </button>
      </template>
    </template>
  </Dropdown>
  <ConfirmDialog
    v-model:open="delAsk"
    danger
    :title="t('note.delete.title')"
    :message="t(note.mine ? 'note.delete.pinned' : 'note.delete.others')"
    :confirm-label="t('note.delete')"
    confirm-icon="lucide:trash"
    @confirm="board.commands.deleteNote(note.id)"
  />
</template>

<style scoped>
.gw-list {
  display: grid;
  gap: 2px;
  padding-left: var(--sp-3);
  min-width: 0;
}
.gw-rows {
  display: grid;
  grid-auto-rows: max-content;
  gap: 2px;
  max-height: min(11rem, 32dvh);
  overflow-y: auto;
  overflow-x: hidden;
  min-width: 0;
  scrollbar-width: thin;
}
.lbl-sm {
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  padding: 0.3rem 0.65rem 0;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.gw-pick {
  display: flex;
  align-items: flex-start;
  gap: 0.45rem;
  text-align: left;
  border-radius: var(--r-sm);
  min-width: 0;
}
.gw-pick :deep(svg) {
  flex: none;
  margin-top: 0.2em;
}
.gw-pick[aria-checked='true'] {
  color: color-mix(in oklab, var(--accent) 80%, var(--text));
} /* accent on accent-soft fell under 4.5:1 */
.gw-pick span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.gw-go {
  margin: var(--sp-1) 0 0;
  width: 100%;
  justify-content: center;
}
</style>
