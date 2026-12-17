/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import { EventLog, type LogBase, type SignedSnapshot, signSnapshot, verifySnapshot } from '@retroboard/application'
import { seal, toBase64Url, utf8 } from '@retroboard/crypto'
import { signingRoom, meetsFloor } from '@retroboard/domain'
import { isFullMesh, ulid } from '@retroboard/sync'
import {
  envelopeAad,
  MAX_SNAPSHOT_CT_CHARS,
  PROTOCOL_VERSION,
  parseSnapshot,
  SNAP_CHUNK_CHARS,
  type PeerFrame,
  type SnapshotEnvelope,
} from '@retroboard/protocol'
import { SNAPSHOT_EVERY, SNAPSHOT_LAG_MS, SNAPSHOT_RECORD } from './encrypted-support'
import { TransportReplica } from './encrypted-replica'

export abstract class TransportSnapshots extends TransportReplica {
  /** Opens and verifies a snapshot envelope; null for anything that is not a snapshot of this room signed by its genesis key. */
  protected async openSnapshot(env: SnapshotEnvelope): Promise<{ snap: SignedSnapshot; base: LogBase } | null> {
    const plain = parseSnapshot(await this.openEnvelope(env))
    if (!plain || plain.id !== env.id) return null
    const snap = plain as unknown as SignedSnapshot
    const verdict = await verifySnapshot(this.deps.verifier, signingRoom(this.ring), snap)
    return verdict.ok && meetsFloor(this.ring, snap.genesis.body) ? { snap, base: verdict.base } : null
  }

  /** The newest stored snapshot that verifies, with the events held folded after it. */
  protected async resumeFromSnapshot(envs: readonly SnapshotEnvelope[]): Promise<void> {
    for (const env of [...envs].sort((a, b) => b.hlc - a.hlc)) {
      const opened = await this.openSnapshot(env)
      if (!opened) continue
      this.adopt(opened, env)
      return
    }
  }

  /** Starts the log from a verified snapshot: the events held fold after it (the ones it covers are already in it). */
  protected adopt(opened: { snap: SignedSnapshot; base: LogBase }, env: SnapshotEnvelope): void {
    const held = this.log.all()
    this.log = new EventLog(signingRoom(this.ring), opened.base)
    for (const e of held) this.log.insert(e)
    this.latest = { snap: opened.snap, env }
    this.hlc.receive(opened.snap.cut.at)
    if (this.log.horizonMisses.length) this.startFull()
    this.emit()
  }

  protected snapFrames(env: SnapshotEnvelope): string[] {
    const n = Math.max(1, Math.ceil(env.ct.length / SNAP_CHUNK_CHARS))
    return Array.from({ length: n }, (_, i) =>
      JSON.stringify({
        t: 'snap',
        sid: env.id,
        hlc: env.hlc,
        i,
        n,
        part: env.ct.slice(i * SNAP_CHUNK_CHARS, (i + 1) * SNAP_CHUNK_CHARS),
      } satisfies PeerFrame),
    )
  }

  /** The link did not deliver a usable snapshot: ask it again for the event log (a `have` without `snapreq`). */
  protected snapRefused(conn: string): void {
    this.snapParts.delete(conn)
    if (this.snapAsked.delete(conn)) this.sendHave(conn)
  }

  protected async onSnapChunk(conn: string, frame: Extract<PeerFrame, { t: 'snap' }>): Promise<void> {
    let buf = this.snapParts.get(conn)
    if (frame.i === 0) buf = { sid: frame.sid, hlc: frame.hlc, n: frame.n, parts: [], chars: 0 }
    if (!buf || buf.sid !== frame.sid || buf.n !== frame.n || frame.i !== buf.parts.length) {
      this.snapRefused(conn)
      return
    }
    buf.parts.push(frame.part)
    buf.chars += frame.part.length
    if (buf.chars > MAX_SNAPSHOT_CT_CHARS) {
      this.snapRefused(conn)
      return
    }
    this.snapParts.set(conn, buf)
    if (buf.parts.length < buf.n) return
    this.snapParts.delete(conn)
    await this.onSnapshot(conn, {
      v: PROTOCOL_VERSION,
      room: this.ring.roomId,
      id: buf.sid,
      hlc: buf.hlc,
      ct: buf.parts.join(''),
    })
  }

  /**
   * A whole snapshot from a link. Verified first (ADR-0037); a joiner with an empty log that asked for it starts from it, anyone
   * keeps the newest one to serve later joiners. Anything that fails verification is dropped and, for a joiner, the same
   * peer is asked for the event log.
   */
  protected async onSnapshot(conn: string, env: SnapshotEnvelope): Promise<void> {
    const asked = this.snapAsked.delete(conn)
    const opened = await this.openSnapshot(env)
    // Whoever already knows the board knows its facilitator key: a snapshot rooted in another genesis is never kept nor passed on.
    const root = this.log.ledger.facilitatorKey
    if (!opened || (root !== null && opened.snap.author !== root)) {
      if (asked) this.sendHave(conn)
      return
    }
    if (asked && !this.known && !this.rebuilt) {
      this.received += 1
      this.persistSnapshot(env)
      this.adopt(opened, env)
    }
    if (
      !this.latest ||
      (opened.snap.cut.at > this.latest.snap.cut.at && opened.snap.ids.length > this.latest.snap.ids.length)
    )
      this.latest = { snap: opened.snap, env }
    // Partial mesh: pass a snapshot on once, like events.
    if (this.mesh && !isFullMesh(this.conns.length) && this.seenSnap.add(env.id)) {
      for (const frame of this.snapFrames(env)) this.mesh.broadcastReliable(frame, conn)
    }
  }

  /** The adopted snapshot is stored with the replica (ciphertext, like every record), so a reload opens from it. */
  protected persistSnapshot(env: SnapshotEnvelope): void {
    const replica = this.deps.replica
    if (!replica || this.forgotten) return
    const records = [{ id: `${SNAPSHOT_RECORD}${env.id}`, data: JSON.stringify(env) }]
    this.replicaWrites = this.replicaWrites.then(async () => {
      try {
        await replica.append(this.ring.roomId, records)
      } catch {
        this.setReplica(true)
      }
    })
  }

  /** The facilitator capability signs a snapshot once enough events lie beyond the previous one (ADR-0037). */
  protected scheduleSnapshot(): void {
    const cfg = this.deps.snapshot ?? { every: SNAPSHOT_EVERY, lagMs: SNAPSHOT_LAG_MS }
    if (
      this.snapTimer ||
      this.closed ||
      !this.deps.facilitator ||
      this.log.base ||
      this.log.size - this.snapCount < cfg.every
    )
      return
    this.snapTimer = setTimeout(() => {
      this.snapTimer = undefined
      this.enqueue(() => this.makeSnapshot(cfg))
    }, 2_000)
  }

  protected async makeSnapshot(cfg: { every: number; lagMs: number }): Promise<void> {
    const fac = this.deps.facilitator
    if (!fac || this.closed || this.log.base || this.log.ledger.facilitatorKey !== fac.publicKey) return
    const checkpoint = this.log.checkpointBefore(this.now() - cfg.lagMs, this.snapCount, cfg.every)
    if (!checkpoint) {
      // The newest events are too recent to cut at: look again once they are old enough.
      if (this.log.lastAt > this.now() - cfg.lagMs && !this.snapTimer)
        this.snapTimer = setTimeout(() => {
          this.snapTimer = undefined
          this.enqueue(() => this.makeSnapshot(cfg))
        }, cfg.lagMs + 1_000)
      return
    }
    const genesis = this.log.all().find((e) => e.body.t === 'genesis' && e.author === fac.publicKey)
    if (!genesis) return
    const snap = await signSnapshot(fac, signingRoom(this.ring), ulid(), checkpoint, genesis)
    const head = { v: PROTOCOL_VERSION, room: this.ring.roomId, id: snap.id, hlc: this.now() } as const
    const ct = toBase64Url(await seal(this.deps.contentKey, utf8(JSON.stringify(snap)), utf8(envelopeAad(head))))
    if (ct.length > MAX_SNAPSHOT_CT_CHARS || this.closed) return
    const env: SnapshotEnvelope = { ...head, ct }
    this.snapCount = checkpoint.ids.length
    this.latest = { snap, env }
    this.seenSnap.add(env.id)
    for (const frame of this.snapFrames(env)) this.mesh?.broadcastReliable(frame)
  }
}
