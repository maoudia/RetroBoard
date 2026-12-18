/**
 * Protocol v2 (change e2e-encrypted-rooms): the relay only sees envelopes.
 *
 *   Envelope (visible to the relay) = { v: 2, room, id, hlc, ct }
 *   ct = AES-GCM(contentKey, JSON(SignedEvent), aad = "2|room|id|hlc")
 *
 * Relay messages carry envelopes and connection ids, never board content.
 */
import * as v from 'valibot'
import {
  AGENT_MAX_IDEAS_LIMIT,
  AGENT_SCOPES,
  BUNDLE_RE,
  CURSOR_SCALE,
  KEY_RE,
  LIMITS,
  MIN_PARTICIPANTS,
  PHASE_KINDS,
  ROOM_ID_RE,
  HYBRID_EVENT_PROOF_CHARS,
  HYBRID_PROOF_CHARS,
  isIdentityKey,
} from '@retroboard/domain'
import { ESTIMATION_COMMAND_TAGS, EstimationCommandSchema } from './estimation'
import { POKER_COMMAND_TAGS, PokerCommandSchema } from './poker'
import { CommandSchema } from './v1'

export const PROTOCOL_VERSION = 2
export const EVENT_ID_RE = /^[0-9A-Za-z]{16,32}$/
const B64URL_RE = /^[A-Za-z0-9_-]+$/
/** Base64url of at most maxMessageBytes plus the hybrid proof an event may carry (ADR-0053) of ciphertext (4/3 expansion). */
const MAX_CT_CHARS = Math.ceil(((LIMITS.maxMessageBytes + 10_240) * 4) / 3)
/** Ring buffer and history page size on the relay. */
export const RELAY_BUFFER = 2_000
export const MAX_ENVELOPES_PER_MESSAGE = 200
/** Max WebSocket frame on protocol v2 (Cloudflare accepts 1 MiB). */
export const MAX_FRAME_BYTES = 256 * 1024
/** Memory budget of the relay ring buffer. */
export const RELAY_BUFFER_BYTES = 16 * 1024 * 1024

const Hlc = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(Number.MAX_SAFE_INTEGER))
const ConnId = v.pipe(v.string(), v.regex(/^[A-Za-z0-9]{8,16}$/))

export const EnvelopeSchema = v.strictObject({
  v: v.literal(PROTOCOL_VERSION),
  room: v.pipe(v.string(), v.regex(ROOM_ID_RE)),
  id: v.pipe(v.string(), v.regex(EVENT_ID_RE)),
  hlc: Hlc,
  ct: v.pipe(v.string(), v.regex(B64URL_RE), v.maxLength(MAX_CT_CHARS)),
})
export type Envelope = v.InferOutput<typeof EnvelopeSchema>

/** Additional authenticated data: binds the ciphertext to its room, id and clock. */
export const envelopeAad = (e: Pick<Envelope, 'v' | 'room' | 'id' | 'hlc'>): string =>
  `${e.v}|${e.room}|${e.id}|${e.hlc}`

const Envelopes = v.pipe(v.array(EnvelopeSchema), v.maxLength(MAX_ENVELOPES_PER_MESSAGE))

/**
 * Client -> relay. With the peer-to-peer mesh, the relay mostly carries `sig` (WebRTC set-up,
 * encrypted, to one connection) and `eph` presence. `pub` is the fallback for participants
 * who cannot open any direct link, and is buffered in memory for them.
 */
export const ClientFrameSchema = v.variant('t', [
  v.strictObject({ t: v.literal('pub'), envs: v.pipe(Envelopes, v.minLength(1)) }),
  v.strictObject({ t: v.literal('eph'), env: EnvelopeSchema }),
  v.strictObject({ t: v.literal('sig'), to: ConnId, env: EnvelopeSchema }),
])
export type ClientFrame = v.InferOutput<typeof ClientFrameSchema>

/** Relay -> client. */
export const RelayFrameSchema = v.variant('t', [
  v.strictObject({ t: v.literal('welcome'), conn: ConnId, peers: v.array(ConnId) }),
  v.strictObject({ t: v.literal('peers'), peers: v.array(ConnId) }),
  v.strictObject({ t: v.literal('hist'), envs: Envelopes, done: v.boolean() }),
  v.strictObject({ t: v.literal('env'), envs: Envelopes }),
  v.strictObject({ t: v.literal('eph'), env: EnvelopeSchema }),
  v.strictObject({ t: v.literal('sig'), from: ConnId, env: EnvelopeSchema }),
  /** The relay lost its buffer (eviction): peers republish what they hold. */
  v.strictObject({ t: v.literal('need') }),
  v.strictObject({ t: v.literal('err'), code: v.picklist(['invalid', 'too-large', 'rate', 'full', 'wrong-room']) }),
])
export type RelayFrame = v.InferOutput<typeof RelayFrameSchema>

const Key = v.pipe(v.string(), v.regex(KEY_RE))
/** Who signed: a classical key (43) or a hybrid identity (44, change post-quantum-encryption). */
const Identity = v.pipe(v.string(), v.check(isIdentityKey))
/** The proof of a hybrid signature, carried by the events and snapshots of a hybrid identity. */
const Proof = v.pipe(
  v.string(),
  v.regex(B64URL_RE),
  v.check((s) => s.length === HYBRID_PROOF_CHARS || s.length === HYBRID_EVENT_PROOF_CHARS),
)
const Name = v.nullable(v.pipe(v.string(), v.trim(), v.maxLength(LIMITS.displayName)))

const EventBodySchema = v.variant('t', [
  v.strictObject({
    t: v.literal('genesis'),
    roomId: v.pipe(v.string(), v.regex(ROOM_ID_RE)),
    facilitatorKey: Identity,
    kind: v.optional(v.literal('poker')),
    maxParticipants: v.optional(
      v.pipe(v.number(), v.integer(), v.minValue(MIN_PARTICIPANTS), v.maxValue(LIMITS.maxConnections)),
    ),
    sig: v.optional(v.picklist([2, 3])),
  }),
  v.strictObject({ t: v.literal('crypto.floor'), level: v.picklist([2, 3]) }),
  v.strictObject({ t: v.literal('cmd'), cmd: CommandSchema, name: Name, showName: v.boolean() }),
  v.strictObject({
    t: v.picklist([
      'role.delegate',
      'role.revoke',
      'role.handover',
      'role.claim',
      'participant.hide',
      'participant.unhide',
      'participant.remove',
    ]),
    key: Identity,
  }),
  v.strictObject({
    t: v.literal('participant.rename'),
    key: Identity,
    name: v.pipe(v.string(), v.maxLength(LIMITS.displayName)),
  }),
  v.strictObject({ t: v.literal('participant.self'), name: v.pipe(v.string(), v.maxLength(LIMITS.displayName)) }),
  v.strictObject({ t: v.literal('participant.kind'), kind: v.picklist(['human', 'agent']) }),
  v.strictObject({ t: v.literal('poker'), cmd: PokerCommandSchema }),
  v.strictObject({ t: v.literal('estimation'), cmd: EstimationCommandSchema }),
  v.strictObject({
    t: v.literal('agent.invite'),
    key: Key,
    name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(LIMITS.displayName)),
    scopes: v.pipe(v.array(v.picklist(AGENT_SCOPES)), v.minLength(1), v.maxLength(AGENT_SCOPES.length)),
    maxIdeas: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(AGENT_MAX_IDEAS_LIMIT)),
    exp: v.pipe(v.number(), v.integer(), v.minValue(0)),
  }),
  v.strictObject({ t: v.literal('agent.revoke'), key: Key }),
  v.strictObject({ t: v.literal('agent.extend'), key: Key, exp: v.pipe(v.number(), v.integer(), v.minValue(0)) }),
])

/** Plaintext inside a `pub` envelope. */
export const SignedEventSchema = v.strictObject({
  id: v.pipe(v.string(), v.regex(EVENT_ID_RE)),
  at: Hlc,
  author: Identity,
  body: EventBodySchema,
  sig: v.pipe(v.string(), v.regex(B64URL_RE), v.length(86)),
  pq: v.optional(Proof),
})

/** Tags of the event bodies and of the commands this version understands. */
const tagsOf = (
  options: readonly {
    readonly entries: {
      readonly t: { readonly type: string; readonly literal?: unknown; readonly options?: readonly unknown[] }
    }
  }[],
): ReadonlySet<string> =>
  new Set(
    options.flatMap((o) =>
      o.entries.t.type === 'literal' ? [o.entries.t.literal as string] : (o.entries.t.options as readonly string[]),
    ),
  )
const BODY_TAGS = tagsOf(EventBodySchema.options)
const COMMAND_TAGS = tagsOf(CommandSchema.options)

const unknownBodyEvent = <B extends v.GenericSchema>(body: B) =>
  v.strictObject({
    id: v.pipe(v.string(), v.regex(EVENT_ID_RE)),
    at: Hlc,
    author: Identity,
    body,
    sig: v.pipe(v.string(), v.regex(B64URL_RE), v.length(86)),
    pq: v.optional(Proof),
  })
/** The outline of a signed event whose body this version may not know: every key of the body is kept so the signature still checks. */
const UnknownCommandEventSchema = unknownBodyEvent(
  v.looseObject({ t: v.literal('cmd'), cmd: v.looseObject({ t: v.string() }), name: Name, showName: v.boolean() }),
)
const UnknownPokerEventSchema = unknownBodyEvent(
  v.looseObject({ t: v.literal('poker'), cmd: v.looseObject({ t: v.string() }) }),
)
const UnknownEstimationEventSchema = unknownBodyEvent(
  v.looseObject({ t: v.literal('estimation'), cmd: v.looseObject({ t: v.string() }) }),
)
const UnknownTagEventSchema = unknownBodyEvent(v.looseObject({ t: v.string() }))

/** A signed event written by a version that has a body or a command this one lacks. The signature covers `body` as received. */
export type UnknownBodyEvent = v.InferOutput<typeof UnknownTagEventSchema>

export type ParsedEvent =
  | { readonly kind: 'known'; readonly event: v.InferOutput<typeof SignedEventSchema> }
  | { readonly kind: 'unknown'; readonly event: UnknownBodyEvent }

/**
 * An `agenda.set` whose only fault is a phase kind this version lacks was written by a newer version (a new kind is added by a facilitator, and the old
 * picklist would drop the event and let this client's agenda diverge): it is kept like any unknown event, and the notice tells the person to reload.
 */
function onlyNewPhaseKind(event: UnknownBodyEvent): boolean {
  const cmd = event.body.cmd as { t: string; phases?: unknown }
  if (cmd.t !== 'agenda.set' || !Array.isArray(cmd.phases)) return false
  let foreign = false
  const phases = (cmd.phases as { kind?: unknown }[]).map((p) => {
    if (typeof p?.kind !== 'string' || (PHASE_KINDS as readonly string[]).includes(p.kind)) return p
    foreign = true
    return { ...p, kind: 'write' }
  })
  // The same event with every foreign kind replaced by a known one is valid: the kind was the only fault.
  return (
    foreign && v.safeParse(SignedEventSchema, { ...event, body: { ...event.body, cmd: { ...cmd, phases } } }).success
  )
}

/**
 * Tells a signed event with a body this version cannot read ("unknown": keep it, pass it on, do not fold it) from an invalid one (null: drop it).
 * A body or command tag this version lacks is unknown; a known tag with fields that do not fit is invalid.
 * The signature is not checked here.
 */
export function parseEventOrUnknown(input: unknown): ParsedEvent | null {
  const known = v.safeParse(SignedEventSchema, input)
  if (known.success) return { kind: 'known', event: known.output }
  const command = v.safeParse(UnknownCommandEventSchema, input)
  if (command.success) {
    if (!COMMAND_TAGS.has(command.output.body.cmd.t)) return { kind: 'unknown', event: command.output }
    return onlyNewPhaseKind(command.output) ? { kind: 'unknown', event: command.output } : null
  }
  const poker = v.safeParse(UnknownPokerEventSchema, input)
  if (poker.success)
    return POKER_COMMAND_TAGS.has(poker.output.body.cmd.t) ? null : { kind: 'unknown', event: poker.output }
  const estimation = v.safeParse(UnknownEstimationEventSchema, input)
  if (estimation.success)
    return ESTIMATION_COMMAND_TAGS.has(estimation.output.body.cmd.t)
      ? null
      : { kind: 'unknown', event: estimation.output }
  const other = v.safeParse(UnknownTagEventSchema, input)
  return other.success && !BODY_TAGS.has(other.output.body.t) ? { kind: 'unknown', event: other.output } : null
}

/**
 * Plaintext inside a snapshot envelope (ADR-0037): the ledger folded up to a cut, signed by the facilitator key of the genesis.
 * The ledger is checked for its shape only here; what makes it trustworthy is the signature (application `verifySnapshot`).
 */
const LedgerShape = v.looseObject({
  roomId: v.pipe(v.string(), v.regex(ROOM_ID_RE)),
  facilitatorKey: v.nullable(Identity),
  lead: v.nullable(Identity),
  facilitators: v.array(Identity),
  hidden: v.array(Identity),
  removed: v.array(Identity),
  names: v.record(Identity, v.string()),
  selfNames: v.record(Identity, v.string()),
  agentKeys: v.optional(v.array(Key)),
  board: v.looseObject({
    notes: v.record(v.string(), v.unknown()),
    columns: v.array(v.unknown()),
    settings: v.looseObject({}),
  }),
  applied: v.pipe(v.number(), v.integer(), v.minValue(0)),
  recent: v.record(v.string(), v.array(v.number())),
})

/** Most events a snapshot covers. */
export const SNAPSHOT_MAX_EVENTS = 20_000

export const SnapshotSchema = v.strictObject({
  v: v.literal(1),
  fold: v.pipe(v.number(), v.integer(), v.minValue(0)),
  room: v.pipe(v.string(), v.regex(ROOM_ID_RE)),
  id: v.pipe(v.string(), v.regex(EVENT_ID_RE)),
  cut: v.strictObject({ at: Hlc, id: v.pipe(v.string(), v.regex(EVENT_ID_RE)) }),
  genesis: SignedEventSchema,
  ids: v.pipe(v.array(v.pipe(v.string(), v.regex(EVENT_ID_RE))), v.minLength(1), v.maxLength(SNAPSHOT_MAX_EVENTS)),
  ledger: LedgerShape,
  author: Identity,
  sig: v.pipe(v.string(), v.regex(B64URL_RE), v.length(86)),
  pq: v.optional(Proof),
})
export type SnapshotMessage = v.InferOutput<typeof SnapshotSchema>

/** Ciphertext of a snapshot: up to 4 MiB, base64url. */
export const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024
export const MAX_SNAPSHOT_CT_CHARS = Math.ceil((MAX_SNAPSHOT_BYTES * 4) / 3)
/** Characters of ciphertext per `snap` frame on a data channel (well under the 256 KB message limit). */
export const SNAP_CHUNK_CHARS = 16_000

export const MAX_SNAPSHOT_CHUNKS = Math.ceil(MAX_SNAPSHOT_CT_CHARS / SNAP_CHUNK_CHARS)

/** Envelope of a snapshot: the same header as an event envelope, a larger ciphertext. */
export const SnapshotEnvelopeSchema = v.strictObject({
  v: v.literal(PROTOCOL_VERSION),
  room: v.pipe(v.string(), v.regex(ROOM_ID_RE)),
  id: v.pipe(v.string(), v.regex(EVENT_ID_RE)),
  hlc: Hlc,
  ct: v.pipe(v.string(), v.regex(B64URL_RE), v.maxLength(MAX_SNAPSHOT_CT_CHARS)),
})
export type SnapshotEnvelope = v.InferOutput<typeof SnapshotEnvelopeSchema>

/**
 * Plaintext inside an `eph` envelope: who is behind a connection id.
 * Presence, cursor and focus ignore keys they do not know (deploy-safe-sessions): a newer client may add a field without hiding itself from older tabs.
 */
export const PresenceSchema = v.object({
  t: v.literal('presence'),
  conn: ConnId,
  name: Name,
  showName: v.boolean(),
  /** How the participant chose to appear (icon and name, name only, icon only, anonymous); unknown values are ignored by the reader. */
  look: v.optional(v.pipe(v.string(), v.maxLength(16))),
  /** Avatar hue chosen in the profile (display only). */
  hue: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(359))),
  /** Persona avatar id picked in the profile (display only); unknown ids are ignored by the reader. */
  persona: v.optional(v.pipe(v.string(), v.maxLength(16))),
  /** Session signing key, so peers can show roles. A hint only: rights come from the signed log. */
  key: v.optional(Identity),
  /** Facilitator public key when this browser holds the facilitator link (public: it is in the genesis). */
  fkey: v.optional(Identity),
  /** Older clients: no direct link, board events through the relay. Ignored since ADR-0024. */
  relayOnly: v.optional(v.boolean()),
  /** This participant holds the board (genesis known): it may be the one that re-seeds the relay. */
  ready: v.optional(v.boolean()),
  /** X25519 public key of this session (sealed hand-offs of a move to a fresh link are addressed to it). A hint only. */
  xkey: v.optional(Key),
  /** Hybrid key id (SHA-384 of the bundle) and the bundle itself, base64url, announced by a session of a post-quantum board (change post-quantum-encryption). A hint: the bundle is checked against the id before anything is sealed to it. */
  kid: v.optional(Key),
  bundle: v.optional(v.pipe(v.string(), v.regex(BUNDLE_RE))),
  /** This client knows `note.unpublish`: the menu offers it only when everyone present announces it (rolling update). A hint only. */
  unpublish: v.optional(v.literal(true)),
})
export type Presence = v.InferOutput<typeof PresenceSchema>

const AnchorId = v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{4,32}$/))
const Fraction = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(CURSOR_SCALE))

/** Plaintext inside an `eph` envelope: a pointer anchored to a column or note (never stored). */
export const CursorSchema = v.object({
  t: v.literal('cursor'),
  conn: ConnId,
  anchor: v.nullable(AnchorId),
  x: Fraction,
  y: Fraction,
  drag: v.boolean(),
  laser: v.optional(v.boolean()),
})
export type Cursor = v.InferOutput<typeof CursorSchema>

/** Plaintext inside an `eph` envelope: what a participant is looking at or working on. */
export const FocusSchema = v.object({
  t: v.literal('focus'),
  conn: ConnId,
  column: v.nullable(AnchorId),
  note: v.nullable(AnchorId),
  typing: v.boolean(),
  /** `note` is being edited in a composer (a mark for the others, never a board event). */
  editing: v.optional(v.literal(true)),
})
export type Focus = v.InferOutput<typeof FocusSchema>

/**
 * Plaintext inside an `eph` envelope: the facilitator moved the team to a fresh link (facilitator-moderation, ADR-0035).
 * `ct` is sealed to one participant's X25519 key and holds the new link and the facilitator's signature over it: the old
 * room key (which a removed participant still holds) opens this envelope, not `ct`. `to` is the recipient's connection.
 */
export const MovedSchema = v.strictObject({
  t: v.literal('room.moved'),
  conn: ConnId,
  to: ConnId,
  /** An upgrade of an old board to post-quantum (change post-quantum-encryption): `ct` is sealed to the hybrid key. Absent otherwise. */
  pq: v.optional(v.literal(true)),
  /** 2,000 for an X25519 hand-off; a hybrid one adds a 1,568-byte ML-KEM ciphertext, and the hybrid signature of the lead (7,251 bytes of proof), so 20,000. */
  ct: v.pipe(v.string(), v.regex(B64URL_RE), v.maxLength(20_000)),
})
export type Moved = v.InferOutput<typeof MovedSchema>

/** The facilitator of an old board asks who can receive a post-quantum link: a peer answers with a presence that carries its hybrid key. */
export const PqAskSchema = v.strictObject({ t: v.literal('pq.ask'), conn: ConnId })
export const LiveSchema = v.variant('t', [PresenceSchema, CursorSchema, FocusSchema, MovedSchema, PqAskSchema])

/** The emoji a poker room lets a person throw (change scrum-poker, task 5.2): a fixed list, so a throw is a few bytes and nothing typed travels. */
export const THROW_EMOJI = ['\u{1F44F}', '\u{1F389}', '\u{1F914}', '\u{1F602}', '\u2764\uFE0F'] as const
/**
 * Plaintext inside an `eph` envelope of a poker room: an emoji thrown at the table. Live only: never in the log, never stored; the relay's budget of
 * live frames (`EPH_MAX`, 60 per window per socket) is its only limit. `key` is the seat of the sender, a hint for the name shown.
 */
export interface Throw {
  readonly t: 'throw'
  readonly key: string
  readonly emoji: (typeof THROW_EMOJI)[number]
}
/** The throw a plaintext says, or null for anything else (a plain check, not a schema: the entry chunk of the site carries this module). */
export function parseThrow(raw: unknown): Throw | null {
  const x = raw as Record<string, unknown> | null
  if (!x || Object.keys(x).length !== 3 || x.t !== 'throw') return null
  const { key, emoji } = x
  return typeof key === 'string' && KEY_RE.test(key) && (THROW_EMOJI as readonly unknown[]).includes(emoji)
    ? (x as unknown as Throw)
    : null
}

/** WebRTC set-up, inside an encrypted `sig` envelope: the relay never sees SDP or IP addresses. */
export const SignalSchema = v.strictObject({
  t: v.literal('sig'),
  from: ConnId,
  to: ConnId,
  kind: v.picklist(['offer', 'answer']),
  sdp: v.pipe(v.string(), v.maxLength(12_000)),
})
export type Signal = v.InferOutput<typeof SignalSchema>

/** Ids per `have` message on a data channel. */
export const HAVE_CHUNK = 400
/** Envelopes per `env` message on a data channel. */
export const PEER_ENV_CHUNK = 50

/**
 * Peer -> peer, on WebRTC data channels. The reliable channel carries the sync (`have` lists,
 * then the envelopes the other side lacks, then `synced`) and new board events; the unreliable
 * one carries `eph` (cursors, focus) with a hop count for forwarding in partial meshes.
 */
export const PeerFrameSchema = v.variant('t', [
  v.strictObject({
    t: v.literal('have'),
    ids: v.pipe(v.array(v.pipe(v.string(), v.regex(EVENT_ID_RE))), v.maxLength(HAVE_CHUNK)),
    done: v.boolean(),
  }),
  v.strictObject({ t: v.literal('env'), envs: v.pipe(Envelopes, v.maxLength(PEER_ENV_CHUNK)) }),
  v.strictObject({ t: v.literal('synced') }),
  /** A joiner with an empty log asks for a snapshot before its `have`; peers that do not know the frame ignore it (ADR-0037). */
  v.strictObject({ t: v.literal('snapreq') }),
  /** One chunk of a sealed snapshot (`i` of `n`): the ciphertext is the concatenation of the parts. */
  v.strictObject({
    t: v.literal('snap'),
    sid: v.pipe(v.string(), v.regex(EVENT_ID_RE)),
    hlc: Hlc,
    i: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(MAX_SNAPSHOT_CHUNKS - 1)),
    n: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_SNAPSHOT_CHUNKS)),
    part: v.pipe(v.string(), v.regex(B64URL_RE), v.maxLength(SNAP_CHUNK_CHARS)),
  }),
  v.strictObject({
    t: v.literal('eph'),
    env: EnvelopeSchema,
    hop: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3)),
  }),
])
export type PeerFrame = v.InferOutput<typeof PeerFrameSchema>
export type Live = v.InferOutput<typeof LiveSchema>

const parser =
  <S extends v.GenericSchema>(schema: S) =>
  (input: unknown): v.InferOutput<S> | null => {
    const r = v.safeParse(schema, input)
    return r.success ? r.output : null
  }
export const parseEnvelope = parser(EnvelopeSchema)
export const parseClientFrame = parser(ClientFrameSchema)
export const parseRelayFrame = parser(RelayFrameSchema)
export const parseSignedEvent = parser(SignedEventSchema)
export const parseSnapshot = parser(SnapshotSchema)
export const parseSnapshotEnvelope = parser(SnapshotEnvelopeSchema)
export const parsePresence = parser(PresenceSchema)
export const parseLive = parser(LiveSchema)
export const parseSignal = parser(SignalSchema)
export const parsePeerFrame = parser(PeerFrameSchema)

/**
 * Board file (.retro): every envelope of a board, encrypted once more with the file key
 * (HKDF(contentKey, roomId, "rb/file/v1")), aad = "retro/1|<room>". Restoring needs the link
 * (and the passcode when set); the file alone reveals nothing but the room id.
 */
export const BOARD_FILE_FORMAT = 'retro/1'
export const BoardFileSchema = v.strictObject({
  format: v.literal(BOARD_FILE_FORMAT),
  room: v.pipe(v.string(), v.regex(ROOM_ID_RE)),
  ct: v.pipe(v.string(), v.regex(B64URL_RE)),
  /** Post-quantum boards only (change post-quantum-encryption, 4.1): the file version and the suite id of the board's key schedule. Absent on old files. */
  ver: v.optional(v.literal(2)),
  suite: v.optional(v.number()),
})
export type BoardFile = v.InferOutput<typeof BoardFileSchema>
export const parseBoardFile = parser(BoardFileSchema)
export const parseEnvelopes = parser(v.pipe(v.array(EnvelopeSchema), v.maxLength(20_000)))
export const boardFileAad = (room: string): string => `${BOARD_FILE_FORMAT}|${room}`
