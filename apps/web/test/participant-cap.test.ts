import { afterEach, describe, expect, it } from 'vitest'
import { createBoardAs, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

describe('participant cap in the genesis (change board-creation-v2)', { timeout: 60_000 }, () => {
  it('a newcomer who finds the room above the cap leaves it and sees it is full; the members stay', async () => {
    world = new World()
    world.maxParticipants = 2
    const alice = await world.join('alice', { facilitator: true })
    await createBoardAs(world, alice)
    const bob = await world.join('bob')
    expect(await world.until(() => bob.status === 'open')).toBe(true)
    const carol = await world.join('carol')
    expect(await world.until(() => carol.roomFull)).toBe(true)
    expect(carol.status).toBe('closed')
    expect(alice.roomFull).toBe(false)
    expect(bob.roomFull).toBe(false)
    expect(bob.status).toBe('open')
  })

  it('a board without a cap admits everyone', async () => {
    world = new World()
    const alice = await world.join('alice', { facilitator: true })
    await createBoardAs(world, alice)
    const peers = [await world.join('bob'), await world.join('carol'), await world.join('dave')]
    expect(await world.until(() => peers.every((p) => p.status === 'open'))).toBe(true)
    expect(peers.some((p) => p.roomFull)).toBe(false)
  })
})
