/** The round keys and the sealed cards of an estimation phase: the poker room's crypto, in a post-quantum room or not (never mixed: the room decides). */
import {
  openCard,
  openCardPq,
  roundHybridKeyPair,
  roundKeyPair,
  roundSeedPq,
  sealCard,
  sealCardPq,
  toBase64Url,
} from '@retroboard/crypto'
import type { KeyRing } from '@retroboard/domain'

/** The public half a round publishes when it opens. */
export async function roundPub(ring: KeyRing, secret: Uint8Array, round: string): Promise<string> {
  return ring.pq
    ? toBase64Url((await roundHybridKeyPair(secret, ring.roomId, round)).bundle)
    : toBase64Url((await roundKeyPair(secret, ring.roomId, round)).publicKey)
}

/** What the reveal publishes: the seed of the hybrid round key, or the private half of the X25519 one. */
export async function revealKey(ring: KeyRing, secret: Uint8Array, round: string): Promise<string> {
  return ring.pq
    ? toBase64Url(await roundSeedPq(secret, ring.roomId, round))
    : toBase64Url((await roundKeyPair(secret, ring.roomId, round)).privateKey)
}

export const sealTo = (ring: KeyRing, pub: string, voter: string, index: number): Promise<string> =>
  ring.pq ? sealCardPq(pub, ring.roomId, voter, index) : sealCard(pub, ring.roomId, voter, index)

export const openWith =
  (ring: KeyRing) =>
  (revealed: string, pub: string, voter: string, sealed: string): Promise<number | null> =>
    ring.pq ? openCardPq(revealed, ring.roomId, voter, sealed) : openCard(revealed, pub, ring.roomId, voter, sealed)
