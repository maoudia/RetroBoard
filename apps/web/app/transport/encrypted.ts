/**
 * Protocol v2 transport: end-to-end encrypted board, peer to peer with the relay as a safety net (ADR-0024).
 * The layers (state, replica, snapshots, move, mesh, live, relay out, relay in, commands) live in encrypted-*.ts.
 */
import {
  type HistoryEntry,
  historyOf,
  type RecoveredDraft,
  recoveredDrafts,
  type RewindPlan,
  rewindPlan,
} from '@retroboard/application'
import {
  buildSnapshot,
  canSteer,
  type Command,
  type EventBody,
  type Peer,
  type Role,
  roleOf,
  signingRoom,
} from '@retroboard/domain'
import { HybridClock } from '@retroboard/sync'
import type { BoardTransport, ConnectionStatus, Identity } from './types'
import { TransportCommands } from './encrypted-commands'

export {
  FULL_RETRY_MS,
  P2P_WAIT_MS,
  RESEED_JITTER_MS,
  STABLE_MS,
  REFUSED_RETRY_MS,
  SNAPSHOT_EVERY,
  SNAPSHOT_LAG_MS,
  FULL_QUIET_MS,
  MOVE_SETTLE_MS,
  UPGRADE_ASK_MS,
  buildWs2Url,
  type EncryptedDeps,
} from './encrypted-support'

export class EncryptedRelayTransport extends TransportCommands implements BoardTransport {
  connect(identity: Identity): void {
    this.identity = identity
    this.closed = false
    this.setStatus('connecting')
    void this.depsReady.then(
      (deps) => {
        this.deps = deps
        this.WS = deps.WS ?? WebSocket
        this.now = deps.now ?? Date.now
        this.hlc = new HybridClock(this.now)
        this.enqueue(async () => {
          await this.loadReplica()
          this.heldAtStart = this.known
          if (!this.closed) this.open()
        })
      },
      () => this.handlers.onError('invalid'),
    )
  }

  protected setStatus(status: ConnectionStatus): void {
    // A closed transport stays closed: a step still in flight must not bring it back to "open".
    if (this.closed && status !== 'closed' && this.lastStatus === 'closed') return
    if (this.lastStatus === status) return
    this.lastStatus = status
    this.handlers.onStatus(status)
  }

  /**
   * A newcomer (not a facilitator, not holding the board before this connection) that finds the room above the cap the genesis
   * names (change board-creation-v2). The relay refuses first, from the cap in the link; this covers a link that lost it.
   */
  protected get overCap(): boolean {
    // Asked once, when the board first becomes known here: a member is never turned away by later arrivals.
    if (this.capSettled) return false
    this.capSettled = true
    const cap = this.log.ledger.maxParticipants
    return cap !== undefined && !this.heldAtStart && !this.deps.facilitator && this.conns.length > cap
  }

  /** The board is known here (genesis in the log): commands are accepted even without a connection. */
  protected get known(): boolean {
    return this.log.ledger.facilitatorKey !== null
  }

  /** Any event body (a Scrum Poker room sends its own): signed, sealed, kept and delivered like a command. False when the room is not known here. */
  sendBody(body: EventBody): boolean {
    if (this.closed || !this.known || !this.identity) return false
    this.enqueue(() => this.publishLocal(body))
    return true
  }

  send(command: Command): boolean {
    // Local first: once the board is known the command is folded and saved at once, and delivered
    // as soon as a path exists (links on open, the relay at the next welcome).
    if (this.closed || !this.known || !this.identity) return false
    const body: EventBody = {
      t: 'cmd',
      cmd: command,
      name: this.identity.name || null,
      showName: this.identity.showName,
    }
    this.enqueue(() => this.publishLocal(body))
    return true
  }

  history(): HistoryEntry[] {
    return historyOf(signingRoom(this.ring), this.log.all(), undefined, this.log.base?.ledger)
  }

  recovered(): RecoveredDraft[] {
    const size = this.log.size
    if (this.recoveredMemo?.size === size) return this.recoveredMemo.value
    const events = this.log.all()
    const value = events.some((e) => e.body.t === 'cmd' && e.body.cmd.t === 'note.unpublish')
      ? recoveredDrafts(signingRoom(this.ring), events, this.actorKey, this.log.base?.ledger)
      : []
    this.recoveredMemo = { size, value }
    return value
  }

  rewindPlan(entryId: string): RewindPlan | null {
    return rewindPlan(signingRoom(this.ring), this.log.all(), entryId, this.log.base?.ledger)
  }

  updateIdentity(identity: Identity): void {
    // A renamed participant: the signed notes already on the board follow the new name (#229).
    const before = this.identity
    const nameOf = (i: Identity | null | undefined) => (i?.showName ? i.name.trim() : '')
    if (
      before &&
      this.known &&
      !this.closed &&
      nameOf(before) &&
      nameOf(identity) &&
      nameOf(before) !== nameOf(identity)
    ) {
      const name = nameOf(identity)
      this.enqueue(() => this.publishLocal({ t: 'participant.self', name }))
    }
    this.identity = identity
    this.enqueue(() => this.announce())
    this.emit()
  }

  close(): void {
    this.closed = true
    // What is still batched is written now (unless the board was destroyed): the page may be
    // reloading, and the replica is the only copy when nobody else is online.
    void this.flush()
    clearTimeout(this.reconnectTimer)
    clearTimeout(this.p2pTimer)
    clearTimeout(this.reseedTimer)
    clearTimeout(this.stableTimer)
    this.resetPush()
    clearTimeout(this.snapTimer)
    clearTimeout(this.fullTimer)
    clearInterval(this.heartbeat)
    this.mesh?.close()
    this.mesh = null
    this.ws?.close(1000)
    this.ws = null
    this.setStatus('closed')
  }

  /** Signing key used as the actor of this session's content (notes, votes). */
  get actorKey(): string {
    return this.deps.session.publicKey
  }

  /** My best role: as this tab's session key, or through the facilitator key of my link. */
  protected myRole(): Role {
    const ledger = this.log.ledger
    const roles = [
      roleOf(ledger, this.deps.session.publicKey),
      ...(this.deps.facilitator ? [roleOf(ledger, this.deps.facilitator.publicKey)] : []),
    ]
    return roles.includes('facilitator')
      ? 'facilitator'
      : roles.includes('co-facilitator')
        ? 'co-facilitator'
        : 'participant'
  }

  protected peers(): Peer[] {
    const ledger = this.log.ledger
    const rank: Record<Role, number> = { facilitator: 2, 'co-facilitator': 1, participant: 0 }
    const best = (keys: (string | undefined)[]): Role =>
      keys
        .filter((k): k is string => !!k)
        .map((k) => roleOf(ledger, k))
        .sort((a, b) => rank[b] - rank[a])[0] ?? 'participant'
    const describe = (key: string | undefined, fkey?: string) =>
      key ? { key, role: best([key, fkey]), hidden: ledger.hidden.includes(key) } : {}
    // A facilitator-set name wins over the participant's own (and shows even for an anonymous one in the list).
    const named = (key: string | undefined, own: string | null): { name: string | null; renamed?: boolean } => {
      const set = key ? ledger.names[key] : undefined
      return set ? { name: set, renamed: true } : { name: own }
    }
    const mine = this.deps.session.publicKey
    const myOwn = this.identity?.showName ? this.identity.name || null : null
    const list: Peer[] = this.conns.map((c) => {
      if (c === this.conn)
        return {
          ...named(mine, myOwn),
          me: true,
          key: mine,
          role: this.myRole(),
          conn: c,
          unpublish: true,
          ...this.kindOf(mine),
          ...(this.identity?.hue !== undefined ? { hue: this.identity.hue } : {}),
          ...(this.identity?.persona ? { persona: this.identity.persona } : {}),
          ...(this.identity?.look ? { look: this.identity.look } : {}),
        }
      const p = this.presence.get(c)
      return {
        ...named(p?.key, p?.showName ? p.name : null),
        me: false,
        conn: c,
        ...(p?.hue !== undefined ? { hue: p.hue } : {}),
        ...(p?.persona ? { persona: p.persona } : {}),
        ...(p?.look ? { look: p.look } : {}),
        ...(p?.unpublish ? { unpublish: true as const } : {}),
        ...this.kindOf(p?.key),
        ...describe(p?.key, p?.fkey),
      }
    })
    if (!list.some((p) => p.me))
      list.unshift({
        ...named(mine, myOwn),
        me: true,
        key: mine,
        role: this.myRole(),
        unpublish: true,
        ...this.kindOf(mine),
      })
    return list.sort((x, y) => Number(y.me) - Number(x.me) || (x.name ?? '').localeCompare(y.name ?? ''))
  }

  /** Before the relay answers, the board can already show what the local replica holds. */
  protected emit(): void {
    // A room nobody holds shows nothing: there is no board until a genesis exists.
    if (!this.known) return
    if (this.overCap) {
      this.forgetReplica()
      this.full = true
      this.handlers.onRoomFull?.(true)
      this.close()
      return
    }
    if (this.lastStatus === 'waiting') this.setStatus('open')
    const ledger = this.log.ledger
    // A poker room opened as a board: the page sends the person to the poker room page, once.
    if (ledger.kind === 'poker' && this.deps.kind !== 'poker' && !this.pokerNoticed) {
      this.pokerNoticed = true
      this.handlers.onNotice?.({ kind: 'poker-room', by: null })
    }
    // Closed for good, or removed by the facilitator: the encrypted copy goes from this device.
    if (ledger.board.settings.destroyed || ledger.removed.includes(this.deps.session.publicKey)) this.forgetReplica()
    this.handlers.onLedger?.(ledger)
    this.delegateSessionToLink()
    this.scheduleSnapshot()
    const role = this.myRole()
    const lead =
      ledger.lead === this.deps.session.publicKey ||
      (!!this.deps.facilitator &&
        (ledger.lead === this.deps.facilitator.publicKey || ledger.facilitatorKey === this.deps.facilitator.publicKey))
    const access = {
      role,
      canSteer: role !== 'participant' || canSteer(ledger, this.deps.session.publicKey),
      bypassesPhase: role !== 'participant',
      canManageRoles: lead,
      isLead: ledger.lead === this.deps.session.publicKey,
      removed: ledger.removed.includes(this.deps.session.publicKey),
    }
    this.handlers.onSnapshot({
      ...buildSnapshot(
        ledger.board,
        { cid: this.actorKey, moderator: roleOf(ledger, this.actorKey) !== 'participant' },
        this.peers(),
        this.now(),
        { ...ledger.selfNames, ...ledger.names },
      ),
      ...this.agentSessions(),
      ...(ledger.floor ? { floor: ledger.floor } : {}),
      access,
    })
  }
}
