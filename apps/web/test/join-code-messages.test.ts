import { describe, expect, it } from 'vitest'
import {
  commitBundle,
  commitKey,
  committedNumber,
  committedNumberPq,
  joinRoomId,
  openJoinMsg,
  sealJoinMsg,
  type JoinMsg,
} from '../app/utils/join-code'
import { openSealedFile, parseSealed, sealFile, unsealText } from '../app/utils/sealed-file'

const FAST = { id: 'pbkdf2-sha256', iterations: 600_000 } as const
const CODE = 'RB-7KQ2M9'
const round = async (m: JoinMsg) => openJoinMsg(CODE, await sealJoinMsg(CODE, await joinRoomId(CODE), m))

describe('every join message', () => {
  it('goes through the seal and back', async () => {
    const msgs: JoinMsg[] = [
      { t: 'knock2', n: 'n', c: 'c', name: 'Bo', cq: 'q' },
      { t: 'challenge', n: 'n', h: 'h', pq: true },
      { t: 'challenge', n: 'n', h: 'h' },
      { t: 'reveal', n: 'n', pub: 'p', bundle: 'b' },
      { t: 'reveal', n: 'n', pub: 'p' },
      { t: 'let', n: 'n', ct: 'x' },
      { t: 'deny', n: 'n' },
    ]
    for (const m of msgs) expect(await round(m)).toEqual(m)
  })
  it('drops what is malformed, of an unknown kind or not JSON', async () => {
    for (const bad of [
      { t: 'knock2', n: 'n' },
      { t: 'zzz', n: 'n' },
      { t: 'deny', n: 7 },
      { t: 'reveal', n: 'n', pub: 'p', bundle: 'x'.repeat(3000) },
    ])
      expect(await round(bad as never)).toBeNull()
    const env = { v: 1, room: await joinRoomId(CODE), id: 'i', hlc: 1 } as never
    expect(await openJoinMsg(CODE, { ...env, ct: 'not base64 !' })).toBeNull()
  })
  it('commits to keys and numbers', async () => {
    const pub = new Uint8Array(32).fill(1)
    const h = new Uint8Array(16).fill(2)
    expect(await commitKey(pub, 'n')).not.toBe(await commitKey(pub, 'm'))
    expect(await committedNumber(pub, h, 'n')).toMatch(/\d/)
    const bundle = new Uint8Array(64).fill(3)
    expect(await commitBundle(bundle, 'n')).not.toBe(await commitBundle(bundle, 'm'))
    expect(await committedNumberPq(bundle, h, 'n')).toMatch(/\d/)
  })
})

describe('sealed file', () => {
  it('round-trips, refuses a wrong passphrase, and reads plain text as it is', async () => {
    const env = await sealFile({ name: 'dir/a.txt', mime: 'text/plain', content: 'hello' }, 'pw', FAST)
    const parsed = parseSealed(env)!
    expect((await openSealedFile(parsed, 'pw'))!.name).toBe('a.txt')
    expect(await openSealedFile(parsed, 'no')).toBeNull()
    expect(await openSealedFile({ ...parsed, salt: '!' }, 'pw')).toBeNull()
    expect(await unsealText(env, 'pw')).toBe('hello')
    expect(await unsealText(env, 'no')).toBeNull()
    expect(await unsealText('plain', 'pw')).toBe('plain')
  })
  it('parses only a complete envelope', async () => {
    const env = JSON.parse(await sealFile({ name: 'a', mime: 'text/plain', content: new Uint8Array([1]) }, 'pw', FAST))
    expect(parseSealed('nope')).toBeNull()
    expect(parseSealed('null')).toBeNull()
    expect(parseSealed(JSON.stringify({ ...env, name: 1 }))).toBeNull()
    expect(parseSealed(JSON.stringify({ ...env, kdf: undefined }))).toBeNull()
    expect(parseSealed(JSON.stringify({ ...env, kdf: { bad: true } }))).toBeNull()
  })
})
