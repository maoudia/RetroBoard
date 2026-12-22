import {
  activityBetween,
  appendActivity,
  createPublishBatcher,
  presenceBetween,
  roomActivityBetween,
  estimateActivityBetween,
  type EstimateMark,
  type RoomMarks,
  publishedBetween,
  type ActivityEntry,
  type ActivityEvent,
  type PublishAnnouncement,
} from '@retroboard/application'
import type { Peer, Snapshot } from '@retroboard/domain'
import { estimateMarks } from '~/estimation/report'

/** Local, in-memory log of board events (change board-activity-feed). Nothing is stored or sent. */
export const useActivityStore = defineStore('activity', () => {
  const board = useBoardStore()
  const { push } = useToasts()
  const { t } = useT()
  const entries = ref<ActivityEntry[]>([])
  const unread = ref(0)
  let prev: Snapshot | null = null
  let seq = 1
  // Publishes (change publish-announcements): derived from the snapshots, so only live changes count (a late join or a replay is the baseline).
  const batcher = createPublishBatcher()
  let publishTimer: ReturnType<typeof setTimeout> | undefined
  const ui = useUiStore()
  function recordPublished(lines: PublishAnnouncement[]) {
    if (!lines.length) return
    const columns = board.snapshot?.columns ?? []
    const events: ActivityEvent[] = lines.map((l) =>
      l.kind === 'summary'
        ? { kind: 'published', at: Date.now(), people: l.people, count: l.count }
        : {
            kind: 'published',
            at: Date.now(),
            name: l.author,
            column: columns.find((c) => c.id === l.columnId)?.title ?? '',
            count: l.count,
          },
    )
    entries.value = appendActivity(entries.value, events, seq)
    seq += events.length
    unread.value += events.length
    // The toast is the optional part: the board setting, never over a presentation.
    if (board.snapshot?.settings.announcePublish === true && !ui.presenter)
      for (const e of events) push(publishLabel(e, t), 'info')
  }
  function watchPublished(items: ReturnType<typeof publishedBetween>) {
    if (!items.length) return
    recordPublished(batcher.add(items, Date.now()))
    clearTimeout(publishTimer)
    const due = batcher.dueAt()!
    publishTimer = setTimeout(
      () => recordPublished(batcher.flush(Math.max(Date.now(), due))),
      Math.max(0, due - Date.now()),
    )
  }
  watch(
    () => board.snapshot,
    (next) => {
      if (!next) {
        prev = null
        entries.value = []
        unread.value = 0
        batcher.reset()
        clearTimeout(publishTimer)
        return
      }
      watchPublished(publishedBetween(prev, next))
      const events = activityBetween(prev, next, Date.now())
      prev = next
      if (!events.length) return
      entries.value = appendActivity(entries.value, events, seq)
      seq += events.length
      unread.value += events.length
    },
  )
  // Joins and departures (change presence-status): the first list I get is the baseline, nobody is announced for it.
  let prevPeers: Peer[] | null = null
  watch(
    () => board.peers,
    (next) => {
      if (!board.snapshot || !next.some((p) => p.me)) {
        prevPeers = null
        return
      }
      const events = presenceBetween(prevPeers, next, Date.now())
      prevPeers = [...next]
      if (!events.length) return
      entries.value = appendActivity(entries.value, events, seq)
      seq += events.length
      unread.value += events.length
      announce(events)
    },
  )
  // A poker room (change poker-in-retroboard, task 6.1): the same feed and the same arrival toast over the room's people and its progress.
  let prevRoomPeers: Peer[] | null = null
  let prevMarks: RoomMarks | null = null
  watch(
    () => roomTools.value,
    (room) => {
      const peers = room?.snapshot.peers ?? []
      if (!room) {
        prevRoomPeers = null
        prevMarks = null
        entries.value = []
        unread.value = 0
        return
      }
      const events = [
        ...(peers.some((p) => p.me) ? presenceBetween(prevRoomPeers, peers, Date.now()) : []),
        ...roomActivityBetween(prevMarks, room.marks, Date.now()),
      ]
      prevRoomPeers = peers.some((p) => p.me) ? [...peers] : null
      prevMarks = room.marks
      if (!events.length) return
      entries.value = appendActivity(entries.value, events, seq)
      seq += events.length
      unread.value += events.length
      announce(events)
    },
  )
  // The estimates of the board's estimation phase (change board-estimation-phase, task 5.3): set, replaced or cleared, with who and which ticket.
  const estimation = useEstimationStore()
  let prevMarks2: Record<string, EstimateMark> | null = null
  watch(
    () => [estimation.state, board.snapshot, board.peers] as const,
    ([e, s]) => {
      if (!e || !s) {
        prevMarks2 = null
        return
      }
      const marks = estimateMarks(e, s, board.peers, board.ledger?.facilitatorKey ?? null)
      const events = estimateActivityBetween(prevMarks2, marks, Date.now())
      prevMarks2 = marks
      if (!events.length) return
      entries.value = appendActivity(entries.value, events, seq)
      seq += events.length
      unread.value += events.length
    },
  )
  // Arrival popups (board option, on by default): grouped over 1.5 s so a group arriving together gives one toast.
  const pending: { joined: string[]; left: string[] } = { joined: [], left: [] }
  let timer: ReturnType<typeof setTimeout> | undefined
  function announce(events: { kind: string; name?: string | null }[]) {
    if (board.snapshot?.settings.announceArrivals === false) return
    for (const e of events) {
      // Presence events always carry a name: `presenceBetween` skips people who show none.
      if (e.kind === 'participant.joined') pending.joined.push(e.name!)
      else if (e.kind === 'participant.left') pending.left.push(e.name!)
    }
    if (!pending.joined.length && !pending.left.length) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      for (const kind of ['joined', 'left'] as const) {
        const names = pending[kind].splice(0)
        if (names.length)
          push(
            t(
              `presence.toast.${kind}${names.length > 1 ? '.many' : ''}` as never,
              { names: names.join(', ') } as never,
            ),
            'info',
          )
      }
    }, 1500)
  }
  const markRead = () => {
    unread.value = 0
  }
  return { entries, unread, markRead }
})
