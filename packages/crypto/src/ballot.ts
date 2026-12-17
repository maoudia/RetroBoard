/**
 * Sealed ballot (change voting-v2-and-ranking, design "Sealed ballot"): one vote is one ciphertext
 * that only the holder of the ballot key can open. Built from the primitives already here
 * (HKDF, X25519 sealing); there is no new algorithm.
 */
import { type Bytes, fromBase64Url, fromUtf8, toBase64Url, utf8 } from './bytes'
import { agreementKeyPair, hkdf, hkdf384, type KeyPair, openFrom, sealTo } from './primitives'
import { type HybridKeyPair, hybridKeyPair, keyIdOf, openHybrid, sealHybrid } from './kem'

export type BallotKind = 'note' | 'cluster'
export interface BallotChoice {
  readonly kind: BallotKind
  readonly id: string
}
/** Who a ballot is bound to: opening it under another room or voter fails. */
export interface BallotContext {
  readonly room: string
  readonly voter: string
}

const BALLOT_INFO = utf8('rb/ballot/v1')
/** Plaintext record size: one letter for the kind, the id (at most 32), space padding. Same length for every ballot. */
export const BALLOT_PLAINTEXT_BYTES = 40
const ID_RE = /^[A-Za-z0-9_-]{4,32}$/
const KIND_LETTER: Record<BallotKind, string> = { note: 'n', cluster: 'c' }
const KIND_OF: Record<string, BallotKind> = { n: 'note', c: 'cluster' }

/**
 * The ballot key pair of whoever opens a round: X25519 scalar = HKDF(signing seed, "", "rb/ballot/v1").
 * The same seed (the facilitator link, ADR-0029) always gives the same pair, so any device that holds the link can tally.
 */
export const ballotKeyPair = async (signingSeed: Uint8Array): Promise<KeyPair> =>
  agreementKeyPair(await hkdf(signingSeed, new Uint8Array(), BALLOT_INFO))

const aadOf = (ctx: BallotContext, ballotKey: Uint8Array): Bytes =>
  utf8(`rb/ballot/v1|${ctx.room}|${ctx.voter}|${toBase64Url(ballotKey)}`)

/** Seals one vote to the ballot key. The result is base64url, ready for `vote.seal`. */
export async function sealBallot(ballotKey: Uint8Array, ctx: BallotContext, choice: BallotChoice): Promise<string> {
  return toBase64Url(await sealTo(ballotKey, recordOf(choice), aadOf(ctx, ballotKey)))
}

/** The fixed-size plaintext of one vote: the kind letter, the id and space padding, the same length for every ballot. */
function recordOf(choice: BallotChoice): Bytes {
  if (!ID_RE.test(choice.id)) throw new Error('invalid ballot id')
  return utf8(`${KIND_LETTER[choice.kind]}${choice.id}`.padEnd(BALLOT_PLAINTEXT_BYTES, ' '))
}

/** The vote a decrypted record holds, or null for another size or malformed content. */
function choiceOf(plain: Uint8Array | null): BallotChoice | null {
  if (plain?.length !== BALLOT_PLAINTEXT_BYTES) return null
  let text: string
  try {
    text = fromUtf8(plain)
  } catch {
    return null
  }
  const kind = KIND_OF[text.charAt(0)]
  const id = text.slice(1).trimEnd()
  return kind && ID_RE.test(id) ? { kind, id } : null
}

/** The vote inside a ballot, or null when it does not open: wrong key, another room or voter, tampering, malformed content. */
export async function openBallot(key: KeyPair, ctx: BallotContext, sealed: string): Promise<BallotChoice | null> {
  const bytes = fromBase64Url(sealed)
  if (!bytes) return null
  return choiceOf(await openFrom(key, bytes, aadOf(ctx, key.publicKey)))
}

/**
 * Hybrid sealed ballot of a post-quantum board (change post-quantum-encryption): the same record, sealed to a hybrid key (X25519 and ML-KEM-1024)
 * derived from the facilitator seed, so a vote recorded today cannot be opened later by a quantum computer. The bundle travels where the
 * ballot key does; the voter seals to it, any device that holds the facilitator link derives the same pair and tallies.
 */
const BALLOT_PURPOSE = 'rb/ballot'
export const ballotHybridKeyPair = async (signingSeed: Uint8Array): Promise<HybridKeyPair> =>
  hybridKeyPair(await hkdf384(signingSeed, new Uint8Array(), utf8('rb/ballot/pq1'), 32))

const aadPq = (ctx: BallotContext, keyId: string): Bytes => utf8(`rb/ballot/pq1|${ctx.room}|${ctx.voter}|${keyId}`)

export async function sealBallotPq(
  ballotBundle: Uint8Array,
  ctx: BallotContext,
  choice: BallotChoice,
): Promise<string> {
  return toBase64Url(
    await sealHybrid(ballotBundle, recordOf(choice), aadPq(ctx, await keyIdOf(ballotBundle)), BALLOT_PURPOSE),
  )
}

export async function openBallotPq(
  key: HybridKeyPair,
  ctx: BallotContext,
  sealed: string,
): Promise<BallotChoice | null> {
  const bytes = fromBase64Url(sealed)
  if (!bytes) return null
  return choiceOf(await openHybrid(key, bytes, aadPq(ctx, key.keyId), BALLOT_PURPOSE))
}
