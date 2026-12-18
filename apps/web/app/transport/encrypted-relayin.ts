/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import { EventLog, type SignedEvent } from '@retroboard/application'
import { signingRoom } from '@retroboard/domain'
import { isFullMesh } from '@retroboard/sync'
import { parseLive, parseRelayFrame, parseSignal, type PeerFrame, type RelayFrame } from '@retroboard/protocol'
import { STABLE_MS, FULL_QUIET_MS, peerPages } from './encrypted-support'
import { TransportRelayout } from './encrypted-relayout'

export abstract class TransportRelayin extends TransportRelayout {
  /**
   * A snapshot-based log met an event it cannot fold (before its cut, not covered), or a file needs the history: collect the
   * full log next to it. The board keeps showing the snapshot-based state until the full log holds the genesis (ADR-0037).
   */
  protected startFull(): void {
    if (this.rebuilt || !this.log.base) return
    const full = new EventLog<SignedEvent>(signingRoom(this.ring))
    for (const e of [...this.log.all(), ...this.log.horizonMisses]) full.insert(e)
    this.rebuilt = full
    for (const c of this.mesh?.linked ?? []) this.sendHave(c)
    this.armFull()
  }

  /** Swaps in the full log once it holds a genesis and no event arrived for FULL_QUIET_MS. */
  protected armFull(): void {
    clearTimeout(this.fullTimer)
    this.fullTimer = setTimeout(
      () =>
        this.enqueue(async () => {
          const full = this.rebuilt
          if (!full || this.closed || full.ledger.facilitatorKey === null) return
          this.log = full
          this.rebuilt = null
          this.emit()
        }),
      FULL_QUIET_MS,
    )
  }

  /** Asks the peers for the history a snapshot-based log lacks, and waits (bounded) for it. */
  protected async fillLog(): Promise<boolean> {
    this.enqueue(async () => this.startFull())
    for (let i = 0; i < 100 && this.log.base; i++) await new Promise((resolve) => setTimeout(resolve, 200))
    return !this.log.base
  }

  /** Tells the page about a reset or phase step made by someone else just now (history replays stay silent). */
  protected noticeIfLive(event: SignedEvent): void {
    const body = event.body
    if (body.t !== 'cmd' || !this.handlers.onNotice || Date.now() - event.at > 30_000) return
    const by = body.showName ? body.name : null
    const c = body.cmd
    const board = this.log.ledger.board
    if (c.t === 'board.reset') this.handlers.onNotice({ kind: 'reset.board', by })
    else if (c.t === 'vote.reset') this.handlers.onNotice({ kind: 'reset.votes', by })
    else if (c.t === 'timer.reset' && c.agendaClock) this.handlers.onNotice({ kind: 'reset.clock', by })
    else if (c.t === 'agenda.prev') this.handlers.onNotice({ kind: 'phase.prev', by })
    else if (c.t === 'agenda.advance') {
      // Automatic hand-over: announced once, only if it really moved the agenda (duplicates from other facilitators are ignored).
      const agenda = board.agenda
      const phase = agenda?.phases[agenda.current]?.kind
      if (agenda && phase && agenda.current === c.from + 1 && this.lastAdvance !== agenda.current) {
        this.lastAdvance = agenda.current
        this.handlers.onNotice({ kind: 'phase.auto', by: null, phase })
      }
    } else if (c.t === 'agenda.next') {
      const agenda = board.agenda
      const phase = agenda?.phases[agenda.current]?.kind
      if (phase) this.handlers.onNotice({ kind: 'phase.next', by, phase })
    } else if (c.t === 'column.reset')
      this.handlers.onNotice({
        kind: 'reset.column',
        by,
        column: c.id ? board.columns.find((x) => x.id === c.id)?.title : undefined,
      })
  }

  protected async onFrame(frame: RelayFrame): Promise<void> {
    switch (frame.t) {
      case 'welcome':
        if (this.full) {
          this.full = false
          this.handlers.onRoomFull?.(false)
        }
        this.conn = frame.conn
        this.conns = frame.peers
        this.synced = false
        this.histDone = false
        this.relayHas.clear()
        this.startMesh()
        await this.announce()
        return
      case 'peers': {
        const known = new Set(this.conns)
        this.conns = frame.peers
        // A participant that reconnects leaves under one id and comes back under another: keep its links meanwhile.
        this.holdLinks([...known].filter((c) => !frame.peers.includes(c)))
        for (const c of [...this.presence.keys()]) if (!frame.peers.includes(c)) this.presence.delete(c)
        for (const c of known) if (!frame.peers.includes(c)) this.handlers.onPeerLeft?.(c)
        this.mesh?.update(this.conns)
        const joined = frame.peers.some((c) => !known.has(c) && c !== this.conn)
        if (joined) await this.announce()
        this.reportLinks()
        // Someone joined: one holder uploads the board, in case the relay lost its memory.
        if (joined && this.synced && this.isSeeder) this.scheduleReseed(true, 200)
        this.emit()
        return
      }
      case 'hist':
        this.received += frame.envs.length
        for (const e of frame.envs) this.relayHas.add(e.id)
        await this.ingest(frame.envs)
        if (frame.done) {
          this.histDone = true
          // The backoff starts over once this connection held STABLE_MS past the history, not on open: a relay that
          // closes right after accepting (restart loop, refused upload) is not hammered.
          clearTimeout(this.stableTimer)
          this.stableTimer = setTimeout(() => {
            this.attempts = 0
          }, STABLE_MS)
          // Upload what the relay history lacked: my events written offline, or a board it forgot.
          this.scheduleReseed(false)
          await this.maybeSynced()
          if (!this.synced) this.armSyncTimer()
        }
        return
      case 'env': {
        // Events that reached me through the relay (a participant whose links are incomplete).
        this.received += frame.envs.length
        for (const e of frame.envs) this.relayHas.add(e.id)
        const added = await this.ingest(frame.envs)
        if (added.length) {
          // Large boards (partial mesh): pass them on to the direct links as well.
          if (this.mesh && !isFullMesh(this.conns.length)) {
            for (const part of peerPages(added))
              this.mesh.broadcastReliable(JSON.stringify({ t: 'env', envs: part } satisfies PeerFrame))
          }
          if (!this.synced && this.histDone) await this.maybeSynced()
          this.emit()
        }
        return
      }
      case 'eph': {
        const plain = await this.openLive(frame.env)
        const live = parseLive(plain)
        if (live) this.onLive(live)
        else if (plain !== null) this.handlers.onRawLive?.(plain)
        return
      }
      case 'sig': {
        const s = parseSignal(await this.openLive(frame.env))
        if (s && s.from === frame.from && s.to === this.conn) await this.mesh?.onSignal(s.from, s.kind, s.sdp)
        return
      }
      case 'need':
        // Older relays: the buffer is gone, upload the board.
        this.scheduleReseed(true)
        return
      case 'err':
        if (frame.code === 'full') {
          this.full = true
          this.handlers.onRoomFull?.(true)
          return
        }
        this.handlers.onError('invalid')
    }
  }

  /** The board exists but nothing opens with these keys. Publishing anything would fork it. */
  protected deny(): void {
    this.closed = true
    clearInterval(this.heartbeat)
    clearTimeout(this.p2pTimer)
    this.mesh?.close()
    this.mesh = null
    this.ws?.close(1000)
    this.ws = null
    this.setStatus('closed')
    this.handlers.onAccessDenied?.()
  }

  /**
   * The board is ready once the relay answered and, when it holds nothing I know, once a peer
   * synced with me over a direct link or the wait ran out. A board I already hold (my copy or
   * the relay history) opens at once: peers catch me up in the background.
   */
  protected async maybeSynced(): Promise<void> {
    if (this.synced || !this.histDone) return
    const alone = this.others === 0
    if (!this.known && !alone && this.peerSynced.size === 0) return
    await this.onSynced(alone || this.peerSynced.size > 0)
  }

  protected async onSynced(mayCreate: boolean): Promise<void> {
    if (this.synced) return
    // The board exists but not one event opened: wrong passcode (or a corrupted link).
    // Stop here: publishing anything, a genesis above all, would fork the board.
    if ((this.received > 0 || (this.liveFailed > 0 && this.liveOpened === 0)) && this.log.size === 0) {
      this.deny()
      return
    }
    this.synced = true
    clearTimeout(this.p2pTimer)
    // Only the tab that created the board (or a facilitator who chose to start a new one) writes a genesis.
    const create =
      mayCreate && !this.known && !!this.deps.facilitator && (this.deps.creator === true || this.startRequested)
    if (create)
      await this.publishLocal({
        t: 'genesis',
        roomId: signingRoom(this.ring),
        facilitatorKey: this.deps.facilitator!.publicKey,
        ...(this.deps.kind ? { kind: this.deps.kind } : {}),
        ...(this.ring.maxParticipants !== undefined ? { maxParticipants: this.ring.maxParticipants } : {}),
        // The genesis declares the signature profile the link names, so every replica folds the same floor.
        ...(this.ring.sig ? { sig: this.ring.sig } : {}),
      })
    await this.announce() // "ready" for the seeder rule
    this.setStatus(this.known ? 'open' : 'waiting')
    this.emit()
  }

  startBoard(): void {
    this.startRequested = true
    this.enqueue(async () => {
      if (this.synced && !this.known && !this.closed) {
        this.synced = false
        await this.onSynced(true)
      }
    })
  }

  protected open(): void {
    this.setStatus(this.attempts === 0 ? 'connecting' : 'reconnecting')
    const ws = new this.WS(this.url)
    this.ws = ws
    ws.onopen = () => {
      clearInterval(this.heartbeat)
      this.heartbeat = setInterval(() => {
        if (ws.readyState === 1) ws.send('ping')
      }, 25_000)
    }
    ws.onmessage = (ev: MessageEvent) => {
      if (ev.data === 'pong' || this.ws !== ws) return
      let raw: unknown
      try {
        raw = JSON.parse(String(ev.data))
      } catch {
        return
      }
      const frame = parseRelayFrame(raw)
      if (frame) this.enqueue(() => this.onFrame(frame))
    }
    ws.onclose = (ev?: { code: number }) => {
      clearInterval(this.heartbeat)
      if (this.closed || this.ws !== ws) return
      clearTimeout(this.stableTimer)
      // The links outlive the socket: events keep flowing on them, and the next welcome re-keys them to the new connection ids.
      clearTimeout(this.p2pTimer)
      this.synced = false
      this.histDone = false
      this.relayHas.clear()
      this.resetPush()
      clearTimeout(this.reseedTimer)
      this.reportLinks()
      this.setStatus('reconnecting')
      this.reconnectTimer = setTimeout(() => {
        this.attempts++
        this.open()
      }, this.retryDelay(ev?.code))
    }
    ws.onerror = () => {
      /* onclose follows */
    }
  }
}
