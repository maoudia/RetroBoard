/**
 * CPace, the balanced password-authenticated key exchange of draft-irtf-cfrg-cpace, suite CPACE-RISTR255-SHA512, in the
 * initiator/responder setting (change sync-ux, group 5; ADR of the pairing exchange). The group is the audited
 * ristretto255 of `@noble/curves`; the hash is the platform's SHA-512. Two parties that hold the same short secret derive
 * the same key; anyone else, the relay included, gets one online guess per run and nothing to search offline.
 */
import { ristretto255, ristretto255_hasher } from '@noble/curves/ed25519.js'
import { bytesToNumberLE } from '@noble/curves/utils.js'
import { type Bytes, concat, equalBytes, utf8 } from './bytes'
import { randomBytes } from './primitives'
import { subtle } from './webcrypto'

const DSI = utf8('CPaceRistretto255')
const ISK_DSI = utf8('CPaceRistretto255_ISK')
/** SHA-512 input block size: the generator string pads the secret to fill the first block. */
const BLOCK = 128

const sha512 = async (...parts: Uint8Array[]): Promise<Bytes> => new Uint8Array(await subtle().digest('SHA-512', concat(...parts)))

/** The length of `data` as LEB128, then `data`. */
function prependLen(data: Uint8Array): Bytes {
  const head: number[] = []
  let n = data.length
  do {
    const low = n & 0x7f
    n >>>= 7
    head.push(n ? low | 0x80 : low)
  } while (n)
  return concat(new Uint8Array(head), data)
}

export const lvCat = (...parts: Uint8Array[]): Bytes => concat(...parts.map(prependLen))

export interface CpaceInputs {
  /** The short shared secret. */
  readonly prs: Uint8Array
  /** What the run is bound to: protocol, channel, roles. */
  readonly ci: Uint8Array
  /** A value that is new for every run. */
  readonly sid: Uint8Array
}

/** The generator of a run, encoded: only someone who knows the secret can compute it. */
export async function cpaceGenerator({ prs, ci, sid }: CpaceInputs): Promise<Bytes> {
  const pad = new Uint8Array(Math.max(0, BLOCK - prependLen(prs).length - prependLen(DSI).length - 1))
  const hash = await sha512(lvCat(DSI, prs, pad, ci, sid))
  return ristretto255_hasher.deriveToCurve!(hash).toBytes() as Bytes
}

/** A fresh scalar: 32 random bytes with the bits above the 252nd cleared (the draft's recommended sampling). A zero scalar would give the
 * identity, which `cpaceMultiply` refuses. */
export function cpaceScalar(): Bytes {
  const s = randomBytes(32)
  s[31]! &= 0x0f
  return s
}

/** `scalar * point`, encoded; null when the point does not decode or the result is the identity (the run must abort). */
export function cpaceMultiply(scalar: Uint8Array, point: Uint8Array): Bytes | null {
  try {
    const out = ristretto255.Point.fromBytes(point as Bytes).multiply(bytesToNumberLE(scalar))
    return out.equals(ristretto255.Point.ZERO) ? null : (out.toBytes() as Bytes)
  } catch {
    return null
  }
}

/** One side's share of a run: the secret scalar it keeps and the public share it sends. */
export async function cpaceShare(inputs: CpaceInputs, scalar: Uint8Array = cpaceScalar()): Promise<{ scalar: Bytes; share: Bytes }> {
  const share = cpaceMultiply(scalar, await cpaceGenerator(inputs))
  // Stryker disable next-line ConditionalExpression,StringLiteral,CallExpression: the generator is not the identity and the scalar is below the group order
  if (!share) throw new Error('cpace: no share')
  return { scalar: scalar as Bytes, share }
}

export interface CpaceTranscript {
  readonly sid: Uint8Array
  /** The initiator's share and associated data, then the responder's. */
  readonly ya: Uint8Array
  readonly ada: Uint8Array
  readonly yb: Uint8Array
  readonly adb: Uint8Array
}

/** The session key of a run (64 bytes), or null when the peer's share is not acceptable. */
export async function cpaceKey(scalar: Uint8Array, peerShare: Uint8Array, t: CpaceTranscript): Promise<Bytes | null> {
  const k = cpaceMultiply(scalar, peerShare)
  return k ? sha512(lvCat(ISK_DSI, t.sid, k), lvCat(t.ya, t.ada), lvCat(t.yb, t.adb)) : null
}

/** The key confirmation tag a side sends over its own share (draft section 9.4). */
export async function cpaceTag(isk: Uint8Array, sid: Uint8Array, share: Uint8Array, ad: Uint8Array): Promise<Bytes> {
  const macKey = await sha512(utf8('CPaceMac'), sid, isk)
  // Stryker disable next-line BooleanLiteral: whether the key could be exported changes no tag
  const key = await subtle().importKey('raw', macKey, { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  return new Uint8Array(await subtle().sign('HMAC', key, lvCat(share, ad)))
}

export async function cpaceCheckTag(tag: Uint8Array, isk: Uint8Array, sid: Uint8Array, share: Uint8Array, ad: Uint8Array): Promise<boolean> {
  return equalBytes(tag, await cpaceTag(isk, sid, share, ad))
}
