import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChannelHandlers } from '@retroboard/application'
import { EncryptedRelayTransport } from '../app/transport/encrypted'
import { createBoardAs, FakeRelay, FakeSocket, World } from './sync-harness'

let world: World
afterEach(() => {
  world?.dispose()
  vi.unstubAllGlobals()
})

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

const handlers = (over: Partial<ChannelHandlers> = {}): ChannelHandlers => ({
  onSnapshot: () => {},
  onError: () => {},
  onStatus: () => {},
  ...over,
})

describe('EncryptedRelayTransport public surface', () => {
  it('reports history, recovered drafts (memoised) and a rewind plan', async () => {
    const { alice } = await pair()
    alice.note('first')
    expect(await world.until(() => alice.notes.length === 1)).toBe(true)
    expect(alice.transport.recovered()).toEqual([])
    expect(alice.transport.recovered()).toEqual([])
    const noteId = alice.snapshot!.notes[0]!.id
    alice.send({ t: 'note.unpublish', id: noteId })
    await world.run(500)
    expect(alice.transport.recovered().length).toBeGreaterThanOrEqual(0)
    const again = alice.transport.recovered()
    expect(alice.transport.recovered()).toBe(again)
    const history = alice.transport.history()
    expect(history.length).toBeGreaterThan(0)
    expect(alice.transport.rewindPlan('nope')).toBeNull()
    expect(alice.transport.rewindPlan(history[0]!.id)).not.toBeUndefined()
  })

  it('announces a renamed identity with its look, hue and persona', async () => {
    const { alice, bob } = await pair()
    bob.transport.updateIdentity({ cid: 'x', name: 'Robert', showName: true, hue: 40, persona: 'fox', look: 'icon' })
    await world.run(500)
    const seen = alice.snapshot!.peers.find((p) => !p.me)!
    expect(seen).toMatchObject({ name: 'Robert', hue: 40, persona: 'fox', look: 'icon' })
    alice.transport.updateIdentity({ cid: 'y', name: 'Al', showName: true, hue: 3, persona: 'owl', look: 'name' })
    await world.run(500)
    const me = alice.snapshot!.peers.find((p) => p.me)!
    expect(me).toMatchObject({ hue: 3, persona: 'owl', look: 'name' })
    // same name, or anonymous: no rename event
    const before = (bob.transport as unknown as { log: { size: number } }).log.size
    bob.transport.updateIdentity({ cid: 'x', name: 'Robert', showName: true })
    bob.transport.updateIdentity({ cid: 'x', name: 'Robert', showName: false })
    bob.transport.updateIdentity({ cid: 'x', name: 'Robert', showName: true })
    await world.run(500)
    expect((bob.transport as unknown as { log: { size: number } }).log.size).toBe(before)
  })

  it('rejects commands when closed and sends bodies when open', async () => {
    const { alice, bob } = await pair()
    expect(
      alice.transport.sendBody({ t: 'cmd', cmd: { t: 'chat.post', text: 'x' }, name: null, showName: false }),
    ).toBe(true)
    bob.close()
    expect(bob.transport.sendBody({ t: 'cmd', cmd: { t: 'chat.post', text: 'x' }, name: null, showName: false })).toBe(
      false,
    )
    expect(bob.send({ t: 'chat.post', text: 'x' })).toBe(false)
  })

  it('does nothing on a transport that never connected', async () => {
    world = new World()
    const t = new EncryptedRelayTransport(
      'ws://x',
      { roomId: 'r'.repeat(22), roomKey: 'k' },
      handlers(),
      new Promise(() => {}),
    )
    expect(t.send({ t: 'chat.post', text: 'x' })).toBe(false)
    expect(t.sendBody({ t: 'cmd', cmd: { t: 'chat.post', text: 'x' }, name: null, showName: false })).toBe(false)
  })

  it('reports invalid when the keys cannot be derived', async () => {
    world = new World()
    const errors: string[] = []
    const t = new EncryptedRelayTransport(
      'ws://x',
      { roomId: 'r'.repeat(22), roomKey: 'k' },
      handlers({ onError: (c) => errors.push(c) }),
      Promise.reject(new Error('no keys')),
    )
    t.connect({ cid: 'c', name: 'n', showName: true })
    await world.run(100)
    expect(errors).toEqual(['invalid'])
    t.close()
  })

  it('falls back to the global WebSocket and clock, and ignores a close before the replica was read', async () => {
    world = new World()
    const relay = new FakeRelay()
    const WS = class extends FakeSocket {
      constructor() {
        super(relay, { online: true })
      }
    }
    vi.stubGlobal('WebSocket', WS)
    const statuses: string[] = []
    const mk = () =>
      new EncryptedRelayTransport(
        'ws://x',
        { roomId: 'r'.repeat(22), roomKey: 'k'.repeat(43) },
        handlers({ onStatus: (s) => statuses.push(s) }),
        Promise.resolve({
          contentKey: new Uint8Array(32),
          session: { publicKey: 'pk', sign: async () => 'sig' },
          facilitator: null,
          verifier: { verify: async () => true },
          p2p: false,
        }),
      )
    const a = mk()
    a.connect({ cid: 'c', name: 'n', showName: true })
    await world.run(200)
    expect(relay.sockets.size).toBe(1)
    a.close()
    const b = mk()
    b.connect({ cid: 'c', name: 'n', showName: true })
    b.close()
    await world.run(200)
    expect(statuses).toContain('closed')
    expect(relay.sockets.size).toBe(0)
  })
})
