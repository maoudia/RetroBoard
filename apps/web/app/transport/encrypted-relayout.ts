/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import { seederOf } from '@retroboard/sync'
import { chunk, type Envelope, FramePacer, isRefusalCode, type PeerFrame } from '@retroboard/protocol'
import { backoffDelay } from './backoff'
import { FULL_RETRY_MS, RESEED_JITTER_MS, REFUSED_RETRY_MS, peerPages } from './encrypted-support'
import { TransportLive } from './encrypted-live'

export abstract class TransportRelayout extends TransportLive {
  /**
   * Relay `pub`: pages cut by bytes under the frame limit (`chunk`), at most PUB_PACE_MAX frames per rate window,
   * half of what the relay closes a socket for. What the window does not take waits in the queue and is cut
   * again with whatever arrives meanwhile. Ids count as held by the relay from here on, so a reseed does not
   * queue them twice; a close empties the queue and the next welcome recomputes what the relay lacks.
   */
  protected push(envs: readonly Envelope[]): void {
    if (this.ws?.readyState !== 1) return
    for (const e of envs) {
      this.relayHas.add(e.id)
      this.pushQueue.set(e.id, e)
    }
    this.drainPush()
  }

  protected drainPush(): void {
    clearTimeout(this.pushTimer)
    this.pushTimer = undefined
    if (this.ws?.readyState !== 1 || this.pushQueue.size === 0) return
    for (const page of chunk([...this.pushQueue.values()])) {
      const wait = this.pace.wait(this.now())
      if (wait > 0) {
        this.pushTimer = setTimeout(() => this.drainPush(), wait)
        return
      }
      this.pace.record(this.now())
      for (const e of page) this.pushQueue.delete(e.id)
      this.ws.send(JSON.stringify({ t: 'pub', envs: page }))
    }
  }

  /** The socket is gone: what waited for it is forgotten (the next welcome recomputes it) and a new socket has a fresh budget. */
  protected resetPush(): void {
    clearTimeout(this.pushTimer)
    this.pushTimer = undefined
    this.pushQueue.clear()
    this.pace = new FramePacer()
  }

  /**
   * Delay before the next socket. Full room: no point hammering it, a seat frees up when someone leaves. Refused
   * (close 1008 rate, 1009 size): a new socket changes nothing about what I send, so the relay is left alone for
   * REFUSED_RETRY_MS at least; `attempts` keeps growing, such a close never resets it.
   */
  protected retryDelay(code: number | undefined): number {
    if (this.full) return FULL_RETRY_MS
    const delay = backoffDelay(this.attempts)
    return code !== undefined && isRefusalCode(code) ? Math.max(delay, REFUSED_RETRY_MS) : delay
  }

  /** Participants of the room other than me. */
  protected get others(): number {
    return this.conns.filter((c) => c !== this.conn).length
  }

  /**
   * Whether the relay must carry my events: there is nobody on the mesh side to rely on (no mesh
   * while others are here) or at least one link I should have is not open. A missing pair is
   * missing for both its ends, so both use the relay; everyone else already gets the event over
   * their direct links. With a complete mesh no board event touches the relay (ADR-0024).
   */
  protected get relayNeeded(): boolean {
    if (this.others === 0) return false
    return this.mesh ? this.mesh.missing > 0 : true
  }

  /**
   * New envelopes go to every open link, and to the relay when my links are incomplete.
   * `from`: the peer they came from (not sent back to it).
   */
  protected publish(envs: readonly Envelope[], from?: string): void {
    if (!envs.length) return
    if (this.mesh)
      for (const part of peerPages(envs))
        this.mesh.broadcastReliable(JSON.stringify({ t: 'env', envs: part } satisfies PeerFrame), from)
    if (this.relayNeeded) this.push(envs)
  }

  protected async sealedAll(): Promise<Envelope[]> {
    const folded = await Promise.all(
      this.log.all().map(async (e) => {
        const known = this.sealed.get(e.id)
        if (known) return known
        const env = await this.sealEvent(e)
        this.sealed.set(env.id, env)
        return env
      }),
    )
    return [...folded, ...[...this.newer].map((id) => this.sealed.get(id)!)]
  }

  /**
   * Uploads to the relay what it does not hold: my own events written while I was offline, the
   * board when its memory was lost. `everything`: also what I believe it holds (a holder re-seeds
   * when someone joins; the relay forwards only ids it did not have).
   */
  protected scheduleReseed(everything: boolean, jitterMs = RESEED_JITTER_MS): void {
    if (this.reseedTimer && !everything) return
    clearTimeout(this.reseedTimer)
    // On welcome only what I held when the relay answered counts (my own offline events, the board
    // after an eviction): what peers send me afterwards is theirs to upload.
    const mine = everything ? null : new Set(this.log.all().map((e) => e.id))
    this.reseedTimer = setTimeout(() => {
      this.reseedTimer = undefined
      this.enqueue(async () => {
        if (this.closed || this.ws?.readyState !== 1 || this.log.size === 0) return
        const all = await this.sealedAll()
        this.push(mine ? all.filter((e) => mine.has(e.id) && !this.relayHas.has(e.id)) : all)
      })
    }, Math.random() * jitterMs)
  }

  /** The lowest connection id among the participants that hold the board uploads it when someone joins. */
  protected get isSeeder(): boolean {
    if (!this.conn || this.log.size === 0) return false
    const holders = [
      this.conn,
      ...[...this.presence.values()].filter((p) => p.ready && this.conns.includes(p.conn)).map((p) => p.conn),
    ]
    return seederOf(holders) === this.conn
  }
}
