import { afterEach, describe, expect, it } from 'vitest'
import { createBoardAs, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

const keyOf = (p: Peer) => p.transport.actorKey
const peerOf = (viewer: Peer, subject: Peer) => viewer.snapshot?.peers.find((p) => p.key === keyOf(subject))

/** Alice (facilitator) and Bob on one board. */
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

describe('a session worked through an agent (change agents-first-class)', () => {
  it('is badged for everybody once declared, and for nobody before', async () => {
    const { alice, bob } = await pair()
    expect(alice.snapshot?.peers.some((p) => p.kind)).toBe(false)
    expect(bob.transport.sendKind('agent')).toBe(true)
    expect(await world.until(() => peerOf(alice, bob)?.kind === 'agent' && peerOf(bob, bob)?.kind === 'agent')).toBe(
      true,
    )
    expect(peerOf(alice, alice)?.kind).toBeUndefined()
  })

  it('marks the ideas written during the session and not the ones before or after it', async () => {
    const { alice, bob } = await pair()
    bob.note('before')
    expect(bob.transport.sendKind('agent')).toBe(true)
    bob.note('during')
    alice.note('by alice')
    expect(await world.until(() => alice.notes.length === 3)).toBe(true)
    expect(bob.transport.sendKind('human')).toBe(true)
    bob.note('after')
    expect(await world.until(() => world.converged() && alice.notes.length === 4)).toBe(true)
    const marked = (p: Peer) => (p.snapshot?.notes ?? []).filter((n) => n.agent).map((n) => n.text)
    expect(marked(alice)).toEqual(['during'])
    expect(marked(bob)).toEqual(['during'])
    expect(await world.until(() => peerOf(alice, bob)?.kind === undefined)).toBe(true)
  })

  it('declaring the same kind again sends nothing new', async () => {
    const { alice, bob } = await pair()
    expect(bob.transport.sendKind('human')).toBe(true)
    bob.transport.sendKind('agent')
    expect(await world.until(() => peerOf(alice, bob)?.kind === 'agent')).toBe(true)
    const events = () => (bob.transport as unknown as { log: { size: number } }).log.size
    const before = events()
    expect(bob.transport.sendKind('agent')).toBe(true)
    await world.run(300)
    expect(events()).toBe(before)
    expect(bob.transport.sendKind('human')).toBe(true)
    await world.run(300)
    expect(events()).toBe(before + 1)
  })

  it('is refused on a closed transport', async () => {
    const { bob } = await pair()
    bob.close()
    expect(bob.transport.sendKind('agent')).toBe(false)
  })
})
