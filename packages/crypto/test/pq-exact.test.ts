import { hkdfSync, pbkdf2Sync } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ballotHybridKeyPair,
  type BallotContext,
  bundleMatches,
  concat,
  deriveContentKeyPq,
  deriveFileKeyPq,
  ensureHybridBackend,
  fromBase64Url,
  hkdf384,
  hybridKeyPair,
  keyIdOf,
  mlKemSelfTest,
  openBallotPq,
  openCardPq,
  openHybrid,
  roundHybridKeyPair,
  roundSeedPq,
  sealCardPq,
  sealHybrid,
  SUITES,
  toBase64Url,
  toHex,
  UnknownSuiteError,
  useMlKem,
  utf8,
} from '../src'

/** The exact labels, shapes and refusals of the post-quantum formats (change post-quantum-encryption): a change to any of them is a new version. */
const seed = Uint8Array.from({ length: 32 }, (_, i) => (i * 5 + 3) & 255)
const AAD = utf8('ctx')
afterEach(() => useMlKem(null))

const realBackend = async () => (await import('@noble/post-quantum/ml-kem.js')).ml_kem1024
type Backend = Awaited<ReturnType<typeof realBackend>>
const flip = (bytes: Uint8Array) => Uint8Array.from(bytes, (v, i) => (i === 0 ? v ^ 1 : v))

describe('the registry', () => {
  it('names every choice of pq1 and its sizes, and the refusal of another suite', () => {
    expect(SUITES[1]).toEqual({
      id: 1,
      name: 'pq1',
      kem: 'X25519 + ML-KEM-1024',
      aead: 'AES-256-GCM',
      hash: 'SHA-384',
      signature:
        'Ed25519 + ML-DSA-87 (facilitator authority), Ed25519 + ML-DSA-65 (events, when the genesis declares it)',
      sizes: { bundle: 1602, kemCiphertext: 1600, keyId: 32 },
    })
    const error = new UnknownSuiteError(9)
    expect([error.name, error.suite, error.message]).toEqual([
      'UnknownSuiteError',
      9,
      'unknown cryptographic suite 9: update the app',
    ])
  })
})

describe('the key schedule of a post-quantum board', () => {
  const key = Uint8Array.from({ length: 32 }, (_, i) => 255 - i)
  const room = 'room-abcdefghijklmnopqr'
  const sha384 = (ikm: Uint8Array, salt: string, info: Uint8Array) =>
    Buffer.from(hkdfSync('sha384', ikm, salt, info, 32)).toString('hex')
  it('derives the content key under rb/content/v2, with the passcode stretched after Unicode normalisation', async () => {
    expect(toHex(await deriveContentKeyPq(key, room))).toBe(sha384(key, room, utf8('rb/content/v2')))
    const stretch = pbkdf2Sync('Café '.normalize('NFKC'), room, 1000, 32, 'sha256')
    expect(toHex(await deriveContentKeyPq(key, room, 'Café ', 1000))).toBe(
      sha384(key, room, concat(utf8('rb/content/v2'), stretch)),
    )
  })
  it('derives the board file key under rb/file/v2', async () => {
    expect(toHex(await deriveFileKeyPq(key, room))).toBe(sha384(key, room, utf8('rb/file/v2')))
  })
})

describe('refusals of the hybrid KEM', () => {
  it('nothing matches a bundle that does not parse, even under its own hash', async () => {
    const junk = new Uint8Array(100).fill(7)
    expect(await bundleMatches(junk, await keyIdOf(junk))).toBe(false)
  })
  it('an empty plaintext seals and opens', async () => {
    const pair = await hybridKeyPair(seed)
    const sealed = await sealHybrid(pair.bundle, new Uint8Array(), AAD, 'p')
    expect(await openHybrid(pair, sealed, AAD, 'p')).toEqual(new Uint8Array())
  })
  it('an all-zero ephemeral key and a recipient whose bundle is not one are null, not an error', async () => {
    const pair = await hybridKeyPair(seed)
    const sealed = await sealHybrid(pair.bundle, utf8('x'), AAD, 'p')
    const zeroed = Uint8Array.from(sealed)
    zeroed.fill(0, 2, 34)
    expect(await openHybrid(pair, zeroed, AAD, 'p')).toBeNull()
    expect(await openHybrid({ ...pair, bundle: new Uint8Array(3) }, sealed, AAD, 'p')).toBeNull()
  })
})

describe('the known-answer self-test guards every use', () => {
  const wrong = async (change: (real: Backend) => Partial<Backend>) => {
    const real = await realBackend()
    useMlKem({ ...real, ...change(real) })
    return mlKemSelfTest()
  }
  it('passes with the library', async () => {
    expect(await mlKemSelfTest()).toBe(true)
  })
  it('fails for a wrong public key, ciphertext, shared secret or decapsulation, and for a backend that throws', async () => {
    expect(
      await wrong((r) => ({
        keygen: (s) => {
          const k = r.keygen(s)
          return { ...k, publicKey: flip(k.publicKey) }
        },
        encapsulate: (_pk, m) => r.encapsulate(r.keygen(Uint8Array.from({ length: 64 }, (_, i) => i)).publicKey, m),
      })),
    ).toBe(false)
    expect(
      await wrong((r) => ({
        encapsulate: (pk, m) => {
          const e = r.encapsulate(pk, m)
          return { ...e, cipherText: flip(e.cipherText) }
        },
        decapsulate: () =>
          r.encapsulate(
            r.keygen(Uint8Array.from({ length: 64 }, (_, i) => i)).publicKey,
            Uint8Array.from({ length: 32 }, (_, i) => i),
          ).sharedSecret,
      })),
    ).toBe(false)
    expect(
      await wrong((r) => ({
        encapsulate: (pk, m) => {
          const e = r.encapsulate(pk, m)
          return { ...e, sharedSecret: flip(e.sharedSecret) }
        },
        decapsulate: (c, sk) => flip(r.decapsulate(c, sk)),
      })),
    ).toBe(false)
    expect(await wrong((r) => ({ decapsulate: (c, sk) => flip(r.decapsulate(c, sk)) }))).toBe(false)
    expect(
      await wrong(() => ({
        keygen: () => {
          throw new Error('broken')
        },
      })),
    ).toBe(false)
  })
  it('a backend that fails is never used: nothing is sealed, opened or derived with it', async () => {
    const pair = await hybridKeyPair(seed)
    const real = await realBackend()
    useMlKem({ ...real, decapsulate: (c, sk) => flip(real.decapsulate(c, sk)) })
    await expect(ensureHybridBackend()).rejects.toThrow('post-quantum self-test failed')
    await expect(sealHybrid(pair.bundle, utf8('x'), AAD, 'p')).rejects.toThrow('post-quantum self-test failed')
    await expect(hybridKeyPair(seed)).rejects.toThrow('post-quantum self-test failed')
    useMlKem(null)
    await expect(ensureHybridBackend()).resolves.toBeUndefined()
  })
})

describe('the sealed ballot of a post-quantum board', () => {
  const ctx: BallotContext = { room: 'room-abcdefghijklmnopqr', voter: 'voter-1' }
  it('derives its key pair under rb/ballot/pq1 and seals under purpose rb/ballot, bound to room, voter and key id', async () => {
    const pair = await ballotHybridKeyPair(seed)
    expect(pair.keyId).toBe(
      (await hybridKeyPair(await hkdf384(seed, new Uint8Array(), utf8('rb/ballot/pq1'), 32))).keyId,
    )
    const record = utf8('nnote-1'.padEnd(40, ' '))
    const sealed = await sealHybrid(
      pair.bundle,
      record,
      utf8(`rb/ballot/pq1|${ctx.room}|${ctx.voter}|${pair.keyId}`),
      'rb/ballot',
    )
    expect(await openBallotPq(pair, ctx, toBase64Url(sealed))).toEqual({ kind: 'note', id: 'note-1' })
  })
})

describe('the sealed card of a post-quantum room', () => {
  const room = 'room-abcdefghijklmnopqr'
  it('derives its round seed under rb/poker/round/pq1 and opens a card sealed under purpose rb/poker/card', async () => {
    const roundSeed = await roundSeedPq(seed, room, 'r1')
    expect(toHex(roundSeed)).toBe(
      Buffer.from(hkdfSync('sha384', seed, room, 'rb/poker/round/pq1|r1', 32)).toString('hex'),
    )
    const pair = await roundHybridKeyPair(seed, room, 'r1')
    const sealed = await sealHybrid(
      pair.bundle,
      utf8('c7'.padEnd(40, ' ')),
      utf8(`rb/poker/pq1|${room}|v|${pair.keyId}`),
      'rb/poker/card',
    )
    expect(await openCardPq(toBase64Url(roundSeed), room, 'v', toBase64Url(sealed))).toBe(7)
  })
  it('takes the first and the last card of a deck, and a seed of another length opens nothing', async () => {
    const pair = await roundHybridKeyPair(seed, room, 'r1')
    const roundSeed = toBase64Url(await roundSeedPq(seed, room, 'r1'))
    for (const index of [0, 99])
      expect(await openCardPq(roundSeed, room, 'v', await sealCardPq(toBase64Url(pair.bundle), room, 'v', index))).toBe(
        index,
      )
    const sealed = await sealCardPq(toBase64Url(pair.bundle), room, 'v', 1)
    expect(await openCardPq(toBase64Url(fromBase64Url(roundSeed)!.subarray(0, 16)), room, 'v', sealed)).toBeNull()
  })
})
