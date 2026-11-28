import { type AttentionEvent, type AttentionState, attentionBetween, attentionCount, attentionFor, attentionReduce, defaultAttentionEnabled, initialAttention } from '@retroboard/application'
import type { Snapshot } from '@retroboard/domain'
import { setAttentionSink } from '~/utils/attention-bus'
import { browserFaviconHost, createFaviconAdapter } from '~/utils/favicon'

/**
 * Local attention (change attention-and-notifications): derives what needs the person from the board, and while the tab is hidden
 * shows the count on the favicon. Nothing is sent anywhere; the digest and the other surfaces come in later groups.
 */
export function useAttention() {
  const board = useBoardStore()
  const identity = useIdentityStore()
  const favicon = createFaviconAdapter(browserFaviconHost())
  let state: AttentionState = initialAttention(!document.hidden)
  let prev: Snapshot | null = null

  function signal(sig: Parameters<typeof attentionReduce>[1]) {
    state = attentionReduce(state, sig)
    void favicon.show(attentionCount(state))
  }
  function raise(events: AttentionEvent[]) {
    if (!events.length) return
    const d = attentionFor(events, { enabled: defaultAttentionEnabled(), dnd: state.dnd, privacy: 'private' }, { focused: !document.hidden, now: Date.now(), notifiedAt: [] })
    signal({ type: 'event', raised: d.raised, kept: d.kept })
  }
  function onVisibility() {
    if (document.hidden) { signal({ type: 'hidden' }); return }
    signal({ type: 'visible' })
    // The digest popup comes with a later group: for now returning to the tab clears what was raised.
    signal({ type: 'dismiss' })
  }

  watch(() => board.snapshot, (next) => {
    if (next) raise(attentionBetween(prev, next, Date.now(), { cid: board.myKey, name: identity.name || null }))
    prev = next
  }, { immediate: true })

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibility)
    setAttentionSink(raise)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibility)
    setAttentionSink(null)
    void favicon.restore()
  })
}
