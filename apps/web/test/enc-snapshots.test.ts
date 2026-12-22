import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LogBase, SignedSnapshot } from '@retroboard/application'
import { MAX_SNAPSHOT_CT_CHARS, type PeerFrame, type SnapshotEnvelope } from '@retroboard/protocol'
import { createBoardAs, MemoryReplica, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

const EVENTS = 450
const CFG = { every: 100, lagMs: 1_000 }
const lastLine = (p: Peer) => p.snapshot?.chat?.at(-1)?.text

interface Inner {
  deps: Record<string, unknown> & {
    facilitator: { publicKey: string; sign(m: string): Promise<string> } | null
    replica: unknown
  }
  log: {
    base: unknown
    size: number
    all(): unknown[]
    horizonMisses: unknown[]
    ledger: Record<string, unknown>
  }
  latest: { snap: SignedSnapshot; env: SnapshotEnvelope } | null
  rebuilt: unknown
  mesh: { broadcastReliable(t: string, except?: string): number } | null
  conns: string[]
  conn: string
  snapParts: Map<string, unknown>
  snapAsked: Set<string>
  snapWanted: Set<string>
  seenSnap: { add(id: string): boolean }
  snapCount: number
  snapTimer: unknown
  closed: boolean
  forgotten: boolean
  openSnapshot(env: SnapshotEnvelope): Promise<{ snap: SignedSnapshot; base: LogBase } | null>
  adopt(o: { snap: SignedSnapshot; base: LogBase }, env: SnapshotEnvelope): void
  resumeFromSnapshot(envs: SnapshotEnvelope[]): Promise<void>
  onSnapChunk(conn: string, f: Extract<PeerFrame, { t: 'snap' }>): Promise<void>
  onSnapshot(conn: string, env: SnapshotEnvelope): Promise<void>
  snapRefused(conn: string): void
  snapFrames(env: SnapshotEnvelope): string[]
  persistSnapshot(env: SnapshotEnvelope): void
  makeSnapshot(cfg: { every: number; lagMs: number }): Promise<void>
  scheduleSnapshot(): void
  ingest(envs: unknown[]): Promise<unknown[]>
  startFull(): void
  fillLog(): Promise<boolean>
  known: boolean
  sendHave(c: string): void
  exportBoardFile(): Promise<string | null>
}
/** Moves the clock until the promise settles: a wait on a fake timer must not depend on how fast the real work ran. */
async function settled<T>(p: Promise<T>): Promise<T> {
  let done = false
  void p.then(
    () => (done = true),
    () => (done = true),
  )
  await world.until(() => done, 60_000)
  return p
}
const inner = (p: Peer) => p.transport as unknown as Inner

/** A facilitator whose device holds a board of EVENTS chat lines, an hour old: it folds them and signs a snapshot. */
async function longBoard(): Promise<{ alice: Peer; from: number; last: number; replica: MemoryReplica }> {
  world = new World()
  world.relay.refusePub = true
  const replica = new MemoryReplica()
  const seed = { value: null }
  const first = await world.join('alice', { facilitator: true, replica, seed })
  await createBoardAs(world, first)
  await world.run(500)
  first.close()
  const from = Date.now() + 1_000
  const last = await world.fillChat(replica, EVENTS, from)
  vi.setSystemTime(last + 3_600_000)
  const alice = await world.join('alice', { facilitator: true, replica, seed, snapshot: CFG })
  expect(await world.until(() => lastLine(alice) === `line ${EVENTS - 1}`, 60_000)).toBe(true)
  await world.run(3_000)
  expect(inner(alice).latest).not.toBeNull()
  return { alice, from, last, replica }
}

async function joinFromSnapshot(name: string, opts: Parameters<World['join']>[1] = {}) {
  const peer = await world.join(name, opts)
  expect(await world.until(() => lastLine(peer) === `line ${EVENTS - 1}`, 30_000)).toBe(true)
  expect(inner(peer).log.base).toBeTruthy()
  return peer
}

describe('snapshot layer', { timeout: 300_000 }, () => {
  it('serves a snapshot to a joiner, and rebuilds the full log to export a file', async () => {
    const { alice } = await longBoard()
    const bob = await joinFromSnapshot('bob')
    const exporting = inner(bob).exportBoardFile()
    await world.run(6_000)
    const file = await settled(exporting)
    expect(file).toEqual(expect.any(String))
    await world.run(2_000)
    expect(inner(bob).log.base).toBeNull()
    expect(alice.notes).toEqual(bob.notes)
  })

  it('gives up exporting when no peer can send the history', async () => {
    await longBoard()
    const bob = await joinFromSnapshot('bob')
    for (const p of world.peers) if (p !== bob) p.close()
    const exporting = inner(bob).exportBoardFile()
    await world.run(21_000, 200)
    expect(await settled(exporting)).toBeNull()
  })

  it('moves a facilitator that holds only the tail once the full log is back, and not without peers', async () => {
    await longBoard()
    const carol = await joinFromSnapshot('carol', { facilitator: true, creator: false })
    const t = carol.transport as unknown as {
      moveToFreshLink(r: string | null, ring: unknown): Promise<unknown>
    }
    const ring = { roomId: 'NewRoomIdNewRoomIdNewR1', roomKey: 'x'.repeat(22), signRoomId: world.roomId }
    for (const p of world.peers) if (p !== carol) p.close()
    const moving = t.moveToFreshLink(null, ring)
    await world.run(21_000, 200)
    expect(await settled(moving)).toBeNull()
  })

  it('refuses garbage and resumes from the first snapshot that verifies', async () => {
    const { alice } = await longBoard()
    const good = inner(alice).latest!.env
    const bob = await world.join('bob', { p2p: false })
    await world.run(500)
    const b = inner(bob)
    const junk = { ...good, ct: 'AAAA' }
    expect(await b.openSnapshot(junk)).toBeNull()
    const head = { ...good, id: 'other-id' }
    expect(await b.openSnapshot(head)).toBeNull()
    const ring = (b as unknown as { ring: object }).ring
    ;(b as unknown as { ring: object }).ring = { ...ring, sig: 3 }
    expect(await b.openSnapshot(good)).toBeNull()
    ;(b as unknown as { ring: object }).ring = ring
    await b.resumeFromSnapshot([junk, { ...good, hlc: good.hlc - 1 }, { ...good, hlc: good.hlc + 5 }])
    expect(b.log.base).toBeNull()
    await b.resumeFromSnapshot([{ ...junk, hlc: 1 }, good])
    expect(b.log.base).toBeTruthy()
  })

  it('refuses snapshot chunks that do not fit and asks the link for the log instead', async () => {
    const { alice } = await longBoard()
    const bob = await world.join('bob')
    await world.run(500)
    const b = inner(bob)
    const frame = (over: Partial<Extract<PeerFrame, { t: 'snap' }>> = {}): Extract<PeerFrame, { t: 'snap' }> => ({
      t: 'snap',
      sid: 'abc',
      hlc: 1,
      i: 0,
      n: 3,
      part: 'AAAA',
      ...over,
    })
    b.snapAsked.add('x')
    await b.onSnapChunk('x', frame({ i: 1 }))
    expect(b.snapAsked.has('x')).toBe(false)
    await b.onSnapChunk('x', frame())
    expect(b.snapParts.has('x')).toBe(true)
    await b.onSnapChunk('x', frame({ i: 1, sid: 'zzz' }))
    expect(b.snapParts.has('x')).toBe(false)
    await b.onSnapChunk('x', frame())
    await b.onSnapChunk('x', frame({ i: 1, n: 4 }))
    expect(b.snapParts.has('x')).toBe(false)
    await b.onSnapChunk('x', frame())
    await b.onSnapChunk('x', frame({ i: 2 }))
    expect(b.snapParts.has('x')).toBe(false)
    await b.onSnapChunk('x', frame({ part: 'A'.repeat(MAX_SNAPSHOT_CT_CHARS + 1) }))
    expect(b.snapParts.has('x')).toBe(false)
    // a whole snapshot arriving in pieces is opened and verified
    const parts = inner(alice)
      .snapFrames(inner(alice).latest!.env)
      .map((f) => JSON.parse(f) as Extract<PeerFrame, { t: 'snap' }>)
    for (const f of parts) await b.onSnapChunk('x', f)
    expect(b.snapParts.has('x')).toBe(false)
  })

  it('keeps or drops a received snapshot by the genesis it is rooted in and by how new it is', async () => {
    const { alice } = await longBoard()
    const bob = await joinFromSnapshot('bob')
    const b = inner(bob)
    const env = inner(alice).latest!.env
    // a joiner that is asked for nothing and a board known here: nothing is adopted, the newest is kept
    b.snapAsked.add('x')
    await b.onSnapshot('x', env)
    expect(b.latest?.env.id).toBe(env.id)
    // a snapshot that fails verification is dropped, and a joiner that asked for it is told to ask for the log
    b.snapAsked.add('x')
    await b.onSnapshot('x', { ...env, ct: 'AAAA' })
    await b.onSnapshot('x', { ...env, ct: 'AAAA' })
    // not newer than the one held: kept as is
    const held = b.latest
    await b.onSnapshot('x', env)
    expect(b.latest).toBe(held)
    // a rebuilt log in progress: not adopted again
    b.snapAsked.add('x')
    b.rebuilt = {}
    await b.onSnapshot('x', env)
    b.rebuilt = null
    // newer but covering fewer events: not kept
    const keep = b.latest
    b.latest = { snap: { cut: { at: 0 }, ids: new Array(10 ** 6).fill('x') }, env } as never
    await b.onSnapshot('x', env)
    expect(b.latest!.snap.ids).toHaveLength(10 ** 6)
    b.latest = keep
    // no snapshot held yet: the first one received is kept
    b.latest = null
    await b.onSnapshot('x', env)
    expect(b.latest).not.toBeNull()
  })

  it('passes a snapshot on once in a partial mesh', async () => {
    const { alice } = await longBoard()
    const bob = await joinFromSnapshot('bob')
    const b = inner(bob)
    const env = inner(alice).latest!.env
    const sent: string[] = []
    const mesh = b.mesh!
    b.mesh = { broadcastReliable: (t) => (sent.push(t), 1) } as never
    b.conns = Array.from({ length: 14 }, (_, i) => `p${i}`)
    b.seenSnap.add('other')
    await b.onSnapshot('x', env)
    expect(sent.length).toBeGreaterThan(0)
    const n = sent.length
    await b.onSnapshot('x', env)
    expect(sent.length).toBe(n)
    b.mesh = null
    await b.onSnapshot('x', env)
    b.mesh = mesh
  })

  it('starts the full log when the held events lie before the cut', async () => {
    const { alice, from, replica } = await longBoard()
    void replica
    const early = new MemoryReplica()
    await world.fillChat(early, 3, from - 100_000, 10)
    const bob = await world.join('bob', { replica: early })
    expect(await world.until(() => lastLine(bob) === `line ${EVENTS - 1}`, 30_000)).toBe(true)
    await world.run(3_000)
    expect(alice.notes).toEqual(bob.notes)
  })

  it('stores an adopted snapshot, even when the write fails, and nothing once forgotten', async () => {
    const { alice } = await longBoard()
    const bob = await world.join('bob', { p2p: false })
    await world.run(500)
    const b = inner(bob)
    const env = inner(alice).latest!.env
    b.persistSnapshot(env)
    await world.run(100)
    expect(bob.replica.count(world.roomId)).toBeGreaterThan(0)
    bob.replica.failWrites = true
    b.persistSnapshot(env)
    await world.run(100)
    expect(bob.replicaState).toBe('failing')
    b.forgotten = true
    const before = bob.replica.count(world.roomId)
    bob.replica.failWrites = false
    b.persistSnapshot({ ...env, id: 'zzz' })
    await world.run(100)
    expect(bob.replica.count(world.roomId)).toBe(before)
    b.forgotten = false
    const replica = b.deps.replica
    b.deps.replica = undefined
    b.persistSnapshot(env)
    b.deps.replica = replica
  })

  it('signs a newer snapshot when events pile up, and waits for recent events to age', async () => {
    const { alice } = await longBoard()
    const a = inner(alice)
    // refused: closed, not a facilitator, key mismatch
    const fac = a.deps.facilitator
    a.deps.facilitator = null
    await a.makeSnapshot(CFG)
    a.deps.facilitator = { ...fac!, publicKey: 'other' }
    await a.makeSnapshot(CFG)
    a.deps.facilitator = fac
    // nothing to cut: the newest events are too recent, so it looks again later (once)
    const real = a.snapCount
    await a.makeSnapshot({ every: 100, lagMs: 10 ** 12 })
    expect(a.snapTimer).toBeDefined()
    await a.makeSnapshot({ every: 100, lagMs: 10 ** 12 })
    clearTimeout(a.snapTimer as never)
    a.snapTimer = undefined
    await a.makeSnapshot({ every: 100, lagMs: 4_000_000 })
    await vi.advanceTimersByTimeAsync(4_001_500)
    clearTimeout(a.snapTimer as never)
    a.snapTimer = undefined
    // nothing to cut and nothing recent
    a.snapCount = 10 ** 6
    await a.makeSnapshot(CFG)
    expect(a.snapTimer).toBeUndefined()
    a.snapCount = real
    // no genesis of this facilitator in the events held
    const all = a.log.all
    a.snapCount = 0
    a.log.all = () => []
    await a.makeSnapshot(CFG)
    a.log.all = all
    // closed while signing
    const sign = fac!.sign.bind(fac)
    fac!.sign = async (m) => {
      a.closed = true
      return sign(m)
    }
    await a.makeSnapshot(CFG)
    fac!.sign = sign
    a.closed = false
    // a real one, which the joiners then receive as a newer snapshot
    a.snapCount = 0
    await a.makeSnapshot(CFG)
    expect(a.snapCount).toBeGreaterThan(0)
    // a facilitator opened with a snapshot-based log does not sign
    const base = a.log.base
    a.log.base = {}
    await a.makeSnapshot(CFG)
    a.log.base = base
  })

  it('does not schedule a snapshot with a timer pending or once closed', async () => {
    const { alice } = await longBoard()
    const a = inner(alice)
    a.snapCount = 0
    a.snapTimer = 1
    a.scheduleSnapshot()
    a.snapTimer = undefined
    a.closed = true
    a.scheduleSnapshot()
    expect(a.snapTimer).toBeUndefined()
    a.closed = false
  })

  it('fills its log from a peer asked once the history is wanted, starting only once', async () => {
    await longBoard()
    const bob = await joinFromSnapshot('bob')
    const b = inner(bob)
    const filling = b.fillLog()
    await world.run(6_000)
    expect(await settled(filling)).toBe(true)
    b.startFull()
    expect(b.rebuilt).toBeNull()
  })
})
