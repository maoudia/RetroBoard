/**
 * A tap on a button never takes the focus (pointerdown prevented): the action runs on pointerup, and the click that
 * follows is swallowed once (change feedback-wave-6).
 */
export function useTapAction() {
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
  return { tapUp, tapClick }
}
