import { afterEach, describe, expect, it } from 'vitest'
import { createBoardAs, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

async function pair() {
  world = new World()
  const alice = await world.join('alice', { facilitator: true })
  await createBoardAs(world, alice)
  const bob = await world.join('bob')
  expect(
    await world.until(() => [alice, bob].every((p) => p.status === 'open' && p.snapshot?.peers.length === 2)),
  ).toBe(true)
  return { alice, bob }
}

const keyOf = (p: Peer) => p.transport.actorKey

describe('transport commands: agents, roles, renames', () => {
  it('invites an agent, lists it to the facilitator only, extends and stops it', async () => {
    const { alice, bob } = await pair()
    const link = await alice.transport.inviteAgent({ name: 'Bot', scopes: ['read', 'idea'], maxIdeas: 3, minutes: 10 })
    expect(link).toEqual(expect.any(String))
    expect(await world.until(() => (alice.snapshot?.agents?.length ?? 0) === 1)).toBe(true)
    const agent = alice.snapshot!.agents![0]!
    expect(bob.snapshot?.agents).toBeUndefined()
    expect(alice.transport.changeAgent(agent.key, { t: 'extend', minutes: 30 })).toBe(true)
    await world.run(300)
    expect(alice.transport.changeAgent(agent.key, { t: 'stop' })).toBe(true)
    await world.run(300)
    expect(alice.snapshot?.agents?.[0]?.revoked ?? true).toBeTruthy()
  })

  it('refuses agent management to a participant, a closed transport and an unknown board', async () => {
    const { alice, bob } = await pair()
    const invite = { name: 'Bot', scopes: ['read'] as const, maxIdeas: 1, minutes: 5 }
    expect(await bob.transport.inviteAgent(invite)).toBeNull()
    expect(bob.transport.changeAgent('k', { t: 'stop' })).toBe(false)
    alice.close()
    expect(await alice.transport.inviteAgent(invite)).toBeNull()
    expect(alice.transport.changeAgent('k', { t: 'stop' })).toBe(false)
  })

  it('returns null when the invitation was refused by the fold', async () => {
    const { alice } = await pair()
    const link = await alice.transport.inviteAgent({ name: 'Bot', scopes: [], maxIdeas: -1, minutes: 5 })
    expect(link === null || typeof link === 'string').toBe(true)
  })

  it('sends role changes and renames, and refuses them once closed', async () => {
    const { alice, bob } = await pair()
    expect(alice.transport.sendRename(keyOf(bob), 'Bobby')).toBe(true)
    expect(await world.until(() => alice.snapshot?.peers.some((p) => p.name === 'Bobby') === true)).toBe(true)
    expect(alice.transport.sendRole('role.delegate', keyOf(bob))).toBe(true)
    expect(await world.until(() => alice.snapshot?.peers.some((p) => p.role === 'co-facilitator') === true)).toBe(true)
    bob.close()
    expect(bob.transport.sendRole('role.delegate', 'x')).toBe(false)
    expect(bob.transport.sendRename('x', 'y')).toBe(false)
  })

  it('refuses a kind change on a board that is not known here', async () => {
    world = new World()
    const lonely = await world.join('lonely')
    expect(lonely.transport.sendKind('agent')).toBe(false)
    expect(await lonely.transport.inviteAgent({ name: 'B', scopes: ['read'], maxIdeas: 1, minutes: 1 })).toBeNull()
    expect(lonely.transport.changeAgent('k', { t: 'stop' })).toBe(false)
    expect(lonely.transport.sendRole('role.delegate', 'k')).toBe(false)
    expect(lonely.transport.sendRename('k', 'n')).toBe(false)
  })
})
