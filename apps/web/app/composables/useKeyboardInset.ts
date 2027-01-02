/**
 * The phone sheet sits above the on-screen keyboard: the visual viewport tells how much of the screen the keyboard takes. Some browsers (Brave on an
 * iPhone) already shrink the page for the keyboard and still report the whole window: what counts is what the keyboard covers of the sheet itself,
 * so the distance is measured from the foot of its box, never from the window.
 */
export function useKeyboardInset(sheet?: { readonly value: HTMLElement | null }) {
  const inset = ref(0)
  function syncInset() {
    const vv = window.visualViewport
    const foot = sheet?.value?.getBoundingClientRect().bottom ?? window.innerHeight
    inset.value = vv ? Math.max(0, Math.round(foot - vv.height - vv.offsetTop)) : 0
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
