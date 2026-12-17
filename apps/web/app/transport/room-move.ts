/**
 * Move to a fresh link (change facilitator-moderation, ADR-0035), the parts that need no I/O.
 *
 * The facilitator sends each remaining participant one `room.moved` frame in the old room. The frame is encrypted with the
 * old room key like any live frame, so a removed participant (who still holds that key) can open the outside of it; what
 * matters is inside: the new link, sealed to the recipient's X25519 key with the existing `sealTo`, together with a signature
 * of the lead facilitator over the link, the recipient and the signing domain. Without the signature a removed person could
 * send the team to a room they control.
 */
import { bundleMatches, fromBase64Url, fromUtf8, sealHybrid, sealTo, toBase64Url, utf8 } from '@retroboard/crypto'
import type { SignerPort, VerifierPort } from '@retroboard/application'
import { type KeyRing, type Ledger, parseInvite, signingRoom } from '@retroboard/domain'
import type { Presence } from '@retroboard/protocol'

const INFO = 'rb/room-moved/v1'

/** The recipient's side of the sealing: its X25519 public key, and opening what was sealed to it. */
export interface SessionAgreement {
  readonly publicKey: string
  open(sealed: Uint8Array, aad: Uint8Array): Promise<Uint8Array | null>
  /** Makes the hybrid key when an old board is about to be upgraded; a post-quantum board has it from the start. */
  ensureHybrid?(): Promise<void>
  /** The hybrid key of this session (change post-quantum-encryption): present on a post-quantum board, where it replaces the X25519 key above. */
  readonly hybrid?: {
    /** SHA-384 id of the bundle (43 characters): what the participant announces and what the move signature names. */
    readonly keyId: string
    /** The bundle, base64url. */
    readonly bundle: string
    open(sealed: Uint8Array, aad: Uint8Array, purpose: string): Promise<Uint8Array | null>
  }
}

/** Role of the new-link hand-off in the hybrid seal. */
export const MOVED_PURPOSE = 'rb/room-moved'

/** What is sealed to a participant. */
interface MovedPayload {
  readonly link: string
  readonly by: string
  readonly sig: string
  readonly pq?: string
}

/** Bound to the old room, so a frame sealed in one room never means anything in another. */
const aadOf = (fromRoom: string): Uint8Array => utf8(`${INFO}|${fromRoom}`)

/** What the facilitator signs: the signing domain, the recipient and the link (the hash after `#`). */
export const movedMessage = (domain: string, recipientKey: string, link: string): string =>
  `${INFO}\n${domain}\n${recipientKey}\n${link}`

/** Who gets a frame: the participants present when the move started, never a removed, hidden or key-less one, never me. */
/** `xkey` is the recipient's X25519 key, or its hybrid key id on a post-quantum board, where `bundle` is the bundle it announced. */
export interface Recipient {
  readonly conn: string
  readonly xkey: string
  readonly bundle?: string
}

export function moveRecipients(
  ledger: Pick<Ledger, 'removed' | 'hidden'>,
  presence: ReadonlyMap<string, Presence>,
  roster: ReadonlySet<string>,
  me: { readonly conn: string | null; readonly key: string },
  removing: string | null,
  pq = false,
): Recipient[] {
  const out: Recipient[] = []
  for (const conn of roster) {
    const p = presence.get(conn)
    // A post-quantum board hands the link only to a hybrid key; an X25519-only participant is never a recipient (the floor of the board).
    const kid = pq ? p?.kid : p?.xkey
    if (!p || conn === me.conn || !p.key || !kid || (pq && !p.bundle) || p.key === me.key) continue
    if (p.key === removing || ledger.removed.includes(p.key) || ledger.hidden.includes(p.key)) continue
    out.push({ conn, xkey: kid, ...(pq ? { bundle: p.bundle } : {}) })
  }
  return out
}

/** One frame for one recipient: the ciphertext of its `room.moved` envelope. Null when the key is not a valid X25519 key. */
/** The payload of a hand-off: the link, who sends it and their signature over it (both halves when the sender is a hybrid identity). */
async function signedPayload(
  signer: SignerPort,
  domain: string,
  recipientKey: string,
  link: string,
): Promise<MovedPayload> {
  const message = movedMessage(domain, recipientKey, link)
  const proof = signer.proof
  return { link, by: signer.publicKey, sig: await signer.sign(message), ...(proof ? { pq: await proof(message) } : {}) }
}

export async function sealMoved(
  signer: SignerPort,
  fromRoom: string,
  ring: KeyRing,
  recipient: Recipient,
  link: string,
): Promise<string | null> {
  if (ring.pq) {
    // The bundle is checked against the id it was announced under before anything is sealed to it; no fallback to X25519.
    const bundle = recipient.bundle ? fromBase64Url(recipient.bundle) : null
    if (!bundle || !(await bundleMatches(bundle, recipient.xkey))) return null
    const payload = await signedPayload(signer, signingRoom(ring), recipient.xkey, link)
    return toBase64Url(await sealHybrid(bundle, utf8(JSON.stringify(payload)), aadOf(fromRoom), MOVED_PURPOSE))
  }
  const pub = fromBase64Url(recipient.xkey)
  if (!pub || pub.length !== 32) return null
  const payload = await signedPayload(signer, signingRoom(ring), recipient.xkey, link)
  return toBase64Url(await sealTo(pub, utf8(JSON.stringify(payload)), aadOf(fromRoom)))
}

export interface OpenedMove {
  readonly ring: KeyRing
  readonly hash: string
}

/**
 * A participant opens a frame addressed to it. Everything is checked; anything wrong is a null and leaves no trace:
 * sealed to my key for this room, signed by the lead of my ledger, a link to another room of the same signing domain,
 * for participants (no facilitator secret).
 */
export async function openMoved(
  me: SessionAgreement,
  verifier: VerifierPort,
  fromRoom: string,
  domain: string,
  leads: (key: string) => boolean,
  ct: string,
  pq = false,
): Promise<OpenedMove | null> {
  const sealed = fromBase64Url(ct)
  // On a post-quantum board only the hybrid key opens a hand-off; a session without one cannot be moved, and the new link must be post-quantum too.
  const plain =
    sealed &&
    (pq ? await me.hybrid?.open(sealed, aadOf(fromRoom), MOVED_PURPOSE) : await me.open(sealed, aadOf(fromRoom)))
  if (!plain) return null
  let payload: unknown
  try {
    payload = JSON.parse(fromUtf8(plain))
  } catch {
    return null
  }
  if (typeof payload !== 'object' || payload === null) return null
  const { link, by, sig, pq: proof } = payload as Partial<MovedPayload>
  if (typeof link !== 'string' || typeof by !== 'string' || typeof sig !== 'string' || !leads(by)) return null
  if (
    !(await verifier.verify(
      by,
      sig,
      movedMessage(domain, pq ? me.hybrid!.keyId : me.publicKey, link),
      typeof proof === 'string' ? proof : undefined,
    ))
  )
    return null
  const invite = parseInvite(link)
  if (invite?.kind !== 'encrypted') return null
  const { ring } = invite
  if (
    ring.signRoomId !== domain ||
    ring.roomId === fromRoom ||
    ring.facilitatorSecret !== undefined ||
    (pq && !ring.pq)
  )
    return null
  return { ring, hash: link }
}
