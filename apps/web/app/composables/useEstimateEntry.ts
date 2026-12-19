import { DEFAULT_PRESET, presetCards } from '@retroboard/application'
import { openNewRoom } from '~/poker/new-room'

/** The entry points of estimation from an idea or an action (change poker-in-retroboard, task 7.2): the phase of the board, or a room seeded with the text. */
export function useEstimateEntry() {
  const estimation = useEstimationStore()
  const theme = useThemeStore()
  const ui = useUiStore()
  /** "Estimate" shows only to who may start the phase: the facilitator of a keyed board whose agenda can enter it. */
  const canStart = computed(() => estimation.facilitator && estimation.keyed && estimation.enterable)
  function estimate(noteId: string, columnId: string): void {
    if (!canStart.value) return
    if (estimation.begin({ items: [noteId], sources: [columnId], deck: presetCards(DEFAULT_PRESET) })) {
      estimation.tab = 'phase'
      ui.close()
    }
  }
  /** The room is seeded with the text and nothing else; the way back is the library (task 7.3). */
  const inRoom = (text: string): void => openNewRoom(theme.themeId, [text])
  return { canStart, estimate, inRoom }
}
