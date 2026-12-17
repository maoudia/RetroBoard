/**
 * Hybrid signatures of suite `pq1` (change post-quantum-encryption, group 2): Ed25519 together with ML-DSA-87, both required to verify. Used for
 * facilitator authority only (the genesis, the commands signed with the facilitator link, snapshots and the move hand-off), where a signature is
 * rare and long-lived; the authorship of notes and votes stays Ed25519, because a hybrid signature on every event does not meet the
 * no-degradation contract (ADR-0049).
 *
 *   seed (the facilitator's Ed25519 seed)  -> Ed25519 key pair, as before
 *                                          -> ML-DSA-87 seed = HKDF-SHA-384(seed, "", "rb/sig/pq1/mldsa87", 32)
 *   id       = base64url(0x02 | SHA-384(ed public key | ml-dsa public key)[0..32])           44 characters
 *   message  = "rb/sig/pq1\n" | the message a classical signature would cover
 *   signature = Ed25519(message)                                                           64 bytes, where a classical signature goes
 *   proof     = ed public key (32) | ml-dsa public key (2592) | ML-DSA-87(message, ctx "rb/sig/pq1") (4627)
 *
 * The identity names the scheme: a classical author is a 32-byte Ed25519 key (43 characters), a hybrid one is 33 bytes (44 characters), which a
 * classical verifier refuses by length. So a hybrid identity can never be downgraded to a classical signature, and an event proves itself with
 * no key directory and no ordering. The ML-DSA code is loaded on first use.
 */
import { type Bytes, concat, fromBase64Url, toBase64Url, utf8 } from './bytes'
import { hkdf384, sha384, sign, signingKeyPair, verify } from './primitives'

export const SIG_CONTEXT = 'rb/sig/pq1'
const ID_PREFIX = 0x02
const ED_BYTES = 32
const DSA_PUBLIC_BYTES = 2592
const DSA_SIGNATURE_BYTES = 4627
export const PROOF_BYTES = ED_BYTES + DSA_PUBLIC_BYTES + DSA_SIGNATURE_BYTES

type MlDsa = Awaited<ReturnType<typeof loadMlDsa>>
const loadMlDsa = async () => (await import('@noble/post-quantum/ml-dsa.js')).ml_dsa87
let mldsa: Promise<MlDsa> | null = null
let verified: Promise<void> | null = null
const dsa = (): Promise<MlDsa> => (mldsa ??= loadMlDsa())

/** Test seam: force a backend (or go back to the library with null). The known answer is checked again. */
export function useMlDsa(backend: MlDsa | null): void {
  mldsa = backend ? Promise.resolve(backend) : null
  verified = null
}

// The public key of the seed 0..31, as OpenSSL (an independent implementation) derives it.
const KAT_PUBLIC_KEY_SHA384 =
  '57a8bdb8699c4db011830200874c10c134673783ba0a2b166bd32f1e780328162b7a84e6dcb43709b1851efbf9fd34ea'
const hex = (u: Uint8Array) => [...u].map((v) => v.toString(16).padStart(2, '0')).join('')

/** Known-answer and sign-then-verify test of the ML-DSA backend; never throws. */
export async function mlDsaSelfTest(): Promise<boolean> {
  try {
    const backend = await dsa()
    const { publicKey, secretKey } = backend.keygen(Uint8Array.from({ length: 32 }, (_, i) => i))
    const context = utf8(SIG_CONTEXT)
    // Stryker disable next-line StringLiteral: any message does for a sign-then-verify round trip
    const message = utf8('rb/self-test')
    const signature = backend.sign(message, secretKey, { context })
    return (
      hex(await sha384(publicKey)) === KAT_PUBLIC_KEY_SHA384 &&
      backend.verify(signature, message, publicKey, { context }) &&
      // Stryker disable next-line StringLiteral,ObjectLiteral: any other message, or another context, fails to verify the same way
      !backend.verify(signature, utf8('rb/self-tesT'), publicKey, { context })
    )
  } catch {
    return false
  }
}

const ensure = (): Promise<void> =>
  (verified ??= mlDsaSelfTest().then((ok) => {
    if (!ok) throw new Error('post-quantum self-test failed')
  }))

const messageOf = (message: Uint8Array): Bytes => concat(utf8(`${SIG_CONTEXT}\n`), message)
const idOf = async (edPublic: Uint8Array, dsaPublic: Uint8Array): Promise<string> =>
  toBase64Url(concat(new Uint8Array([ID_PREFIX]), (await sha384(edPublic, dsaPublic)).subarray(0, 32)))

/** True for the identity of a hybrid signer: 44 base64url characters of a 33-byte value with the hybrid prefix. */
export const isHybridId = (id: string): boolean => /^A[g-v][A-Za-z0-9_-]{42}$/.test(id)

export interface HybridSigningKeys {
  readonly id: string
  readonly edPrivate: Bytes
  readonly edPublic: Bytes
  readonly dsaPublic: Bytes
  readonly dsaSecret: Bytes
}

/** The hybrid signing keys of an Ed25519 seed: the same seed gives the same identity on any device. */
export async function hybridSigningKeys(edSeed: Uint8Array): Promise<HybridSigningKeys> {
  const ed = await signingKeyPair(edSeed)
  await ensure()
  const keys = (await dsa()).keygen(await hkdf384(edSeed, new Uint8Array(), utf8('rb/sig/pq1/mldsa87'), 32))
  const dsaPublic = new Uint8Array(keys.publicKey) as Bytes
  return {
    id: await idOf(ed.publicKey, dsaPublic),
    edPrivate: ed.privateKey,
    edPublic: ed.publicKey,
    dsaPublic,
    dsaSecret: new Uint8Array(keys.secretKey) as Bytes,
  }
}

export interface HybridSignature {
  readonly signature: Bytes
  readonly proof: Bytes
}

/** The Ed25519 half: what goes where a classical signature goes. */
export const signClassicHalf = (keys: HybridSigningKeys, message: Uint8Array): Promise<Bytes> =>
  sign(keys.edPrivate, messageOf(message))

/** The post-quantum half: both public keys and the ML-DSA-87 signature over the same message. */
export async function proveHybrid(keys: HybridSigningKeys, message: Uint8Array): Promise<Bytes> {
  await ensure()
  const pqSignature = (await dsa()).sign(messageOf(message), keys.dsaSecret, { context: utf8(SIG_CONTEXT) })
  return concat(keys.edPublic, keys.dsaPublic, pqSignature)
}

/** Both halves over one message. They are independent signatures, so a caller may make them one at a time. */
export const signHybrid = async (keys: HybridSigningKeys, message: Uint8Array): Promise<HybridSignature> => ({
  signature: await signClassicHalf(keys, message),
  proof: await proveHybrid(keys, message),
})

/** True only when the identity matches the keys of the proof and BOTH signatures cover the message. Never throws. */
export async function verifyHybrid(
  id: string,
  signature: Uint8Array,
  proof: Uint8Array,
  message: Uint8Array,
): Promise<boolean> {
  try {
    // Stryker disable next-line ConditionalExpression: an early exit only, a proof of another length fails the identity check or the library and returns false the same way
    if (proof.length !== PROOF_BYTES) return false
    const edPublic = proof.slice(0, ED_BYTES)
    const dsaPublic = proof.slice(ED_BYTES, ED_BYTES + DSA_PUBLIC_BYTES)
    if ((await idOf(edPublic, dsaPublic)) !== id) return false
    const m = messageOf(message)
    // The cheap half first: a forger without a quantum computer is refused before the lattice check.
    if (!(await verify(edPublic, signature, m))) return false
    await ensure()
    return (await dsa()).verify(proof.slice(ED_BYTES + DSA_PUBLIC_BYTES), m, dsaPublic, { context: utf8(SIG_CONTEXT) })
  } catch {
    return false
  }
}

/** The proof of a base64url text, or null when it is not one: input from the wire is never trusted. */
export const proofBytes = (text: string): Bytes | null => fromBase64Url(text)
