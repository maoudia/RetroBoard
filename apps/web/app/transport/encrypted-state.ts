/** State shared by the layers of the encrypted transport (split from encrypted.ts, no behaviour change). */
import {
  type AgentInviteRequest,
  EventLog,
  type HistoryEntry,
  type RecoveredDraft,
  type LogBase,
  type MoveResult,
  type OwnCursor,
  type OwnFocus,
  type RewindPlan,
  type SignedEvent,
  type SignedSnapshot,
  type SignerPort,
} from '@retroboard/application'
import {
  type AgentSession,
  type Command,
  type EventBody,
  type KeyRing,
  type ParticipantKind,
  type Peer,
  type Role,
  type RoleBody,
  signingRoom,
} from '@retroboard/domain'
import { HybridClock, SeenSet } from '@retroboard/sync'
import {
  type Envelope,
  FramePacer,
  type Live,
  type PeerFrame,
  type Presence,
  type RelayFrame,
  type Signal,
  type SnapshotEnvelope,
} from '@retroboard/protocol'
import type { moveRecipients } from './room-move'
import type { ConnectionStatus, Identity, TransportHandlers } from './types'
import type { PeerMesh } from './mesh'
import type { EncryptedDeps } from './encrypted-support'

export abstract class TransportState {
  protected ws: WebSocket | null = null

  protected identity: Identity | null = null

  protected log: EventLog<SignedEvent>

  /**
   * Snapshot-based logs only (ADR-0037): the full log being rebuilt after an event before the cut, or a request to export.
   * It receives every event too and replaces `log` once a peer has sent the genesis and the stream went quiet.
   */
  protected rebuilt: EventLog<SignedEvent> | null = null

  protected fullTimer: ReturnType<typeof setTimeout> | undefined

  /** The newest verified snapshot I hold (made by me, adopted, or received): served to joiners with an empty log. */
  protected latest: { snap: SignedSnapshot; env: SnapshotEnvelope } | null = null

  /** Chunks of a snapshot being received, by link. */
  protected readonly snapParts = new Map<
    string,
    { sid: string; hlc: number; n: number; parts: string[]; chars: number }
  >()

  /** Links that asked me for a snapshot; links I asked. */
  protected readonly snapWanted = new Set<string>()

  protected readonly snapAsked = new Set<string>()

  protected readonly seenSnap = new SeenSet(64)

  /** Events covered by the last snapshot I signed. */
  protected snapCount = 0

  protected snapTimer: ReturnType<typeof setTimeout> | undefined

  protected conn: string | null = null

  protected conns: string[] = []

  /** This tab already held the board when it connected (its replica had the genesis): it is a member, never the newcomer an over-full room turns away. */
  protected heldAtStart = false

  protected capSettled = false

  protected readonly presence = new Map<string, Presence>()

  protected full = false

  protected synced = false

  protected mesh: PeerMesh | null = null

  /** Links kept while their owner is away from the room, by the connection id they had: the session key to match the new id with. */
  protected readonly heldKeys = new Map<string, string>()

  protected p2pTimer: ReturnType<typeof setTimeout> | undefined

  /** Ids the relay is known to hold (history, fan-out, what I pushed): the rest is uploaded at the next welcome. */
  protected readonly relayHas = new Set<string>()

  protected reseedTimer: ReturnType<typeof setTimeout> | undefined

  /** Envelopes waiting for the relay, by id: sent in pages cut by bytes, at most PUB_PACE_MAX frames per window. */
  protected readonly pushQueue = new Map<string, Envelope>()

  protected pushTimer: ReturnType<typeof setTimeout> | undefined

  protected pace = new FramePacer()

  /** Armed when the relay history is in; when it fires the connection held, and the backoff starts over. */
  protected stableTimer: ReturnType<typeof setTimeout> | undefined

  /** The facilitator chose to start a new board in a room nobody holds. */
  protected startRequested = false

  protected lastStatus: ConnectionStatus | null = null

  protected replicaFailing = false

  /** Sealed envelopes by event id: served to peers without sealing again. */
  protected readonly sealed = new Map<string, Envelope>()

  /** Events a newer version wrote that this one cannot read: kept and passed on, never folded (deploy-safe-sessions). */
  protected readonly newer = new Set<string>()

  protected newerNoticed = false

  protected pokerNoticed = false

  /** Peers that finished the initial sync with me, and the `have` lists being received. */
  protected readonly peerSynced = new Set<string>()

  protected readonly peerHave = new Map<string, Set<string>>()

  protected readonly seenLive = new SeenSet(4_000)

  protected histDone = false

  /** Envelopes received from anyone, for the wrong-passcode check. */
  protected received = 0

  /** Presence and signalling from the others that did not / did open with my key (wrong passcode). */
  protected liveFailed = 0

  protected liveOpened = 0

  protected queue: Promise<void> = Promise.resolve()

  protected attempts = 0

  protected closed = false

  protected reconnectTimer: ReturnType<typeof setTimeout> | undefined

  protected heartbeat: ReturnType<typeof setInterval> | undefined

  protected hlc = new HybridClock()

  protected deps!: EncryptedDeps

  protected WS: typeof WebSocket = WebSocket

  protected now: () => number = Date.now

  /** `deps` is a promise: key derivation and signer set-up are async (WebCrypto). */
  constructor(
    protected readonly url: string,
    protected readonly ring: KeyRing,
    protected readonly handlers: TransportHandlers,
    protected readonly depsReady: Promise<EncryptedDeps>,
  ) {
    this.log = new EventLog(signingRoom(ring))
  }

  /** My ideas an unpublish took off the board, read from the log; recomputed only when the log changed and holds an unpublish. */
  protected recoveredMemo: { size: number; value: RecoveredDraft[] } | null = null

  // ----- Move to a fresh link (change facilitator-moderation, ADR-0035) -----

  /** The connections a move addresses, frozen by `beginMove`: someone who connects afterwards is not sent the new link. */
  protected moveRoster: Set<string> | null = null

  protected moving = false

  /** Set once the board is destroyed: the local copy is deleted and nothing is stored again. */
  protected forgotten = false

  protected pendingReplica: Envelope[] = []

  protected replicaTimer: ReturnType<typeof setTimeout> | undefined

  protected replicaWrites: Promise<void> = Promise.resolve()

  protected lastAdvance = -1

  /** Latest own pointer and focus, resent when a direct link opens (frames sent before it are lost). */
  protected lastCursor: OwnCursor | null = null

  protected lastFocus: OwnFocus | null = null

  protected sessionDelegated = false

  // Implemented by the later layers of the chain (encrypted.ts is the last).
  abstract connect(identity: Identity): void
  protected abstract setStatus(status: ConnectionStatus): void
  protected abstract get overCap(): boolean
  protected abstract get known(): boolean
  abstract send(command: Command): boolean
  abstract sendKind(kind: ParticipantKind): boolean
  protected abstract kindOf(key: string | undefined): { kind?: 'agent' }
  abstract inviteAgent(invite: AgentInviteRequest): Promise<string | null>
  abstract changeAgent(key: string, change: { t: 'stop' } | { t: 'extend'; minutes: number }): boolean
  protected abstract holdsFacilitatorKey(): boolean
  protected abstract agentSessions(): { agents?: AgentSession[] }
  abstract sendRole(change: RoleBody['t'], key: string): boolean
  abstract history(): HistoryEntry[]
  abstract recovered(): RecoveredDraft[]
  abstract rewindPlan(entryId: string): RewindPlan | null
  abstract sendRename(key: string, name: string): boolean
  protected abstract get moveSigner(): SignerPort | null
  protected abstract recipientsOf(removing: string | null, pq?: boolean): ReturnType<typeof moveRecipients>
  abstract beginUpgrade(): Promise<number>
  protected abstract onPqAsk(): Promise<void>
  abstract beginMove(removing: string | null): number
  abstract moveToFreshLink(removing: string | null, ring: KeyRing): Promise<MoveResult | null>
  protected abstract keepCopy(ring: KeyRing): Promise<boolean>
  protected abstract onMoved(ct: string, upgrade?: boolean): Promise<void>
  abstract updateIdentity(identity: Identity): void
  abstract close(): void
  abstract exportBoardFile(): Promise<string | null>
  abstract importBoardFile(text: string): Promise<number | null>
  abstract get actorKey(): string
  protected abstract enqueue(job: () => Promise<void>): void
  protected abstract publishLocal(body: EventBody): Promise<void>
  protected abstract sealEvent(e: SignedEvent): Promise<Envelope>
  protected abstract openEnvelope(env: Envelope): Promise<unknown>
  protected abstract forgetReplica(): void
  protected abstract remember(envs: readonly Envelope[], now?: boolean): void
  abstract flush(): Promise<void>
  protected abstract setReplica(failing: boolean): void
  protected abstract loadReplica(): Promise<void>
  protected abstract openSnapshot(env: SnapshotEnvelope): Promise<{ snap: SignedSnapshot; base: LogBase } | null>
  protected abstract resumeFromSnapshot(envs: readonly SnapshotEnvelope[]): Promise<void>
  protected abstract adopt(opened: { snap: SignedSnapshot; base: LogBase }, env: SnapshotEnvelope): void
  protected abstract ingest(envs: readonly Envelope[], remember?: boolean): Promise<Envelope[]>
  protected abstract keepNewer(env: Envelope, at: number, remember: boolean): void
  protected abstract startFull(): void
  protected abstract armFull(): void
  protected abstract fillLog(): Promise<boolean>
  protected abstract noticeIfLive(event: SignedEvent): void
  protected abstract push(envs: readonly Envelope[]): void
  protected abstract drainPush(): void
  protected abstract resetPush(): void
  protected abstract retryDelay(code: number | undefined): number
  protected abstract get others(): number
  protected abstract get relayNeeded(): boolean
  protected abstract publish(envs: readonly Envelope[], from?: string): void
  protected abstract sealedAll(): Promise<Envelope[]>
  protected abstract scheduleReseed(everything: boolean, jitterMs?: number): void
  protected abstract get isSeeder(): boolean
  protected abstract announce(): Promise<void>
  protected abstract sealLive(live: Live | Signal): Promise<Envelope>
  protected abstract sendEph(live: Live): Promise<void>
  protected abstract sendPeerLive(live: Live): Promise<void>
  abstract sendCursor(cursor: OwnCursor): void
  abstract sendFocus(focus: OwnFocus): void
  protected abstract sendSignal(to: string, kind: 'offer' | 'answer', sdp: string): Promise<void>
  protected abstract onLive(live: Live): void
  protected abstract startMesh(): void
  protected abstract forgetPeer(c: string): void
  protected abstract forgetPeerState(): void
  protected abstract holdLinks(conns: readonly string[]): void
  protected abstract claimHeld(p: Presence): void
  protected abstract reportLinks(): void
  protected abstract armSyncTimer(): void
  protected abstract onPeerOpen(conn: string): Promise<void>
  protected abstract sendHave(conn: string): void
  protected abstract onPeerData(conn: string, data: string): void
  protected abstract onPeerFrame(conn: string, frame: PeerFrame): Promise<void>
  protected abstract snapFrames(env: SnapshotEnvelope): string[]
  protected abstract snapRefused(conn: string): void
  protected abstract onSnapChunk(conn: string, frame: Extract<PeerFrame, { t: 'snap' }>): Promise<void>
  protected abstract onSnapshot(conn: string, env: SnapshotEnvelope): Promise<void>
  protected abstract persistSnapshot(env: SnapshotEnvelope): void
  protected abstract scheduleSnapshot(): void
  protected abstract makeSnapshot(cfg: { every: number; lagMs: number }): Promise<void>
  protected abstract liveName(conn: string): string | null | undefined
  protected abstract onFrame(frame: RelayFrame): Promise<void>
  protected abstract openLive(env: Envelope): Promise<unknown>
  protected abstract deny(): void
  protected abstract maybeSynced(): Promise<void>
  protected abstract onSynced(mayCreate: boolean): Promise<void>
  abstract startBoard(): void
  protected abstract delegateSessionToLink(): void
  protected abstract myRole(): Role
  protected abstract peers(): Peer[]
  protected abstract emit(): void
  protected abstract open(): void
}
