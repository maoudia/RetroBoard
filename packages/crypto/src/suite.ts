/**
 * Suite registry (change post-quantum-encryption, design 2 and 5). Every algorithm choice of a format is a named, versioned row here, and a
 * sealed byte string names its suite (or the key that selects its format). A suite id this build does not know is refused, never replaced.
 * Only `pq1` exists; a later row is added here and nowhere else.
 */

/**
 * True in a build that contains the post-quantum suite and the code that uses it. Every user-facing claim (the shield, the home page, the security
 * page) is rendered only when it is true, and a test fails any "post-quantum" sentence that the claims register does not list.
 */
export const POST_QUANTUM_SHIPPED = true as const

export const SUITE_PQ1 = 1 as const
export type SuiteId = typeof SUITE_PQ1

export interface SuiteInfo {
  readonly id: SuiteId
  readonly name: string
  readonly kem: string
  readonly aead: string
  readonly hash: string
  /** What signs facilitator authority (the genesis, facilitator commands, snapshots, the move hand-off). Authorship of notes and votes is Ed25519. */
  readonly signature: string
  /** Sizes in bytes, the numbers the formats and the limits are built from. */
  readonly sizes: { readonly bundle: number; readonly kemCiphertext: number; readonly keyId: number }
}

export const SUITES: Readonly<Record<SuiteId, SuiteInfo>> = {
  [SUITE_PQ1]: {
    id: SUITE_PQ1,
    name: 'pq1',
    kem: 'X25519 + ML-KEM-1024',
    aead: 'AES-256-GCM',
    hash: 'SHA-384',
    signature:
      'Ed25519 + ML-DSA-87 (facilitator authority), Ed25519 + ML-DSA-65 (events, when the genesis declares it)',
    sizes: { bundle: 1602, kemCiphertext: 1600, keyId: 32 },
  },
}

export const isKnownSuite = (id: number): id is SuiteId => id === SUITE_PQ1

/** Thrown for a suite this build does not know: the message asks for an update and no other suite is tried. */
export class UnknownSuiteError extends Error {
  constructor(readonly suite: number) {
    super(`unknown cryptographic suite ${suite}: update the app`)
    this.name = 'UnknownSuiteError'
  }
}
