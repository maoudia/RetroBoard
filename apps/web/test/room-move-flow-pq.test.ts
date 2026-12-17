import { afterEach, describe, expect, it } from 'vitest'
import {
  deriveContentKey,
  deriveContentKeyPq,
  fromBase64Url,
  open,
  toBase64Url,
  utf8,
  randomKey,
} from '@retroboard/crypto'
import { movedRing, type KeyRing } from '@retroboard/domain'
import { envelopeAad, parseLive } from '@retroboard/protocol'
import { MOVE_SETTLE_MS } from '../app/transport/encrypted'
import { createBoardAs, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())
const keyOf = (p: Peer) => p.transport.actorKey

/** The same team as the move test, on a post-quantum board: a 256-bit key, the SHA-384 content key, hybrid hand-offs. */
async function team() {
  world = new World({
    roomId: 'PqRoomIdPqRoomIdPqRoom',
    roomKey: toBase64Url(randomKey(32)),
    facilitatorSecret: toBase64Url(randomKey(32)),
    pq: true,
  })
  const alice = await world.join('alice', { facilitator: true })
  await createBoardAs(world, alice)
  const bob = await world.join('bob')
  const carol = await world.join('carol')
  expect(
    await world.until(() => [bob, carol].every((p) => p.status === 'open' && p.snapshot?.peers.length === 3)),
  ).toBe(true)
  alice.note('by alice')
  bob.note('by bob')
  expect(await world.until(() => world.converged() && alice.notes.length === 2)).toBe(true)
  // Presence (with the hybrid keys) reached everybody.
  expect(await world.until(() => alice.transport.beginMove(null) === 2)).toBe(true)
  return { alice, bob, carol }
}
const freshRing = (from: KeyRing): KeyRing =>
  movedRing(from, { roomId: 'NewRoomIdNewRoomIdNewR', roomKey: toBase64Url(new Uint8Array(32).fill(7)) })
const ringOf = () => ({
  roomId: world.roomId,
  roomKey: world.roomKey,
  facilitatorSecret: world.facilitatorSecret,
  pq: true as const,
})

describe('a post-quantum board in the transport', () => {
  it('encrypts under the SHA-384 content key and under no other', async () => {
    const { alice } = await team()
    const rows = [...(alice.replica.rows.get(world.roomId)?.values() ?? [])].map(
      (d) => JSON.parse(d) as { room: string; id: string; hlc: number; v: number; ct: string },
    )
    expect(rows.length).toBeGreaterThan(3)
    const pq = await deriveContentKeyPq(fromBase64Url(world.roomKey)!, world.roomId)
    const v1 = await deriveContentKey(fromBase64Url(world.roomKey)!, world.roomId)
    for (const env of rows) {
      expect(await open(pq, fromBase64Url(env.ct)!, utf8(envelopeAad(env)))).not.toBeNull()
      expect(await open(v1, fromBase64Url(env.ct)!, utf8(envelopeAad(env)))).toBeNull()
    }
  })

  it('announces the hybrid key id and bundle in presence, and no X25519 key', async () => {
    const { alice, bob } = await team()
    expect(bob.agreement.hybrid?.keyId).not.toBe(alice.agreement.hybrid?.keyId)
    expect(alice.agreement.hybrid?.keyId).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(alice.agreement.hybrid?.bundle).toHaveLength(2136)
    expect(
      parseLive({
        t: 'presence',
        conn: 'c0000000001',
        name: null,
        showName: false,
        kid: alice.agreement.hybrid!.keyId,
        bundle: alice.agreement.hybrid!.bundle,
      }),
    ).not.toBeNull()
  })

  it('sends the new link to the others sealed to their hybrid key, and not to the removed participant', async () => {
    const { alice, bob, carol } = await team()
    const ring = freshRing(ringOf())
    expect(alice.transport.sendRole('participant.remove', keyOf(carol))).toBe(true)
    expect(alice.transport.beginMove(keyOf(carol))).toBe(1)
    const moved = alice.transport.moveToFreshLink(keyOf(carol), ring)
    await world.run(MOVE_SETTLE_MS + 1_500)
    const result = await moved
    expect(result?.moved).toBe(1)
    expect(result?.hash.startsWith('q=')).toBe(true)
    expect(await world.until(() => bob.moved !== null)).toBe(true)
    expect(bob.moved?.ring).toEqual({ roomId: ring.roomId, roomKey: ring.roomKey, signRoomId: world.roomId, pq: true })
    expect(bob.moved?.hash).not.toContain(world.facilitatorSecret)
    expect(carol.moved).toBeNull()
    expect(await world.until(() => [alice, bob, carol].every((p) => p.snapshot?.settings.destroyed === true))).toBe(
      true,
    )
  })

  it('keeps the board in the new room under the new SHA-384 key', async () => {
    const { alice, bob, carol } = await team()
    const ring = freshRing(ringOf())
    alice.transport.sendRole('participant.remove', keyOf(carol))
    alice.transport.beginMove(keyOf(carol))
    const moved = alice.transport.moveToFreshLink(keyOf(carol), ring)
    await world.run(MOVE_SETTLE_MS + 1_500)
    await moved
    expect(await world.until(() => bob.moved !== null)).toBe(true)
    const newKey = await deriveContentKeyPq(fromBase64Url(ring.roomKey)!, ring.roomId)
    for (const p of [alice, bob]) {
      const rows = [...(p.replica.rows.get(ring.roomId)?.values() ?? [])].map(
        (d) => JSON.parse(d) as { room: string; id: string; hlc: number; v: number; ct: string },
      )
      expect(rows.length).toBeGreaterThan(3)
      for (const env of rows) expect(await open(newKey, fromBase64Url(env.ct)!, utf8(envelopeAad(env)))).not.toBeNull()
    }
    expect(carol.replica.rows.get(ring.roomId)).toBeUndefined()
  })
})
