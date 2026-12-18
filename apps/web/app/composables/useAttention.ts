import {
  type AttentionEvent,
  type AttentionNotification,
  type AttentionState,
  attentionBetween,
  attentionCount,
  attentionFor,
  applyBoardOverride,
  attentionReduce,
  resolveAttentionEnabled,
  categoryInfo,
  digestCounts,
  dndActive,
  initialAttention,
} from '@retroboard/application'
import type { Snapshot } from '@retroboard/domain'
import { setAttentionSink } from '~/utils/attention-bus'
import { createBadgeAdapter } from '~/utils/app-badge'
import { browserFaviconHost, createFaviconAdapter } from '~/utils/favicon'
import { offerAnswer, shouldOfferNotify } from '~/utils/notify-offer'
import { notifyText } from '~/utils/notify-text'
import { askNotifyPermission, canNotify, showAttentionNotice } from '~/utils/system-notify'
import { blinkAllowed, createBlink, titlePrefix } from '~/utils/tab-title'

/**
 * Local attention (change attention-and-notifications): derives what needs the person from the board, and while the tab is hidden
 * shows the count on the favicon, as a title prefix (with an optional blink) and on the app badge. Nothing is sent anywhere; the digest and the system notifications come in later groups.
 */
export function useAttention() {
  // The room's tools in a poker room, the board's session otherwise (change poker-in-retroboard 6.4).
  const board = useRoomBoard()
  const identity = useIdentityStore()
  const settings = useSettingsStore()
  const chat = useChatStore()
  const digest = useAttentionDigest()
  const announcer = useLiveAnnouncer()
  const perBoard = useBoardAttentionStore()
  const ui = useUiStore()
  const { t } = useT()
  const { push } = useToasts()
  const favicon = createFaviconAdapter(browserFaviconHost())
  const badge = createBadgeAdapter(navigator)
  const count = ref(0)
  const beat = ref(true)
  // The prefix goes through the page title template so a title change (a renamed board) keeps it.
  const prefix = computed(() => (beat.value ? titlePrefix(count.value) : ''))
  useHead({ titleTemplate: computed(() => `${prefix.value}%s`) })
  const blink = createBlink((prefixed) => {
    beat.value = prefixed
  })
  const reduced = () => settings.s.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let state: AttentionState = initialAttention(!document.hidden)
  let prev: Snapshot | null = null
  /** Times of the system notifications shown on this board: the policy's rate limit reads them. */
  let notifiedAt: number[] = []

  function signal(sig: Parameters<typeof attentionReduce>[1]) {
    state = attentionReduce(state, sig)
    count.value = attentionCount(state)
    void favicon.show(count.value)
    void badge.show(count.value)
    syncBlink()
  }
  function syncBlink() {
    if (
      blinkAllowed({
        enabled: settings.s.attentionBlink,
        reduced: reduced(),
        hidden: document.hidden,
        count: count.value,
      })
    )
      blink.start()
    else blink.stop()
  }
  /** A click on a system notification: focus the tab, open the panel of the category and mark that category read. */
  function open(n: AttentionNotification) {
    window.focus()
    const target = categoryInfo(n.category).target
    if (target === 'chat') chat.show()
    else if (target === 'actions') ui.open('actions')
    state = { ...state, items: state.items.filter((e) => e.category !== n.category) }
    count.value = attentionCount(state)
    void favicon.show(count.value)
    void badge.show(count.value)
  }
  function notify(list: AttentionNotification[], now: number) {
    // Until the notification centre, the former "system notification" switch gates the whole surface.
    if (!settings.s.systemNotify) return
    for (const n of list) {
      // The count is what waits in this category, so a burst reads "10 new ideas" in one replaced notification.
      const grouped = { ...n, count: state.items.filter((e) => e.category === n.category).length || n.count }
      const { title, body } = notifyText(grouped, t as never)
      if (showAttentionNotice({ tag: n.tag, title, body, sound: settings.s.sound, onClick: () => open(n) }))
        notifiedAt.push(now)
    }
    notifiedAt = notifiedAt.filter((at) => now - at < 60_000)
  }
  /** The offer waits for the return to the tab: nothing can be shown to a hidden page, and the permission is asked from the click on the button. */
  let offerPending = false
  const offerDue = () =>
    shouldOfferNotify({
      supported: canNotify(),
      permission: canNotify() ? Notification.permission : 'denied',
      offer: settings.s.notifyOffer,
      enabled: settings.s.systemNotify,
    })
  function showOffer() {
    offerPending = false
    if (!offerDue()) return
    settings.patch({ notifyOffer: 'shown' })
    push(t('attention.offer'), 'info', 15000, {
      label: t('attention.offer.turnOn'),
      testid: 'notify-offer-on',
      run: () => {
        void askNotifyPermission().then((ok) => {
          settings.patch(offerAnswer(ok))
          if (!ok) push(t('attention.offer.refused'), 'warn', 8000)
        })
      },
    })
  }
  function raise(events: AttentionEvent[]) {
    if (!events.length) return
    const now = Date.now()
    const d = attentionFor(
      events,
      {
        enabled: applyBoardOverride(resolveAttentionEnabled(settings.s.attnCats), perBoard.of(board.roomId)),
        dnd: dndActive(settings.s.attnDndUntil, now),
        privacy: settings.s.attnPrivacy,
      },
      { focused: !document.hidden, now, notifiedAt },
    )
    signal({ type: 'event', raised: d.raised, kept: d.kept })
    if (document.hidden && d.raised.length && offerDue()) offerPending = true
    notify(d.notifications, now)
  }
  function onVisibility() {
    if (document.hidden) {
      signal({ type: 'hidden' })
      return
    }
    signal({ type: 'visible' })
    if (offerPending) showOffer()
    // What waited is listed once, and the tab surfaces are cleared at once: the digest is the record from here on.
    const lines = digestCounts(state)
    signal({ type: 'dismiss' })
    if (lines.length) {
      digest.show(lines)
      announcer.polite(
        [
          t('attention.digest.title'),
          ...lines.map((l) =>
            t('attention.digest.line', { label: t(categoryInfo(l.category).labelKey as never), count: l.count }),
          ),
        ].join('. '),
      )
    }
  }

  watch(
    () => board.snapshot,
    (next) => {
      if (next) raise(attentionBetween(prev, next, Date.now(), { cid: board.myKey, name: identity.name || null }))
      prev = next
    },
    { immediate: true },
  )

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
