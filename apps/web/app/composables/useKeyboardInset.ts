/** The phone sheet sits above the on-screen keyboard: the visual viewport tells how much of the screen the keyboard takes. */
export function useKeyboardInset() {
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
  onBeforeUnmount(() => watchViewport(false))
  return { inset, watchViewport }
}
