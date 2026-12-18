import { isSolo } from '~/utils/solo'
import {
  type ActionItem,
  allowedInPhase,
  countsHidden as hidesCounts,
  DEFAULT_NOTE_MAX_LENGTH,
  type CommandType,
  type ErrorCode,
  type EventBody,
  type KeyRing,
  type Ledger,
  PRIVILEGED_COMMANDS,
  roomWords,
  type Snapshot,
} from '@retroboard/domain'
import type { BoardTransport, ConnectionStatus, Identity, TransportFactory } from '~/transport'
import {
  type AgentInviteRequest,
  type BoardNotice,
  buildColumnItems,
  createBoardCommands,
  everyoneKnowsUnpublish,
  phaseAvailability,
  type RecoveredDraft,
  type OwnCursor,
  type OwnFocus,
  type SortMode,
} from '@retroboard/application'

/**
 * View model of a board: holds the latest snapshot and exposes the board use cases.
 * Rules live in the domain; components never build protocol commands themselves.
 */
export const useBoardStore = defineStore('board', () => {
  const snapshot = shallowRef<Snapshot | null>(null)
  /** The folded ledger, for what the snapshot does not carry (the estimation phase reads its rounds from it). */
  const ledger = shallowRef<Ledger | null>(null)
  const status = ref<ConnectionStatus>('closed')
  const lastError = ref<{ code: ErrorCode; at: number } | null>(null)
  const roomId = ref<string | null>(null)
  /** Last reset or phase step by another participant (the page turns it into a toast for everyone). */
  const lastNotice = ref<(BoardNotice & { at: number }) | null>(null)
  /** A participant writes with a newer version of the application: this tab keeps their events but cannot read them until it reloads. */
  const newerVersion = ref(false)
  /** The link is the one of a Scrum Poker room: the board page hands it to the poker room page. */
  const pokerRoom = ref(false)
  /** Encrypted board that does not open with the keys we have (wrong passcode). */
  const accessDenied = ref(false)
  /** The facilitator moved the team to a fresh link and sent me the new one: the page opens it. */
  const moved = ref<{ hash: string; ring: KeyRing } | null>(null)
  /** Writes to the local copy keep failing (storage full or blocked): the board is not saved on this device. */
  const replicaFailing = ref(false)
  /** Events found in the local copy at open (null: unreadable, undefined: not loaded yet). Shown on the waiting screen. */
  const localCopy = ref<number | null | undefined>(undefined)
  /** The board is at its participant cap; the channel retries until a seat frees up. */
  const roomFull = ref(false)
  /** Peer-to-peer state of this tab: direct links, or the relay fallback. */
  const links = ref<{ p2p: boolean; peers: number; direct?: string[] } | null>(null)
  /** serverNow - clientNow, to show a timer that agrees with the server. */
  const skew = ref(0)
  let transport: BoardTransport | null = null
  const live = useLiveStore()
  const listeners = new Set<(prev: Snapshot | null, next: Snapshot) => void>()

  function connect(room: string, identity: Identity, factory: TransportFactory) {
    disconnect()
    accessDenied.value = false
    moved.value = null
    replicaFailing.value = false
    newerVersion.value = false
    pokerRoom.value = false
    localCopy.value = undefined
    roomFull.value = false
    links.value = null
    roomId.value = room
    transport = factory(room, {
      onSnapshot(next) {
        skew.value = next.now - Date.now()
        const prev = snapshot.value
        snapshot.value = next
        for (const l of listeners) l(prev, next)
      },
      onLedger: (l) => {
        ledger.value = l
      },
      onError: (code) => {
        lastError.value = { code, at: Date.now() }
      },
      onStatus: (s) => {
        status.value = s
      },
      onAccessDenied: () => {
        accessDenied.value = true
      },
      onMoved: (m) => {
        moved.value = m
      },
      onNotice: (n) => {
        if (n.kind === 'newer-version') newerVersion.value = true
        else if (n.kind === 'poker-room') pokerRoom.value = true
        else lastNotice.value = { ...n, at: Date.now() }
      },
      onCursor: (c, name) => {
        if (cursorsEnabled()) live.setCursor(c, name)
      },
      onFocus: (f, name) => live.setFocus(f, name),
      onPeerLeft: (conn) => live.drop(conn),
      onRoomFull: (full) => {
        roomFull.value = full
      },
      onLinks: (s) => {
        links.value = s
      },
      onReplica: (state) => {
        replicaFailing.value = state === 'failing'
      },
      onLocalCopy: (n) => {
        localCopy.value = n
      },
    })
    transport.connect(identity)
  }

  function disconnect() {
    live.reset()
    transport?.close()
    transport = null
    snapshot.value = null
    ledger.value = null
    roomId.value = null
    status.value = 'closed'
  }

  function updateIdentity(identity: Identity) {
    transport?.updateIdentity(identity)
  }
  /** Writes the pending local copy now (the page is going away). */
  const flush = () => transport?.flush?.() ?? Promise.resolve()
  /** Nobody holds this board and the facilitator chose to start a new one in this room. */
  const startBoard = () => transport?.startBoard?.()
  /** Encrypted boards: my access. Legacy boards have no roles: everybody may steer. */
  const access = computed(
    () =>
      snapshot.value?.access ?? {
        role: 'facilitator' as const,
        canSteer: true,
        bypassesPhase: true,
        canManageRoles: false,
        isLead: true,
      },
  )
  /** Phase rules: may I do this now? Facilitators always may. */
  // Open boards: steering commands are open to all, content commands still follow the phase.
  /** Phase cue for a command: open, closed (why, and when it opens) or open for me as facilitator. */
  const availability = (command: CommandType) =>
    phaseAvailability(snapshot.value?.agenda ?? null, command, access.value.bypassesPhase)
  const allowed = (command: CommandType) =>
    access.value.bypassesPhase ||
    (access.value.canSteer && PRIVILEGED_COMMANDS.has(command)) ||
    allowedInPhase(snapshot.value?.agenda ?? null, command)
  /** Every person present announced `note.unpublish`: older clients would keep the idea on their board (rolling update, change note-edit-and-unpublish). */
  const unpublishKnown = computed(() => everyoneKnowsUnpublish(snapshot.value?.peers ?? []))
  /** My ideas an unpublish took off the board, from the signed log (memoised by the transport). */
  const recovered = (): RecoveredDraft[] => transport?.recovered?.() ?? []
  const sendRole = (
    change:
      | 'role.delegate'
      | 'role.revoke'
      | 'role.handover'
      | 'role.claim'
      | 'participant.hide'
      | 'participant.unhide'
      | 'participant.remove',
    key: string,
  ) => transport?.sendRole?.(change, key) ?? false
  /** Any event body (the estimation phase's): signed with the right key by the transport. */
  const sendBody = (body: EventBody) => transport?.sendBody?.(body) ?? false
  /** The key this session signs its content with: its seat in an estimation round. */
  const actorKey = () => transport?.actorKey ?? null
  const sendKind = (kind: 'human' | 'agent') => transport?.sendKind?.(kind) ?? false
  const inviteAgent = (invite: AgentInviteRequest) => transport?.inviteAgent?.(invite) ?? Promise.resolve(null)
  const changeAgent = (key: string, change: { t: 'stop' } | { t: 'extend'; minutes: number }) =>
    transport?.changeAgent?.(key, change) ?? false
  const sendRename = (key: string, name: string) => transport?.sendRename?.(key, name) ?? false
  /** Facilitator: freezes who a move to a fresh link would address and returns how many can be sent the new link. */
  const beginMove = (removing: string | null) => transport?.beginMove?.(removing) ?? 0
  const beginUpgrade = () => transport?.beginUpgrade?.() ?? Promise.resolve(0)
  const moveToFreshLink = (removing: string | null, ring: KeyRing) =>
    transport?.moveToFreshLink?.(removing, ring) ?? Promise.resolve(null)
  /** Encrypted boards only: export and restore of the board file (.retro). */
  /** Three words everyone sees for this board (shared boards only), in the board's language. */
  const roomCode = computed(() =>
    roomId.value && !isSolo(roomId.value) && snapshot.value
      ? roomWords(roomId.value, snapshot.value.settings.locale ?? 'fr').join(' · ')
      : null,
  )
  /** My actor id on this board (session key on encrypted boards): who I am in talk turns. */
  const myKey = computed(() => snapshot.value?.peers.find((p) => p.me)?.key ?? null)
  const sendCursor = (c: OwnCursor) => {
    if (cursorsEnabled()) transport?.sendCursor?.(c)
  }
  const sendFocus = (f: OwnFocus) => transport?.sendFocus?.(f)
  const canUseBoardFile = () => typeof transport?.exportBoardFile === 'function'
  const exportBoardFile = () => transport?.exportBoardFile?.() ?? Promise.resolve(null)
  const importBoardFile = (text: string) => transport?.importBoardFile?.(text) ?? Promise.resolve(null)
  /** How many of my reversible actions can still be undone (Ctrl+Z). */
  const undoDepth = ref(0)
  const redoDepth = ref(0)
  const commands = createBoardCommands({
    channel: () => transport,
    view: () => snapshot.value,
    onHistory: (n, r) => {
      undoDepth.value = n
      redoDepth.value = r
    },
  })
  /** Subscribe to snapshot transitions (animations need the previous one). */
  function onSnapshot(fn: (prev: Snapshot | null, next: Snapshot) => void) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  }

  const settings = computed(() => snapshot.value?.settings ?? null)
  const columns = computed(() => snapshot.value?.columns ?? [])
  /** Columns on screen: the facilitator may hide some for a while (change column-visibility). */
  const hiddenColumns = computed(() => columns.value.filter((c) => c.hidden))
  const peers = computed(() => snapshot.value?.peers ?? [])
  const actions = computed(() => snapshot.value?.actions ?? [])
  const timer = computed(() => snapshot.value?.timer ?? null)
  const votesLeft = computed(() => snapshot.value?.votesLeft ?? 0)
  const ready = computed(() => snapshot.value !== null)
  /** Longest note text on this board (facilitator setting). */
  const noteLimit = computed(() => snapshot.value?.settings.noteMaxLength ?? DEFAULT_NOTE_MAX_LENGTH)
  const locked = computed(() => snapshot.value?.settings.locked ?? false)
  const secretVoting = computed(() => snapshot.value?.settings.secretVoting ?? false)
  /** The voting feature is on unless the board was created without it. */
  const votingEnabled = computed(() => snapshot.value?.settings.votingEnabled !== false)
  const votingClosed = computed(() => snapshot.value?.settings.votingClosed ?? false)
  /** Counts are hidden while secret voting is on and voting is still open, or until a sealed ballot is revealed. */
  const countsHidden = computed(() => (snapshot.value ? hidesCounts(snapshot.value.settings) : false))
  const noteCount = computed(() => snapshot.value?.notes.length ?? 0)
  /** Actions created from a note or a group, by source id. */
  const actionsBySource = computed(() => {
    const map = new Map<string, ActionItem[]>()
    for (const a of actions.value) if (a.sourceNote) map.set(a.sourceNote, [...(map.get(a.sourceNote) ?? []), a])
    return map
  })
  const openActions = computed(() => actions.value.filter((a) => !a.done).length)

  function itemsFor(columnId: string, sort: SortMode) {
    return snapshot.value ? buildColumnItems(snapshot.value, columnId, sort) : []
  }
  const noteById = (id: string) => snapshot.value?.notes.find((n) => n.id === id)
  const groupById = (id: string) => snapshot.value?.groups.find((g) => g.id === id)

  return {
    snapshot,
    status,
    lastError,
    lastNotice,
    roomId,
    skew,
    accessDenied,
    moved,
    replicaFailing,
    newerVersion,
    pokerRoom,
    localCopy,
    roomFull,
    roomCode,
    links,
    myKey,
    ledger,
    sendBody,
    actorKey,
    connect,
    disconnect,
    updateIdentity,
    flush,
    startBoard,
    onSnapshot,
    commands,
    undoDepth,
    redoDepth,
    sendCursor,
    sendFocus,
    canUseBoardFile,
    exportBoardFile,
    importBoardFile,
    access,
    sendRole,
    sendKind,
    inviteAgent,
    changeAgent,
    sendRename,
    beginMove,
    moveToFreshLink,
    allowed,
    availability,
    unpublishKnown,
    recovered,
    beginUpgrade,
    settings,
    noteLimit,
    columns,
    hiddenColumns,
    peers,
    actions,
    timer,
    votesLeft,
    ready,
    locked,
    secretVoting,
    votingEnabled,
    votingClosed,
    countsHidden,
    noteCount,
    openActions,
    actionsBySource,
    itemsFor,
    noteById,
    groupById,
  }
})
