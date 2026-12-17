import type { WRITE_SIZES } from '~/stores/ui'
import { MAX_WRITE_PX, MIN_WRITE_PX } from '~/utils/layout'

/** Drag the grip under the writing field to set its height (mouse, touch, keyboard); a preset clears it (change board-layout-v2). */
export function useWriteGrow(columnId: () => string, fieldEl: Ref<HTMLTextAreaElement | null>) {
  const board = useBoardStore()
  const ui = useUiStore()
  const settings = useSettingsStore()
  const dragH = ref<number | null>(null)
  const fieldH = computed(() => dragH.value ?? ui.writeHeightOf(columnId()))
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
      if (dragH.value !== null) ui.setColumnWriteHeight(board.roomId, columnId(), dragH.value)
      dragH.value = null
    }
    grip.addEventListener('pointermove', move)
    grip.addEventListener('pointerup', up, { once: true })
    grip.addEventListener('pointercancel', up, { once: true })
  }
  /** Double-click on the grip: back to the column's default height and size. */
  function resetSize() {
    ui.setColumnWriteHeight(board.roomId, columnId(), null)
  }
  function setSize(z: (typeof WRITE_SIZES)[number]) {
    if (settings.s.linkColumns) ui.setAllWriteSize(board.roomId, z)
    else ui.setColumnWriteSize(board.roomId, columnId(), z)
  }
  function growKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const now = fieldH.value ?? fieldEl.value?.getBoundingClientRect().height ?? 52
    ui.setColumnWriteHeight(board.roomId, columnId(), now + (e.key === 'ArrowDown' ? 24 : -24))
  }
  return { fieldH, startGrow, resetSize, setSize, growKey }
}
