import { afterEach, describe, expect, it } from 'vitest'
import { deriveFileKey, deriveFileKeyPq, seal, toBase64Url, utf8 } from '@retroboard/crypto'
import { BOARD_FILE_FORMAT, boardFileAad } from '@retroboard/protocol'
import type { KeyRing } from '@retroboard/domain'
import { createBoardAs, type Peer, World } from './sync-harness'

let world: World
let other: World | undefined
afterEach(() => {
  other?.dispose()
  other = undefined
  world?.dispose()
})

const ringOf = (w: World): KeyRing => ({
  roomId: w.roomId,
  roomKey: w.roomKey,
  ...(w.pq ? { pq: true as const } : {}),
  facilitatorSecret: w.facilitatorSecret,
})

async function exported(pq: boolean) {
  world = new World()
  world.pq = pq
  const alice = await world.join('alice', { facilitator: true })
  await createBoardAs(world, alice)
  alice.note('kept')
  await world.run(300)
  const text = (await alice.transport.exportBoardFile())!
  expect(text).toEqual(expect.any(String))
  return { alice, text }
}

/** A second device of the same room: it does not create the board, so a file is how it gets one. */
async function emptyDevice(): Promise<Peer> {
  const ring = ringOf(world)
  world.dispose()
  other = new World(ring)
  const p = await other.join('carol', { facilitator: true, creator: false })
  await other.until(() => p.status !== 'connecting')
  return p
}

const asAny = (p: Peer) =>
  p.transport as unknown as {
    deps: { contentKey: Uint8Array }
    ring: KeyRing
    importBoardFile(t: string): Promise<number | null>
  }

async function fileWith(p: Peer, inner: string, over: Record<string, unknown> = {}): Promise<string> {
  const t = asAny(p)
  const key = await (t.ring.pq ? deriveFileKeyPq : deriveFileKey)(t.deps.contentKey, t.ring.roomId)
  const ct = await seal(key, utf8(inner), utf8(boardFileAad(t.ring.roomId)))
  return JSON.stringify({
    format: BOARD_FILE_FORMAT,
    room: t.ring.roomId,
    ct: toBase64Url(ct),
    ...(t.ring.pq ? { ver: 2, suite: 1 } : {}),
    ...over,
  })
}

describe('board file export and import', { timeout: 60_000 }, () => {
  it('exports nothing for a board that is not known here', async () => {
    world = new World()
    const lonely = await world.join('lonely')
    expect(await lonely.transport.exportBoardFile()).toBeNull()
  })

  it('restores a classical board file on another device and ignores a second import', async () => {
    const { text } = await exported(false)
    expect(JSON.parse(text).ver).toBeUndefined()
    const carol = await emptyDevice()
    expect(await asAny(carol).importBoardFile(text)).toBeGreaterThan(0)
    expect(await other!.until(() => carol.notes.includes('kept'))).toBe(true)
    expect(await asAny(carol).importBoardFile(text)).toBe(0)
  })

  it('restores a post-quantum board file, and refuses a classical one on it', async () => {
    const { text, alice } = await exported(true)
    expect(JSON.parse(text)).toMatchObject({ ver: 2 })
    const classical = await fileWith(alice, '[]', { ver: undefined, suite: undefined })
    const carol = await emptyDevice()
    expect(await asAny(carol).importBoardFile(classical)).toBeNull()
    expect(await asAny(carol).importBoardFile(text)).toBeGreaterThan(0)
    expect(await asAny(carol).importBoardFile(await fileWith(carol, '[]', { suite: 9999 }))).toBeNull()
    expect(await asAny(carol).importBoardFile(await fileWith(carol, '[]', { ver: undefined }))).toBeNull()
    expect(await asAny(carol).importBoardFile(await fileWith(carol, '[]', { suite: undefined }))).toBeNull()
  })

  it('refuses a classical board a versioned file', async () => {
    const { alice } = await exported(false)
    expect(await asAny(alice).importBoardFile(await fileWith(alice, '[]', { ver: 2, suite: 1 }))).toBeNull()
  })

  it('refuses what is not a board file of this room', async () => {
    const { alice, text } = await exported(false)
    const a = asAny(alice)
    expect(await a.importBoardFile('not json')).toBeNull()
    expect(await a.importBoardFile('{"format":"nope"}')).toBeNull()
    expect(await a.importBoardFile(text.replace(a.ring.roomId, 'x'.repeat(22)))).toBeNull()
    expect(await a.importBoardFile(JSON.stringify({ ...JSON.parse(text), ct: '!!!' }))).toBeNull()
    expect(
      await a.importBoardFile(JSON.stringify({ ...JSON.parse(text), ct: toBase64Url(new Uint8Array(40)) })),
    ).toBeNull()
    expect(await a.importBoardFile(await fileWith(alice, 'not json'))).toBeNull()
    expect(await a.importBoardFile(await fileWith(alice, '{"a":1}'))).toBeNull()
  })

  it('imports its own file without adding anything', async () => {
    const { alice, text } = await exported(false)
    expect(await asAny(alice).importBoardFile(text)).toBe(0)
  })
})
