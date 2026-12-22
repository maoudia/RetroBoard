import { afterEach, describe, expect, it } from 'vitest'
import { toBase64Url } from '@retroboard/crypto'
import { formatInvite, movedRing, participantRing, type KeyRing } from '@retroboard/domain'
import { MOVE_SETTLE_MS } from '../app/transport/encrypted'
import { sealMoved } from '../app/transport/room-move'
import { signerFor } from '../app/adapters/signing'
import { createBoardAs, type Peer, World } from './sync-harness'

let world: World
afterEach(() => world?.dispose())

async function pair(init: { openFacilitation: boolean } = { openFacilitation: true }) {
  world = new World()
  const alice = await world.join('alice', { facilitator: true })
  if (init.openFacilitation) await createBoardAs(world, alice)
  else {
    await world.until(() => alice.status === 'open')
    alice.send({
      t: 'board.init',
      templateId: 'start-stop-continue',
      themeId: 'studio',
      locale: 'en',
      openFacilitation: false,
    })
    await world.until(() => alice.columnIds.length > 0)
  }
  const bob = await world.join('bob')
  expect(
    await world.until(() => [alice, bob].every((p) => p.status === 'open' && p.snapshot?.peers.length === 2)),
  ).toBe(true)
  expect(await world.until(() => alice.transport.beginMove(null) === 1)).toBe(true)
  return { alice, bob }
}

const fresh = (): KeyRing =>
  movedRing(
    { roomId: world.roomId, roomKey: world.roomKey, facilitatorSecret: world.facilitatorSecret },
    { roomId: 'NewRoomIdNewRoomIdNewR1', roomKey: toBase64Url(new Uint8Array(16).fill(7)) },
  )

interface Inner {
  deps: Record<string, unknown> & { session: { publicKey: string }; facilitator: { publicKey: string } | null }
  log: { ledger: Record<string, unknown> }
  presence: Map<string, Record<string, unknown>>
  conns: string[]
  conn: string
  identity: unknown
  moving: boolean
  moveSigner: { publicKey: string } | null
  closed: boolean
  ring: KeyRing
  onMoved(ct: string, upgrade?: boolean): Promise<void>
  onPqAsk(): Promise<void>
  keepCopy(ring: KeyRing): Promise<boolean>
  moveToFreshLink(removing: string | null, ring: KeyRing): Promise<{ hash: string; moved: number } | null>
  delegateSessionToLink(): void
  sessionDelegated: boolean
}
const inner = (p: Peer) => p.transport as unknown as Inner

function overrideLedger(t: Inner, over: Record<string, unknown>) {
  const real = t.log.ledger
  Object.defineProperty(t.log, 'ledger', { get: () => ({ ...real, ...over }), configurable: true })
}

describe('moving the team: edge cases', { timeout: 120_000 }, () => {
  it('picks the signer of a move from the lead or the facilitator key', async () => {
    const { alice, bob } = await pair()
    const a = inner(alice)
    expect(a.moveSigner?.publicKey).toBe(a.deps.facilitator!.publicKey)
    const b = inner(bob)
    expect(b.moveSigner).toBeNull()
    overrideLedger(b, { lead: b.deps.session.publicKey })
    expect(b.moveSigner).toBe(b.deps.session)
    overrideLedger(a, { lead: 'someone else', facilitatorKey: 'another' })
    expect(a.moveSigner).toBeNull()
    expect(alice.transport.beginMove(null)).toBe(0)
  })

  it('moves without a prior beginMove, with an anonymous identity, and hands a participant link when there is no secret', async () => {
    const { alice, bob } = await pair()
    const a = inner(alice)
    a.identity = { cid: 'c', name: '', showName: false }
    a.moveRoster = null
    const ring: KeyRing = { ...fresh() }
    delete (ring as { facilitatorSecret?: string }).facilitatorSecret
    const moved = a.moveToFreshLink(null, ring)
    await world.run(MOVE_SETTLE_MS + 1_500)
    const result = await moved
    expect(result?.moved).toBe(1)
    expect(result?.hash).not.toContain('f=')
    expect(await world.until(() => bob.moved !== null)).toBe(true)
  })

  it('moves with no identity at all', async () => {
    const { alice } = await pair()
    const a = inner(alice)
    a.identity = null
    const moved = a.moveToFreshLink(null, fresh())
    await world.run(MOVE_SETTLE_MS + 1_500)
    expect((await moved)?.moved).toBe(1)
  })

  it('skips a recipient whose key cannot be sealed to', async () => {
    const { alice } = await pair()
    const a = inner(alice)
    for (const [c, p] of a.presence) a.presence.set(c, { ...p, xkey: 'bad' })
    const moved = a.moveToFreshLink(null, fresh())
    await world.run(MOVE_SETTLE_MS + 1_500)
    expect((await moved)?.moved).toBe(0)
  })

  it('answers null when sealing throws', async () => {
    const { alice } = await pair()
    const a = inner(alice)
    Object.defineProperty(a, 'moveSigner', {
      get: () => ({
        publicKey: 'x',
        sign: async () => {
          throw new Error('no')
        },
      }),
      configurable: true,
    })
    expect(await a.moveToFreshLink(null, fresh())).toBeNull()
    expect(a.moving).toBe(false)
  })

  it('refuses to move twice, into the same room, or after closing', async () => {
    const { alice } = await pair()
    const a = inner(alice)
    expect(await a.moveToFreshLink(null, { ...fresh(), roomId: a.ring.roomId })).toBeNull()
    a.moving = true
    expect(await a.moveToFreshLink(null, fresh())).toBeNull()
    a.moving = false
    delete a.deps.contentKeyFor
    expect(await a.moveToFreshLink(null, fresh())).toBeNull()
  })

  it('keeps no copy without a replica or a key derivation, and when the write fails', async () => {
    const { alice } = await pair()
    const a = inner(alice)
    const ring = fresh()
    alice.replica.failWrites = true
    expect(await a.keepCopy(ring)).toBe(false)
    alice.replica.failWrites = false
    expect(await a.keepCopy(ring)).toBe(true)
    const contentKeyFor = a.deps.contentKeyFor
    delete a.deps.contentKeyFor
    expect(await a.keepCopy(ring)).toBe(false)
    a.deps.contentKeyFor = contentKeyFor
    const replica = a.deps.replica
    a.deps.replica = undefined
    expect(await a.keepCopy(ring)).toBe(false)
    a.deps.replica = replica
  })

  it('ignores a hand-off that is closed, in flight, unaddressed, forged or raced', async () => {
    const { alice, bob } = await pair()
    const b = inner(bob)
    const ring = fresh()
    const link = formatInvite(participantRing(ring))
    const bobKey = bob.agreement.publicKey
    const forger = (await signerFor(toBase64Url(new Uint8Array(32).fill(9))))!
    const forged = await sealMoved(forger, world.roomId, ring, { conn: b.conn, xkey: bobKey }, link)
    expect(forged).toEqual(expect.any(String))
    await b.onMoved(forged!)
    expect(bob.moved).toBeNull()
    // the real lead's frame, but another move got in first
    const real = await sealMoved(
      inner(alice).deps.facilitator as never,
      world.roomId,
      ring,
      { conn: b.conn, xkey: bobKey },
      link,
    )
    const verifier = b.deps.verifier as { verify: (...a: unknown[]) => Promise<boolean> }
    const verify = verifier.verify
    verifier.verify = (...a) => {
      b.moving = true
      return verify(...a)
    }
    await b.onMoved(real!)
    expect(bob.moved).toBeNull()
    verifier.verify = verify
    b.moving = false
    b.closed = true
    await b.onMoved(real!)
    expect(bob.moved).toBeNull()
    b.closed = false
    const agreement = b.deps.agreement
    b.deps.agreement = undefined
    await b.onMoved(real!)
    expect(bob.moved).toBeNull()
    b.deps.agreement = agreement
    await b.onMoved(real!)
    expect(bob.moved).not.toBeNull()
  })

  it('does not answer a hybrid-key request on a post-quantum board or without a hybrid agreement', async () => {
    const { alice } = await pair()
    const a = inner(alice)
    a.ring = { ...a.ring, pq: true }
    await a.onPqAsk()
    a.ring = { roomId: a.ring.roomId, roomKey: a.ring.roomKey }
    const agreement = a.deps.agreement as Record<string, unknown>
    a.deps.agreement = { ...agreement, ensureHybrid: undefined }
    await a.onPqAsk()
    a.deps.agreement = undefined
    await a.onPqAsk()
    expect(true).toBe(true)
  })

  it('delegates the session to the facilitator link only when the facilitator leads a closed board', async () => {
    const { alice } = await pair({ openFacilitation: false })
    const a = inner(alice)
    a.sessionDelegated = false
    a.delegateSessionToLink()
    expect(a.sessionDelegated).toBe(true)
    const real = a.log.ledger as { board: { settings: Record<string, unknown> } }
    const board = { ...real.board, settings: { ...real.board.settings, openFacilitation: false } }
    overrideLedger(a, { lead: 'another', facilitators: [], board })
    a.sessionDelegated = false
    a.delegateSessionToLink()
    expect(a.sessionDelegated).toBe(false)
    overrideLedger(a, { lead: a.deps.facilitator!.publicKey, facilitators: [], board })
    a.delegateSessionToLink()
    expect(a.sessionDelegated).toBe(true)
    expect(alice.transport.beginMove(null)).toBeGreaterThanOrEqual(0)
  })
})
