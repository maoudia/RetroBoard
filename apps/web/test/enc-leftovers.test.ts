import { afterEach, describe, expect, it } from 'vitest'
import { createBoardAs, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any -- the tests reach protected members of the transport
const inner = (p: Peer): Any => p.transport as unknown as Any

async function pair() {
  world = new World()
  const alice = await world.join('alice', { facilitator: true })
  await createBoardAs(world, alice)
  const bob = await world.join('bob', { p2p: false })
  expect(
    await world.until(() => [alice, bob].every((p) => p.status === 'open' && p.snapshot?.peers.length === 2)),
  ).toBe(true)
  return { alice, bob }
}

function overrideLedger(t: Any, over: Record<string, unknown>) {
  const real = t.log.ledger
  Object.defineProperty(t.log, 'ledger', { get: () => ({ ...real, ...over }), configurable: true })
}

describe('transport leftovers', { timeout: 120_000 }, () => {
  it('refuses an agent invitation when the facilitator link held is not a facilitator of the board', async () => {
    const { bob } = await pair()
    inner(bob).deps.facilitator = { publicKey: 'not-a-facilitator', sign: async () => 'x' }
    expect(await bob.transport.inviteAgent({ name: 'B', scopes: ['read'], maxIdeas: 1, minutes: 1 })).toBeNull()
  })

  it('shows and announces an empty name, and sends commands with one', async () => {
    const { alice, bob } = await pair()
    bob.transport.updateIdentity({ cid: 'c', name: '', showName: true })
    expect(bob.send({ t: 'chat.post', text: 'anon' })).toBe(true)
    await world.run(500)
    expect(alice.snapshot?.peers.some((p) => !p.me && p.name === null)).toBe(true)
    expect(bob.snapshot?.peers.find((p) => p.me)?.name).toBeNull()
  })

  it('labels a live frame of a connection it has no presence for as anonymous', async () => {
    const { alice } = await pair()
    const t = inner(alice)
    t.conns = [...t.conns, 'ghost']
    t.onLive({ t: 'cursor', conn: 'ghost', anchor: null, x: 1, y: 1, drag: false })
    expect(alice.cursors.at(-1)).toBe('null')
  })

  it('starts the full log without a mesh, and does nothing when one is under way', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    expect(t.mesh).toBeNull()
    t.startFull()
    expect(t.rebuilt).toBeNull()
    t.log.base = {}
    t.startFull()
    expect(t.rebuilt).not.toBeNull()
    t.startFull()
    clearTimeout(t.fullTimer)
    t.rebuilt = null
    t.log.base = null
  })

  it('reports replica state to the page in both directions, and ignores a late status change once closed', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const states: string[] = []
    t.handlers = { ...t.handlers, onReplica: (s: string) => states.push(s) }
    t.setReplica(true)
    t.setReplica(false)
    expect(states).toEqual(['failing', 'ok'])
    bob.close()
    t.setStatus('open')
    expect(bob.status).toBe('closed')
  })

  it('knows its role as a co-facilitator, a lead handed over, and a poker room opened as a board', async () => {
    const { alice, bob } = await pair()
    const b = inner(bob)
    overrideLedger(b, { lead: 'x', facilitators: [b.deps.session.publicKey] })
    expect(b.myRole()).toBe('co-facilitator')
    const a = inner(alice)
    overrideLedger(a, { lead: 'someone-else' })
    a.emit()
    expect(alice.snapshot?.access?.canManageRoles).toBe(true)
    overrideLedger(a, { kind: 'poker' })
    a.emit()
    a.emit()
    expect(alice.notices.filter((k) => k === 'poker-room')).toHaveLength(1)
    a.pokerNoticed = false
    a.deps.kind = 'poker'
    a.emit()
    expect(alice.notices.filter((k) => k === 'poker-room')).toHaveLength(1)
  })

  it('survives a failed queued job, a failed delete of the local copy and failing live sends', async () => {
    const { alice } = await pair()
    const t = inner(alice)
    t.enqueue(async () => {
      throw new Error('boom')
    })
    await t.queue
    t.enqueue(async () => {})
    await t.queue
    t.deps.replica.delete = async () => {
      throw new Error('gone')
    }
    t.forgetReplica()
    await world.run(50)
    expect(t.forgotten).toBe(true)
    t.sealLive = async () => {
      throw new Error('seal')
    }
    t.mesh = { linked: ['c9'], broadcastLive: () => {}, sendReliable: () => true }
    t.synced = true
    alice.transport.sendCursor!({ anchor: null, x: 1, y: 1, drag: false })
    alice.transport.sendFocus!({ column: null, note: null, typing: false })
    await t.onPeerOpen('c9')
    await world.run(50)
  })
})
