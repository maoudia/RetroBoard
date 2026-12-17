/**
 * Hybrid key establishment of suite `pq1` (change post-quantum-encryption, design 3): X25519 together with ML-KEM-1024, never one alone.
 *
 *   seed R (32 bytes)  -> X25519 scalar  = HKDF-SHA-384(R, "", "rb/kem/pq1/x25519", 32)
 *                      -> ML-KEM seed    = HKDF-SHA-384(R, "", "rb/kem/pq1/mlkem1024", 64)
 *   bundle  = 0x02 | suite | X25519 public key (32) | ML-KEM encapsulation key (1568)      1602 bytes
 *   key id  = base64url(SHA-384(bundle)[0..32])                                              43 characters
 *   seal    = 0x02 | suite | ephemeral X25519 key (32) | ML-KEM ciphertext (1568) | nonce (12) | AES-256-GCM(...) | tag (16)
 *             key = HKDF-SHA-384(ss_mlkem | ss_x25519, salt = SHA-384(label | ephPub | recipientPub | ct | ek), info = "rb/seal/pq1|" + purpose)
 *
 * The two shared secrets enter the key together, so both halves must be broken to recover it, and both public keys and both ciphertexts are
 * in the transcript, which binds the key to the exchange. ML-KEM's implicit rejection makes a corrupted ciphertext derive an unrelated key, so
 * opening fails at the AEAD tag and never with a distinguishable error. The format is chosen by the key it is sealed to (a bundle is 1,602
 * bytes with a version byte, an old key is 32 bytes), not by sniffing the ciphertext.
 *
 * The ML-KEM code is loaded on first use, so the entry chunk does not carry it and a board of the old syntax never requests it.
 */
import { type Bytes, concat, equalBytes, toBase64Url, utf8 } from './bytes'
import { agreementKeyPair, hkdf384, NONCE_BYTES, open, seal, sha384, x25519 } from './primitives'
import { isKnownSuite, SUITE_PQ1, SUITES, UnknownSuiteError } from './suite'

export const BUNDLE_VERSION = 2
const X_BYTES = 32
const EK_BYTES = 1568
const CT_BYTES = 1568
const TAG_BYTES = 16
export const BUNDLE_BYTES = 2 + X_BYTES + EK_BYTES
/** Overhead of a sealed blob over its plaintext. */
export const SEAL_OVERHEAD = 2 + X_BYTES + CT_BYTES + NONCE_BYTES + TAG_BYTES
/** Characters of a bundle or of a sealed blob in base64url, for the schemas that carry them. */
export const bundleChars = (): number => Math.ceil((BUNDLE_BYTES * 4) / 3)
export const sealedChars = (plaintextBytes: number): number => Math.ceil(((SEAL_OVERHEAD + plaintextBytes) * 4) / 3)

type MlKem = Awaited<ReturnType<typeof loadMlKem>>
const loadMlKem = async () => (await import('@noble/post-quantum/ml-kem.js')).ml_kem1024
let mlkem: Promise<MlKem> | null = null
const ml = (): Promise<MlKem> => (mlkem ??= loadMlKem())

/** Test seam: force a backend (or go back to the library with null), as `useCurves` does for the curves. The known answer is checked again. */
export function useMlKem(backend: MlKem | null): void {
  mlkem = backend ? Promise.resolve(backend) : null
  verified = null
}

export interface HybridKeyPair {
  /** The public half: what a peer seals to. */
  readonly bundle: Bytes
  /** `base64url(SHA-384(bundle)[0..32])`, 43 characters: what travels where a Key does. */
  readonly keyId: string
  readonly x25519Private: Bytes
  readonly mlkemSecret: Bytes
}

export interface ParsedBundle {
  readonly suite: number
  readonly x25519: Bytes
  readonly mlkem: Bytes
}

/** The parts of a bundle, or null for anything that is not a well-formed bundle of a suite this build knows. */
export function parseBundle(bytes: Uint8Array): ParsedBundle | null {
  if (bytes.length !== BUNDLE_BYTES || bytes[0] !== BUNDLE_VERSION || !isKnownSuite(bytes[1]!)) return null
  return { suite: bytes[1]!, x25519: bytes.slice(2, 2 + X_BYTES) as Bytes, mlkem: bytes.slice(2 + X_BYTES) as Bytes }
}

export const keyIdOf = async (bundle: Uint8Array): Promise<string> =>
  toBase64Url((await sha384(bundle)).subarray(0, SUITES[SUITE_PQ1].sizes.keyId))

/** True when `bundle` is a well-formed bundle whose hash is `keyId`: nothing is sealed to a bundle that fails this. */
export async function bundleMatches(bundle: Uint8Array, keyId: string): Promise<boolean> {
  return parseBundle(bundle) !== null && (await keyIdOf(bundle)) === keyId
}

/** The hybrid key pair of a 32-byte seed. The same seed gives the same pair on any device. */
export async function hybridKeyPair(seed: Uint8Array): Promise<HybridKeyPair> {
  if (seed.length !== 32) throw new Error('hybrid key seed must be 32 bytes')
  await ensureHybridBackend()
  const xSeed = await hkdf384(seed, new Uint8Array(), utf8('rb/kem/pq1/x25519'), 32)
  const mSeed = await hkdf384(seed, new Uint8Array(), utf8('rb/kem/pq1/mlkem1024'), 64)
  const x = await agreementKeyPair(xSeed)
  const m = (await ml()).keygen(mSeed)
  const bundle = concat(new Uint8Array([BUNDLE_VERSION, SUITE_PQ1]), x.publicKey, m.publicKey)
  return {
    bundle,
    keyId: await keyIdOf(bundle),
    x25519Private: x.privateKey,
    mlkemSecret: new Uint8Array(m.secretKey) as Bytes,
  }
}

const aadOf = (purpose: string, aad: Uint8Array): Bytes => concat(utf8(`rb/seal/pq1|${purpose}|`), aad)

async function combine(
  ssMlkem: Uint8Array,
  ssX25519: Uint8Array,
  ephPub: Uint8Array,
  recipient: ParsedBundle,
  ct: Uint8Array,
  purpose: string,
): Promise<Bytes> {
  const transcript = await sha384(utf8('rb/kem/pq1/v1'), ephPub, recipient.x25519, ct, recipient.mlkem)
  return hkdf384(concat(ssMlkem, ssX25519), transcript, utf8(`rb/seal/pq1|${purpose}`), 32)
}

/**
 * Anonymous public-key encryption to one recipient bundle. `purpose` names the role of the blob (`rb/join/handoff`, `rb/room-moved`, `rb/ballot`,
 * `rb/poker/card`) and, with the caller's `aad`, binds it to its context. Throws for a malformed or unknown-suite bundle: there is no fallback.
 */
export async function sealHybrid(
  recipientBundle: Uint8Array,
  plaintext: Uint8Array,
  aad: Uint8Array,
  purpose: string,
): Promise<Bytes> {
  const parsed = parseBundle(recipientBundle)
  if (!parsed) {
    if (recipientBundle.length === BUNDLE_BYTES && !isKnownSuite(recipientBundle[1]!))
      throw new UnknownSuiteError(recipientBundle[1]!)
    throw new Error('not a hybrid key bundle')
  }
  await ensureHybridBackend()
  const kem = await ml()
  const eph = await agreementKeyPair()
  const ssX = await x25519(eph.privateKey, parsed.x25519)
  const { cipherText, sharedSecret } = kem.encapsulate(parsed.mlkem)
  const key = await combine(sharedSecret, ssX, eph.publicKey, parsed, cipherText, purpose)
  return concat(
    new Uint8Array([BUNDLE_VERSION, SUITE_PQ1]),
    eph.publicKey,
    cipherText,
    await seal(key, plaintext, aadOf(purpose, aad)),
  )
}

/** The plaintext, or null for anything that does not open: wrong key, wrong purpose or context, tampering, truncation, an unknown suite. */
export async function openHybrid(
  recipient: HybridKeyPair,
  sealed: Uint8Array,
  aad: Uint8Array,
  purpose: string,
): Promise<Bytes | null> {
  // Stryker disable next-line ConditionalExpression: an early exit only, a shorter input fails later and returns null the same way
  if (sealed.length < SEAL_OVERHEAD) return null
  if (sealed[0] !== BUNDLE_VERSION || !isKnownSuite(sealed[1]!)) return null
  await ensureHybridBackend()
  try {
    // A key pair whose bundle does not parse makes `combine` throw, which is the same null as any other blob that does not open.
    const parsed = parseBundle(recipient.bundle)!
    const ephPub = sealed.slice(2, 2 + X_BYTES)
    const ct = sealed.slice(2 + X_BYTES, 2 + X_BYTES + CT_BYTES)
    const ssX = await x25519(recipient.x25519Private, ephPub)
    const ssM = (await ml()).decapsulate(ct, recipient.mlkemSecret)
    const key = await combine(ssM, ssX, ephPub, parsed, ct, purpose)
    return await open(key, sealed.slice(2 + X_BYTES + CT_BYTES), aadOf(purpose, aad))
  } catch {
    return null
  }
}

// Known answer of the ML-KEM-1024 half, produced by an independent implementation (OpenSSL through Node) from the seed 0..63 and the
// message 0..31; the code refuses to seal or open until the backend reproduces it, as `curves.ts` does for the curves.
const KAT_SEED = Uint8Array.from({ length: 64 }, (_, i) => i)
const KAT_MSG = Uint8Array.from({ length: 32 }, (_, i) => i)
export const ML_KEM_KAT = {
  publicKeySha384: 'ba4b4110e076430953ec80eb6e2f6f05b4f32a5a6d1982993b44f9a4b7336442d53cefc88026849976768b3b593ec2f0',
  cipherTextSha384: 'f547c2d9b90bd7e83a7db070991e57cdcaa24778a0502f1d3475c516ace27727bb347ab768d8f2b37d266cac37a58002',
  sharedSecret: '738a88cd9a25861e9a37c65a67ec1b39f069aed9646ede89410ace47a96a9b57',
} as const

const hex = (u: Uint8Array) => [...u].map((v) => v.toString(16).padStart(2, '0')).join('')

/** Known-answer self-test of the ML-KEM backend; never throws. */
export async function mlKemSelfTest(): Promise<boolean> {
  try {
    const kem = await ml()
    const { publicKey, secretKey } = kem.keygen(KAT_SEED)
    const { cipherText, sharedSecret } = kem.encapsulate(publicKey, KAT_MSG)
    return (
      hex(await sha384(publicKey)) === ML_KEM_KAT.publicKeySha384 &&
      hex(await sha384(cipherText)) === ML_KEM_KAT.cipherTextSha384 &&
      hex(sharedSecret) === ML_KEM_KAT.sharedSecret &&
      equalBytes(kem.decapsulate(cipherText, secretKey), sharedSecret)
    )
  } catch {
    return false
  }
}

let verified: Promise<void> | null = null
/** Resolves once the backend has passed the known answer; rejects when it has not, so no secret is ever sealed with a wrong implementation. */
export const ensureHybridBackend = (): Promise<void> =>
  (verified ??= mlKemSelfTest().then((ok) => {
    if (!ok) throw new Error('post-quantum self-test failed')
  }))
