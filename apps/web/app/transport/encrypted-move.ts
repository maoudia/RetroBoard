/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import type { MoveResult, SignerPort } from '@retroboard/application'
import {
  deriveFileKey,
  deriveFileKeyPq,
  fromBase64Url,
  fromUtf8,
  isKnownSuite,
  open,
  seal,
  SUITE_PQ1,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'
import { formatInvite, type KeyRing, participantRing, roleOf, signingRoom } from '@retroboard/domain'
import { BOARD_FILE_FORMAT, type BoardFile, boardFileAad, parseBoardFile, parseEnvelopes } from '@retroboard/protocol'
import { moveRecipients, openMoved, sealMoved } from './room-move'
import { MOVE_SETTLE_MS, UPGRADE_ASK_MS, sealEventFor } from './encrypted-support'
import { TransportSnapshots } from './encrypted-snapshots'

export abstract class TransportMove extends TransportSnapshots {
  /** The signer allowed to move the team: the lead facilitator (the facilitator link, or a session key that was handed the lead). */
  protected get moveSigner(): SignerPort | null {
    const { lead, facilitatorKey } = this.log.ledger
    const fac = this.deps.facilitator
    if (fac && (fac.publicKey === lead || fac.publicKey === facilitatorKey)) return fac
    return this.deps.session.publicKey === lead ? this.deps.session : null
  }

  protected recipientsOf(removing: string | null, pq = this.ring.pq === true) {
    return moveRecipients(
      this.log.ledger,
      this.presence,
      this.moveRoster ?? new Set(this.conns),
      { conn: this.conn, key: this.deps.session.publicKey },
      removing,
      pq,
    )
  }

  /**
   * An old board about to be upgraded to post-quantum: asks everybody to announce a hybrid key, waits for the answers and returns how many
   * people here now would be sent the new link. Whoever cannot answer (an older version of the app) is not one of them.
   */
  async beginUpgrade(): Promise<number> {
    if (this.closed || !this.known || !this.moveSigner || !this.conn || this.ring.pq) return 0
    await this.sendEph({ t: 'pq.ask', conn: this.conn })
    await new Promise((r) => setTimeout(r, UPGRADE_ASK_MS))
    this.moveRoster = new Set(this.conns.filter((c) => c !== this.conn))
    return this.recipientsOf(null, true).length
  }

  /** The facilitator asked: make the hybrid key and announce it. */
  protected async onPqAsk(): Promise<void> {
    if (this.ring.pq || !this.deps.agreement?.ensureHybrid) return
    await this.deps.agreement.ensureHybrid()
    await this.announce()
  }

  beginMove(removing: string | null): number {
    if (this.closed || !this.known || !this.moveSigner) return 0
    this.moveRoster = new Set(this.conns.filter((c) => c !== this.conn))
    return this.recipientsOf(removing).length
  }

  async moveToFreshLink(removing: string | null, ring: KeyRing): Promise<MoveResult | null> {
    // The new room gets every event of my log: one that starts from a snapshot holds only the tail, so rebuild the full log first.
    if (this.log.base && !(await this.fillLog())) return null
    return new Promise((resolve) =>
      this.enqueue(async () => {
        const signer = this.moveSigner
        if (
          this.closed ||
          !this.known ||
          !signer ||
          !this.deps.contentKeyFor ||
          this.moving ||
          ring.roomId === this.ring.roomId ||
          ring.signRoomId !== signingRoom(this.ring)
        )
          return resolve(null)
        this.moving = true
        try {
          const recipients = this.recipientsOf(removing, ring.pq === true)
          // An upgrade says so in the frame: the recipient opens it with the hybrid key it announced when asked.
          const upgrade = ring.pq === true && this.ring.pq !== true
          this.moveRoster = null
          // The board is kept in the new room on this device first: it opens from it, whatever happens to the relay.
          await this.keepCopy(ring)
          const link = formatInvite(participantRing(ring))
          let sent = 0
          for (const to of recipients) {
            const ct = await sealMoved(signer, this.ring.roomId, ring, to, link)
            if (ct && this.conn) {
              await this.sendEph({
                t: 'room.moved',
                conn: this.conn,
                to: to.conn,
                ct,
                ...(upgrade ? { pq: true as const } : {}),
              })
              sent++
            }
          }
          // The frames come first; then the old room is closed for good, for whoever still holds its link.
          await new Promise((r) => setTimeout(r, MOVE_SETTLE_MS))
          await this.publishLocal({
            t: 'cmd',
            cmd: { t: 'board.destroy' },
            name: this.identity?.name || null,
            showName: this.identity?.showName ?? false,
          })
          await this.flush()
          resolve({ hash: formatInvite(ring, ring.facilitatorSecret ? 'facilitator' : 'participant'), moved: sent })
        } catch {
          resolve(null)
        } finally {
          this.moving = false
        }
      }),
    )
  }

  /** The events of my log sealed under `ring`, kept in this device's copy of that room. False when there is nowhere to keep them. */
  protected async keepCopy(ring: KeyRing): Promise<boolean> {
    const { replica, contentKeyFor } = this.deps
    if (!replica || !contentKeyFor) return false
    try {
      const key = await contentKeyFor(ring)
      const envs = await Promise.all(this.log.all().map((e) => sealEventFor(e, ring.roomId, key)))
      await replica.append(
        ring.roomId,
        envs.map((e) => ({ id: e.id, data: JSON.stringify(e) })),
      )
      return true
    } catch {
      return false
    }
  }

  /** A hand-off addressed to my connection: opened, checked against my own ledger, then the page opens the new link. */
  protected async onMoved(ct: string, upgrade = false): Promise<void> {
    const agreement = this.deps.agreement
    if (this.closed || this.moving || !agreement || !this.known) return
    const leads = (key: string) => key === this.log.ledger.lead || key === this.log.ledger.facilitatorKey
    const opened = await openMoved(
      agreement,
      this.deps.verifier,
      this.ring.roomId,
      signingRoom(this.ring),
      leads,
      ct,
      this.ring.pq === true || upgrade,
    )
    if (!opened || this.moving) return
    this.moving = true
    await this.keepCopy(opened.ring)
    this.handlers.onMoved?.({ hash: opened.hash, ring: opened.ring })
  }

  async exportBoardFile(): Promise<string | null> {
    if (!this.deps || this.log.size === 0) return null
    // A log that starts from a snapshot does not hold the history a file needs: rebuild the full one first.
    if (this.log.base && !(await this.fillLog())) return null
    const envs = await Promise.all(this.log.all().map((e) => this.sealEvent(e)))
    const key = await (this.ring.pq ? deriveFileKeyPq : deriveFileKey)(this.deps.contentKey, this.ring.roomId)
    const ct = await seal(key, utf8(JSON.stringify(envs)), utf8(boardFileAad(this.ring.roomId)))
    const file: BoardFile = {
      format: BOARD_FILE_FORMAT,
      room: this.ring.roomId,
      ct: toBase64Url(ct),
      ...(this.ring.pq ? { ver: 2 as const, suite: SUITE_PQ1 } : {}),
    }
    return JSON.stringify(file)
  }

  /**
   * Restores a board file into this room: events are verified like any other, folded, kept in
   * the local replica and re-published so the relay and the other participants get them back.
   */
  importBoardFile(text: string): Promise<number | null> {
    return new Promise((resolve) =>
      this.enqueue(async () => {
        let raw: unknown
        try {
          raw = JSON.parse(text)
        } catch {
          return resolve(null)
        }
        const file = parseBoardFile(raw)
        if (!this.deps || !file || file.room !== this.ring.roomId) return resolve(null)
        // The file names its key schedule: a q board takes only a v2 file of a suite this build knows, an old board only an old file.
        if (
          this.ring.pq
            ? file.ver !== 2 || file.suite === undefined || !isKnownSuite(file.suite)
            : file.ver !== undefined
        )
          return resolve(null)
        const key = await (this.ring.pq ? deriveFileKeyPq : deriveFileKey)(this.deps.contentKey, this.ring.roomId)
        const ct = fromBase64Url(file.ct)
        const pt = ct && (await open(key, ct, utf8(boardFileAad(file.room))))
        if (!pt) return resolve(null)
        let inner: unknown
        try {
          inner = JSON.parse(fromUtf8(pt))
        } catch {
          return resolve(null)
        }
        const envs = parseEnvelopes(inner)
        if (!envs) return resolve(null)
        const added = await this.ingest(envs)
        if (added.length) {
          this.publish(added)
          this.push(added) // a restored board is backed up on the relay too (memory only), whoever is here
          this.emit()
        }
        resolve(added.length)
      }),
    )
  }

  /**
   * Content (notes, votes) is signed by the session key, so phase rules apply to it even when this tab
   * holds the facilitator link (#270, #276). The link makes the session key a co-facilitator once, unless
   * a one-facilitator board is led by somebody else (the takeover question decides there).
   */
  protected delegateSessionToLink(): void {
    const fac = this.deps.facilitator
    const ledger = this.log.ledger
    if (this.sessionDelegated || !fac || this.closed || ledger.facilitatorKey === null) return
    if (roleOf(ledger, this.deps.session.publicKey) !== 'participant') {
      this.sessionDelegated = true
      return
    }
    if (!ledger.board.settings.initialized) return
    if (!ledger.board.settings.openFacilitation && ledger.lead !== fac.publicKey) return
    this.sessionDelegated = true
    this.enqueue(() => this.publishLocal({ t: 'role.delegate', key: this.deps.session.publicKey }))
  }
}
