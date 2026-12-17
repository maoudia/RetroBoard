import type { AttentionEvent } from '@retroboard/application'

/** Events raised outside the snapshot watcher (the timer end) reach the attention composable through here. */
let sink: ((events: AttentionEvent[]) => void) | null = null
export const setAttentionSink = (fn: ((events: AttentionEvent[]) => void) | null) => {
  sink = fn
}
export const raiseAttention = (events: AttentionEvent[]) => sink?.(events)
