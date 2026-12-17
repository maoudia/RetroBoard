/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import { type SignedEvent, signEvent, verifyEvent } from '@retroboard/application'
import { fromBase64Url, fromUtf8, open, utf8 } from '@retroboard/crypto'
import { type EventBody, isPrivileged, signingRoom, meetsFloor } from '@retroboard/domain'
import { ulid } from '@retroboard/sync'
import {
  type Envelope,
  envelopeAad,
  parseEnvelope,
  parseEventOrUnknown,
  parseSnapshotEnvelope,
  type SnapshotEnvelope,
} from '@retroboard/protocol'
import { SNAPSHOT_RECORD, toError, sealEventFor } from './encrypted-support'
import { TransportState } from './encrypted-state'

export abstract class TransportReplica extends TransportState {
  protected enqueue(job: () => Promise<void>): void {
    this.queue = this.queue.then(job).catch(() => {
      /* a failed job must not block the next ones */
    })
  }

  protected async publishLocal(body: EventBody): Promise<void> {
    const signer = isPrivileged(body) && this.deps.facilitator ? this.deps.facilitator : this.deps.session
    // After everything the log holds, whatever this device's clock says (a clock far behind the
    // others would otherwise sort the event before the genesis, where every replica ignores it).
    const draft = { id: ulid(), at: this.hlc.tick(this.log.lastAt), body }
    const verdict = this.log.preview({ ...draft, author: signer.publicKey })
    if (!verdict.ok) {
      this.handlers.onError(toError(verdict.reason))
      this.emit()
      return
    }
    const event = await signEvent(signer, signingRoom(this.ring), draft)
    // Sealed and staged before the board shows it: what the page shows has a synchronous copy on this device, so a tab
    // left before the replica commits (asynchronous, slower while the page paints) does not lose it.
    const env = await this.sealEvent(event)
    this.sealed.set(env.id, env)
    if (!this.forgotten) this.deps.replica?.stage?.(this.ring.roomId, [{ id: env.id, data: JSON.stringify(env) }])
    this.log.insert(event)
    this.emit()
    this.remember([env], true)
    this.publish([env])
  }

  protected sealEvent(e: SignedEvent): Promise<Envelope> {
    return sealEventFor(e, this.ring.roomId, this.deps.contentKey)
  }

  protected async openEnvelope(env: Envelope): Promise<unknown> {
    if (env.room !== this.ring.roomId) return null
    const ct = fromBase64Url(env.ct)
    const pt = ct && (await open(this.deps.contentKey, ct, utf8(envelopeAad(env))))
    if (!pt) return null
    try {
      return JSON.parse(fromUtf8(pt)) as unknown
    } catch {
      return null
    }
  }

  protected forgetReplica(): void {
    if (this.forgotten) return
    this.forgotten = true
    clearTimeout(this.replicaTimer)
    this.replicaTimer = undefined
    this.pendingReplica = []
    void this.deps.replica?.delete(this.ring.roomId).catch(() => {
      /* best effort */
    })
  }

  /**
   * Envelopes are already ciphertext: the replica stores them as they are. My own events are
   * written at once (`now`), what others send me in small batches.
   */
  protected remember(envs: readonly Envelope[], now = false): void {
    const replica = this.deps.replica
    if (!replica || envs.length === 0 || this.forgotten) return
    if (this.log.ledger.board.settings.destroyed) {
      this.forgetReplica()
      return
    }
    this.pendingReplica.push(...envs)
    if (now) {
      void this.flush()
      return
    }
    if (this.replicaTimer) return
    this.replicaTimer = setTimeout(() => {
      this.replicaTimer = undefined
      void this.flush()
    }, 250)
  }

  /** Writes what is pending. Failures are retried once, then reported to the page (never silent). */
  flush(): Promise<void> {
    const replica = this.deps?.replica
    clearTimeout(this.replicaTimer)
    this.replicaTimer = undefined
    if (!replica || this.forgotten) {
      this.pendingReplica = []
      return this.replicaWrites
    }
    const batch = this.pendingReplica.splice(0)
    if (batch.length === 0) return this.replicaWrites
    const records = batch.map((e) => ({ id: e.id, data: JSON.stringify(e) }))
    const write = async () => {
      try {
        await replica.append(this.ring.roomId, records)
      } catch {
        try {
          await replica.append(this.ring.roomId, records)
        } catch {
          this.setReplica(true)
          return
        }
      }
      this.setReplica(false)
    }
    this.replicaWrites = this.replicaWrites.then(write)
    return this.replicaWrites
  }

  protected setReplica(failing: boolean): void {
    if (this.replicaFailing === failing) return
    this.replicaFailing = failing
    this.handlers.onReplica?.(failing ? 'failing' : 'ok')
  }

  protected async loadReplica(): Promise<void> {
    const replica = this.deps.replica
    if (!replica) return
    let envs: Envelope[]
    const snaps: SnapshotEnvelope[] = []
    try {
      const json = (data: string): unknown => {
        try {
          return JSON.parse(data) as unknown
        } catch {
          return null
        }
      }
      envs = (await replica.load(this.ring.roomId)).flatMap((r) => {
        if (r.id.startsWith(SNAPSHOT_RECORD)) {
          const snap = parseSnapshotEnvelope(json(r.data))
          if (snap) snaps.push(snap)
          return []
        }
        const env = parseEnvelope(json(r.data))
        return env ? [env] : []
      })
    } catch {
      this.handlers.onLocalCopy?.(null)
      return
    }
    this.handlers.onLocalCopy?.(envs.length)
    // Already stored: ingest without re-remembering.
    if ((await this.ingest(envs, false)).length) this.emit()
    // The events stored here do not make a board (a joiner stored a snapshot and what came after): start from the snapshot.
    if (!this.known && snaps.length) await this.resumeFromSnapshot(snaps)
  }

  /**
   * Decrypts, validates and verifies inbound events. Anything invalid is dropped silently. Returns the new ones.
   * A signed event whose body this version does not know is kept and passed on without being folded; the page is told to reload.
   */
  protected async ingest(envs: readonly Envelope[], remember = true): Promise<Envelope[]> {
    const added: Envelope[] = []
    for (const env of envs) {
      if (this.newer.has(env.id)) continue
      if (this.log.has(env.id) && !(this.rebuilt && !this.rebuilt.has(env.id))) continue
      const parsed = parseEventOrUnknown(await this.openEnvelope(env))
      // The envelope header must agree with the signed content (no relabelled replays).
      if (!parsed || parsed.event.id !== env.id || parsed.event.at !== env.hlc) continue
      const verified = await verifyEvent(this.deps.verifier, signingRoom(this.ring), parsed.event as SignedEvent)
      // A genesis below the floor of the link (a classical facilitator on a `&s=2` board) is dropped like a bad signature.
      if (!verified || (parsed.kind === 'known' && !meetsFloor(this.ring, parsed.event.body))) continue
      if (parsed.kind === 'unknown') {
        this.keepNewer(env, parsed.event.at, remember)
        added.push(env)
        continue
      }
      const event = parsed.event
      const inserted = this.log.insert(event)
      // An event before the cut that the snapshot does not cover cannot be folded onto it: it is kept, and the full log is rebuilt.
      const missed = !inserted && !this.log.has(event.id)
      const inFull = this.rebuilt?.insert(event) ?? false
      if (inFull) this.armFull()
      if (inserted || missed) {
        this.noticeIfLive(event)
        this.hlc.receive(event.at)
        this.sealed.set(env.id, env)
        added.push(env)
        if (remember) this.remember([env])
      }
    }
    if (this.log.horizonMisses.length && !this.rebuilt) this.startFull()
    return added
  }

  /** Keeps an event of a newer version in the replica and for the peers; the first one of the session tells the page to offer a reload. */
  protected keepNewer(env: Envelope, at: number, remember: boolean): void {
    this.newer.add(env.id)
    this.hlc.receive(at)
    this.sealed.set(env.id, env)
    if (remember) this.remember([env])
    if (this.newerNoticed) return
    this.newerNoticed = true
    this.handlers.onNotice?.({ kind: 'newer-version', by: null })
  }
}
