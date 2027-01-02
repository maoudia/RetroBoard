/** The keyboard of a phone takes some time to go: the height is read again after it. */
const AFTER_KEYBOARD_MS = 350

/**
 * A full-height screen on a phone (a board, a poker room) is `100dvh` high. In some browsers of the iPhone that height stays what it was above the keys
 * once the keyboard has gone, and the screen filled half of the phone. Only then, `--app-h` gives the screens the height of the window in pixels.
 */
export function usePhoneHeight() {
  let timer: ReturnType<typeof setTimeout> | undefined
  function sync() {
    document.documentElement.style.removeProperty('--app-h')
    const full = window.innerHeight
    // The keys are there: the browser shows the field as it wants.
    if ((window.visualViewport?.height ?? full) < full * 0.8) return
    // The body is `100dvh` high at least: shorter than the window, the browser is stuck.
    if (document.body.getBoundingClientRect().height < full - 1)
      document.documentElement.style.setProperty('--app-h', `${full}px`)
    // It scrolled the page to show the field: the screen starts at its top again.
    window.scrollTo(0, 0)
  }
  function later() {
    clearTimeout(timer)
    timer = setTimeout(sync, AFTER_KEYBOARD_MS)
  }
  onMounted(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return
    window.addEventListener('resize', later)
    window.visualViewport?.addEventListener('resize', later)
    document.addEventListener('focusout', later)
  })
  onBeforeUnmount(() => {
    clearTimeout(timer)
    window.removeEventListener('resize', later)
    window.visualViewport?.removeEventListener('resize', later)
    document.removeEventListener('focusout', later)
    document.documentElement.style.removeProperty('--app-h')
  })
}
