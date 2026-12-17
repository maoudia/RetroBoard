/** Title prefix for the attention count: "(2) " while something waits, nothing otherwise. The count is shown whole (the favicon caps it). */
export const titlePrefix = (count: number): string => (count > 0 ? `(${count}) ` : '')

/** The optional blink shows the plain title on every other beat. Off by default, never under reduced motion, only while hidden with items. */
export const blinkAllowed = (o: { enabled: boolean; reduced: boolean; hidden: boolean; count: number }): boolean =>
  o.enabled && !o.reduced && o.hidden && o.count > 0

export const BLINK_MS = 1500

/** One interval that exists only while blinking: `onBeat(true)` shows the prefix, `onBeat(false)` the plain title. */
export function createBlink(onBeat: (prefixed: boolean) => void, ms = BLINK_MS) {
  let timer: ReturnType<typeof setInterval> | null = null
  let prefixed = true
  function stop() {
    if (timer === null) return
    clearInterval(timer)
    timer = null
    prefixed = true
    onBeat(true)
  }
  function start() {
    if (timer !== null) return
    prefixed = true
    timer = setInterval(() => {
      prefixed = !prefixed
      onBeat(prefixed)
    }, ms)
  }
  return {
    start,
    stop,
    get running() {
      return timer !== null
    },
  }
}
