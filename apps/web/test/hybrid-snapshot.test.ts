import {
  CHECKPOINT_EVERY,
  EventLog,
  type SignedEvent,
  type SignedSnapshot,
  signEvent,
  signSnapshot,
  snapshotMessage,
  verifySnapshot,
} from '@retroboard/application'
import { randomKey, toBase64Url } from '@retroboard/crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { createSessionSigner, ed25519Verifier, signerFor } from '../app/adapters/signing'

/**
 * The snapshot of a board whose facilitator is hybrid (change post-quantum-encryption, task 2.4, ADR-0037), with real signatures: the root of
 * trust is the hybrid genesis key, the events after it are signed by an event-profile participant, and everything a forger can try is refused.
 */
const ROOM = 'HybridSnapRoomHybridSn'
const OTHER = 'OtherSnapRoomOtherSnaP'
const SECRET = toBase64Url(randomKey(32))
const id = (n: number) => `01J${String(n).padStart(23, '0')}`
/** A copy of a base64url value with one character of its middle changed: never the same value, whatever it was. */
const flipped = (s: string): string => `${s.slice(0, 40)}${s[40] === 'A' ? 'B' : 'A'}${s.slice(41)}`
const seedStore = (seed: string) => ({ get: () => seed, set: () => {} })

let log: EventLog<SignedEvent>
let genesis: SignedEvent
let snap: SignedSnapshot
let facilitatorKey: string
let participantKey: string

beforeAll(async () => {
  const fac = (await signerFor(SECRET, true))!
  const alice = await createSessionSigner(seedStore(toBase64Url(randomKey(32))), true)
  facilitatorKey = fac.publicKey
  participantKey = alice.publicKey
  genesis = await signEvent(fac, ROOM, { id: id(1), at: 10, body: { t: 'genesis', roomId: ROOM, facilitatorKey } })
  log = new EventLog<SignedEvent>(ROOM)
  log.insert(genesis)
  for (let i = 1; i < CHECKPOINT_EVERY + 2; i++)
    log.insert(
      await signEvent(alice, ROOM, {
        id: id(i + 1),
        at: 10 + i * 250,
        body: { t: 'cmd', cmd: { t: 'chat.post', text: `line ${i}` }, name: null, showName: false },
      }),
    )
  snap = await signSnapshot(fac, ROOM, id(900_000), log.checkpointBefore(Number.MAX_SAFE_INTEGER, 0, 1)!, genesis)
}, 120_000)

const verdict = async (s: SignedSnapshot, room = ROOM) => {
  const v = await verifySnapshot(ed25519Verifier, room, s)
  return v.ok ? 'accepted' : v.reason
}

describe('a snapshot signed by the hybrid facilitator', () => {
  it('is signed with both halves by the key of the genesis, and accepted', async () => {
    expect(snap.author).toBe(facilitatorKey)
    expect(snap.pq).toBeDefined()
    expect(await verdict(snap)).toBe('accepted')
  })
  it('is refused without its post-quantum half, and with the proof of another message', async () => {
    const { pq: _pq, ...stripped } = snap
    expect(await verdict(stripped as SignedSnapshot)).not.toBe('accepted')
    const other = await signSnapshot(
      (await signerFor(SECRET, true))!,
      ROOM,
      id(900_001),
      log.checkpointBefore(Number.MAX_SAFE_INTEGER, 0, 1)!,
      genesis,
    )
    expect(await verdict({ ...snap, pq: other.pq })).not.toBe('accepted')
  })
  it('is refused when any signed field is changed: the ledger, the cut, the ids', async () => {
    expect(await verdict({ ...snap, id: id(900_002) })).not.toBe('accepted')
    expect(await verdict({ ...snap, cut: { ...snap.cut, at: snap.cut.at + 1 } })).not.toBe('accepted')
    expect(await verdict({ ...snap, ids: snap.ids.slice(1) })).not.toBe('accepted')
    expect(await verdict({ ...snap, ledger: { ...snap.ledger, facilitatorKey: participantKey } })).not.toBe('accepted')
  })
  it('is refused by anyone but the key of the genesis, whatever the strength of their own signature', async () => {
    const alice = await createSessionSigner(seedStore(toBase64Url(randomKey(32))), true)
    const byParticipant = await signSnapshot(
      alice,
      ROOM,
      id(900_003),
      log.checkpointBefore(Number.MAX_SAFE_INTEGER, 0, 1)!,
      genesis,
    )
    expect(await verdict(byParticipant)).not.toBe('accepted')
    const classical = await createSessionSigner(seedStore(toBase64Url(randomKey(32))))
    const byClassical = await signSnapshot(
      classical,
      ROOM,
      id(900_004),
      log.checkpointBefore(Number.MAX_SAFE_INTEGER, 0, 1)!,
      genesis,
    )
    expect(await verdict(byClassical)).not.toBe('accepted')
    const classicalFacilitator = (await signerFor(SECRET))!
    const byClassicalFacilitator = await signSnapshot(
      classicalFacilitator,
      ROOM,
      id(900_005),
      log.checkpointBefore(Number.MAX_SAFE_INTEGER, 0, 1)!,
      genesis,
    )
    expect(await verdict(byClassicalFacilitator)).not.toBe('accepted')
  })
  it('is not a snapshot of another room: a replay there is refused', async () => {
    expect(await verdict(snap, OTHER)).not.toBe('accepted')
    expect(snapshotMessage(snap)).toContain(ROOM)
  })
  it('is refused when its genesis is not signed by the key it names', async () => {
    const forgedGenesis = { ...genesis, sig: flipped(genesis.sig) }
    expect(await verdict({ ...snap, genesis: forgedGenesis })).not.toBe('accepted')
    const { pq: _pq, ...noProof } = genesis
    expect(await verdict({ ...snap, genesis: noProof as SignedEvent })).not.toBe('accepted')
  })
})
