/**
 * Ed25519 adapters for the signing ports. One signing key per browser tab session:
 * kept in sessionStorage so a reload keeps authorship of your notes, gone when the tab closes.
 */
import type { SignerPort, VerifierPort } from '@retroboard/application'
import {
  agreementKeyPair,
  ballotKeyPair,
  deriveFacilitatorSeed,
  fromBase64Url,
  hkdf,
  hkdf384,
  hybridKeyPair,
  hybridSigningKeys,
  isPqId,
  proofBytes,
  proveHybrid,
  signClassicHalf,
  verifyHybrid,
  type KeyPair,
  type SigKind,
  openFrom,
  openHybrid,
  sign,
  signingKeyPair,
  toBase64Url,
  utf8,
  verify,
} from '@retroboard/crypto'
import type { SessionAgreement } from '~/transport/room-move'

const SESSION_KEY = 'retroboard:session-signing-key'

export interface SeedStore {
  get(): string | null
  set(seed: string): void
}

const sessionSeedStore: SeedStore = {
  get: () => {
    try {
      return sessionStorage.getItem(SESSION_KEY)
    } catch {
      return null
    }
  },
  set: (seed) => {
    try {
      sessionStorage.setItem(SESSION_KEY, seed)
    } catch {
      /* private mode: memory only */
    }
  },
}

/** `hybrid` (a `&s=3` board, ADR-0053): the session key is an event-profile hybrid identity made from the same stored seed. */
export async function createSessionSigner(store: SeedStore = sessionSeedStore, hybrid = false): Promise<SignerPort> {
  const saved = store.get()
  const seed = saved ? fromBase64Url(saved) : null
  const pair = await signingKeyPair(seed?.length === 32 ? seed : undefined)
  if (!saved || seed?.length !== 32) store.set(toBase64Url(pair.privateKey))
  if (hybrid) return hybridSignerFrom(pair.privateKey, 'event')
  return signerFromSeed(pair.privateKey, toBase64Url(pair.publicKey))
}

/**
 * X25519 key of this session, for what is sealed to me (the hand-off of a move to a fresh link). Derived from the same stored
 * seed as the signing key (HKDF, its own label), so a reload keeps it and no second secret is stored. Call after
 * `createSessionSigner`: it creates the seed.
 */
export async function createSessionAgreement(
  store: SeedStore = sessionSeedStore,
  pq = false,
): Promise<SessionAgreement> {
  const saved = store.get()
  const seed = saved ? fromBase64Url(saved) : null
  const root = seed?.length === 32 ? seed : (await signingKeyPair()).privateKey
  const pair = await agreementKeyPair(await hkdf(root, new Uint8Array(), utf8('rb/session-agreement/v1')))
  // The hybrid key comes from the same stored seed under its own label, so a reload keeps it and no second secret is stored. It is made at once on a
  // post-quantum board, and only when the facilitator asks on an older one (an upgrade), so an older board loads no post-quantum code until then.
  let hybrid: SessionAgreement['hybrid']
  let making: Promise<void> | null = null
  const ensureHybrid = () =>
    (making ??= (async () => {
      const keys = await hybridKeyPair(await hkdf384(root, new Uint8Array(), utf8('rb/session-hybrid/v1'), 32))
      hybrid = {
        keyId: keys.keyId,
        bundle: toBase64Url(keys.bundle),
        open: (sealed, aad, purpose) => openHybrid(keys, sealed, aad, purpose),
      }
    })())
  if (pq) await ensureHybrid()
  return {
    publicKey: toBase64Url(pair.publicKey),
    open: (sealed, aad) => openFrom(pair, sealed, aad),
    ensureHybrid,
    get hybrid() {
      return hybrid
    },
  }
}

/** Ed25519 seed of a facilitator secret from the link: a 32-byte seed (older boards) or a 16-byte secret expanded to one. */
async function facilitatorSeed(secretB64: string): Promise<Uint8Array | null> {
  const secret = fromBase64Url(secretB64)
  if (secret?.length !== 32 && secret?.length !== 16) return null
  return secret.length === 16 ? deriveFacilitatorSeed(secret) : secret
}

/**
 * Signer for the facilitator secret from the link. `hybrid` (a `&s=2` link, change post-quantum-encryption) gives a hybrid identity: the same
 * Ed25519 seed plus an ML-DSA-87 key derived from it, both signatures on everything it signs.
 */
export async function signerFor(secretB64: string, hybrid = false): Promise<SignerPort | null> {
  const seed = await facilitatorSeed(secretB64)
  if (!seed) return null
  if (hybrid) return hybridSignerFrom(seed)
  const pair = await signingKeyPair(seed)
  return signerFromSeed(pair.privateKey, toBase64Url(pair.publicKey))
}

/** Ballot key pair of the facilitator link (sealed ballot): the same link gives the same pair on any device. */
export async function ballotKeysFor(secretB64: string): Promise<KeyPair | null> {
  const seed = await facilitatorSeed(secretB64)
  return seed ? ballotKeyPair(seed) : null
}

/** A hybrid signer from an Ed25519 seed: `sign` is the Ed25519 half, `proof` the ML-DSA half with the keys that make the identity. */
export async function hybridSignerFrom(seed: Uint8Array, kind: SigKind = 'root'): Promise<SignerPort> {
  const keys = await hybridSigningKeys(seed, kind)
  return {
    publicKey: keys.id,
    sign: async (message) => toBase64Url(await signClassicHalf(keys, utf8(message))),
    proof: async (message) => toBase64Url(await proveHybrid(keys, utf8(message))),
  }
}

const signerFromSeed = (seed: Uint8Array, publicKey: string): SignerPort => ({
  publicKey,
  sign: async (message) => toBase64Url(await sign(seed, utf8(message))),
})

export const ed25519Verifier: VerifierPort = {
  async verify(publicKey, signature, message, proof) {
    const sig = fromBase64Url(signature)
    // The identity names the scheme: a hybrid one verifies only with both halves, a classical key only as Ed25519.
    if (isPqId(publicKey)) {
      const bytes = proof ? proofBytes(proof) : null
      return !!sig && !!bytes && verifyHybrid(publicKey, sig, bytes, utf8(message))
    }
    const pub = fromBase64Url(publicKey)
    return !!pub && !!sig && verify(pub, sig, utf8(message))
  },
}
