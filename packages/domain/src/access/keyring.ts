/**
 * Access bounded context: who can read a board (room key) and who can steer it
 * (facilitator secret). Keys are opaque base64url strings here; the crypto package
 * turns them into bytes. Pure: no I/O, no URL API.
 *
 * Invitation fragment (never sent to the server, RFC 3986 section 3.5):
 *   participant: #r=<roomId>&k=<roomKey>
 *   facilitator: #r=<roomId>&k=<roomKey>&f=<facilitatorSecret>
 *   passcode:    &p=1 is appended when the board needs a passcode (the passcode itself never
 *                travels in a link; it is shared through another channel).
 *   cap:         &m=<n> is appended when the facilitator limited the participants (change board-creation-v2): the room id and
 *                the key are all a joiner has before it connects, so the relay learns the cap from its own link.
 *   moved board: &d=<signing room id> (ADR-0035): the room id event signatures are bound to, when the
 *                board moved to a fresh room. Long syntax only.
 * Post-quantum form (change post-quantum-encryption), for boards whose secrets are 256 bits (43 characters):
 *   participant: #q=<roomId 22><roomKey 43>
 *   facilitator: #q=<roomId 22><roomKey 43><facilitatorSecret 43>
 *   with the same optional &p=1, &m=<n> and &d=<signing room id> as the other syntaxes, and &s=2 when the facilitator signs with a hybrid identity. A `q` board is a post-quantum board: its content
 *   key is HKDF-SHA-384 under its own label and every hand-off to a participant is sealed to a hybrid key.
 * Compact form (ADR-0029), for boards whose secrets are 128 bits (22 characters):
 *   participant: #c=<roomId 22><roomKey 22>
 *   facilitator: #c=<roomId 22><roomKey 22><facilitatorSecret 22>
 * Boards made before it keep their 256-bit keys and their long links.
 * A bare #<roomId> is a legacy (protocol v1, unencrypted) link.
 */

import { isParticipantCap } from './plan'

export const ROOM_ID_RE = /^[A-Za-z0-9_-]{22,64}$/
/** 32 bytes in base64url without padding. */
export const KEY_RE = /^[A-Za-z0-9_-]{43}$/
/** 16 bytes in base64url without padding: the room key and facilitator secret of boards made since ADR-0029. */
export const SECRET128_RE = /^[A-Za-z0-9_-]{22}$/
/** A hybrid key bundle (1,602 bytes) in base64url: what a post-quantum board carries where an old board carries a 43-character key. */
export const BUNDLE_RE = /^[A-Za-z0-9_-]{2136}$/
/** A key as the wire and the fold accept it where a key is sealed to: a 32-byte key, or a hybrid bundle on a post-quantum board. */
export const isSealKey = (s: string): boolean => KEY_RE.test(s) || BUNDLE_RE.test(s)
/**
 * The identity of a hybrid signer (change post-quantum-encryption, group 2): 44 base64url characters of a 33-byte value. A classical verifier
 * refuses it by length, so a hybrid identity can never be downgraded to a classical signature.
 */
export const HYBRID_ID_RE = /^A[g-v][A-Za-z0-9_-]{42}$/
export const isHybridId = (s: string): boolean => HYBRID_ID_RE.test(s)
/** The identity of an event signer on a board that signs events hybrid (ADR-0053): the same shape, another prefix byte. */
export const EVENT_ID_RE_HYBRID = /^A[w-z0-9_-][A-Za-z0-9_-]{42}$/
export const isEventSignerId = (s: string): boolean => EVENT_ID_RE_HYBRID.test(s)
/** Who signed something: a classical 43-character key or a hybrid identity (facilitator authority or event signer). */
export const isIdentityKey = (s: string): boolean =>
  KEY_RE.test(s) || HYBRID_ID_RE.test(s) || EVENT_ID_RE_HYBRID.test(s)
/** Characters of a hybrid signature proof in base64url (7,251 bytes: Ed25519 key, ML-DSA-87 key and signature). */
export const HYBRID_PROOF_CHARS = 9668
/** The same for an event signer (5,293 bytes: Ed25519 key, ML-DSA-65 key and signature). */
export const HYBRID_EVENT_PROOF_CHARS = 7058
const isSecret = (s: string): boolean => KEY_RE.test(s) || SECRET128_RE.test(s)
const COMPACT_RE = /^[A-Za-z0-9_-]+$/

export interface KeyRing {
  readonly roomId: string
  /** 256 bits (43 characters, boards made before ADR-0029) or 128 bits (22 characters). */
  readonly roomKey: string
  /** Present only for the facilitator (and delegated co-facilitators). Same size as the room key. */
  readonly facilitatorSecret?: string
  /** True when the content key also depends on a passcode. */
  readonly passcode?: boolean
  /** The most participants the facilitator allows (change board-creation-v2), from MIN_PARTICIPANTS to the relay's limit. Absent: the relay's limit. */
  readonly maxParticipants?: number
  /**
   * The room id that event signatures are bound to (ADR-0035). Absent: `roomId`. A board that moved to a fresh link keeps the
   * signing domain of its first room, so its events keep their signatures and authors.
   */
  readonly signRoomId?: string
  /**
   * True for a post-quantum board (a `q=` link, change post-quantum-encryption): 256-bit secrets, content key under HKDF-SHA-384, hybrid
   * hand-offs only. Absent for every board made before it, which keeps its keys and its syntax.
   */
  readonly pq?: true
  /**
   * 3 for a post-quantum board whose participants sign their events hybrid too (`&s=3`, ADR-0053). 2 for a post-quantum board whose facilitator signs with a hybrid identity (`&s=2`, change post-quantum-encryption, group 2): the genesis
   * must name a hybrid facilitator and a classical one is refused. Absent: the facilitator signs with Ed25519, as on every earlier board.
   */
  readonly sig?: 2 | 3
}

/** The room id events of this ring are signed for and verified against. */
export const signingRoom = (ring: Pick<KeyRing, 'roomId' | 'signRoomId'>): string => ring.signRoomId ?? ring.roomId

export type Invite =
  { readonly kind: 'encrypted'; readonly ring: KeyRing } | { readonly kind: 'legacy'; readonly roomId: string }

export const isFacilitatorRing = (ring: KeyRing): boolean => ring.facilitatorSecret !== undefined

/** The ring a participant receives: same room and key, never the facilitator secret. */
/**
 * The floor the link sets for a board's root of trust: on a `&s=2` board the genesis names a hybrid facilitator, and a genesis that names a
 * classical key is refused whoever signed it (change post-quantum-encryption). Everything else is untouched.
 */
export const meetsFloor = (
  ring: Pick<KeyRing, 'sig'>,
  body: { readonly t: string; readonly facilitatorKey?: string },
): boolean =>
  // Stryker disable next-line StringLiteral: the fallback only has to be a string that is not a hybrid identity
  ring.sig === undefined || body.t !== 'genesis' || isHybridId(body.facilitatorKey ?? '')

export const participantRing = ({
  roomId,
  roomKey,
  passcode,
  signRoomId,
  maxParticipants,
  pq,
  sig,
}: KeyRing): KeyRing => ({
  roomId,
  roomKey,
  ...(pq ? { pq } : {}),
  ...(sig ? { sig } : {}),
  ...(passcode ? { passcode } : {}),
  ...(maxParticipants !== undefined ? { maxParticipants } : {}),
  ...(signRoomId ? { signRoomId } : {}),
})

/**
 * The ring of a board moved to a fresh room (ADR-0035): the new room and key, the facilitator secret and passcode flag of the old
 * ring, and the signing domain of the room it leaves. `roomId` and `roomKey` come from the caller (random, 128 bits each).
 */
export const movedRing = (from: KeyRing, next: { roomId: string; roomKey: string }): KeyRing => ({
  roomId: next.roomId,
  roomKey: next.roomKey,
  ...(from.facilitatorSecret ? { facilitatorSecret: from.facilitatorSecret } : {}),
  ...(from.passcode ? { passcode: from.passcode } : {}),
  ...(from.maxParticipants !== undefined ? { maxParticipants: from.maxParticipants } : {}),
  signRoomId: signingRoom(from),
  ...(from.pq ? { pq: true as const } : {}),
  ...(from.sig ? { sig: from.sig } : {}),
})

/**
 * The ring of a board of an earlier version upgraded to post-quantum (change post-quantum-encryption, group 5): a move (ADR-0035) to a new room
 * under a 256-bit key. The facilitator secret and the signing room stay, so history, authors and votes verify as before; no `&s=2`, because the
 * genesis carried over was signed classically.
 */
export const upgradedRing = (from: KeyRing, next: { roomId: string; roomKey: string }): KeyRing => ({
  ...movedRing(from, next),
  pq: true,
})

// Stryker disable next-line StringLiteral: any role other than 'facilitator' means participant, so the default's text never matters
export function formatInvite(ring: KeyRing, role: 'participant' | 'facilitator' = 'participant'): string {
  if (!ROOM_ID_RE.test(ring.roomId) || !isSecret(ring.roomKey)) throw new Error('invalid key ring')
  const withSecret = role === 'facilitator'
  if (withSecret && (!ring.facilitatorSecret || !isSecret(ring.facilitatorSecret)))
    throw new Error('missing facilitator secret')
  if (ring.signRoomId !== undefined && !ROOM_ID_RE.test(ring.signRoomId)) throw new Error('invalid key ring')
  if (ring.maxParticipants !== undefined && !isParticipantCap(ring.maxParticipants)) throw new Error('invalid key ring')
  const tail = `${ring.signRoomId !== undefined ? `&d=${ring.signRoomId}` : ''}${ring.passcode ? '&p=1' : ''}${ring.maxParticipants !== undefined ? `&m=${ring.maxParticipants}` : ''}`
  const secret = withSecret ? ring.facilitatorSecret! : ''
  // A post-quantum board has its own positional syntax: 22 + 43 (+ 43) characters, the length of the value tells the role.
  if (ring.pq) {
    // The facilitator secret of an upgraded board is the 128-bit one it already had.
    if (ring.roomId.length !== 22 || !KEY_RE.test(ring.roomKey)) throw new Error('invalid key ring')
    return `q=${ring.roomId}${ring.roomKey}${secret}${tail}${ring.sig ? `&s=${ring.sig}` : ''}`
  }
  // Compact when every part has its fixed size (and nothing needs a label); anything else keeps the long, labelled form.
  if (
    ring.signRoomId === undefined &&
    ring.roomId.length === 22 &&
    SECRET128_RE.test(ring.roomKey) &&
    (!withSecret || SECRET128_RE.test(secret))
  )
    return `c=${ring.roomId}${ring.roomKey}${secret}${tail}`
  return `r=${ring.roomId}&k=${ring.roomKey}${withSecret ? `&f=${secret}` : ''}${tail}`
}

/**
 * Parses a location fragment (with or without the leading '#').
 * Returns null for anything malformed: links are untrusted input.
 * `isLegacyRoom` lets the caller accept extra legacy ids (local rooms).
 */
export function parseInvite(
  fragment: string,
  isLegacyRoom: (id: string) => boolean = (id) => ROOM_ID_RE.test(id),
): Invite | null {
  const raw = fragment.startsWith('#') ? fragment.slice(1) : fragment
  if (!raw.includes('=')) return isLegacyRoom(raw) ? { kind: 'legacy', roomId: raw } : null

  const fields = new Map<string, string>()
  for (const part of raw.split('&')) {
    const eq = part.indexOf('=')
    // Stryker disable next-line ConditionalExpression,EqualityOperator: a part with no usable name is refused below anyway, no field has that name or such a value
    if (eq <= 0) return null
    const name = part.slice(0, eq)
    if (fields.has(name)) return null
    fields.set(name, part.slice(eq + 1))
  }
  const p = fields.get('p')
  if (p !== undefined && p !== '1') return null
  const passcode = p ? { passcode: true } : {}
  const m = fields.get('m')
  if (m !== undefined && !/^\d{1,2}$/.test(m)) return null
  if (m !== undefined && !isParticipantCap(Number(m))) return null
  const cap = m !== undefined ? { maxParticipants: Number(m) } : {}
  const d = fields.get('d')
  if (d !== undefined && !ROOM_ID_RE.test(d)) return null
  const domain = d !== undefined ? { signRoomId: d } : {}

  const post = fields.get('q')
  if (post !== undefined) {
    for (const name of fields.keys()) if (!['q', 'p', 'm', 'd', 's'].includes(name)) return null
    // `s` names the signature profile of the facilitator; a value this version does not know is refused, never read as the classical one.
    const s = fields.get('s')
    if (s !== undefined && s !== '2' && s !== '3') return null
    // 65: participant; 108: facilitator with a 256-bit secret; 87: facilitator of an upgraded board, whose secret is 128-bit.
    if (!COMPACT_RE.test(post) || ![65, 87, 108].includes(post.length)) return null
    const facilitatorSecret = post.slice(65)
    return {
      kind: 'encrypted',
      ring: {
        roomId: post.slice(0, 22),
        roomKey: post.slice(22, 65),
        ...(facilitatorSecret ? { facilitatorSecret } : {}),
        pq: true,
        ...(s ? { sig: s === '3' ? (3 as const) : (2 as const) } : {}),
        ...passcode,
        ...cap,
        ...domain,
      },
    }
  }

  const compact = fields.get('c')
  if (compact !== undefined) {
    for (const name of fields.keys()) if (name !== 'c' && name !== 'p' && name !== 'm') return null
    if (!COMPACT_RE.test(compact) || (compact.length !== 44 && compact.length !== 66)) return null
    const facilitatorSecret = compact.slice(44)
    return {
      kind: 'encrypted',
      ring: {
        roomId: compact.slice(0, 22),
        roomKey: compact.slice(22, 44),
        ...(facilitatorSecret ? { facilitatorSecret } : {}),
        ...passcode,
        ...cap,
      },
    }
  }

  const roomId = fields.get('r')
  const roomKey = fields.get('k')
  const secret = fields.get('f')
  if (!roomId || !ROOM_ID_RE.test(roomId) || !roomKey || !isSecret(roomKey)) return null
  if (secret !== undefined && !isSecret(secret)) return null
  for (const name of fields.keys()) if (!['r', 'k', 'f', 'p', 'd', 'm'].includes(name)) return null
  return {
    kind: 'encrypted',
    ring: {
      roomId,
      roomKey,
      ...(secret === undefined ? {} : { facilitatorSecret: secret }),
      ...passcode,
      ...cap,
      ...domain,
    },
  }
}
