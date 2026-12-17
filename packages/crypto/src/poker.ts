/**
 * Sealed cards with a key per round (change scrum-poker, ADR-0042, finding 2). The device that opens a round derives an X25519 pair for
 * it from its own secret; a voter seals the card to the public half; the reveal publishes the private half, which opens the ballots of
 * that round and no other. Primitives only (HKDF, X25519 sealing, AES-GCM); the board's `ballot.ts` is not changed.
 */
import { type Bytes, fromBase64Url, fromUtf8, toBase64Url, utf8 } from './bytes'
import { agreementKeyPair, hkdf, hkdf384, type KeyPair, openFrom, sealTo } from './primitives'
import { type HybridKeyPair, hybridKeyPair, keyIdOf, openHybrid, sealHybrid } from './kem'

/** A card record is the same length for every card: `c<deck index>` and space padding. */
export const CARD_RECORD_BYTES = 40
/** Highest deck index a card record carries (two digits). */
export const CARD_INDEX_MAX = 99

/** `X25519(HKDF(secret, salt = room id, info = "rb/poker/round/v1|<round>"))`: the same secret gives the same pair on any device. */
export async function roundKeyPair(secret: Uint8Array, room: string, round: string): Promise<KeyPair> {
  return agreementKeyPair(await hkdf(secret, utf8(room), utf8(`rb/poker/round/v1|${round}`)))
}

/** Binds a ballot to its room, its voter and its round key: a copy under another voter or into the next round does not open. */
const aadOf = (room: string, voter: string, roundPublic: string) => utf8(`rb/poker/v1|${room}|${voter}|${roundPublic}`)

/** The fixed-size plaintext of a card: `c<deck index>` and space padding. */
function cardRecord(index: number): Bytes {
  if (!Number.isInteger(index) || index < 0 || index > CARD_INDEX_MAX) throw new Error('invalid card')
  return utf8(`c${index}`.padEnd(CARD_RECORD_BYTES, ' '))
}

/** The deck index a decrypted record holds, or null for another size or content. */
function cardIndex(plain: Uint8Array | null): number | null {
  if (plain?.length !== CARD_RECORD_BYTES) return null
  const index = /^c(\d{1,2}) *$/.exec(fromUtf8(plain))?.[1]
  return index === undefined ? null : Number(index)
}

/** Seals the card at `index` of the deck to the round key; base64url, 134 characters. */
export async function sealCard(roundPublic: string, room: string, voter: string, index: number): Promise<string> {
  const key = fromBase64Url(roundPublic)
  if (!key) throw new Error('invalid card')
  return toBase64Url(await sealTo(key, cardRecord(index), aadOf(room, voter, roundPublic)))
}

/** The deck index inside a ballot, or null when the key is not the round's, or the ballot is another voter's or another round's. */
export async function openCard(
  roundPrivate: string,
  roundPublic: string,
  room: string,
  voter: string,
  sealed: string,
): Promise<number | null> {
  const secret = fromBase64Url(roundPrivate)
  const bytes = fromBase64Url(sealed)
  if (!secret || secret.length !== 32 || !bytes) return null
  // Another key than the round's opens nothing: the ballot was sealed to the round's public half, which is also in the AAD.
  return cardIndex(await openFrom(await agreementKeyPair(secret), bytes, aadOf(room, voter, roundPublic)))
}

/**
 * Hybrid round key of a post-quantum poker room (change post-quantum-encryption): the round seed is `HKDF-SHA-384(secret, room, "rb/poker/round/pq1|<round>")`,
 * the key pair is the hybrid pair of that seed, and the reveal publishes the 32-byte seed, which gives every participant the same pair and so opens the
 * ballots of that round and no other.
 */
export const roundSeedPq = (secret: Uint8Array, room: string, round: string): Promise<Uint8Array> =>
  hkdf384(secret, utf8(room), utf8(`rb/poker/round/pq1|${round}`), 32)
export const roundHybridKeyPair = async (secret: Uint8Array, room: string, round: string): Promise<HybridKeyPair> =>
  hybridKeyPair(await roundSeedPq(secret, room, round))

const aadPq = (room: string, voter: string, roundKeyId: string) => utf8(`rb/poker/pq1|${room}|${voter}|${roundKeyId}`)

/** Seals the card at `index` to the round bundle (base64url of the bundle bytes). */
export async function sealCardPq(roundBundle: string, room: string, voter: string, index: number): Promise<string> {
  const bundle = fromBase64Url(roundBundle)
  if (!bundle) throw new Error('invalid card')
  return toBase64Url(
    await sealHybrid(bundle, cardRecord(index), aadPq(room, voter, await keyIdOf(bundle)), 'rb/poker/card'),
  )
}

/** The deck index inside a ballot, or null when the seed is not the round's, or the ballot is another voter's or another round's. */
export async function openCardPq(
  roundSeed: string,
  room: string,
  voter: string,
  sealed: string,
): Promise<number | null> {
  const seed = fromBase64Url(roundSeed)
  const bytes = fromBase64Url(sealed)
  if (!seed || seed.length !== 32 || !bytes) return null
  const pair = await hybridKeyPair(seed)
  return cardIndex(await openHybrid(pair, bytes, aadPq(room, voter, pair.keyId), 'rb/poker/card'))
}
