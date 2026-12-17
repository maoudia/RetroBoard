import type { ComputedRef, Ref } from 'vue'

/**
 * Edit mode (change note-edit-and-unpublish): a published idea of this column is open in the composer. Its text and colour are held
 * apart from the draft being typed, which waits untouched; the idea stays on the board until "Save".
 */
export function useComposerEdit(opts: {
  columnId: () => string
  sheeted: ComputedRef<boolean>
  phone: ComputedRef<boolean>
  folded: ComputedRef<boolean>
  unfold: () => void
  fieldEl: Ref<HTMLTextAreaElement | null>
}) {
  const { columnId, sheeted, phone, folded, unfold, fieldEl } = opts
  const { t } = useT()
  const board = useBoardStore()
  const ui = useUiStore()
  const noteRights = useNoteRights()
  const announcer = useLiveAnnouncer()
  const toasts = useToasts()
  const editing = computed(() =>
    ui.composerEdit?.columnId === columnId() ? (board.noteById(ui.composerEdit.noteId) ?? null) : null,
  )
  const editText = ref('')
  const editColour = ref(0)
  const editRefusal = computed(() => (editing.value ? noteRights.edit(editing.value).reason : null))
  /** Opening an idea here loads its text and colour; the zone unfolds, the field takes the focus and the screen reader is told. */
  watch(
    () => (ui.composerEdit?.columnId === columnId() ? ui.composerEdit.noteId : null),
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
    () => ui.composerEdit?.columnId === columnId() && !editing.value,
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
  return { editing, editText, editColour, editRefusal, editUnchanged, saveEdit, cancelEdit }
}
