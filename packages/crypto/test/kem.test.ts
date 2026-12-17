import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  decapsulate,
  diffieHellman,
  encapsulate,
  hkdfSync,
  randomBytes as nodeRandom,
} from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  BUNDLE_BYTES,
  bundleChars,
  bundleMatches,
  ensureHybridBackend,
  hkdf384,
  hybridKeyPair,
  keyIdOf,
  ML_KEM_KAT,
  mlKemSelfTest,
  openHybrid,
  parseBundle,
  randomKey,
  SEAL_OVERHEAD,
  sealedChars,
  sealHybrid,
  SUITES,
  toBase64Url,
  toHex,
  UnknownSuiteError,
  utf8,
  sha384,
  fromHex,
} from '../src'

const seedOf = (n: number) => Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + n) & 255)
const AAD = utf8('ctx')

describe('HKDF-SHA-384 and SHA-384 (known answers)', () => {
  it('matches the independent OpenSSL implementation', async () => {
    const ikm = fromHex('0b'.repeat(22))
    const salt = fromHex('000102030405060708090a0b0c')
    const info = fromHex('f0f1f2f3f4f5f6f7f8f9')
    const want = Buffer.from(hkdfSync('sha384', ikm, salt, info, 42)).toString('hex')
    expect(toHex(await hkdf384(ikm, salt, info, 42))).toBe(want)
  })
  it('sha384 of "abc" is the FIPS 180-4 vector', async () => {
    expect(toHex(await sha384(utf8('abc')))).toBe(
      'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
    )
  })
})

describe('ML-KEM-1024 backend', () => {
  it('reproduces the known answer made by OpenSSL (seed 0..63, message 0..31)', async () => {
    expect(await mlKemSelfTest()).toBe(true)
    await expect(ensureHybridBackend()).resolves.toBeUndefined()
    expect(ML_KEM_KAT.sharedSecret).toHaveLength(64)
  })
})

describe('hybrid key pair', () => {
  it('is the same for the same seed and different for another, with a bundle of the registered size', async () => {
    const a = await hybridKeyPair(seedOf(1))
    const b = await hybridKeyPair(seedOf(1))
    const c = await hybridKeyPair(seedOf(2))
    expect(toHex(a.bundle)).toBe(toHex(b.bundle))
    expect(a.keyId).toBe(b.keyId)
    expect(a.keyId).not.toBe(c.keyId)
    expect(a.bundle.length).toBe(BUNDLE_BYTES)
    expect(BUNDLE_BYTES).toBe(SUITES[1].sizes.bundle)
    expect(a.keyId).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(toBase64Url(a.bundle)).toHaveLength(bundleChars())
    expect(a.bundle.subarray(0, 2)).toEqual(new Uint8Array([2, 1]))
  })
  it('refuses a seed that is not 32 bytes', async () => {
    await expect(hybridKeyPair(new Uint8Array(31))).rejects.toThrow('32 bytes')
  })
  it('the key id is the truncated SHA-384 of the bundle and a swapped bundle is detected', async () => {
    const a = await hybridKeyPair(seedOf(3))
    const b = await hybridKeyPair(seedOf(4))
    expect(await keyIdOf(a.bundle)).toBe(a.keyId)
    expect(a.keyId).toBe(toBase64Url((await sha384(a.bundle)).subarray(0, 32)))
    expect(await bundleMatches(a.bundle, a.keyId)).toBe(true)
    expect(await bundleMatches(b.bundle, a.keyId)).toBe(false)
    expect(await bundleMatches(a.bundle.subarray(1), a.keyId)).toBe(false)
  })
  it('parseBundle refuses a wrong length, version or suite', async () => {
    const a = await hybridKeyPair(seedOf(5))
    expect(parseBundle(a.bundle)?.suite).toBe(1)
    expect(parseBundle(a.bundle.subarray(0, BUNDLE_BYTES - 1))).toBeNull()
    expect(parseBundle(Uint8Array.from(a.bundle, (v, i) => (i === 0 ? 3 : v)))).toBeNull()
    expect(parseBundle(Uint8Array.from(a.bundle, (v, i) => (i === 1 ? 9 : v)))).toBeNull()
    expect(parseBundle(new Uint8Array(32))).toBeNull()
  })
})

describe('sealHybrid / openHybrid', () => {
  it('round-trips with the size the formats are built from', async () => {
    const r = await hybridKeyPair(seedOf(6))
    const sealed = await sealHybrid(r.bundle, utf8('the link'), AAD, 'rb/test')
    expect(sealed.length).toBe(SEAL_OVERHEAD + 8)
    expect(toBase64Url(sealed)).toHaveLength(sealedChars(8))
    expect(Buffer.from((await openHybrid(r, sealed, AAD, 'rb/test'))!).toString()).toBe('the link')
  })
  it('two seals of the same plaintext differ', async () => {
    const r = await hybridKeyPair(seedOf(7))
    expect(toHex(await sealHybrid(r.bundle, utf8('x'), AAD, 'p'))).not.toBe(
      toHex(await sealHybrid(r.bundle, utf8('x'), AAD, 'p')),
    )
  })
  it('does not open under another key, purpose or context', async () => {
    const r = await hybridKeyPair(seedOf(8))
    const other = await hybridKeyPair(seedOf(9))
    const sealed = await sealHybrid(r.bundle, utf8('secret'), AAD, 'rb/a')
    expect(await openHybrid(other, sealed, AAD, 'rb/a')).toBeNull()
    expect(await openHybrid(r, sealed, AAD, 'rb/b')).toBeNull()
    expect(await openHybrid(r, sealed, utf8('other'), 'rb/a')).toBeNull()
  })
  it('opens nothing when any single byte of any field is flipped, or the blob is cut or extended', async () => {
    const r = await hybridKeyPair(seedOf(10))
    const sealed = await sealHybrid(r.bundle, utf8('hello'), AAD, 'p')
    const positions = [0, 1, 2, 33, 34, 700, 1601, 1602, 1603, 1613, 1614, sealed.length - 17, sealed.length - 1]
    for (const at of positions) {
      const bad = Uint8Array.from(sealed)
      bad[at] = bad[at]! ^ 1
      expect(await openHybrid(r, bad, AAD, 'p'), `byte ${at}`).toBeNull()
    }
    expect(await openHybrid(r, sealed.subarray(0, sealed.length - 1), AAD, 'p')).toBeNull()
    expect(await openHybrid(r, new Uint8Array([...sealed, 0]), AAD, 'p')).toBeNull()
    expect(await openHybrid(r, new Uint8Array(10), AAD, 'p')).toBeNull()
  })
  it('refuses to seal to something that is not a bundle, and names an unknown suite', async () => {
    await expect(sealHybrid(new Uint8Array(32), utf8('x'), AAD, 'p')).rejects.toThrow('not a hybrid key bundle')
    const r = await hybridKeyPair(seedOf(11))
    const future = Uint8Array.from(r.bundle, (v, i) => (i === 1 ? 7 : v))
    await expect(sealHybrid(future, utf8('x'), AAD, 'p')).rejects.toBeInstanceOf(UnknownSuiteError)
    await expect(sealHybrid(future, utf8('x'), AAD, 'p')).rejects.toThrow('update the app')
  })
  it('refuses a blob of another suite or version without trying another', async () => {
    const r = await hybridKeyPair(seedOf(12))
    const sealed = await sealHybrid(r.bundle, utf8('x'), AAD, 'p')
    expect(
      await openHybrid(
        r,
        Uint8Array.from(sealed, (v, i) => (i === 1 ? 2 : v)),
        AAD,
        'p',
      ),
    ).toBeNull()
    expect(
      await openHybrid(
        r,
        Uint8Array.from(sealed, (v, i) => (i === 0 ? 1 : v)),
        AAD,
        'p',
      ),
    ).toBeNull()
  })
  it('is not an old sealTo blob: its first byte is the version, its size is its own', async () => {
    const r = await hybridKeyPair(seedOf(13))
    const sealed = await sealHybrid(r.bundle, utf8('x'), AAD, 'p')
    expect(sealed[0]).toBe(2)
    expect(sealed.length).toBeGreaterThan(1600)
  })
})

describe('cross-implementation check of the whole construction (Node + OpenSSL, no shared code)', () => {
  /** An independent reading of the design: X25519, ML-KEM-1024, HKDF-SHA-384 and AES-256-GCM all from node:crypto. */
  const openWithOpenSsl = (
    seed: Uint8Array,
    bundle: Uint8Array,
    sealed: Buffer,
    aad: Buffer,
    purpose: string,
  ): string => {
    const xSeed = Buffer.from(hkdfSync('sha384', seed, Buffer.alloc(0), 'rb/kem/pq1/x25519', 32))
    const mSeed = Buffer.from(hkdfSync('sha384', seed, Buffer.alloc(0), 'rb/kem/pq1/mlkem1024', 64))
    const xPriv = createPrivateKey({
      key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), xSeed]),
      format: 'der',
      type: 'pkcs8',
    })
    const mPriv = createPrivateKey({ key: mSeed, format: 'raw-seed', asymmetricKeyType: 'ml-kem-1024' })
    const ephPub = sealed.subarray(2, 34)
    const ct = sealed.subarray(34, 1602)
    const ssX = diffieHellman({
      privateKey: xPriv,
      publicKey: createPublicKey({
        key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), ephPub]),
        format: 'der',
        type: 'spki',
      }),
    })
    const ssM = decapsulate(mPriv, ct)
    const transcript = createHash('sha384')
      .update('rb/kem/pq1/v1')
      .update(ephPub)
      .update(bundle.subarray(2, 34))
      .update(ct)
      .update(bundle.subarray(34))
      .digest()
    const key = Buffer.from(hkdfSync('sha384', Buffer.concat([ssM, ssX]), transcript, `rb/seal/pq1|${purpose}`, 32))
    const rest = sealed.subarray(1602)
    const d = createDecipheriv('aes-256-gcm', key, rest.subarray(0, 12))
    d.setAAD(Buffer.concat([Buffer.from(`rb/seal/pq1|${purpose}|`), aad]))
    d.setAuthTag(rest.subarray(rest.length - 16))
    return Buffer.concat([d.update(rest.subarray(12, rest.length - 16)), d.final()]).toString()
  }
  it('OpenSSL opens what this build sealed', async () => {
    const seed = seedOf(21)
    const r = await hybridKeyPair(seed)
    const sealed = await sealHybrid(r.bundle, utf8('cross-checked'), AAD, 'rb/test')
    expect(openWithOpenSsl(seed, r.bundle, Buffer.from(sealed), Buffer.from(AAD), 'rb/test')).toBe('cross-checked')
  })
  it('this build opens what OpenSSL sealed', async () => {
    const seed = seedOf(22)
    const r = await hybridKeyPair(seed)
    const x = parseBundle(r.bundle)!
    const { ciphertext, sharedKey } = encapsulate(
      createPublicKey({ key: Buffer.from(x.mlkem), format: 'raw-public', asymmetricKeyType: 'ml-kem-1024' }),
    )
    const ephSeed = nodeRandom(32)
    const ephPriv = createPrivateKey({
      key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), ephSeed]),
      format: 'der',
      type: 'pkcs8',
    })
    const ephPub = createPublicKey(ephPriv).export({ format: 'der', type: 'spki' }).subarray(-32)
    const ssX = diffieHellman({
      privateKey: ephPriv,
      publicKey: createPublicKey({
        key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), Buffer.from(x.x25519)]),
        format: 'der',
        type: 'spki',
      }),
    })
    const transcript = createHash('sha384')
      .update('rb/kem/pq1/v1')
      .update(ephPub)
      .update(x.x25519)
      .update(ciphertext)
      .update(x.mlkem)
      .digest()
    const key = Buffer.from(hkdfSync('sha384', Buffer.concat([sharedKey, ssX]), transcript, 'rb/seal/pq1|rb/test', 32))
    const iv = nodeRandom(12)
    const c = createCipheriv('aes-256-gcm', key, iv)
    c.setAAD(Buffer.concat([Buffer.from('rb/seal/pq1|rb/test|'), Buffer.from(AAD)]))
    const body = Buffer.concat([c.update('from openssl'), c.final()])
    const blob = Buffer.concat([Buffer.from([2, 1]), ephPub, ciphertext, iv, body, c.getAuthTag()])
    expect(Buffer.from((await openHybrid(r, blob, AAD, 'rb/test'))!).toString()).toBe('from openssl')
  })
})

describe('either half is needed', () => {
  it('a recipient whose ML-KEM half is replaced cannot open, and neither can one whose X25519 half is replaced', async () => {
    const r = await hybridKeyPair(seedOf(31))
    const other = await hybridKeyPair(seedOf(32))
    const sealed = await sealHybrid(r.bundle, utf8('both'), AAD, 'p')
    expect(await openHybrid({ ...r, mlkemSecret: other.mlkemSecret }, sealed, AAD, 'p')).toBeNull()
    expect(await openHybrid({ ...r, x25519Private: other.x25519Private }, sealed, AAD, 'p')).toBeNull()
    expect(Buffer.from((await openHybrid(r, sealed, AAD, 'p'))!).toString()).toBe('both')
  })
  it('a random seed is accepted', async () => {
    const r = await hybridKeyPair(randomKey())
    expect(await openHybrid(r, await sealHybrid(r.bundle, utf8('ok'), AAD, 'p'), AAD, 'p')).not.toBeNull()
  })
})
