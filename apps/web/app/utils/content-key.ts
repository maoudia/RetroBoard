import { type Bytes, deriveContentKey, deriveContentKeyPq, fromBase64Url } from '@retroboard/crypto'
import type { KeyRing } from '@retroboard/domain'

/**
 * The content key of a ring: HKDF-SHA-256 under `rb/content/v1` for the boards made before change post-quantum-encryption, HKDF-SHA-384 under
 * `rb/content/v2` for a post-quantum board (a `q=` link). The link syntax picks the schedule, never the ciphertext.
 */
export function deriveRingContentKey(ring: KeyRing, passcode?: string): Promise<Bytes> {
  const key = fromBase64Url(ring.roomKey)!
  const pass = ring.passcode ? passcode : undefined
  return ring.pq ? deriveContentKeyPq(key, ring.roomId, pass) : deriveContentKey(key, ring.roomId, pass)
}
