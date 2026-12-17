/** Constants, dependencies and pure helpers of the encrypted transport (split from encrypted.ts, no behaviour change). */
import { chunk, type Envelope, envelopeAad, PEER_ENV_CHUNK, PROTOCOL_VERSION } from '@retroboard/protocol'
import { seal, toBase64Url, utf8 } from '@retroboard/crypto'
import type { ErrorCode, IgnoreReason, KeyRing } from '@retroboard/domain'
import type { ReplicaStorePort, SignedEvent, SignerPort, VerifierPort } from '@retroboard/application'
import { chunks } from '@retroboard/sync'
import type { SessionAgreement } from './room-move'

/** Retry delay when the board is at its participant cap. */
export const FULL_RETRY_MS = 15_000
/** Others are in the room but none synced with me by then: decide with what the relay and my copy hold. */
export const P2P_WAIT_MS = 8_000
/** Random delay before uploading what the relay lacks, so holders reconnecting together do not all upload. */
export const RESEED_JITTER_MS = 800
/** A connection held this long past the relay history without closing: the reconnect backoff starts over (deploy-safe-sessions). */
export const STABLE_MS = 30_000
/** Quiet time before the next socket when the relay refused a frame (close 1008 rate, 1009 size): a new socket changes nothing about what I send. */
export const REFUSED_RETRY_MS = 30_000
/** The facilitator signs a snapshot once this many events lie beyond the previous one, cut at least SNAPSHOT_LAG_MS before the newest event (ADR-0037). */
export const SNAPSHOT_EVERY = 1_000
export const SNAPSHOT_LAG_MS = 60_000
/** Quiet time after the last event of a full log being rebuilt before it replaces the snapshot-based one. */
export const FULL_QUIET_MS = 1_000
/** Replica record ids of snapshots (events use their own id). */
export const SNAPSHOT_RECORD = 'snap:'

export interface EncryptedDeps {
  contentKey: Uint8Array
  session: SignerPort
  /** Present for the facilitator: signs genesis and privileged events. */
  facilitator: SignerPort | null
  verifier: VerifierPort
  /** Local encrypted replica: the board opens from it before (or without) the relay. */
  replica?: ReplicaStorePort
  WS?: typeof WebSocket
  now?: () => number
  /** Peer-to-peer mesh. false: relay only (setting "hide my IP from other participants"). */
  p2p?: boolean
  iceServers?: RTCIceServer[]
  RTC?: typeof RTCPeerConnection
  /** This tab created the board (setup hand-off): it alone may write the genesis without being asked. */
  /** A Scrum Poker room: its genesis names the kind and the page is never sent to the poker room page. */
  kind?: 'poker'
  creator?: boolean
  /** X25519 key of this session: announced in presence, it lets the facilitator seal the new link to me when the team moves. */
  agreement?: SessionAgreement
  /** Content key of another ring (same passcode): needed to keep a copy of the board in a fresh room. */
  contentKeyFor?: (ring: KeyRing) => Promise<Uint8Array>
  /** When the facilitator signs snapshots (default: SNAPSHOT_EVERY, SNAPSHOT_LAG_MS). */
  snapshot?: { every: number; lagMs: number }
}

/** The facilitator waits this long after the hand-offs before closing the old room, so the frames arrive first. */
export const MOVE_SETTLE_MS = 2_500
/** How long an upgrade waits for the peers to announce their hybrid key. */
export const UPGRADE_ASK_MS = 1_500

export const toError = (reason: IgnoreReason): ErrorCode =>
  reason === 'rate-limited'
    ? 'limit-reached'
    : reason === 'hidden' || reason === 'closed'
      ? 'forbidden'
      : reason === 'not-facilitator' ||
          reason === 'no-genesis' ||
          reason === 'bad-genesis' ||
          reason === 'duplicate-genesis'
        ? 'forbidden'
        : reason === 'agent-revoked' ||
            reason === 'agent-expired' ||
            reason === 'agent-scope' ||
            reason === 'agent-quota'
          ? 'forbidden'
          : reason

/** An event sealed for a room: the same bytes of the event, a header and a key of that room. */
/** `env` frames of a data channel: at most PEER_ENV_CHUNK envelopes and never more than a frame holds (an event of a hybrid facilitator is large). */
export const peerPages = (envs: readonly Envelope[]): Envelope[][] =>
  chunk(envs).flatMap((page) => chunks(page, PEER_ENV_CHUNK))

export async function sealEventFor(e: SignedEvent, room: string, contentKey: Uint8Array): Promise<Envelope> {
  const head = { v: PROTOCOL_VERSION, room, id: e.id, hlc: e.at } as const
  const ct = await seal(contentKey, utf8(JSON.stringify(e)), utf8(envelopeAad(head)))
  return { ...head, ct: toBase64Url(ct) }
}

/** `cap`: the participant cap the invitation carries (change board-creation-v2); the relay refuses the socket when the room already holds that many. */
export function buildWs2Url(
  base: string,
  roomId: string,
  loc: Pick<Location, 'protocol' | 'host'>,
  cap?: number,
): string {
  const origin = base || `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}`
  return `${origin.replace(/\/$/, '')}/ws2?room=${encodeURIComponent(roomId)}${cap === undefined ? '' : `&cap=${cap}`}`
}
