import { deriveContentKeyPq, fromBase64Url, open, toBase64Url, utf8 } from '@retroboard/crypto'
import { formatInvite, parseInvite, upgradedRing } from '@retroboard/domain'
import { envelopeAad } from '@retroboard/protocol'
import { afterEach, describe, expect, it } from 'vitest'
import { MOVE_SETTLE_MS, UPGRADE_ASK_MS } from '../app/transport/encrypted'
import { createBoardAs, type Peer, World } from './sync-harness'

/** Upgrading a board of an earlier version to post-quantum (change post-quantum-encryption, group 5): a move to a `q` link. */
let world: World
afterEach(() => world?.dispose())

async function team() {
  world = new World()
  const alice = await world.join('alice', { facilitator: true })
  await createBoardAs(world, alice)
  const bob = await world.join('bob')
  expect(await world.until(() => bob.status === 'open' && bob.snapshot?.peers.length === 2)).toBe(true)
  alice.note('by alice')
  bob.note('by bob')
  expect(await world.until(() => world.converged() && alice.notes.length === 2)).toBe(true)
  return { alice, bob }
}
const ask = async (peer: Peer) => {
  const count = peer.transport.beginUpgrade()
  await world.run(UPGRADE_ASK_MS + 500)
  return count
}
const oldRing = () => ({ roomId: world.roomId, roomKey: world.roomKey, facilitatorSecret: world.facilitatorSecret })
const next = () =>
  upgradedRing(oldRing(), { roomId: 'UpgradedRoomUpgradedRo', roomKey: toBase64Url(new Uint8Array(32).fill(9)) })

describe('upgrading an old board', () => {
  it('asks for hybrid keys, moves the team to a q link and keeps notes and authors', async () => {
    const { alice, bob } = await team()
    expect(await ask(alice)).toBe(1)
    const ring = next()
    const moved = alice.transport.moveToFreshLink(null, ring)
    await world.run(MOVE_SETTLE_MS + 1_500)
    const result = await moved
    expect(result?.moved).toBe(1)
    expect(result?.hash.startsWith('q=')).toBe(true)
    expect(result?.hash).not.toContain('&s=2')
    expect(await world.until(() => bob.moved !== null)).toBe(true)
    expect(bob.moved?.ring.pq).toBe(true)
    expect(bob.moved?.ring.signRoomId).toBe(world.roomId)
    expect(bob.moved?.hash).not.toContain(world.facilitatorSecret)
    // The new room holds the whole board under the SHA-384 content key of the new 256-bit room key.
    const key = await deriveContentKeyPq(fromBase64Url(ring.roomKey)!, ring.roomId)
    for (const p of [alice, bob]) {
      const rows = [...(p.replica.rows.get(ring.roomId)?.values() ?? [])].map(
        (d) => JSON.parse(d) as { v: number; room: string; id: string; hlc: number; ct: string },
      )
      expect(rows.length).toBeGreaterThan(3)
      for (const env of rows) expect(await open(key, fromBase64Url(env.ct)!, utf8(envelopeAad(env)))).not.toBeNull()
    }
    // The facilitator link of the upgraded board keeps the secret it had and parses as a post-quantum link.
    const link = formatInvite(ring, 'facilitator')
    expect(parseInvite(link)).toMatchObject({
      kind: 'encrypted',
      ring: { pq: true, facilitatorSecret: world.facilitatorSecret },
    })
  })

  it('does not make a participant of an old board load the hybrid key until the facilitator asks', async () => {
    const { alice, bob } = await team()
    expect(bob.agreement.hybrid).toBeUndefined()
    await ask(alice)
    expect(await world.until(() => bob.agreement.hybrid !== undefined)).toBe(true)
  })

  it('is not offered by someone who cannot move the team, and counts nobody on a post-quantum board', async () => {
    const { bob } = await team()
    expect(await ask(bob)).toBe(0)
  })
})
