/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import type { OwnCursor, OwnFocus } from '@retroboard/application'
import { seal, toBase64Url, utf8 } from '@retroboard/crypto'
import { ulid } from '@retroboard/sync'
import {
  type Envelope,
  envelopeAad,
  PROTOCOL_VERSION,
  type Live,
  type PeerFrame,
  type Presence,
  type Signal,
} from '@retroboard/protocol'
import { TransportMesh } from './encrypted-mesh'

export abstract class TransportLive extends TransportMesh {
  protected async announce(): Promise<void> {
    if (!this.conn || !this.identity) return
    const p: Presence = {
      t: 'presence',
      conn: this.conn,
      name: this.identity.showName ? this.identity.name || null : null,
      showName: this.identity.showName,
      ...(this.identity.hue !== undefined ? { hue: this.identity.hue } : {}),
      ...(this.identity.persona ? { persona: this.identity.persona } : {}),
      ...(this.identity.look ? { look: this.identity.look } : {}),
      key: this.deps.session.publicKey,
      ...(this.deps.facilitator ? { fkey: this.deps.facilitator.publicKey } : {}),
      ...(this.log.size > 0 ? { ready: true } : {}),
      // A post-quantum board announces the hybrid key (id and bundle) and no X25519 key: nothing is ever handed to the classical half alone.
      // An old board keeps its X25519 key and adds the hybrid one only after the facilitator asked for it.
      ...(this.deps.agreement && !this.ring.pq ? { xkey: this.deps.agreement.publicKey } : {}),
      ...(this.deps.agreement?.hybrid
        ? { kid: this.deps.agreement.hybrid.keyId, bundle: this.deps.agreement.hybrid.bundle }
        : {}),
      unpublish: true,
    }
    await this.sendEph(p)
  }

  protected async sealLive(live: Live | Signal): Promise<Envelope> {
    const head = { v: PROTOCOL_VERSION, room: this.ring.roomId, id: ulid(), hlc: this.now() } as const
    const ct = await seal(this.deps.contentKey, utf8(JSON.stringify(live)), utf8(envelopeAad(head)))
    return { ...head, ct: toBase64Url(ct) }
  }

  /** Presence goes through the relay (fanned out, never buffered, never in the log or the replica). */
  protected async sendEph(live: Live): Promise<void> {
    if (this.ws?.readyState !== 1) return
    const env = await this.sealLive(live)
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'eph', env }))
  }

  /** A live frame of the room's own kind (poker throws), sealed and fanned out by the relay: never logged, kept or signed. */
  sendRawLive(body: unknown): void {
    if (this.ws?.readyState !== 1) return
    void this.sealLive(body as Live).then((env) => {
      if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'eph', env }))
    })
  }

  /** Cursors and focus go peer to peer only: relay-only participants do not share them. */
  protected async sendPeerLive(live: Live): Promise<void> {
    if (!this.mesh?.linked.length) return
    const env = await this.sealLive(live)
    this.seenLive.add(env.id)
    this.mesh?.broadcastLive(JSON.stringify({ t: 'eph', env, hop: 0 } satisfies PeerFrame))
  }

  sendCursor(cursor: OwnCursor): void {
    this.lastCursor = cursor
    if (this.conn && this.synced) void this.sendPeerLive({ t: 'cursor', conn: this.conn, ...cursor }).catch(() => {})
  }

  sendFocus(focus: OwnFocus): void {
    this.lastFocus = focus
    if (this.conn && this.synced) void this.sendPeerLive({ t: 'focus', conn: this.conn, ...focus }).catch(() => {})
  }

  protected async sendSignal(to: string, kind: 'offer' | 'answer', sdp: string): Promise<void> {
    if (!this.conn || this.ws?.readyState !== 1) return
    const env = await this.sealLive({ t: 'sig', from: this.conn, to, kind, sdp })
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: 'sig', to, env }))
  }

  protected onLive(live: Live): void {
    if (!this.conns.includes(live.conn) || live.conn === this.conn) return
    if (live.t === 'presence') {
      this.presence.set(live.conn, live)
      this.claimHeld(live)
      this.emit()
      return
    }
    if (live.t === 'room.moved') {
      if (live.to === this.conn) this.enqueue(() => this.onMoved(live.ct, live.pq === true))
      return
    }
    if (live.t === 'pq.ask') {
      this.enqueue(() => this.onPqAsk())
      return
    }
    const name = this.liveName(live.conn)
    if (name === undefined) return
    if (live.t === 'cursor')
      this.handlers.onCursor?.(
        {
          conn: live.conn,
          anchor: live.anchor,
          x: live.x,
          y: live.y,
          drag: live.drag,
          ...(live.laser ? { laser: true } : {}),
        },
        name,
      )
    else
      this.handlers.onFocus?.(
        {
          conn: live.conn,
          column: live.column,
          note: live.note,
          typing: live.typing,
          ...(live.editing ? { editing: true as const } : {}),
        },
        name,
      )
  }

  /** Label of a peer, unless the facilitator hid them. undefined: do not show this peer at all. */
  protected liveName(conn: string): string | null | undefined {
    const p = this.presence.get(conn)
    if (p?.key && this.log.ledger.hidden.includes(p.key)) return undefined
    if (p?.key && this.log.ledger.names[p.key]) return this.log.ledger.names[p.key]
    return p?.showName ? p.name : null
  }

  /**
   * Presence and signalling of the others, counted: when none of them opens with my key, the
   * passcode is wrong (the board itself never reaches me: no direct link can be set up).
   */
  protected async openLive(env: Envelope): Promise<unknown> {
    const plain = await this.openEnvelope(env)
    if (plain === null) {
      this.liveFailed++
      if (!this.synced && this.liveOpened === 0 && this.log.size === 0) this.deny()
    } else {
      this.liveOpened++
    }
    return plain
  }
}
