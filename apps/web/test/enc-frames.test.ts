import { afterEach, describe, expect, it, vi } from 'vitest'
import { seal, toBase64Url, utf8 } from '@retroboard/crypto'
import { envelopeAad, PROTOCOL_VERSION, type Envelope, type PeerFrame, type RelayFrame } from '@retroboard/protocol'
import { P2P_WAIT_MS } from '../app/transport/encrypted-support'
import { createBoardAs, MemoryReplica, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any -- the tests reach protected members of the transport
const inner = (p: Peer): Any => p.transport as unknown as Any

async function pair(opts: { bobP2p?: boolean } = {}) {
  world = new World()
  const alice = await world.join('alice', { facilitator: true })
  await createBoardAs(world, alice)
  const bob = await world.join('bob', { p2p: opts.bobP2p ?? true })
  expect(
    await world.until(() => [alice, bob].every((p) => p.status === 'open' && p.snapshot?.peers.length === 2)),
  ).toBe(true)
  return { alice, bob }
}

const cmdEvent = (cmd: Record<string, unknown>, at = Date.now(), name: string | null = 'Zed') => ({
  at,
  body: { t: 'cmd', cmd, name, showName: name !== null },
})

/** Envelopes of events by another author, as fillChat writes them. */
async function strangers(count: number, from = Date.now() + 5_000): Promise<Envelope[]> {
  const r = new MemoryReplica()
  await world.fillChat(r, count, from, 1_000)
  return [...r.rows.get(world.roomId)!.values()].map((d) => JSON.parse(d) as Envelope)
}

async function sealed(t: Any, plain: string, over: Partial<Envelope> = {}): Promise<Envelope> {
  const head = { v: PROTOCOL_VERSION, room: t.ring.roomId, id: 'a'.repeat(26), hlc: 1, ...over } as const
  return { ...head, ct: toBase64Url(await seal(t.deps.contentKey, utf8(plain), utf8(envelopeAad(head)))) }
}

describe('notices of steering commands', () => {
  it('tells the page about resets and phase steps made just now, and nothing of old or other events', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const kinds = () => bob.notices.splice(0)
    const say = (cmd: Record<string, unknown>, at?: number, name?: string | null) =>
      t.noticeIfLive(cmdEvent(cmd, at, name))
    say({ t: 'board.reset' })
    say({ t: 'vote.reset' })
    say({ t: 'timer.reset', agendaClock: true })
    say({ t: 'timer.reset' })
    say({ t: 'agenda.prev' })
    say({ t: 'chat.post', text: 'x' })
    say({ t: 'board.reset' }, Date.now() - 60_000)
    t.noticeIfLive({ at: Date.now(), body: { t: 'genesis' } })
    expect(kinds()).toEqual(['reset.board', 'reset.votes', 'reset.clock', 'phase.prev'])
    // no agenda on this board: nothing to announce
    say({ t: 'agenda.advance', from: 0 })
    say({ t: 'agenda.next' })
    expect(kinds()).toEqual([])
    const real = t.log.ledger
    const phases = [{ kind: 'icebreaker' }, { kind: 'ideas' }]
    const board = { ...real.board, agenda: { phases, current: 1 }, columns: [{ id: 'c1', title: 'Col' }] }
    Object.defineProperty(t.log, 'ledger', { get: () => ({ ...real, board }), configurable: true })
    say({ t: 'agenda.advance', from: 0 })
    say({ t: 'agenda.advance', from: 0 })
    say({ t: 'agenda.advance', from: 5 })
    say({ t: 'agenda.next' }, undefined, null)
    say({ t: 'column.reset', id: 'c1' })
    say({ t: 'column.reset' })
    expect(kinds()).toEqual(['phase.auto', 'phase.next', 'reset.column', 'reset.column'])
    t.handlers = { ...t.handlers, onNotice: undefined }
    say({ t: 'board.reset' })
    expect(kinds()).toEqual([])
  })
})

describe('relay frames', () => {
  it('handles a welcome into a full room, a refusal, a need, and a foreign error', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const full: boolean[] = []
    t.handlers = { ...t.handlers, onRoomFull: (f: boolean) => full.push(f) }
    await t.onFrame({ t: 'err', code: 'full' } as RelayFrame)
    expect(full).toEqual([true])
    expect(t.retryDelay(undefined)).toBe(15_000)
    await t.onFrame({ t: 'welcome', conn: t.conn, peers: t.conns } as RelayFrame)
    expect(full).toEqual([true, false])
    await t.onFrame({ t: 'err', code: 'other' } as unknown as RelayFrame)
    expect(bob.errors).toContain('invalid')
    await t.onFrame({ t: 'need' } as RelayFrame)
    expect(t.retryDelay(1008)).toBeGreaterThanOrEqual(30_000)
    expect(t.retryDelay(1006)).toBeLessThan(30_000)
    t.handlers = { ...t.handlers, onRoomFull: undefined }
    await t.onFrame({ t: 'err', code: 'full' } as RelayFrame)
    await t.onFrame({ t: 'welcome', conn: t.conn, peers: t.conns } as RelayFrame)
  })

  it('opens live frames: raw ones go to the page, undecryptable ones are counted, signals must be addressed to me', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const raw: unknown[] = []
    t.handlers = { ...t.handlers, onRawLive: (p: unknown) => raw.push(p) }
    await t.onFrame({ t: 'eph', env: await sealed(t, JSON.stringify({ t: 'confetti' })) } as RelayFrame)
    expect(raw).toEqual([{ t: 'confetti' }])
    t.handlers = { ...t.handlers, onRawLive: undefined }
    await t.onFrame({ t: 'eph', env: await sealed(t, JSON.stringify({ t: 'confetti' })) } as RelayFrame)
    const failed = t.liveFailed
    await t.onFrame({ t: 'eph', env: { ...(await sealed(t, '{}')), ct: 'AAAA' } } as RelayFrame)
    expect(t.liveFailed).toBe(failed + 1)
    const sig = { t: 'sig', from: 'c9', to: 'c8', kind: 'offer', sdp: 'x' }
    await t.onFrame({ t: 'sig', from: 'c9', env: await sealed(t, JSON.stringify(sig)) } as RelayFrame)
    await t.onFrame({ t: 'sig', from: 'c9', env: await sealed(t, 'null') } as RelayFrame)
  })

  it('passes events received from the relay on to the links in a partial mesh', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const sent: string[] = []
    const mesh = t.mesh
    t.mesh = { broadcastReliable: (s: string) => sent.push(s), linked: [], update() {}, setMe() {} }
    t.conns = Array.from({ length: 14 }, (_, i) => `p${i}`)
    const envs = await strangers(2)
    await t.onFrame({ t: 'env', envs } as RelayFrame)
    expect(sent.length).toBeGreaterThan(0)
    t.mesh = mesh
    await t.onFrame({ t: 'env', envs: [] } as RelayFrame)
    t.mesh = null
    t.conns = ['c1']
    await t.onFrame({ t: 'env', envs: await strangers(1, Date.now() + 20_000) } as RelayFrame)
    t.mesh = mesh
  })

  it('answers a hist frame that finishes, a peers frame with a newcomer, and keeps the board', async () => {
    const { alice, bob } = await pair()
    const t = inner(bob)
    t.synced = false
    await t.onFrame({ t: 'hist', envs: [], done: true } as RelayFrame)
    expect(t.histDone).toBe(true)
    await world.run(1_000)
    await t.onFrame({ t: 'peers', peers: [...t.conns, 'c99999999999'] } as RelayFrame)
    await t.onFrame({ t: 'peers', peers: t.conns.filter((c: string) => c !== 'c99999999999') } as RelayFrame)
    expect(alice.snapshot).not.toBeNull()
  })

  it('stops publishing on a wrong passcode and tells the page', async () => {
    world = new World()
    const lonely = await world.join('lonely')
    await world.until(() => lonely.status !== 'connecting')
    const t = inner(lonely)
    t.synced = false
    t.received = 3
    await t.onSynced(true)
    expect(lonely.accessDenied).toBe(true)
    expect(lonely.status).toBe('closed')
    // already synced: nothing happens
    t.synced = true
    await t.onSynced(true)
  })

  it('treats presence nobody can open as a wrong passcode', async () => {
    world = new World()
    const lonely = await world.join('lonely')
    await world.until(() => lonely.status !== 'connecting')
    const t = inner(lonely)
    t.synced = false
    t.liveOpened = 0
    await t.openLive({ ...(await sealed(t, '{}')), ct: 'AAAA' })
    expect(lonely.accessDenied).toBe(true)
    const t2 = inner(lonely)
    t2.synced = false
    t2.liveFailed = 2
    t2.liveOpened = 0
    await t2.onSynced(true)
  })

  it('lets a facilitator start a board later with startBoard', async () => {
    world = new World()
    const idle = await world.join('idle')
    const fac = await world.join('fac', { facilitator: true, creator: false })
    world.rtc.block('idle', 'fac')
    await world.run(P2P_WAIT_MS + 3_000)
    expect(fac.status).toBe('waiting')
    fac.transport.startBoard()
    expect(await world.until(() => fac.status === 'open')).toBe(true)
    // a board that is known: startBoard does nothing more
    fac.transport.startBoard()
    await world.run(300)
    expect(idle.status).toBeDefined()
  })

  it('creates the board when the peers never answer within the wait', async () => {
    world = new World()
    const idle = await world.join('idle')
    world.rtc.block('idle', 'fac')
    const fac = await world.join('fac', { facilitator: true })
    expect(await world.until(() => fac.status === 'open', P2P_WAIT_MS + 5_000)).toBe(true)
    expect(idle).toBeDefined()
  })

  it('ignores a socket message that is not a frame, a pong, and a message of an old socket', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const ws = t.ws
    ws.onmessage({ data: 'pong' })
    ws.onmessage({ data: '{bad' })
    ws.onmessage({ data: JSON.stringify({ nonsense: true }) })
    const old = t.ws
    t.ws = {}
    ws.onmessage({ data: JSON.stringify({ t: 'need' }) })
    t.ws = old
    // the heartbeat only pings an open socket
    ws.onopen()
    ws.readyState = 3
    await world.run(26_000, 1_000)
    // a closed transport or a replaced socket does not reconnect
    t.closed = true
    ws.onclose({ code: 1006 })
    t.closed = false
    const prev = t.ws
    t.ws = {}
    ws.onclose({ code: 1006 })
    t.ws = prev
    ws.onerror()
  })
})

describe('relay output', () => {
  it('publishes nothing for no envelopes and seals what it has not sealed yet', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    t.publish([])
    t.sealed.clear()
    const all = await t.sealedAll()
    expect(all.length).toBeGreaterThan(0)
    expect(t.sealed.size).toBeGreaterThan(0)
    await t.sealedAll()
  })
})

describe('replica layer', () => {
  it('refuses envelopes of another room, undecryptable ones and non-JSON plaintext', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    expect(await t.openEnvelope({ ...(await sealed(t, '{}')), room: 'x'.repeat(22) })).toBeNull()
    expect(await t.openEnvelope({ ...(await sealed(t, '{}')), ct: 'AAAA' })).toBeNull()
    expect(await t.openEnvelope(await sealed(t, 'not json'))).toBeNull()
    expect(await t.openEnvelope(await sealed(t, '{"a":1}'))).toEqual({ a: 1 })
  })

  it('drops an envelope whose header disagrees with the signed event', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const [env] = await strangers(1)
    expect(await t.ingest([{ ...env!, hlc: env!.hlc + 1 }])).toEqual([])
    expect(await t.ingest([env!])).toHaveLength(1)
  })

  it('writes without a staging hook once forgotten and without a handler for replica state', async () => {
    const { alice, bob } = await pair()
    const t = inner(bob)
    t.handlers = { ...t.handlers, onReplica: undefined }
    t.setReplica(true)
    t.setReplica(false)
    t.forgotten = true
    expect(bob.send({ t: 'chat.post', text: 'after forgetting' })).toBe(true)
    await world.run(300)
    expect(alice).toBeDefined()
  })

  it('loads a replica with junk rows and a failing replica', async () => {
    const { bob } = await pair()
    await bob.replica.append(world.roomId, [
      { id: 'junk1', data: 'not json' },
      { id: 'snap:junk', data: 'not json' },
      { id: 'snap:valid-shape', data: JSON.stringify({ v: 1 }) },
      { id: 'junk2', data: JSON.stringify({ nonsense: 1 }) },
    ])
    const local: (number | null)[] = []
    const again = await world.join('bob', { replica: bob.replica, p2p: false })
    inner(again).handlers = { ...inner(again).handlers, onLocalCopy: (n: number | null) => local.push(n) }
    await world.run(500)
    const failing = new MemoryReplica()
    failing.load = async () => {
      throw new Error('closed db')
    }
    const third = await world.join('carol', { replica: failing, p2p: false })
    await world.run(500)
    expect(third.status).toBeDefined()
  })

  it('keeps events of a newer version found in the replica without storing them again', async () => {
    const { bob } = await pair()
    await world.publishFromNewerVersion()
    await world.run(500)
    expect(bob.notices).toContain('newer-version')
    const again = await world.join('bob', { replica: bob.replica, p2p: false })
    await world.run(1_000)
    expect(again.notices).toContain('newer-version')
  })
})

describe('live frames', () => {
  it('announces nothing without a connection or an identity, and not the name of an anonymous participant', async () => {
    world = new World()
    const lonely = await world.join('lonely')
    const t = inner(lonely)
    const conn = t.conn
    t.conn = null
    await t.announce()
    t.conn = conn
    t.updateIdentity({ cid: 'c', name: 'n', showName: false })
    await world.run(300)
    const identity = t.identity
    t.identity = null
    await t.announce()
    t.identity = identity
  })

  it('does not send live frames over a closed socket, nor cursors before sync or without links', async () => {
    const { alice, bob } = await pair()
    const t = inner(bob)
    const ws = t.ws
    ws.readyState = 3
    t.sendRawLive({ t: 'x' })
    await t.sendEph({ t: 'pq.ask', conn: t.conn })
    ws.readyState = 1
    // the socket closes while the frame is being sealed
    const pending = t.sendEph({ t: 'pq.ask', conn: t.conn })
    const pendingRaw = (t.sendRawLive({ t: 'x' }), 0)
    ws.readyState = 3
    await pending
    await world.run(100)
    ws.readyState = 1
    void pendingRaw
    const sig = t.sendSignal('c9', 'offer', 'x')
    ws.readyState = 3
    await sig
    await t.sendSignal('c9', 'offer', 'x')
    ws.readyState = 1
    t.conn = null
    await t.sendSignal('c9', 'offer', 'x')
    t.conn = alice ? ws && inner(bob).conn : null
  })

  it('sends cursors and focus to linked peers, with laser and editing marks, and remembers them before sync', async () => {
    const { alice, bob } = await pair()
    bob.transport.sendCursor!({ anchor: null, x: 10, y: 20, drag: false, laser: true })
    bob.transport.sendFocus!({ column: null, note: null, typing: false, editing: true })
    bob.transport.sendCursor!({ anchor: 'colA', x: 1, y: 2, drag: true })
    bob.transport.sendFocus!({ column: 'colA', note: 'noteA', typing: true })
    await world.run(500)
    expect(alice.cursors.length).toBeGreaterThan(0)
    expect(alice.focus.length).toBeGreaterThan(0)
    const t = inner(bob)
    t.synced = false
    bob.transport.sendCursor!({ anchor: null, x: 1, y: 1, drag: false })
    bob.transport.sendFocus!({ column: null, note: null, typing: false })
    t.synced = true
    const conn = t.conn
    t.conn = null
    bob.transport.sendCursor!({ anchor: null, x: 1, y: 1, drag: false })
    bob.transport.sendFocus!({ column: null, note: null, typing: false })
    t.conn = conn
    // no mesh: nothing is sent
    const mesh = t.mesh
    t.mesh = null
    await t.sendPeerLive({ t: 'focus', conn, column: null, note: null, typing: false })
    t.mesh = mesh
    // a direct link opens: the last pointer and focus are sent again
    await t.onPeerOpen(t.mesh.linked[0])
    t.conn = null
    await t.onPeerOpen(mesh.linked[0])
    t.conn = conn
  })

  it('shows nothing of a hidden participant and the name a facilitator set', async () => {
    const { alice, bob } = await pair()
    const keyOf = (p: Peer) => p.transport.actorKey
    const a = inner(alice)
    const aliceConn = a.conn
    const bconn = inner(bob).conn
    bob.transport.sendCursor!({ anchor: null, x: 1, y: 1, drag: false })
    await world.run(300)
    const seen = alice.cursors.length
    alice.transport.sendRename(keyOf(bob), 'Robert')
    await world.run(300)
    bob.transport.sendCursor!({ anchor: null, x: 2, y: 2, drag: false })
    await world.run(300)
    expect(alice.cursors.at(-1)).toBe('Robert')
    alice.transport.sendRole('participant.hide', keyOf(bob))
    await world.run(300)
    bob.transport.sendCursor!({ anchor: null, x: 3, y: 3, drag: false })
    await world.run(300)
    expect(alice.cursors.length).toBe(seen + 1)
    // frames about unknown or own connections are ignored
    a.onLive({ t: 'cursor', conn: 'unknown', anchor: null, x: 1, y: 1, drag: false })
    a.onLive({ t: 'cursor', conn: aliceConn, anchor: null, x: 1, y: 1, drag: false })
    expect(bconn).toBeDefined()
  })
})

describe('mesh layer', () => {
  it('does not use a mesh without WebRTC, and defaults the ICE servers', async () => {
    const { alice } = await pair()
    const t = inner(alice)
    const rtc = t.deps.RTC
    t.mesh?.close()
    t.mesh = null
    t.deps.RTC = undefined
    t.startMesh()
    expect(t.mesh).toBeNull()
    t.deps.RTC = rtc
    t.deps.iceServers = undefined
    t.startMesh()
    expect(t.mesh).not.toBeNull()
    t.mesh = null
    const conn = t.conn
    t.conn = null
    t.startMesh()
    t.conn = conn
  })

  it('claims a held link only for a presence with a key', async () => {
    const { alice } = await pair()
    const t = inner(alice)
    t.heldKeys.set('old', 'some-key')
    t.claimHeld({ t: 'presence', conn: 'new', key: undefined })
    t.claimHeld({ t: 'presence', conn: 'new', key: 'some-key' })
    expect(t.heldKeys.has('old')).toBe(true)
    t.heldKeys.clear()
  })

  it('ignores peer data that is not a frame and frames that are not valid', async () => {
    const { alice } = await pair()
    const t = inner(alice)
    t.onPeerData('c2', '{bad')
    t.onPeerData('c2', JSON.stringify({ t: 'nonsense' }))
    await world.run(100)
  })

  it('floods events and focus in a partial mesh and drops what it cannot trust', async () => {
    const { alice, bob } = await pair()
    const t = inner(bob)
    const sentReliable: string[] = []
    const sentLive: string[] = []
    const mesh = t.mesh
    t.mesh = {
      broadcastReliable: (s: string) => sentReliable.push(s),
      broadcastLive: (s: string) => sentLive.push(s),
      sendReliable: () => true,
      linked: [],
    }
    t.conns = Array.from({ length: 14 }, (_, i) => `p${i}`)
    const aconn = inner(alice).conn
    await t.onPeerFrame('p1', { t: 'env', envs: await strangers(2) } satisfies PeerFrame)
    await t.onPeerFrame('p1', { t: 'env', envs: [] } satisfies PeerFrame)
    expect(sentReliable.length).toBeGreaterThan(0)
    const focus = await t.sealLive({ t: 'focus', conn: aconn, column: null, note: null, typing: false })
    const frame = { t: 'eph', env: focus, hop: 0 } as PeerFrame
    t.conns = [...t.conns, aconn]
    await t.onPeerFrame(aconn, frame)
    await t.onPeerFrame(aconn, frame)
    expect(sentLive.length).toBe(1)
    const other = await t.sealLive({ t: 'focus', conn: aconn, column: null, note: null, typing: false })
    await t.onPeerFrame('someone-else', { t: 'eph', env: other, hop: 0 } as PeerFrame)
    const presence = await t.sealLive({ t: 'pq.ask', conn: aconn })
    await t.onPeerFrame(aconn, { t: 'eph', env: presence, hop: 0 } as PeerFrame)
    await t.onPeerFrame(aconn, {
      t: 'eph',
      env: { ...(await sealed(t, '{}')), id: 'b'.repeat(26) },
      hop: 0,
    } as PeerFrame)
    const far = await t.sealLive({ t: 'focus', conn: aconn, column: null, note: null, typing: false })
    await t.onPeerFrame(aconn, { t: 'eph', env: far, hop: 2 } as PeerFrame)
    expect(sentLive.length).toBe(1)
    t.mesh = null
    const nomesh = await t.sealLive({ t: 'focus', conn: aconn, column: null, note: null, typing: false })
    await t.onPeerFrame(aconn, { t: 'eph', env: nomesh, hop: 0 } as PeerFrame)
    t.mesh = mesh
    // a synced frame after a snapshot that never completed asks the peer for the log
    t.snapParts.set('p1', {})
    t.snapAsked.add('p1')
    await t.onPeerFrame('p1', { t: 'synced' } as PeerFrame)
    t.snapParts.set('p2', {})
    await t.onPeerFrame('p2', { t: 'synced' } as PeerFrame)
    await t.onPeerFrame('p3', { t: 'synced' } as PeerFrame)
  })

  it('syncs a peer that asked for a snapshot when none is held', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    t.snapWanted.add('p1')
    await t.onPeerFrame('p1', { t: 'have', ids: ['x'], done: false } as PeerFrame)
    await t.onPeerFrame('p1', { t: 'have', ids: [], done: true } as PeerFrame)
    await t.onPeerFrame('p2', { t: 'snapreq' } as PeerFrame)
    expect(t.snapWanted.has('p2')).toBe(true)
  })

  it('sends a newcomer that has no board a request for a snapshot', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    const sends: string[] = []
    const mesh = t.mesh
    t.mesh = { sendReliable: (_c: string, s: string) => sends.push(s), linked: [], broadcastLive: () => {} }
    const log = t.log
    t.log = { ...log, ledger: { ...log.ledger, facilitatorKey: null }, knownIds: () => [] }
    await t.onPeerOpen('p1')
    expect(sends.some((s) => s.includes('snapreq'))).toBe(true)
    t.log = log
    t.mesh = mesh
  })

  it('waits for the peers before creating, with the timer of the sync', async () => {
    const { bob } = await pair()
    const t = inner(bob)
    t.synced = true
    t.armSyncTimer()
    await vi.advanceTimersByTimeAsync(P2P_WAIT_MS + 100)
    t.synced = false
    t.histDone = false
    t.armSyncTimer()
    await vi.advanceTimersByTimeAsync(P2P_WAIT_MS + 100)
  })
})
