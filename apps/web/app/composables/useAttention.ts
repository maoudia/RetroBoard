import { type AttentionEvent, type AttentionState, attentionBetween, attentionCount, attentionFor, attentionReduce, defaultAttentionEnabled, initialAttention } from '@retroboard/application'
import type { Snapshot } from '@retroboard/domain'
import { setAttentionSink } from '~/utils/attention-bus'
import { createBadgeAdapter } from '~/utils/app-badge'
import { browserFaviconHost, createFaviconAdapter } from '~/utils/favicon'
import { blinkAllowed, createBlink, titlePrefix } from '~/utils/tab-title'

/**
 * Local attention (change attention-and-notifications): derives what needs the person from the board, and while the tab is hidden
 * shows the count on the favicon, as a title prefix (with an optional blink) and on the app badge. Nothing is sent anywhere; the digest and the system notifications come in later groups.
 */
export function useAttention() {
  const board = useBoardStore()
  const identity = useIdentityStore()
  const settings = useSettingsStore()
  const favicon = createFaviconAdapter(browserFaviconHost())
  const badge = createBadgeAdapter(navigator)
  const count = ref(0)
  const beat = ref(true)
  // The prefix goes through the page title template so a title change (a renamed board) keeps it.
  const prefix = computed(() => (beat.value ? titlePrefix(count.value) : ''))
  useHead({ titleTemplate: computed(() => `${prefix.value}%s`) })
  const blink = createBlink((prefixed) => { beat.value = prefixed })
  const reduced = () => settings.s.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let state: AttentionState = initialAttention(!document.hidden)
  let prev: Snapshot | null = null

  function signal(sig: Parameters<typeof attentionReduce>[1]) {
    state = attentionReduce(state, sig)
    count.value = attentionCount(state)
    void favicon.show(count.value)
    void badge.show(count.value)
    syncBlink()
  }
  function syncBlink() {
    if (blinkAllowed({ enabled: settings.s.attentionBlink, reduced: reduced(), hidden: document.hidden, count: count.value })) blink.start()
    else blink.stop()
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

  watch(() => settings.s.attentionBlink, syncBlink)

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibility)
    setAttentionSink(raise)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibility)
    setAttentionSink(null)
    blink.stop()
    count.value = 0
    void favicon.restore()
    void badge.restore()
  })
}
