import { fromBase64Url, randomKey, toBase64Url, utf8 } from '@retroboard/crypto'
import { signedMessage, signEvent, verifyEvent, type SignedEvent } from '@retroboard/application'
import {
  formatInvite,
  HYBRID_EVENT_PROOF_CHARS,
  HYBRID_PROOF_CHARS,
  isEventSignerId,
  isHybridId,
  type KeyRing,
  meetsFloor,
  movedRing,
  parseInvite,
  participantRing,
} from '@retroboard/domain'
import { parseSignedEvent } from '@retroboard/protocol'
import { afterEach, describe, expect, it } from 'vitest'
import { createSessionSigner, ed25519Verifier, signerFor } from '../app/adapters/signing'
import { createBoardAs, type Peer, World } from './sync-harness'

/** Facilitator authority signed with a hybrid identity (change post-quantum-encryption, group 2): `&s=2` boards. */
const SECRET = toBase64Url(randomKey(32))
const ROOM = 'RoomRoomRoomRoomRoomRo'
const body = { t: 'genesis', roomId: ROOM, facilitatorKey: '' } as const
/** A copy of a base64url value with one character of its middle changed: never the same value, whatever it was. */
const flipped = (s: string): string => `${s.slice(0, 40)}${s[40] === 'A' ? 'B' : 'A'}${s.slice(41)}`
const draft = { id: '01HYBRIDAUTHORITY00000001', at: 1_000 }

describe('the hybrid facilitator identity', () => {
  it('is 44 characters, signs with both halves and verifies', async () => {
    const signer = (await signerFor(SECRET, true))!
    expect(isHybridId(signer.publicKey)).toBe(true)
    const event = await signEvent(signer, ROOM, { ...draft, body: { ...body, facilitatorKey: signer.publicKey } })
    expect(event.pq).toHaveLength(HYBRID_PROOF_CHARS)
    expect(parseSignedEvent(event)).not.toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, event)).not.toBeNull()
    // The stored event fits the message budget.
    expect(JSON.stringify(event).length).toBeLessThan(24_576)
  })
  it('is refused without the post-quantum half, with another event, or with a classical signature in its name', async () => {
    const signer = (await signerFor(SECRET, true))!
    const event = await signEvent(signer, ROOM, { ...draft, body: { ...body, facilitatorKey: signer.publicKey } })
    const { pq, ...stripped } = event
    expect(await verifyEvent(ed25519Verifier, ROOM, stripped as SignedEvent)).toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, { ...event, at: 2_000 })).toBeNull()
    expect(await verifyEvent(ed25519Verifier, 'OtherRoomOtherRoomOthe', event)).toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, { ...event, pq: `${pq!.slice(0, -2)}AA` })).toBeNull()
    const classical = await createSessionSigner({ get: () => null, set: () => {} })
    const forged = { ...event, sig: await classical.sign(signedMessage(ROOM, event)) }
    expect(await verifyEvent(ed25519Verifier, ROOM, forged)).toBeNull()
    expect(await ed25519Verifier.verify(signer.publicKey, event.sig, 'x', undefined)).toBe(false)
  })
  it('is stable for a secret and differs from the classical identity of the same secret', async () => {
    const a = (await signerFor(SECRET, true))!
    const b = (await signerFor(SECRET, true))!
    const classic = (await signerFor(SECRET))!
    expect(a.publicKey).toBe(b.publicKey)
    expect(classic.publicKey).toHaveLength(43)
    expect(classic.proof).toBeUndefined()
    expect(
      await verifyEvent(
        ed25519Verifier,
        ROOM,
        await signEvent(classic, ROOM, { ...draft, body: { ...body, facilitatorKey: classic.publicKey } }),
      ),
    ).not.toBeNull()
  })
})

describe('the floor of the link', () => {
  const ring: KeyRing = {
    roomId: ROOM,
    roomKey: toBase64Url(randomKey(32)),
    facilitatorSecret: SECRET,
    pq: true,
    sig: 2,
  }
  it('is written as &s=2, kept by participant and moved rings, and an unknown profile is refused', () => {
    const link = formatInvite(ring)
    expect(link.endsWith('&s=2')).toBe(true)
    expect(parseInvite(link)).toEqual({ kind: 'encrypted', ring: participantRing(ring) })
    expect(participantRing(ring).sig).toBe(2)
    expect(movedRing(ring, { roomId: 'NewRoomNewRoomNewRoomN', roomKey: ring.roomKey }).sig).toBe(2)
    expect(parseInvite(link.replace('&s=2', '&s=3'))).toEqual({
      kind: 'encrypted',
      ring: participantRing({ ...ring, sig: 3 }),
    })
    expect(formatInvite({ ...ring, sig: 3 }).endsWith('&s=3')).toBe(true)
    expect(movedRing({ ...ring, sig: 3 }, { roomId: 'NewRoomNewRoomNewRoomN', roomKey: ring.roomKey }).sig).toBe(3)
    expect(parseInvite(link.replace('&s=2', '&s=4'))).toBeNull()
    expect(parseInvite(`c=${ROOM}${'k'.repeat(22)}&s=2`)).toBeNull()
  })
  it('refuses a classical genesis only on an s=2 link', () => {
    const classical = { t: 'genesis', facilitatorKey: 'k'.repeat(43) }
    expect(meetsFloor({ sig: 2 }, classical)).toBe(false)
    expect(meetsFloor({}, classical)).toBe(true)
    expect(meetsFloor({ sig: 2 }, { t: 'genesis', facilitatorKey: `Ag${'x'.repeat(42)}` })).toBe(true)
    expect(meetsFloor({ sig: 2 }, { t: 'cmd' })).toBe(true)
  })
})

describe('the hybrid participant identity (ADR-0053)', () => {
  const store = (seed: string) => ({ get: () => seed, set: () => {} })
  const SEED = toBase64Url(randomKey(32))
  const note = { t: 'participant.self', name: 'n' } as const
  it('is 44 characters of its own profile, signs with both halves, and fits a frame', async () => {
    const signer = await createSessionSigner(store(SEED), true)
    expect(isEventSignerId(signer.publicKey)).toBe(true)
    expect(isHybridId(signer.publicKey)).toBe(false)
    const event = await signEvent(signer, ROOM, { ...draft, body: note })
    expect(event.pq).toHaveLength(HYBRID_EVENT_PROOF_CHARS)
    expect(parseSignedEvent(event)).not.toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, event)).not.toBeNull()
    expect(JSON.stringify(event).length).toBeLessThan(8_000)
  })
  it('keeps the classical identity of the same seed apart, and both verify', async () => {
    const hybrid = await createSessionSigner(store(SEED), true)
    const classic = await createSessionSigner(store(SEED))
    expect(classic.publicKey).toHaveLength(43)
    expect(hybrid.publicKey).not.toBe(classic.publicKey)
    expect((await createSessionSigner(store(SEED), true)).publicKey).toBe(hybrid.publicKey)
    expect(
      await verifyEvent(ed25519Verifier, ROOM, await signEvent(classic, ROOM, { ...draft, body: note })),
    ).not.toBeNull()
  })
  it('is refused without the post-quantum half, with another event, a flipped proof, or the proof of the other profile', async () => {
    const signer = await createSessionSigner(store(SEED), true)
    const event = await signEvent(signer, ROOM, { ...draft, body: note })
    const { pq, ...stripped } = event
    expect(await verifyEvent(ed25519Verifier, ROOM, stripped as SignedEvent)).toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, { ...event, at: 2_000 })).toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, { ...event, pq: flipped(pq!) })).toBeNull()
    const root = (await signerFor(SECRET, true))!
    const rootEvent = await signEvent(root, ROOM, { ...draft, body: note })
    expect(await verifyEvent(ed25519Verifier, ROOM, { ...event, pq: rootEvent.pq })).toBeNull()
    expect(await verifyEvent(ed25519Verifier, ROOM, { ...rootEvent, author: signer.publicKey })).toBeNull()
  })
  it('has a proof the wire accepts at its own length and at the facilitator length only', async () => {
    const signer = await createSessionSigner(store(SEED), true)
    const event = await signEvent(signer, ROOM, { ...draft, body: note })
    expect(parseSignedEvent({ ...event, pq: `${event.pq}A` })).toBeNull()
    expect(parseSignedEvent({ ...event, pq: event.pq!.slice(0, -1) })).toBeNull()
    expect(parseSignedEvent({ ...event, pq: 'A'.repeat(HYBRID_PROOF_CHARS) })).not.toBeNull()
  })
})

describe('a board whose participants are hybrid too', () => {
  let world: World
  afterEach(() => world?.dispose())
  it('converges for a facilitator and a participant who both sign with ML-DSA', async () => {
    world = new World({
      roomId: 'HybridRoomHybridRoomHy',
      roomKey: toBase64Url(randomKey(32)),
      facilitatorSecret: toBase64Url(randomKey(32)),
      pq: true,
      sig: 3,
    })
    const alice = await world.join('alice', { facilitator: true })
    await createBoardAs(world, alice)
    const bob = await world.join('bob')
    expect(await world.until(() => bob.status === 'open' && bob.snapshot !== undefined)).toBe(true)
    alice.note('by alice')
    bob.note('by bob')
    expect(await world.until(() => world.converged() && bob.notes.length === 2)).toBe(true)
    expect(bob.notes).toEqual(['by alice', 'by bob'])
    // The genesis declared the profile, and a participant reads it from the board, not from the link.
    expect(bob.snapshot?.floor).toBe(3)
  })
})

describe('a board whose facilitator is hybrid', () => {
  let world: World
  afterEach(() => world?.dispose())
  const ringOf = () => ({
    roomId: 'HybridRoomHybridRoomHy',
    roomKey: toBase64Url(randomKey(32)),
    facilitatorSecret: toBase64Url(randomKey(32)),
    pq: true as const,
    sig: 2 as const,
  })

  it('converges for a participant who verifies the genesis and the facilitator commands with both halves', async () => {
    world = new World(ringOf())
    const alice = await world.join('alice', { facilitator: true })
    await createBoardAs(world, alice)
    const bob = await world.join('bob')
    expect(await world.until(() => bob.status === 'open' && bob.snapshot !== undefined)).toBe(true)
    alice.note('by alice')
    bob.note('by bob')
    expect(await world.until(() => world.converged() && bob.notes.length === 2)).toBe(true)
    const rows = [...(bob.replica.rows.get(world.roomId)?.values() ?? [])]
    expect(rows.length).toBeGreaterThan(2)
    expect(bob.notes).toEqual(['by alice', 'by bob'])
    expect(bob.snapshot?.floor).toBe(2)
  })

  it('shows nothing to a participant of an s=2 link when the genesis was signed classically', async () => {
    const ring = ringOf()
    // The same room and keys, created by a facilitator who signs classically (a link without &s=2)...
    const classicWorld = new World({ ...ring, sig: undefined })
    const alice = await classicWorld.join('alice', { facilitator: true })
    await createBoardAs(classicWorld, alice)
    alice.note('by alice')
    // A control: someone with the same classical link sees the board and the note.
    const carol = await classicWorld.join('carol')
    expect(await classicWorld.until(() => carol.notes.length === 1)).toBe(true)
    expect(carol.snapshot?.floor).toBeUndefined()
    // ...is not a board for someone whose link demands a hybrid facilitator.
    classicWorld.sig = 2
    const bob: Peer = await classicWorld.join('bob')
    await classicWorld.run(4_000)
    expect(bob.columnIds).toHaveLength(0)
    expect(bob.notes).toHaveLength(0)
    world = classicWorld
  })
})

describe('the message a classical signature covers is unchanged', () => {
  it('so old events still verify', () => {
    expect(signedMessage('r', { id: 'i', at: 1, author: 'a', body: { t: 'participant.self', name: 'n' } })).toBe(
      'rb/event/v1\nr\n{"at":1,"author":"a","body":{"name":"n","t":"participant.self"},"id":"i"}',
    )
    expect(fromBase64Url('AA')).not.toBeNull()
    expect(utf8('a')).toHaveLength(1)
  })
})
