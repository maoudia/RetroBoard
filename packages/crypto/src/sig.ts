/**
 * Hybrid signatures of suite `pq1` (change post-quantum-encryption, group 2): Ed25519 together with ML-DSA, both required to verify. Two profiles
 * (ADR-0053): ML-DSA-87 for facilitator authority (the genesis, the commands signed with the facilitator link, snapshots and the move hand-off), where a
 * signature is rare and long-lived, and ML-DSA-65 for the events of every participant on a `&s=3` board. The layout below is the root profile; the
 * event profile has the prefix 0x03, the key label `rb/sig/pq1/mldsa65`, the context `rb/sig/pq1/event` and a 5,293-byte proof.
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

/**
 * Two profiles share one construction (ADR-0053): `root` (ML-DSA-87) signs the authority of the facilitator, `event` (ML-DSA-65) signs the events
 * of every participant. Each has its own identity prefix, key label and context, so a signature of one never verifies as the other.
 */
export type SigKind = 'root' | 'event'
interface Profile {
  readonly prefix: number
  readonly context: string
  readonly label: string
  readonly publicBytes: number
  readonly signatureBytes: number
  readonly load: () => Promise<MlDsa>
  /** SHA-384 of the public key of the seed 0..31, as OpenSSL (an independent implementation) derives it. */
  readonly katSha384: string
}
const ED_BYTES = 32
type MlDsa = Awaited<ReturnType<typeof loadRoot>>
const loadRoot = async () => (await import('@noble/post-quantum/ml-dsa.js')).ml_dsa87
const loadEvent = async () => (await import('@noble/post-quantum/ml-dsa.js')).ml_dsa65
const PROFILES: Record<SigKind, Profile> = {
  root: {
    prefix: 0x02,
    context: 'rb/sig/pq1',
    label: 'rb/sig/pq1/mldsa87',
    publicBytes: 2592,
    signatureBytes: 4627,
    load: loadRoot,
    katSha384: '57a8bdb8699c4db011830200874c10c134673783ba0a2b166bd32f1e780328162b7a84e6dcb43709b1851efbf9fd34ea',
  },
  event: {
    prefix: 0x03,
    context: 'rb/sig/pq1/event',
    label: 'rb/sig/pq1/mldsa65',
    publicBytes: 1952,
    signatureBytes: 3309,
    load: loadEvent as unknown as () => Promise<MlDsa>,
    katSha384: '3ccc1ab7c3c9b7bcb81b2266f5da286dda4a3b4436f2b2cd2d47fcdf75329d94a4fa3b1daed007c3fa3060a416432ec2',
  },
}
export const SIG_CONTEXT = PROFILES.root.context
export const EVENT_SIG_CONTEXT = PROFILES.event.context
const proofSize = (k: SigKind) => ED_BYTES + PROFILES[k].publicBytes + PROFILES[k].signatureBytes
export const PROOF_BYTES = proofSize('root')
export const EVENT_PROOF_BYTES = proofSize('event')

const backends: Partial<Record<SigKind, Promise<MlDsa>>> = {}
const selfTests: Partial<Record<SigKind, Promise<void>>> = {}
const dsa = (k: SigKind): Promise<MlDsa> => (backends[k] ??= PROFILES[k].load())

/** Test seam: force a backend (or go back to the library with null). The known answer is checked again. */
export function useMlDsa(backend: MlDsa | null, kind: SigKind = 'root'): void {
  backends[kind] = backend ? Promise.resolve(backend) : undefined
  selfTests[kind] = undefined
}

const hex = (u: Uint8Array) => [...u].map((v) => v.toString(16).padStart(2, '0')).join('')

/** Known-answer and sign-then-verify test of the ML-DSA backend; never throws. */
export async function mlDsaSelfTest(kind: SigKind = 'root'): Promise<boolean> {
  try {
    const backend = await dsa(kind)
    const { publicKey, secretKey } = backend.keygen(Uint8Array.from({ length: 32 }, (_, i) => i))
    const context = utf8(PROFILES[kind].context)
    // Stryker disable next-line StringLiteral: any message does for a sign-then-verify round trip
    const message = utf8('rb/self-test')
    const signature = backend.sign(message, secretKey, { context })
    return (
      hex(await sha384(publicKey)) === PROFILES[kind].katSha384 &&
      backend.verify(signature, message, publicKey, { context }) &&
      // Stryker disable next-line StringLiteral,ObjectLiteral: any other message, or another context, fails to verify the same way
      !backend.verify(signature, utf8('rb/self-tesT'), publicKey, { context })
    )
  } catch {
    return false
  }
}

const ensure = (kind: SigKind): Promise<void> =>
  (selfTests[kind] ??= mlDsaSelfTest(kind).then((ok) => {
    if (!ok) throw new Error('post-quantum self-test failed')
  }))

const messageOf = (kind: SigKind, message: Uint8Array): Bytes => concat(utf8(`${PROFILES[kind].context}\n`), message)
const idOf = async (kind: SigKind, edPublic: Uint8Array, dsaPublic: Uint8Array): Promise<string> =>
  toBase64Url(concat(new Uint8Array([PROFILES[kind].prefix]), (await sha384(edPublic, dsaPublic)).subarray(0, 32)))

/** True for the identity of a root hybrid signer: 44 base64url characters of a 33-byte value with the root prefix. */
export const isHybridId = (id: string): boolean => /^A[g-v][A-Za-z0-9_-]{42}$/.test(id)
/** True for the identity of an event hybrid signer: the same shape with the event prefix. */
export const isEventId = (id: string): boolean => /^A[w-z0-9_-][A-Za-z0-9_-]{42}$/.test(id)

/** True for the identity of either hybrid profile. */
export const isPqId = (id: string): boolean => isHybridId(id) || isEventId(id)

export interface HybridSigningKeys {
  readonly kind: SigKind
  readonly id: string
  readonly edPrivate: Bytes
  readonly edPublic: Bytes
  readonly dsaPublic: Bytes
  readonly dsaSecret: Bytes
}

/** The hybrid signing keys of an Ed25519 seed: the same seed gives the same identity on any device. */
export async function hybridSigningKeys(edSeed: Uint8Array, kind: SigKind = 'root'): Promise<HybridSigningKeys> {
  const ed = await signingKeyPair(edSeed)
  await ensure(kind)
  const keys = (await dsa(kind)).keygen(await hkdf384(edSeed, new Uint8Array(), utf8(PROFILES[kind].label), 32))
  const dsaPublic = new Uint8Array(keys.publicKey) as Bytes
  return {
    kind,
    id: await idOf(kind, ed.publicKey, dsaPublic),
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
  sign(keys.edPrivate, messageOf(keys.kind, message))

/** The post-quantum half: both public keys and the ML-DSA signature over the same message. */
export async function proveHybrid(keys: HybridSigningKeys, message: Uint8Array): Promise<Bytes> {
  await ensure(keys.kind)
  const pqSignature = (await dsa(keys.kind)).sign(messageOf(keys.kind, message), keys.dsaSecret, {
    context: utf8(PROFILES[keys.kind].context),
  })
  return concat(keys.edPublic, keys.dsaPublic, pqSignature)
}

/** Both halves over one message. They are independent signatures, so a caller may make them one at a time. */
export const signHybrid = async (keys: HybridSigningKeys, message: Uint8Array): Promise<HybridSignature> => ({
  signature: await signClassicHalf(keys, message),
  proof: await proveHybrid(keys, message),
})

export type HybridVerifier = (
  id: string,
  signature: Uint8Array,
  proof: Uint8Array,
  message: Uint8Array,
) => Promise<boolean>
let offThread: HybridVerifier | null = null
/**
 * Routes verification somewhere else, in the app a pool of first-party workers, so a cold open of a long board never freezes the page (task 2.5).
 * `null` puts it back in this thread. A worker that fails is not an answer: the check is made here instead, so it is never skipped.
 */
export function useHybridVerifier(verifier: HybridVerifier | null): void {
  offThread = verifier
}

/** The check of `verifyHybrid`, in this thread: what a worker runs. */
export async function verifyHybrid(
  id: string,
  signature: Uint8Array,
  proof: Uint8Array,
  message: Uint8Array,
): Promise<boolean> {
  // Stryker disable next-line ConditionalExpression: forced true, `null` is called, throws, and the catch verifies here: the same answer
  if (offThread) {
    try {
      return await offThread(id, signature, proof, message)
    } catch {
      /* the worker is gone: verify here */
    }
  }
  return verifyHybridHere(id, signature, proof, message)
}

/** True only when the identity matches the keys of the proof and BOTH signatures cover the message. Never throws. */
export async function verifyHybridHere(
  id: string,
  signature: Uint8Array,
  proof: Uint8Array,
  message: Uint8Array,
): Promise<boolean> {
  try {
    // The identity names its profile; anything else is not a hybrid identity.
    const kind: SigKind | null = isHybridId(id) ? 'root' : isEventId(id) ? 'event' : null
    // Stryker disable next-line ConditionalExpression,LogicalOperator: an early exit only, a proof of another length fails the identity check or the library and returns false the same way
    if (!kind || proof.length !== proofSize(kind)) return false
    const { publicBytes } = PROFILES[kind]
    const edPublic = proof.slice(0, ED_BYTES)
    const dsaPublic = proof.slice(ED_BYTES, ED_BYTES + publicBytes)
    if ((await idOf(kind, edPublic, dsaPublic)) !== id) return false
    const m = messageOf(kind, message)
    // The cheap half first: a forger without a quantum computer is refused before the lattice check.
    if (!(await verify(edPublic, signature, m))) return false
    await ensure(kind)
    return (await dsa(kind)).verify(proof.slice(ED_BYTES + publicBytes), m, dsaPublic, {
      context: utf8(PROFILES[kind].context),
    })
  } catch {
    return false
  }
}

/** The proof of a base64url text, or null when it is not one: input from the wire is never trusted. */
export const proofBytes = (text: string): Bytes | null => fromBase64Url(text)
