<script setup lang="ts">
import IconButton from '@retroboard/ui/IconButton.vue'
import { similarIdeas } from '@retroboard/application'
import { NOTE_COLOR_COUNT, type Column } from '@retroboard/domain'
import { WRITE_SIZES } from '~/stores/ui'
import { MAX_WRITE_PX, MIN_WRITE_PX } from '~/utils/layout'
const { t } = useT()

const props = defineProps<{ column: Column; colorIndex: number }>()
const board = useBoardStore()
const drafts = useDraftsStore()
const layout = useLayoutStore()
const ui = useUiStore()
const settings = useSettingsStore()
/** Phones write in a bottom sheet (change publishing-ux-redesign): the column keeps only the drafts tray, the folding of the writing area does not apply. */
const phone = computed(() => layout.cls === 'phone')
const sheeted = computed(() => phone.value && ui.composeColumn === props.column.id)
/** Folded by the agenda going back before Write (change phase-transition-guidance), on every screen size; one banner shows it. */
const { hidden: phaseHidden } = useWritingHidden()
const folded = computed(
  () =>
    phaseHidden.value ||
    (!phone.value && (layout.writingHidden || layout.columnWriteHidden(board.roomId ?? '', props.column.id))),
)
/** Columns locked together (the columns icon): the double chevron folds and unfolds every column at once (change feedback-wave-7). */
function fold() {
  if (settings.s.linkColumns) layout.setWritingHidden(true)
  else layout.setColumnWriteHidden(board.roomId ?? '', props.column.id, true)
}
function unfold() {
  if (settings.s.linkColumns) {
    layout.setWritingHidden(false)
    return
  }
  if (layout.writingHidden) {
    layout.setWritingHidden(false)
    return
  }
  layout.setColumnWriteHidden(board.roomId ?? '', props.column.id, false)
}
const identity = useIdentityStore()
const { publish } = usePublish()
const draftText = computed({
  get: () => drafts.compose(props.column.id),
  set: (v: string) => drafts.setCompose(props.column.id, v),
})
/**
 * Edit mode (change note-edit-and-unpublish): a published idea of this column is open in the composer. Its text and colour are held
 * apart from the draft being typed, which waits untouched; the idea stays on the board until "Save".
 */
const noteRights = useNoteRights()
const announcer = useLiveAnnouncer()
const toasts = useToasts()
const editing = computed(() =>
  ui.composerEdit?.columnId === props.column.id ? (board.noteById(ui.composerEdit.noteId) ?? null) : null,
)
const editText = ref('')
const editColour = ref(0)
const editRefusal = computed(() => (editing.value ? noteRights.edit(editing.value).reason : null))
const text = computed({
  get: () => (editing.value ? editText.value : draftText.value),
  set: (v: string) => {
    if (editing.value) editText.value = v
    else draftText.value = v
  },
})
const drop = useWritingDrop(() => props.column.id)
/** Drag the grip under the writing field to set its height (mouse, touch, keyboard); a preset clears it (change board-layout-v2). */
const fieldEl = ref<HTMLTextAreaElement | null>(null)
const dragH = ref<number | null>(null)
const fieldH = computed(() => dragH.value ?? ui.writeHeightOf(props.column.id))
function startGrow(e: PointerEvent) {
  const grip = e.currentTarget as HTMLElement
  const start = fieldEl.value?.getBoundingClientRect().height ?? 52
  const y0 = e.clientY
  grip.setPointerCapture(e.pointerId)
  const move = (ev: PointerEvent) => {
    dragH.value = Math.max(MIN_WRITE_PX, Math.min(MAX_WRITE_PX, start + ev.clientY - y0))
  }
  const up = () => {
    grip.removeEventListener('pointermove', move)
    if (dragH.value !== null) ui.setColumnWriteHeight(board.roomId, props.column.id, dragH.value)
    dragH.value = null
  }
  grip.addEventListener('pointermove', move)
  grip.addEventListener('pointerup', up, { once: true })
  grip.addEventListener('pointercancel', up, { once: true })
}
/** Double-click on the grip: back to the column's default height and size. */
function resetSize() {
  ui.setColumnWriteHeight(board.roomId, props.column.id, null)
}
function setSize(z: (typeof WRITE_SIZES)[number]) {
  if (settings.s.linkColumns) ui.setAllWriteSize(board.roomId, z)
  else ui.setColumnWriteSize(board.roomId, props.column.id, z)
}
function growKey(e: KeyboardEvent) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
  e.preventDefault()
  const now = fieldH.value ?? fieldEl.value?.getBoundingClientRect().height ?? 52
  ui.setColumnWriteHeight(board.roomId, props.column.id, now + (e.key === 'ArrowDown' ? 24 : -24))
}
/** On touch screens the keyboard's return key adds a line; the buttons act. */
const coarse = ref(false)
onMounted(() => {
  coarse.value = window.matchMedia('(pointer: coarse)').matches
})
const mine = computed(() => drafts.forColumn(props.column.id))
/** Writing closed by the current phase: greyed composer with the reason (facilitators keep it open). */
const gate = computed(() => board.availability('note.addMany'))
const turnOff = computed(() => {
  const t = board.snapshot?.turn ?? null
  return t !== null && t !== props.column.id
})
const closed = computed(() => !gate.value.allowed || turnOff.value)
/** Look-alike ideas already published in this column, computed on this device while I type. */
const similar = computed(() =>
  text.value.trim().length >= 4
    ? (similarIdeas(text.value, board.snapshot?.notes ?? [], props.column.id, 1)[0] ?? null)
    : null,
)
function showSimilar(id: string) {
  const el = document.querySelector<HTMLElement>(`[data-anchor="${id}"]`)
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.classList.remove('flash')
  void el.offsetWidth
  el.classList.add('flash')
}

/** Signature of the next notes: my name, or anonymous. One click switches (no name yet: opens the name dialog). */
const signed = computed(() => identity.showName && identity.name.trim() !== '')
function setSignature(named: boolean) {
  if (named && identity.name.trim() === '') {
    ui.open('name')
    return
  }
  if (signed.value === named) return
  identity.set({ name: identity.name, showName: named })
  board.updateIdentity(identity.identity)
}
/** Colour of the next notes: the column default until the author picks another swatch (kept for the following notes). */
const picked = ref<number | null>(null)
const colour = computed(() => (editing.value ? editColour.value : (picked.value ?? props.colorIndex)))
function pickColour(i: number) {
  if (editing.value) editColour.value = i
  else picked.value = i
}
const colorsOpen = ref(false)
/** Adding keeps the field focused: on a phone the keyboard stays open so several notes can be stacked in a row. */
function add() {
  if (drafts.add(props.column.id, text.value, colour.value)) text.value = ''
  keepFocus()
}
/**
 * Phones close the keyboard when the field loses focus, and a tap on a button moves the focus on some browsers even
 * with preventDefault on mousedown. So: the tap itself never takes the focus (pointerdown prevented), the action runs
 * on pointerup, and the field is focused again now and on the next frame if anything stole it (change feedback-wave-6).
 */
function keepFocus() {
  const el = fieldEl.value
  if (!el) return
  el.focus({ preventScroll: true })
  requestAnimationFrame(() => {
    if (document.activeElement !== el && !el.disabled) el.focus({ preventScroll: true })
  })
}
let tapDone = false
function tapUp(e: PointerEvent, fn: () => void) {
  if (e.pointerType === 'mouse' || (e.currentTarget as HTMLButtonElement).disabled) return
  tapDone = true
  setTimeout(() => {
    tapDone = false
  }, 500)
  fn()
}
function tapClick(fn: () => void) {
  if (tapDone) {
    tapDone = false
    return
  }
  fn()
}
/** Publish: the note being typed joins the stack, then everything stacked in this column goes out and the keyboard closes. */
function publishNow() {
  drafts.add(props.column.id, text.value, colour.value)
  text.value = ''
  const ids = drafts.forColumn(props.column.id).map((d) => d.id)
  fieldEl.value?.blur()
  if (sheeted.value) ui.closeCompose()
  if (ids.length) publish(ids)
}
/** Enter: draft. Shift+Enter: new line. Ctrl/Cmd+Enter: publish now. Escape: clear. */
function onKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (editing.value) {
    // Edit mode: Enter or Ctrl/Cmd+Enter saves, Shift+Enter adds a line, Escape cancels.
    if (e.key === 'Enter' && !e.shiftKey && (e.ctrlKey || e.metaKey || !coarse.value)) {
      e.preventDefault()
      saveEdit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cancelEdit()
    }
    return
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    publishNow()
  } else if (e.key === 'Enter' && !e.shiftKey && !coarse.value) {
    e.preventDefault()
    add()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    // First Escape clears what was typed, the next one leaves the field (so board shortcuts work again) or closes the phone sheet.
    if (text.value) text.value = ''
    else if (sheeted.value) ui.closeCompose()
    else (e.target as HTMLElement).blur()
  }
}

/** Opening an idea here loads its text and colour; the zone unfolds, the field takes the focus and the screen reader is told. */
watch(
  () => (ui.composerEdit?.columnId === props.column.id ? ui.composerEdit.noteId : null),
  async (id) => {
    const n = id ? board.noteById(id) : undefined
    if (!id || !n) return
    editText.value = n.text
    editColour.value = n.color
    if (folded.value) unfold()
    announcer.polite(t('note.edit.opened', { text: n.text.length > 60 ? `${n.text.slice(0, 60)}...` : n.text }))
    await nextTick()
    fieldEl.value?.focus({ preventScroll: true })
    fieldEl.value?.setSelectionRange(editText.value.length, editText.value.length)
  },
  { immediate: true, flush: 'post' },
)
/** The idea vanished while it was open (deleted, sent back by someone): nothing left to save. */
watch(
  () => ui.composerEdit?.columnId === props.column.id && !editing.value,
  (gone) => {
    if (!gone) return
    ui.stopComposerEdit()
    if (sheeted.value) ui.closeCompose()
    toasts.push(t('note.edit.gone'), 'warn')
  },
)
/** On a phone, closing the sheet (backdrop, close button) gives the edit up. */
watch(sheeted, (on) => {
  if (!on && phone.value && editing.value) ui.stopComposerEdit()
})
function endEdit(message: 'note.edit.saved' | 'note.edit.cancelled') {
  ui.stopComposerEdit()
  if (sheeted.value) ui.closeCompose()
  announcer.polite(t(message))
}
function saveEdit() {
  const n = editing.value
  const next = editText.value.trim()
  if (!n || !next) return
  if (editRefusal.value) {
    toasts.push(noteRights.reasonText(editRefusal.value)!, 'warn')
    return
  }
  const sent = next === n.text ? { ok: true as const } : board.commands.editNote(n.id, next)
  if (!sent.ok) {
    toasts.push(t(sent.error === 'locked' ? 'error.locked' : 'publish.offline'), 'warn')
    return
  }
  if (editColour.value !== n.color) board.commands.recolorNote(n.id, editColour.value)
  endEdit('note.edit.saved')
}
function cancelEdit() {
  endEdit('note.edit.cancelled')
}
/** Nothing to save: empty, or the same as it is. */
const editUnchanged = computed(
  () => !editing.value || (editText.value.trim() === editing.value.text && editColour.value === editing.value.color),
)

/** The phone sheet sits above the on-screen keyboard: the visual viewport tells how much of the screen the keyboard takes. */
const inset = ref(0)
function syncInset() {
  const vv = window.visualViewport
  inset.value = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0
}
function watchViewport(on: boolean) {
  const vv = window.visualViewport
  if (!vv) return
  vv.removeEventListener('resize', syncInset)
  vv.removeEventListener('scroll', syncInset)
  if (on) {
    syncInset()
    vv.addEventListener('resize', syncInset)
    vv.addEventListener('scroll', syncInset)
  } else inset.value = 0
}
/** Opening the sheet, or switching column with a chip, puts the cursor in the field. */
watch(
  sheeted,
  async (on) => {
    watchViewport(on)
    if (!on) return
    await nextTick()
    fieldEl.value?.focus({ preventScroll: true })
  },
  { immediate: true, flush: 'post' },
)
onBeforeUnmount(() => watchViewport(false))
/** One chip per visible column in the sheet: the target of the next note. */
const chips = computed(() => board.columns.filter((c) => !c.hidden))
</script>

<template>
  <!-- The writing area folds with a vertical slide: for every column (toolbar) or for this one (its own button);
       one handle brings it back (changes board-layout-v2 and ux-irritants-wave-2). On a phone the composer is a bottom sheet
       with one chip per column and the column keeps the drafts tray (change publishing-ux-redesign). -->
  <div class="priv-wrap" :data-folded="folded ? '' : undefined" data-writing-area>
    <div class="priv-clip" :inert="folded">
      <section
        v-show="!phone || mine.length || editing || drop.canEdit.value"
        class="priv"
        :class="{ 'drop-ready': drop.canEdit.value, 'drop-over': drop.overZone.value }"
        :data-area="ui.writeSizeOf(column.id)"
        :aria-label="t('private.section', { title: column.title })"
        data-drop
        :data-testid="`writing-zone-${column.id}`"
        v-bind="drop.zone"
      >
        <!-- An idea dragged over the zone says what a drop does: edit it here, or (on the draft stack) send it back to drafts. -->
        <p v-if="drop.canEdit.value" class="drop-hint" :data-testid="`drop-edit-${column.id}`" aria-hidden="true">
          <Icon name="lucide:pencil" /> {{ t('note.edit.here') }}
        </p>
        <div
          v-if="drop.canUnpublish.value"
          class="stack-drop"
          :class="{ over: drop.overStack.value }"
          data-drop
          :data-testid="`drop-stack-${column.id}`"
          v-bind="drop.stack"
        >
          <Icon name="lucide:undo-2" /> {{ t('note.unpublish.here') }}
        </div>
        <header>
          <span class="title" :title="t('private.hint')"
            ><Icon name="lucide:eye-off" /><span v-if="phone">{{ t('private.tray') }}</span
            ><span class="sr-only">{{ t('private.title') }}. {{ t('private.hint') }}</span></span
          >
          <GatedHint compact :availability="gate" what="gated.write" :testid="`gated-${column.id}`" />
          <button
            v-if="mine.length"
            class="btn btn-sm btn-primary pub-count"
            type="button"
            :disabled="board.locked || closed"
            :data-testid="`publish-${column.id}`"
            @click="publish(mine.map((d) => d.id))"
          >
            <Icon name="lucide:send" /><span class="sr-only">{{ t('private.publish') }}</span
            ><span aria-hidden="true">{{ mine.length }}</span>
          </button>
          <template v-if="!phone">
            <!-- Size in place: S M L right here, and a link that makes the choice apply to every column (change feedback-wave-4). -->
            <SizePicker
              :model-value="ui.writeSizeOf(column.id)"
              :options="WRITE_SIZES"
              :label="t('private.area')"
              :option-label="(z) => t(`private.area.${z}` as never)"
              :testid="(z) => `area-${z}-${column.id}`"
              @update:model-value="setSize"
            />
            <IconButton
              class="all"
              size="sm"
              :pressed="settings.s.linkColumns"
              :label="t('private.area.all')"
              :data-testid="`area-all-${column.id}`"
              @click="settings.patch({ linkColumns: !settings.s.linkColumns })"
              ><Icon name="lucide:columns-3"
            /></IconButton>
            <IconButton size="sm" :label="t('private.fold')" :data-testid="`write-hide-${column.id}`" @click="fold"
              ><Icon name="lucide:chevrons-down"
            /></IconButton>
          </template>
        </header>

        <!-- The drafts tray: notes held in hand, tilted, each with its "draft" ribbon, until they are published. It stacks above the field so the field keeps its place at the foot of the column (change writing-zone-at-column-bottom). -->
        <ul
          v-if="mine.length"
          class="drafts"
          :aria-label="t('private.tray')"
          data-testid="drafts-tray"
          :data-drafts-of="column.id"
        >
          <li
            v-for="d in mine"
            :key="d.id"
            :data-draft-id="d.id"
            class="draft"
            :style="{ '--c': `var(--note-${d.color})` }"
          >
            <span class="ribbon">{{ t('private.ribbon') }}</span>
            <p>{{ d.text }}</p>
            <span class="acts">
              <IconButton
                size="sm"
                :label="t('private.publishOne')"
                :disabled="board.locked || closed"
                :data-testid="`draft-publish-${d.id}`"
                @click="publish([d.id])"
                ><Icon name="lucide:send"
              /></IconButton>
              <IconButton
                size="sm"
                :label="t('private.deleteDraft')"
                :data-testid="`draft-dismiss-${d.id}`"
                @click="drafts.remove(d.id)"
                ><Icon name="lucide:trash"
              /></IconButton>
            </span>
          </li>
        </ul>
        <Teleport to="body" :disabled="!sheeted">
          <div
            v-if="!phone || sheeted"
            class="compose-root"
            :data-sheet="sheeted ? '' : undefined"
            :style="sheeted && inset ? { paddingBottom: `${inset}px` } : undefined"
            @click.self="sheeted && ui.closeCompose()"
            @keydown.esc="sheeted && ui.closeCompose()"
          >
            <div
              class="compose"
              :class="{ sheet: sheeted }"
              :role="sheeted ? 'dialog' : undefined"
              :aria-label="sheeted ? t('compose.sheet') : undefined"
              :data-testid="sheeted ? 'compose-sheet' : undefined"
            >
              <div v-if="sheeted" class="sheet-head">
                <div class="chips" role="group" :aria-label="t('compose.column')">
                  <button
                    v-for="c in chips"
                    :key="c.id"
                    type="button"
                    class="chip"
                    :class="{ on: c.id === column.id }"
                    :aria-pressed="c.id === column.id"
                    :style="{ '--col': `var(--note-${c.color ?? board.columns.indexOf(c) % 8})` }"
                    :data-testid="`compose-chip-${c.id}`"
                    @click="ui.openCompose(c.id)"
                  >
                    <Icon :name="`lucide:${c.icon}`" /><span class="chip-name">{{ c.title }}</span
                    ><template v-if="drafts.forColumn(c.id).length"
                      ><span class="n">{{ drafts.forColumn(c.id).length }}</span
                      ><span class="sr-only">{{ t('compose.drafts') }}</span></template
                    >
                  </button>
                </div>
                <IconButton size="sm" :label="t('common.close')" data-testid="compose-close" @click="ui.closeCompose()"
                  ><Icon name="lucide:x"
                /></IconButton>
              </div>
              <label
                class="composer"
                :class="{ gated: closed && !editing, editing: !!editing }"
                :style="{ '--c': `var(--note-${colour})` }"
              >
                <span class="sr-only">{{ t('private.newIn', { title: column.title }) }}</span>
                <textarea
                  ref="fieldEl"
                  v-model="text"
                  :maxlength="board.noteLimit"
                  rows="2"
                  :disabled="editing ? !!editRefusal : board.locked || closed"
                  :data-testid="`draft-${column.id}`"
                  :aria-describedby="gate.closedBy ? `gated-${column.id}` : undefined"
                  :placeholder="
                    board.locked
                      ? t('private.locked')
                      : turnOff
                        ? t('turn.locked')
                        : closed
                          ? t('gated.write.placeholder')
                          : coarse
                            ? t('private.placeholderTouch')
                            : t('private.placeholder')
                  "
                  :style="fieldH ? { minHeight: `${fieldH}px`, height: `${fieldH}px` } : undefined"
                  @keydown="onKey"
                />
                <small class="hint-row">
                  <span v-if="editing" class="hint edit-bar" :data-testid="`edit-bar-${column.id}`"
                    ><Icon name="lucide:pencil" /> {{ t('note.edit.bar') }}</span
                  >
                  <span v-else class="hint" :data-testid="`only-you-${column.id}`">{{ t('private.hint') }}</span>
                  <NoteCounter :value="text.length" :max="board.noteLimit" />
                </small>
                <span
                  class="grow-grip"
                  role="separator"
                  aria-orientation="horizontal"
                  tabindex="0"
                  :aria-label="t('private.grow')"
                  :aria-valuenow="Math.round(fieldH ?? fieldEl?.getBoundingClientRect().height ?? 52)"
                  :aria-valuemin="MIN_WRITE_PX"
                  :aria-valuemax="MAX_WRITE_PX"
                  :data-testid="`grow-grip-${column.id}`"
                  @pointerdown.prevent="startGrow"
                  @dblclick="resetSize"
                  @keydown="growKey"
                />
              </label>
              <div
                v-if="colorsOpen"
                class="swatches"
                role="group"
                :aria-label="t('note.color')"
                :data-testid="`compose-colors-${column.id}`"
              >
                <button
                  v-for="i in NOTE_COLOR_COUNT"
                  :key="i"
                  type="button"
                  class="sw"
                  :class="{ on: colour === i - 1 }"
                  :style="{ background: `var(--note-${i - 1})` }"
                  :aria-label="t('note.colorN', { n: i })"
                  :aria-pressed="colour === i - 1"
                  :data-testid="`compose-color-${column.id}-${i - 1}`"
                  @click="pickColour(i - 1)"
                />
              </div>
              <div class="compose-actions" data-avoid-chat>
                <span
                  v-if="!editing"
                  class="sig-group"
                  role="group"
                  :aria-label="t('private.signature')"
                  :data-testid="`signature-${column.id}`"
                  :data-signed="signed"
                >
                  <button
                    class="sig"
                    type="button"
                    :class="{ on: signed }"
                    :aria-pressed="signed"
                    :aria-label="
                      identity.name.trim() ? t('private.signedAs', { name: identity.name }) : t('private.signedNoName')
                    "
                    :title="signed ? t('private.signedHint') : t('private.anonymousHint')"
                    :data-testid="`signature-named-${column.id}`"
                    @click="setSignature(true)"
                  >
                    <Icon name="lucide:user-round" />
                  </button>
                  <button
                    class="sig"
                    type="button"
                    :class="{ on: !signed }"
                    :aria-pressed="!signed"
                    :aria-label="t('private.anonymous')"
                    :title="t('private.anonymousHint')"
                    :data-testid="`signature-anon-${column.id}`"
                    @click="setSignature(false)"
                  >
                    <Icon name="lucide:venetian-mask" />
                  </button>
                </span>
                <IconButton
                  class="colour-btn"
                  size="sm"
                  :label="t('private.colour')"
                  :aria-expanded="colorsOpen"
                  :data-testid="`compose-colour-toggle-${column.id}`"
                  @click="colorsOpen = !colorsOpen"
                >
                  <span class="dot" :style="{ background: `var(--note-${colour})` }" aria-hidden="true" /><Icon
                    name="lucide:palette"
                  />
                </IconButton>
                <Dropdown width="250px" align="start">
                  <template #trigger="{ toggle, open }">
                    <IconButton
                      size="sm"
                      :label="t('private.help')"
                      :aria-expanded="open"
                      :data-testid="`compose-help-${column.id}`"
                      @click="toggle"
                      ><Icon name="lucide:circle-help"
                    /></IconButton>
                  </template>
                  <p class="help-text">{{ t('private.keys') }}</p>
                </Dropdown>
                <template v-if="editing">
                  <button
                    class="btn btn-sm act act-cancel"
                    type="button"
                    :title="t('note.edit.cancel')"
                    :data-testid="`edit-cancel-${column.id}`"
                    @pointerdown.prevent
                    @mousedown.prevent
                    @click="cancelEdit"
                  >
                    <Icon name="lucide:x" /><span class="sr-only">{{ t('note.edit.cancel') }}</span>
                  </button>
                  <button
                    class="btn btn-sm btn-primary act act-add"
                    type="button"
                    :title="t('note.edit.save')"
                    :disabled="!!editRefusal || !editText.trim() || editUnchanged"
                    :data-testid="`edit-save-${column.id}`"
                    @pointerdown.prevent
                    @mousedown.prevent
                    @click="saveEdit"
                  >
                    <Icon name="lucide:check" /><span class="sr-only">{{ t('note.edit.save') }}</span>
                  </button>
                </template>
                <template v-else>
                  <button
                    class="btn btn-sm act act-publish"
                    type="button"
                    :title="t('private.publishNow')"
                    :disabled="board.locked || closed || (!text.trim() && !mine.length)"
                    :data-testid="`compose-publish-${column.id}`"
                    @pointerdown.prevent
                    @mousedown.prevent
                    @pointerup="tapUp($event, publishNow)"
                    @click="tapClick(publishNow)"
                  >
                    <Icon name="lucide:send" /><span class="sr-only">{{ t('private.publishNow') }}</span>
                  </button>
                  <button
                    class="btn btn-sm btn-primary act act-add"
                    type="button"
                    :title="t('private.add')"
                    :disabled="board.locked || closed || !text.trim()"
                    :data-testid="`compose-add-${column.id}`"
                    @pointerdown.prevent
                    @mousedown.prevent
                    @pointerup="tapUp($event, add)"
                    @click="tapClick(add)"
                  >
                    <Icon name="lucide:plus" /><span class="sr-only">{{ t('private.add') }}</span>
                  </button>
                </template>
              </div>
              <p v-if="similar && !editing" class="similar" role="status" :data-testid="`similar-${column.id}`">
                <Icon name="lucide:copy-check" /> {{ t('private.similar') }}
                <button class="link" type="button" @click="showSimilar(similar.id)">« {{ similar.text }} »</button>
              </p>
            </div>
          </div>
        </Teleport>
      </section>
    </div>
    <button
      v-if="folded && !phaseHidden"
      class="priv-handle"
      type="button"
      :data-testid="`write-handle-${column.id}`"
      @click="unfold"
    >
      <Icon name="lucide:chevrons-up" /><span class="sr-only">{{ t('private.open') }}</span
      ><span v-if="mine.length" class="n">{{ mine.length }}</span>
    </button>
  </div>
</template>

<style scoped>
.priv {
  position: relative;
  display: grid;
  gap: 0.6rem;
  padding: 0.75rem;
  border-top: 1px dashed var(--border);
  background: color-mix(in oklab, var(--bg) 50%, var(--surface));
}
/* Privacy mark on the left, then everything else pushed to the right with the chevron last (smoother than a centred icon). */
header {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 30px;
}
header > .title {
  margin-inline-end: auto;
}
.title {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 700;
  font-size: var(--fs-xs);
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.similar {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  align-items: center;
  font-size: var(--fs-sm);
  color: var(--muted);
}
.similar .link {
  overflow-wrap: anywhere;
  text-align: left;
  border: 0;
  background: none;
  padding: 0;
  color: var(--accent);
  text-decoration: underline;
  cursor: pointer;
  font: inherit;
  font-weight: 600;
}
.priv-wrap {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.3s var(--ease);
}
.priv-wrap[data-folded] {
  grid-template-rows: 0fr;
}
.priv-clip {
  min-height: 0;
  overflow: hidden;
}
.priv-wrap[data-folded] .priv-clip {
  visibility: hidden;
  transition: visibility 0s 0.3s;
}
.priv-handle {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-inline: 0.9rem;
  gap: 0.4rem;
  width: 100%;
  min-height: 40px;
  border: 0;
  border-top: 1px dashed var(--border);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.priv-handle:hover {
  color: var(--accent);
  background: var(--accent-soft);
}
/* The tray: notes held in hand. Each draft is a tilted paper in its colour with a "draft" ribbon on top; the room cannot see any of them. */
.drafts {
  list-style: none;
  margin: 0;
  padding: 0.6rem 0.25rem 0.25rem;
  display: grid;
  gap: 0.8rem;
  max-height: 22vh;
  overflow: auto;
}
.draft {
  position: relative;
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.7rem 0.6rem 0.5rem;
  border-radius: var(--r-xs);
  background: var(--c);
  color: var(--note-ink);
  box-shadow: var(--shadow-1);
  rotate: -1deg;
  animation: pop-in 0.25s var(--ease);
}
.draft:nth-child(even) {
  rotate: 0.8deg;
}
.ribbon {
  position: absolute;
  top: -0.5rem;
  left: 0.6rem;
  padding: 0 0.5rem;
  border-radius: var(--r-xs);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
  line-height: 1.5;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  box-shadow: var(--shadow-1);
}
.draft .ui-ibtn {
  color: var(--note-ink);
}
/* Pointer devices reveal the actions on hover or focus; touch screens always show them. */
@media (hover: hover) {
  .draft .acts {
    opacity: 0;
    transition: opacity 0.15s;
  }
  .draft:hover .acts,
  .draft:focus-within .acts {
    opacity: 1;
  }
}
.draft p {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  font-size: var(--fs-sm);
}
.acts {
  display: flex;
  flex: none;
}
.composer {
  position: relative;
  display: grid;
  gap: 0.3rem;
  padding: 0.6rem;
  border-radius: var(--r-xs);
  background: var(--c);
  color: var(--note-ink);
  box-shadow: var(--shadow-1);
  transform: rotate(-0.6deg);
}
.priv[data-area='small'] .composer textarea {
  min-height: 2rem;
}
.priv[data-area='large'] .composer textarea {
  min-height: 9rem;
}
/* Same look as every segmented control (.pick-seg); only the size of the buttons changes. No shadow: the selected one is simply filled. */

.ui-ibtn.all {
  color: var(--muted);
}
.ui-ibtn.all[aria-pressed='true'] {
  color: var(--text);
  background: var(--surface2);
}
.grow-grip {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 24px;
  height: 24px;
  cursor: ns-resize;
  touch-action: none;
  display: grid;
  place-items: center;
  border-radius: var(--r-pill);
}
.grow-grip::after {
  content: '';
  width: 12px;
  height: 12px;
  background: linear-gradient(
    135deg,
    transparent 0 45%,
    color-mix(in oklab, var(--note-ink) 55%, transparent) 45% 55%,
    transparent 55% 70%,
    color-mix(in oklab, var(--note-ink) 55%, transparent) 70% 80%,
    transparent 80%
  );
  transition: opacity 0.15s;
  opacity: 0.7;
}
.grow-grip:hover::after,
.grow-grip:focus-visible::after,
.grow-grip:active::after {
  opacity: 1;
}
.grow-grip:focus-visible {
  outline: 2px solid var(--note-ink);
  outline-offset: -2px;
}
.composer textarea {
  width: 100%;
  min-height: 3.2rem;
  resize: none;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  outline: none;
  font-weight: 500;
}
.composer textarea::placeholder {
  color: color-mix(in oklab, var(--note-ink) 62%, transparent);
}
.composer small {
  font-size: var(--fs-xs);
  font-weight: 500;
  color: color-mix(in oklab, var(--note-ink) 80%, transparent);
}
.hint-row {
  padding-right: 22px;
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  align-items: flex-start;
}
.hint {
  overflow-wrap: anywhere;
}
.compose-actions {
  display: flex;
  gap: 0.4rem;
  justify-content: flex-end;
  align-items: center;
  flex-wrap: wrap;
}
.sig-group {
  display: inline-flex;
  border: 1px solid var(--control, var(--border));
  border-radius: 999px;
  overflow: hidden;
}
.sig {
  display: inline-grid;
  place-items: center;
  width: 30px;
  min-height: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  cursor: pointer;
}
.sig:hover {
  background: color-mix(in oklab, var(--accent) 12%, transparent);
}
.sig.on {
  background: var(--accent);
  color: var(--accent-ink, #fff);
}
.colour-btn {
  position: relative;
}
.colour-btn .dot {
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--border);
}
.help-text {
  margin: 0;
  padding: 0.5rem 0.65rem;
  font-size: var(--fs-sm);
  color: var(--text);
}
.compose-actions > .sig-group {
  margin-right: 0;
}
/* Icon-led actions: colour carries the intent (add = outline accent, publish = filled accent), text stays for assistive tech. */
.act {
  width: 42px;
  min-height: 36px;
  padding: 0;
  justify-content: center;
  border-radius: var(--r-pill);
}
.act-publish {
  margin-left: auto;
  border-color: var(--accent);
  color: var(--accent);
  background: transparent;
}
.act-publish:hover:not(:disabled) {
  background: var(--accent-soft);
}
.act-add {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}
.act-add:hover:not(:disabled) {
  background: color-mix(in oklab, var(--accent) 88%, #000);
}
/* Phones: the write button floats over the foot of the column (and the tab bar sits under it): the tray keeps clear of it so its actions stay tappable (change writing-zone-at-column-bottom). */
@media (max-width: 600px) {
  .priv {
    padding-bottom: calc(56px + var(--sp-3) + var(--sp-2));
  }
}
/* Phones: add and publish are thumb-sized (48 px high), the primary action of the writing area (change responsive-and-i18n-hardening). */
@media (max-width: 600px) {
  .act {
    width: 56px;
    min-height: 48px;
  }
  .compose-actions {
    gap: 0.6rem;
  }
  .pub-count,
  .draft .ui-ibtn {
    min-width: 48px;
    min-height: 48px;
  }
}
/* Phone sheet (change publishing-ux-redesign): the composer slides up from the foot of the screen over a dimmed page, with one chip per
   column to choose where the note goes. On wider screens the wrapper vanishes and the composer sits in the column. */
.compose-root {
  display: contents;
}
.compose {
  display: grid;
  gap: 0.6rem;
}
.compose-root[data-sheet] {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  align-items: end;
  background: rgb(5 5 12 / 0.45);
}
.sheet {
  max-height: 88dvh;
  overflow-y: auto;
  padding: 0.6rem 0.75rem calc(0.75rem + env(safe-area-inset-bottom));
  border-radius: var(--r-card) var(--r-card) 0 0;
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-2);
}
.sheet-head {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.chips {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 0.4rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding-block: 2px;
}
.chips::-webkit-scrollbar {
  display: none;
}
.chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  min-height: 48px;
  max-width: 11rem;
  padding: 0 0.8rem;
  border: 1px solid var(--border);
  border-bottom: 3px solid var(--col);
  border-radius: var(--r-pill);
  background: var(--surface2);
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.chip.on {
  border-color: var(--accent);
  border-bottom-color: var(--col);
  background: var(--accent-soft);
  box-shadow: 0 0 0 1px var(--accent);
}
.chip-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip .n {
  padding: 0 0.4rem;
  border-radius: var(--r-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.sheet-head .ui-ibtn {
  flex: none;
  min-width: 48px;
  min-height: 48px;
}
.swatches {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(24px, 1fr));
  gap: 5px;
  padding: 0 0.2rem;
}
.sw {
  aspect-ratio: 1;
  min-width: 24px;
  min-height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  box-shadow: 0 0 0 1px var(--border);
  cursor: pointer;
}
.sw.on {
  border-color: var(--text);
}
/* Drop targets (change note-edit-and-unpublish): the zone says "Edit here" while an idea is dragged, the stack strip says "Back to my drafts". Reduced motion keeps the labels and drops the transitions. */
.drop-hint {
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: var(--fs-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--accent);
}
.priv.drop-ready {
  outline: 2px dashed color-mix(in oklab, var(--accent) 55%, transparent);
  outline-offset: -2px;
}
.priv.drop-over {
  outline: 2px solid var(--accent);
  background: var(--accent-soft);
}
.stack-drop {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 44px;
  padding: 0.4rem 0.6rem;
  border: 2px dashed var(--accent);
  border-radius: var(--r-sm);
  color: var(--accent);
  font-size: var(--fs-sm);
  font-weight: 700;
  transition:
    background 0.15s,
    transform 0.15s;
}
.stack-drop.over {
  background: var(--accent);
  color: var(--accent-ink);
  transform: scale(1.02);
}
.edit-bar {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-weight: 700;
}
.act-cancel {
  border-color: var(--control, var(--border));
  background: transparent;
  color: var(--text);
}
.composer.editing {
  box-shadow:
    0 0 0 2px var(--accent),
    var(--shadow-1);
}
.composer.gated {
  background: var(--gated-bg);
  color: var(--muted);
  box-shadow: none;
  transform: none;
  border: 1.5px dashed var(--gated-line);
}
.composer.gated textarea::placeholder {
  color: var(--muted);
}
.composer:focus-within {
  box-shadow:
    0 0 0 3px var(--accent),
    var(--shadow-1);
}
</style>

<style scoped>
@media (prefers-reduced-motion: reduce) {
  .priv-wrap,
  .priv-wrap[data-folded] .priv-clip,
  .stack-drop,
  .stack-drop.over {
    transition: none;
    transform: none;
  }
}
</style>
