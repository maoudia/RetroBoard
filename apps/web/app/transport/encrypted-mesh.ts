/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import { chunks, isFullMesh } from '@retroboard/sync'
import { HAVE_CHUNK, parseLive, parsePeerFrame, type PeerFrame, type Presence } from '@retroboard/protocol'
import { PeerMesh } from './mesh'
import { P2P_WAIT_MS, peerPages } from './encrypted-support'
import { TransportMove } from './encrypted-move'

export abstract class TransportMesh extends TransportMove {
  // ----- Mesh -----

  /**
   * A relay socket closed and a new one was welcomed: the connection ids changed, the links did not. Open links are
   * kept for `HOLD_MS` and re-keyed one by one as presence announces their owner under the new id (`claimHeld`).
   */
  protected startMesh(): void {
    const kept = this.mesh
    if (kept && this.conn) {
      kept.setMe(this.conn)
      this.holdLinks(kept.linked)
      this.forgetPeerState()
      clearTimeout(this.p2pTimer)
      kept.update(this.conns)
      this.reportLinks()
      this.armSyncTimer()
      return
    }
    this.mesh?.close()
    this.mesh = null
    this.heldKeys.clear()
    this.forgetPeerState()
    clearTimeout(this.p2pTimer)
    const canP2p = this.deps.p2p !== false && typeof (this.deps.RTC ?? globalThis.RTCPeerConnection) === 'function'
    if (!canP2p || !this.conn) {
      this.reportLinks()
      return
    }
    this.mesh = new PeerMesh({
      me: this.conn,
      iceServers: this.deps.iceServers ?? [],
      RTC: this.deps.RTC,
      signal: (to, kind, sdp) => this.enqueue(() => this.sendSignal(to, kind, sdp)),
      onOpen: (c) => this.enqueue(() => this.onPeerOpen(c)),
      onClose: (c) => {
        this.forgetPeer(c)
        this.heldKeys.delete(c)
        this.reportLinks()
      },
      onReliable: (c, data) => this.onPeerData(c, data),
      onLive: (c, data) => this.onPeerData(c, data),
      deferCall: (c) => this.heldKeys.size > 0 && !this.presence.has(c),
      onHoldEnd: () => {
        this.mesh?.update(this.conns)
      },
    })
    this.mesh.update(this.conns)
    this.reportLinks()
    this.armSyncTimer()
  }

  protected forgetPeer(c: string): void {
    this.peerSynced.delete(c)
    this.peerHave.delete(c)
    this.snapParts.delete(c)
    this.snapWanted.delete(c)
    this.snapAsked.delete(c)
  }

  protected forgetPeerState(): void {
    this.peerSynced.clear()
    this.peerHave.clear()
    this.snapParts.clear()
    this.snapWanted.clear()
    this.snapAsked.clear()
  }

  /** Keeps the links of connections that left the room, when the session key they announced is known to match them later. */
  protected holdLinks(conns: readonly string[]): void {
    for (const c of conns) {
      const key = this.presence.get(c)?.key
      if (key && this.mesh?.hold(c)) this.heldKeys.set(c, key)
    }
  }

  /** A participant announced itself: if its session key is that of a held link, the link is its own, under the new id. */
  protected claimHeld(p: Presence): void {
    if (!this.mesh || !this.heldKeys.size) return
    const old = p.key ? [...this.heldKeys].find(([, key]) => key === p.key)?.[0] : undefined
    if (old !== undefined && this.mesh.rekey(old, p.conn)) {
      this.heldKeys.delete(old)
      this.forgetPeer(old)
      this.forgetPeer(p.conn)
      this.enqueue(() => this.onPeerOpen(p.conn))
      return
    }
    // A newcomer: its link can be set up now.
    this.mesh.update(this.conns)
  }

  /** What the page shows: direct links when there are some (or nobody to link with), the relay otherwise. */
  protected reportLinks(): void {
    const linked = this.mesh?.linked.length ?? 0
    this.handlers.onLinks?.({
      p2p: this.mesh !== null && (linked > 0 || this.others === 0),
      peers: linked,
      direct: this.mesh ? [...this.mesh.linked] : [],
    })
  }

  /**
   * Others are here but none synced with me over a direct link: stop waiting for one. What the
   * relay history and my own copy hold is what there is (a creator may then start the board).
   */
  protected armSyncTimer(): void {
    clearTimeout(this.p2pTimer)
    this.p2pTimer = setTimeout(
      () =>
        this.enqueue(async () => {
          if (this.closed || this.synced || !this.histDone) return
          await this.onSynced(true)
        }),
      P2P_WAIT_MS,
    )
  }

  protected async onPeerOpen(conn: string): Promise<void> {
    this.reportLinks()
    if (this.conn) {
      if (this.lastFocus) void this.sendPeerLive({ t: 'focus', conn: this.conn, ...this.lastFocus }).catch(() => {})
      if (this.lastCursor) void this.sendPeerLive({ t: 'cursor', conn: this.conn, ...this.lastCursor }).catch(() => {})
    }
    // Without a board (no genesis yet), ask for a snapshot first: a peer that has one sends it and only the events it does not cover.
    if (!this.known && !this.rebuilt) {
      this.snapAsked.add(conn)
      this.mesh?.sendReliable(conn, JSON.stringify({ t: 'snapreq' } satisfies PeerFrame))
    }
    this.sendHave(conn)
  }

  /** Initial sync: tell the peer what I hold (what a snapshot covers included); it answers with what I lack, then `synced`. */
  protected sendHave(conn: string): void {
    const ids = [...(this.rebuilt ?? this.log).knownIds(), ...this.newer]
    const parts = chunks(ids, HAVE_CHUNK)
    if (!parts.length) parts.push([])
    parts.forEach((part, i) =>
      this.mesh?.sendReliable(
        conn,
        JSON.stringify({ t: 'have', ids: part, done: i === parts.length - 1 } satisfies PeerFrame),
      ),
    )
  }

  protected onPeerData(conn: string, data: string): void {
    let raw: unknown
    try {
      raw = JSON.parse(data)
    } catch {
      return
    }
    const frame = parsePeerFrame(raw)
    if (frame) this.enqueue(() => this.onPeerFrame(conn, frame))
  }

  protected async onPeerFrame(conn: string, frame: PeerFrame): Promise<void> {
    switch (frame.t) {
      case 'have': {
        const have = this.peerHave.get(conn) ?? new Set<string>()
        for (const id of frame.ids) have.add(id)
        this.peerHave.set(conn, have)
        if (!frame.done) return
        this.peerHave.delete(conn)
        // A peer without a board that asked for a snapshot gets it, then only the events it does not cover.
        const offer = this.snapWanted.delete(conn) ? this.latest : null
        const covered = offer ? new Set(offer.snap.ids) : null
        const missing = (await this.sealedAll()).filter((e) => !have.has(e.id) && !covered?.has(e.id))
        if (offer) for (const frame of this.snapFrames(offer.env)) this.mesh?.sendReliable(conn, frame)
        for (const part of peerPages(missing))
          this.mesh?.sendReliable(conn, JSON.stringify({ t: 'env', envs: part } satisfies PeerFrame))
        this.mesh?.sendReliable(conn, JSON.stringify({ t: 'synced' } satisfies PeerFrame))
        return
      }
      case 'env': {
        this.received += frame.envs.length
        const added = await this.ingest(frame.envs)
        if (!added.length) return
        // Partial mesh: flood new events to my other links. Bridge: also to relay-only participants.
        if (this.mesh && !isFullMesh(this.conns.length)) {
          for (const part of peerPages(added))
            this.mesh.broadcastReliable(JSON.stringify({ t: 'env', envs: part } satisfies PeerFrame), conn)
        }
        this.emit()
        return
      }
      case 'synced':
        this.peerSynced.add(conn)
        // The snapshot this peer was to send did not come whole: the event log it sent instead is all there is.
        if (this.snapParts.delete(conn) && this.snapAsked.delete(conn)) this.sendHave(conn)
        await this.maybeSynced()
        return
      case 'snapreq':
        this.snapWanted.add(conn)
        return
      case 'snap':
        await this.onSnapChunk(conn, frame)
        return
      case 'eph': {
        if (!this.seenLive.add(frame.env.id)) return
        const live = parseLive(await this.openEnvelope(frame.env))
        if (!live || live.t === 'presence' || live.t === 'room.moved' || live.t === 'pq.ask') return
        // Direct frames must come from their sender; forwarded ones carry a hop count.
        if (frame.hop === 0 && live.conn !== conn) return
        this.onLive(live)
        // Partial mesh: focus reaches peers I am not linked with (cursors stay direct).
        if (live.t === 'focus' && frame.hop < 2 && !isFullMesh(this.conns.length)) {
          this.mesh?.broadcastLive(
            JSON.stringify({ t: 'eph', env: frame.env, hop: frame.hop + 1 } satisfies PeerFrame),
            conn,
          )
        }
      }
    }
  }
}
