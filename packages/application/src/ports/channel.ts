import type {
  Command,
  CursorFrame,
  ErrorCode,
  EventBody,
  FocusFrame,
  KeyRing,
  Ledger,
  Snapshot,
} from '@retroboard/domain'
import type { HistoryEntry, RewindPlan } from '../board/history-log'
import type { RecoveredDraft } from '../board/recovered-drafts'

/**
 * `waiting`: connected, but nobody holds this board yet. Nothing is created in its place.
 */
export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | 'waiting' | 'closed'

export interface Identity {
  cid: string
  name: string
  showName: boolean
  /** Avatar hue (0-359) from the profile, broadcast so peers show my own colour. */
  hue?: number
  /** Persona avatar picked in the profile (an id, never an image). */
  persona?: string
  /** How I chose to appear to others ('icon-name', 'name', 'icon', 'anonymous'), broadcast with the presence. */
  look?: string
}

/** A destructive or steering action by someone else, to tell everyone about ("Alice reset the votes"); a participant on a newer version of the application, or the link of a Scrum Poker room opened as a board ('poker-room', ADR-0042). */
export interface BoardNotice {
  kind:
    | 'reset.board'
    | 'reset.column'
    | 'reset.votes'
    | 'reset.clock'
    | 'phase.prev'
    | 'phase.next'
    | 'phase.auto'
    | 'newer-version'
    | 'poker-room'
  /** Name the author chose to show, or null. */
  by: string | null
  /** Column title, for reset.column. */
  column?: string
  /** Phase kind entered, for phase.next. */
  phase?: string
}

export interface ChannelHandlers {
  onSnapshot(snapshot: Snapshot): void
  /** The folded ledger after each change (a Scrum Poker room reads its own view from it; the board uses the snapshot). */
  onLedger?(ledger: Ledger): void
  /** A live frame the channel does not know (the room's own kind, for example a poker throw). */
  onRawLive?(plain: unknown): void
  onError(error: ErrorCode): void
  onStatus(status: ConnectionStatus): void
  /** Encrypted rooms: the board exists but nothing decrypts with these keys (wrong passcode). */
  onAccessDenied?(): void
  /** A live (not replayed) reset or phase step made by another participant. */
  onNotice?(notice: BoardNotice): void
  /** Live presence (never stored): a peer's cursor or focus, with the label they chose to show. */
  onCursor?(cursor: CursorFrame, name: string | null): void
  onFocus?(focus: FocusFrame, name: string | null): void
  /** The room is at its participant cap: the channel keeps retrying slowly until a seat frees up. */
  onRoomFull?(full: boolean): void
  /** Peer-to-peer state: direct links (p2p) or relay fallback, and how many peers are linked. */
  onLinks?(state: {
    p2p: boolean
    peers: number
    /** Connection ids with an open direct link. */ direct?: string[]
  }): void
  /** A peer left: drop its cursor and focus. */
  onPeerLeft?(conn: string): void
  /** Saving on this device: `failing` when writes to the local copy keep failing (storage full or blocked). */
  onReplica?(state: 'ok' | 'failing'): void
  /** Events found in this browser's local copy when the board opened (null: the storage could not be read). */
  onLocalCopy?(events: number | null): void
  /** The facilitator moved the team to a fresh link and sent me the new one (verified): `hash` is its fragment, `ring` its keys. */
  onMoved?(move: { hash: string; ring: KeyRing }): void
}

/** The outcome of moving the team to a fresh link: the fragment the facilitator's own tab opens next, and how many participants were sent the link. */
export interface MoveResult {
  hash: string
  moved: number
}

/** What a participant shares live; the channel adds its connection id. */
export type OwnCursor = Omit<CursorFrame, 'conn'>
export type OwnFocus = Omit<FocusFrame, 'conn'>

export interface AgentInviteRequest {
  name: string
  scopes: readonly ('read' | 'idea' | 'feedback' | 'vote' | 'action')[]
  maxIdeas: number
  minutes: number
}

/** Port to the room: the relay over WebSocket, or the in-tab relay of a solo board. */
export interface BoardChannel {
  connect(identity: Identity): void
  /** Returns false when the command could not be sent (offline). */
  send(command: Command): boolean
  updateIdentity(identity: Identity): void
  close(): void
  /** Encrypted boards: role changes, signed by the facilitator. Returns false when not possible. */
  /** Facilitator: set (or clear with an empty name) a participant's display name on this board. */
  sendRename?(key: string, name: string): boolean
  /** Encrypted boards: declares whether an AI agent works through this session (signed, so every peer agrees). Returns false when not possible. */
  sendKind?(kind: 'human' | 'agent'): boolean
  /**
   * Encrypted boards, facilitators: invites an AI agent with its own key and returns the fragment of its link (the only time
   * it exists), or null when this session cannot invite.
   */
  inviteAgent?(invite: AgentInviteRequest): Promise<string | null>
  /** Encrypted boards, facilitators: ends an agent's session now (`stop`), or gives it `minutes` from now (`extend`). */
  changeAgent?(key: string, change: { t: 'stop' } | { t: 'extend'; minutes: number }): boolean
  sendRole?(
    change:
      | 'role.delegate'
      | 'role.revoke'
      | 'role.handover'
      | 'role.claim'
      | 'participant.hide'
      | 'participant.unhide'
      | 'participant.remove',
    key: string,
  ): boolean
  /**
   * Encrypted boards, facilitator: freezes the roster a move to a fresh link would address (the people connected now) and returns how
   * many of them can be sent the new link; `removing` is the key of the participant being removed, who is never one of them.
   */
  beginMove?(removing: string | null): number
  /** An old board about to be upgraded to post-quantum: asks for hybrid keys and counts who could be sent the new link. */
  beginUpgrade?(): Promise<number>
  /**
   * Encrypted boards, facilitator: moves the team to the fresh room `ring` (change facilitator-moderation, ADR-0035). Keeps a copy of
   * the board in it, sends each remaining participant the new link (signed, sealed to them), then closes the old room.
   * Null when this tab cannot do it (not the lead, no local copy store, closed).
   */
  moveToFreshLink?(removing: string | null, ring: KeyRing): Promise<MoveResult | null>
  /** Encrypted boards: the board file (.retro) content, or null when there is nothing to export. */
  exportBoardFile?(): Promise<string | null>
  /** Encrypted boards: restores events from a board file. Returns how many were new, or null if the file does not belong to this board. */
  importBoardFile?(text: string): Promise<number | null>
  /** Encrypted boards: the facilitator starts a brand new board in a room nobody holds (explicit choice). */
  startBoard?(): void
  /** Encrypted boards: writes the pending local copy now (the page is going away). */
  flush?(): Promise<void>
  /** Encrypted boards: the last reversible actions read from the signed log, newest last (change board-undo-rewind). */
  history?(): HistoryEntry[]
  /** Encrypted boards: the commands that restore the board as it was before a history entry, or null for an unknown entry. */
  rewindPlan?(entryId: string): RewindPlan | null
  /** Encrypted boards: my ideas an unpublish took off the board, to give back as drafts (change note-edit-and-unpublish). */
  recovered?(): RecoveredDraft[]
  /** Encrypted boards: any event body (the estimation phase sends its own), signed and kept like a command. False when it cannot be sent. */
  sendBody?(body: EventBody): boolean
  /** Encrypted boards: the key this session signs its content with (a seat of the estimation phase is this key). */
  readonly actorKey?: string
  /** Live presence, best effort: dropped when offline. */
  sendCursor?(cursor: OwnCursor): void
  sendFocus?(focus: OwnFocus): void
}

export type ChannelFactory = (roomId: string, handlers: ChannelHandlers) => BoardChannel
