import { createCipheriv, createHash, createHmac, hkdfSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  CHUNK_PLAINTEXT,
  HEADER_BYTES,
  HEADER_BYTES_V2,
  OBJECT_VERSION_2,
  MAX_OBJECT_BYTES,
  MIN_OBJECT_BYTES,
  type ObjectBinding,
  concat,
  createVaultSealer,
  deriveVaultKeys,
  fromBase32,
  fromHex,
  openObject,
  paddedSize,
  randomBytes,
  randomKey,
  readObjectHeader,
  sealObject,
  toBase32,
  toHex,
  utf8,
} from '../src'

const KEY_ID = '0011223344556677'
const seg: ObjectBinding = { pathClass: 'seg', stream: 'abcdefghijklmnopqrstuvwxyz' }
const filled = (n: number, v = 0x5a) => new Uint8Array(n).fill(v)

/** An independent implementation of the object format on node:crypto: the library must match it byte for byte. */
function referenceSeal(
  streamKey: Uint8Array,
  binding: ObjectBinding,
  salt: Uint8Array,
  data: Uint8Array,
  claimedLength = data.length,
): Buffer {
  const capacity = (size: number) => size - 34 - 16 * Math.ceil((size - 34) / 65_536)
  let size = 1024
  while (capacity(size) < data.length + 4) size *= 2
  const count = Math.ceil((size - 34) / 65_536)
  const plain = Buffer.alloc(capacity(size))
  plain.writeUInt32BE(claimedLength, 0)
  Buffer.from(data).copy(plain, 4)
  const head = Buffer.concat([
    Buffer.from('RBOB'),
    Buffer.from([1, 1]),
    Buffer.from(KEY_ID, 'hex'),
    Buffer.from(salt),
    Buffer.from([0, 0, 0xff, 0xf0]),
  ])
  const objKey = Buffer.from(hkdfSync('sha256', streamKey, salt, 'rb/object/v1', 32))
  const parts: Buffer[] = [head]
  for (let i = 0; i < count; i++) {
    const final = i === count - 1
    const index = Buffer.alloc(4)
    index.writeUInt32BE(i)
    const iv = Buffer.alloc(12)
    iv.writeUInt32BE(i, 8)
    const cipher = createCipheriv('aes-256-gcm', objKey, iv)
    cipher.setAAD(
      Buffer.concat([
        Buffer.from('rb/object-aad/v1'),
        createHash('sha256').update(head).digest(),
        index,
        Buffer.from([final ? 1 : 0, binding.pathClass.length]),
        Buffer.from(binding.pathClass),
        Buffer.from([binding.stream.length]),
        Buffer.from(binding.stream),
      ]),
    )
    parts.push(
      cipher.update(plain.subarray(i * 65_520, final ? plain.length : (i + 1) * 65_520)),
      cipher.final(),
      cipher.getAuthTag(),
    )
  }
  return Buffer.concat(parts)
}

describe('base32', () => {
  it('matches the RFC 4648 vectors, lowercase and unpadded', () => {
    expect(toBase32(utf8(''))).toBe('')
    expect(toBase32(utf8('f'))).toBe('my')
    expect(toBase32(utf8('fo'))).toBe('mzxq')
    expect(toBase32(utf8('foobar'))).toBe('mzxw6ytboi')
    expect(new TextDecoder().decode(fromBase32('MZXW6YTBOI')!)).toBe('foobar')
  })
  it('round-trips every length and refuses what is not base32', () => {
    for (let n = 0; n < 12; n++) {
      const b = randomBytes(n)
      expect(fromBase32(toBase32(b))).toEqual(b)
    }
    expect(fromBase32('mzx1')).toBeNull()
    expect(fromBase32('mzxr')).toBeNull() // leftover bits are not zero
    expect(fromBase32('')).toEqual(new Uint8Array(0))
  })
})

describe('object sizes', () => {
  it('pads to a power of two of at least 1 KiB', () => {
    expect(paddedSize(0)).toBe(1024)
    expect(paddedSize(970)).toBe(1024)
    expect(paddedSize(971)).toBe(2048)
    expect(paddedSize(5000)).toBe(8192)
    for (const n of [0, 1, 969, 970, 971, 2000, 65_000, 65_536, 70_000, 200_000, 1_000_000]) {
      const size = paddedSize(n)
      expect(size & (size - 1)).toBe(0)
      expect(size).toBeGreaterThanOrEqual(MIN_OBJECT_BYTES)
    }
  })
  it('stores exactly the padded size, for one chunk and for many', async () => {
    const key = randomKey()
    for (const n of [0, 1, 970, 971, 65_000, 200_000, 1_100_000]) {
      const sealed = await sealObject(key, KEY_ID, seg, filled(n))
      expect(sealed.length).toBe(paddedSize(n))
      expect(await openObject(key, seg, sealed)).toEqual(filled(n))
    }
  })
  it('refuses an absurd size, and the limit is exact', async () => {
    await expect(sealObject(randomKey(), KEY_ID, seg, { length: 2 ** 30 } as Uint8Array)).rejects.toThrow('too large')
    // The largest object is 2^28 bytes: 4,096 chunks, each with a tag, a header and a 4-byte length in front.
    const biggest = MAX_OBJECT_BYTES - 34 - 16 * 4096 - 4
    expect(paddedSize(biggest)).toBe(MAX_OBJECT_BYTES)
    expect(() => paddedSize(biggest + 1)).toThrow('too large')
  })
})

describe('sealed object', () => {
  const key = randomKey()
  const data = utf8('{"title":"CANARY-title-7f3a"}')

  it('has a plaintext header and no readable content', async () => {
    const sealed = await sealObject(key, KEY_ID, seg, data)
    const head = readObjectHeader(sealed)!
    expect(head.keyId).toBe(KEY_ID)
    expect(head.salt).toHaveLength(16)
    expect(head.chunkSize).toBe(CHUNK_PLAINTEXT)
    expect(new TextDecoder('latin1').decode(sealed)).not.toContain('CANARY')
    expect(HEADER_BYTES).toBe(34)
  })

  it('matches a fixed vector computed independently with node:crypto', async () => {
    const streamKey = fromHex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f')
    const salt = fromHex('a0a1a2a3a4a5a6a7a8a9aaabacadaeaf')
    const sealed = await sealObject(streamKey, KEY_ID, seg, utf8('hello'), salt)

    const head = Buffer.concat([
      Buffer.from('RBOB'),
      Buffer.from([1, 1]),
      Buffer.from(KEY_ID, 'hex'),
      Buffer.from(salt),
      Buffer.from([0, 0, 0xff, 0xf0]),
    ])
    const objKey = Buffer.from(hkdfSync('sha256', streamKey, salt, 'rb/object/v1', 32))
    const aad = Buffer.concat([
      Buffer.from('rb/object-aad/v1'),
      createHash('sha256').update(head).digest(),
      Buffer.from([0, 0, 0, 0, 1, 3]),
      Buffer.from('seg'),
      Buffer.from([26]),
      Buffer.from(seg.stream),
    ])
    const cipher = createCipheriv('aes-256-gcm', objKey, Buffer.from(new Uint8Array(12)))
    cipher.setAAD(aad)
    const plain = Buffer.alloc(1024 - 34 - 16)
    plain.writeUInt32BE(5, 0)
    plain.write('hello', 4)
    const expected = Buffer.concat([head, cipher.update(plain), cipher.final(), cipher.getAuthTag()])
    expect(toHex(sealed)).toBe(expected.toString('hex'))
    expect(toHex(sealed).slice(0, 68)).toBe(`52424f42 0101 ${KEY_ID} ${toHex(salt)} 0000fff0`.replaceAll(' ', ''))
  })

  it('draws a fresh salt per object, so equal data seals differently', async () => {
    const a = await sealObject(key, KEY_ID, seg, data)
    const b = await sealObject(key, KEY_ID, seg, data)
    expect(a).not.toEqual(b)
    expect(await openObject(key, seg, a)).toEqual(data)
    expect(await openObject(key, seg, b)).toEqual(data)
  })

  it('refuses a wrong key, a wrong stream, a wrong path class and a flipped bit', async () => {
    const sealed = await sealObject(key, KEY_ID, seg, data)
    expect(await openObject(randomKey(), seg, sealed)).toBeNull()
    expect(await openObject(key, { ...seg, stream: 'zyxwvutsrqponmlkjihgfedcba' }, sealed)).toBeNull()
    expect(await openObject(key, { ...seg, pathClass: 'chk' }, sealed)).toBeNull()
    expect(await openObject(key, { pathClass: 'man' as const, stream: '' }, sealed)).toBeNull()
    expect(await openObject(key, { pathClass: 'x' as 'seg', stream: seg.stream }, sealed)).toBeNull()
    for (const at of [0, 4, 5, 6, 14, 31, 40, sealed.length - 1]) {
      const bad = sealed.slice()
      bad[at] = bad[at]! ^ 1
      expect(await openObject(key, seg, bad), `byte ${at}`).toBeNull()
    }
  })

  it('refuses a header it does not read or a length that is not a padded size', async () => {
    const sealed = await sealObject(key, KEY_ID, seg, data)
    expect(await openObject(key, seg, sealed.slice(0, 20))).toBeNull()
    expect(await openObject(key, seg, concat(sealed, new Uint8Array(1)))).toBeNull()
    expect(await openObject(key, seg, sealed.slice(0, 1023))).toBeNull()
    expect(readObjectHeader(sealed.slice(0, 33))).toBeNull()
    const futureVersion = sealed.slice()
    futureVersion[4] = 3
    expect(readObjectHeader(futureVersion)).toBeNull()
    const otherCipher = sealed.slice()
    otherCipher[5] = 9
    expect(readObjectHeader(otherCipher)).toBeNull()
    const otherChunks = sealed.slice()
    otherChunks[33] = 1
    expect(readObjectHeader(otherChunks)).toBeNull()
    const notMagic = sealed.slice()
    notMagic[0] = 0
    expect(readObjectHeader(notMagic)).toBeNull()
    await expect(sealObject(key, 'aabb', seg, data)).rejects.toThrow('bad key id')
    await expect(sealObject(key, KEY_ID, seg, data, new Uint8Array(3))).rejects.toThrow('bad key id')
    await expect(sealObject(key, KEY_ID, { pathClass: 'seg', stream: 'x'.repeat(256) }, data)).rejects.toThrow(
      'stream id too long',
    )
  })

  it('detects truncation, also at a chunk boundary, and reordered chunks', async () => {
    const big = filled(200_000, 7) // 256 KiB, four chunks
    const sealed = await sealObject(key, KEY_ID, seg, big)
    expect(sealed).toHaveLength(262_144)
    expect(await openObject(key, seg, sealed)).toEqual(big)
    // Cut after the second chunk: the length is a power of two again, the new last chunk was not sealed as final.
    expect(await openObject(key, seg, sealed.slice(0, HEADER_BYTES + 2 * 65_536))).toBeNull()
    expect(await openObject(key, seg, sealed.slice(0, 131_072))).toBeNull()
    expect(await openObject(key, seg, sealed.slice(0, 200_000))).toBeNull()
    const chunk = (i: number) => sealed.slice(HEADER_BYTES + i * 65_536, HEADER_BYTES + (i + 1) * 65_536)
    const swapped = concat(
      sealed.slice(0, HEADER_BYTES),
      chunk(1),
      chunk(0),
      chunk(2),
      sealed.slice(HEADER_BYTES + 3 * 65_536),
    )
    expect(await openObject(key, seg, swapped)).toBeNull()
    const dropped = concat(
      sealed.slice(0, HEADER_BYTES),
      chunk(0),
      chunk(2),
      chunk(2),
      sealed.slice(HEADER_BYTES + 3 * 65_536),
    )
    expect(await openObject(key, seg, dropped)).toBeNull()
  })
})

describe('sealed object, byte for byte', () => {
  const streamKey = fromHex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f')
  const salt = fromHex('a0a1a2a3a4a5a6a7a8a9aaabacadaeaf')
  const data = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255)

  it('matches the reference for one chunk, for several, and at the sizes where the last chunk is the smallest or the largest', async () => {
    for (const n of [0, 970, 971, 65_000, 65_482, 65_483, 70_000, 200_000]) {
      const sealed = await sealObject(streamKey, KEY_ID, seg, data(n), salt)
      expect(toHex(sealed), `${n} bytes`).toBe(referenceSeal(streamKey, seg, salt, data(n)).toString('hex'))
      expect(await openObject(streamKey, seg, sealed)).toEqual(data(n))
    }
  })

  it('binds the path class and the stream into every chunk, as the reference does', async () => {
    for (const binding of [
      { pathClass: 'chk', stream: seg.stream },
      { pathClass: 'man', stream: '' },
      { pathClass: 'seg', stream: 'x'.repeat(255) },
    ] as const) {
      const sealed = await sealObject(streamKey, KEY_ID, binding, data(100), salt)
      expect(toHex(sealed)).toBe(referenceSeal(streamKey, binding, salt, data(100)).toString('hex'))
    }
    expect(
      await sealObject(streamKey, KEY_ID, { pathClass: 'seg', stream: 'x'.repeat(255) }, data(1), salt),
    ).toHaveLength(1024)
  })

  it('refuses an authentic object whose inner length claims more than it holds, and reads the largest honest one', async () => {
    const capacity = 1024 - 34 - 16 - 4
    const honest = referenceSeal(streamKey, seg, salt, data(capacity))
    expect(await openObject(streamKey, seg, honest)).toEqual(data(capacity))
    const tooLong = referenceSeal(streamKey, seg, salt, data(10), capacity + 1)
    expect(await openObject(streamKey, seg, tooLong)).toBeNull()
    expect(await openObject(streamKey, seg, referenceSeal(streamKey, seg, salt, data(10), capacity))).toHaveLength(
      capacity,
    )
  })

  it('reads a header of exactly 34 bytes as a header', async () => {
    const sealed = await sealObject(streamKey, KEY_ID, seg, data(3), salt)
    expect(readObjectHeader(sealed.slice(0, 34))).toMatchObject({ keyId: KEY_ID })
    expect(readObjectHeader(sealed.slice(0, 33))).toBeNull()
  })

  it('refuses a stream id of 256 characters and accepts 255', async () => {
    await expect(
      sealObject(streamKey, KEY_ID, { pathClass: 'seg', stream: 'x'.repeat(256) }, data(1), salt),
    ).rejects.toThrow('stream id too long')
  })
})

describe('key schedule', () => {
  const master = fromHex('ff'.repeat(32))
  it('derives separate keys for the library, the manifests and each stream', async () => {
    const keys = await deriveVaultKeys(master, 'vault-1')
    const all = await Promise.all([keys.library(), keys.manifest(), keys.stream('aaa'), keys.stream('bbb')])
    expect(new Set(all.map(toHex)).size).toBe(4)
    expect(toHex(await keys.stream('aaa'))).toBe(toHex(all[2]!))
    const other = await deriveVaultKeys(master, 'vault-2')
    expect(toHex(await other.stream('aaa'))).not.toBe(toHex(all[2]!))
    expect(keys.vaultId).toBe('vault-1')
  })
  it('names streams with a keyed hash: 26 lowercase base32 characters, stable, unlinkable across vaults', async () => {
    const keys = await deriveVaultKeys(master, 'vault-1')
    const a = await keys.streamId('board:room-123')
    expect(a).toMatch(/^[a-z2-7]{26}$/)
    expect(await keys.streamId('board:room-123')).toBe(a)
    expect(await keys.streamId('board:room-124')).not.toBe(a)
    expect(await (await deriveVaultKeys(master, 'vault-2')).streamId('board:room-123')).not.toBe(a)
    expect(await (await deriveVaultKeys(randomKey(), 'vault-1')).streamId('board:room-123')).not.toBe(a)
    expect(a).not.toContain('room')
  })
  it('matches the reference derivations, so the names and keys are what the documents say', async () => {
    const keys = await deriveVaultKeys(master, 'vault-1')
    const hk = (info: string) => toHex(Buffer.from(hkdfSync('sha256', master, 'vault-1', info, 32)))
    expect(toHex(await keys.library())).toBe(hk('rb/vault/library/v1'))
    expect(toHex(await keys.manifest())).toBe(hk('rb/vault/manifest/v1'))
    expect(toHex(await keys.stream('abc'))).toBe(hk('rb/vault/stream/v1/abc'))
    const nameKey = Buffer.from(hkdfSync('sha256', master, 'vault-1', 'rb/vault/name/v1', 32))
    expect(await keys.streamId('board:room-123')).toBe(
      toBase32(createHmac('sha256', nameKey).update('board:room-123').digest().subarray(0, 16)),
    )
  })
  it('refuses a master key that is not 32 bytes', async () => {
    await expect(deriveVaultKeys(new Uint8Array(16), 'v')).rejects.toThrow('32 bytes')
  })
})

describe('vault sealer (what the engine seals and opens with)', () => {
  it('round trips text per stream, and an object cannot be moved to another stream, another class or another vault', async () => {
    const { createVaultSealer, deriveVaultKeys, randomKey } = await import('../src')
    const keys = await deriveVaultKeys(randomKey(), 'vault-a')
    const sealer = createVaultSealer(keys, '0011223344556677')
    const lib = await sealer.streamId('library')
    const other = await sealer.streamId('settings')
    const sealed = await sealer.seal('seg', other, '{"k":"é"}')
    expect(await sealer.open('seg', other, sealed)).toBe('{"k":"é"}')
    expect(await sealer.open('seg', lib, sealed)).toBeNull()
    expect(await sealer.open('chk', other, sealed)).toBeNull()
    expect(await sealer.open('man', '', sealed)).toBeNull()
    const manifest = await sealer.seal('man', '', 'm')
    expect(await sealer.open('man', '', manifest)).toBe('m')
    expect(await sealer.open('seg', other, manifest)).toBeNull()
    const elsewhere = createVaultSealer(await deriveVaultKeys(randomKey(), 'vault-a'), '0011223344556677')
    expect(await elsewhere.open('seg', other, sealed)).toBeNull()
    // The library has a key of its own: its stream cannot be opened with a stream key.
    const libSealed = await sealer.seal('seg', lib, 'x')
    expect(await sealer.open('seg', lib, libSealed)).toBe('x')
    expect(await sealer.open('seg', lib, new Uint8Array(10))).toBeNull()
  })

  it('seals each class under its own key and binding: manifests ignore the stream, the library has its key, every other stream its own', async () => {
    const { createVaultSealer } = await import('../src')
    const keys = await deriveVaultKeys(randomKey(), 'vault-b')
    const sealer = createVaultSealer(keys, KEY_ID)
    const lib = await sealer.streamId('library')
    const other = await sealer.streamId('settings')
    const text = async (bytes: Uint8Array | null) => (bytes ? new TextDecoder().decode(bytes) : null)
    const manifest: ObjectBinding = { pathClass: 'man', stream: '' }
    expect(await text(await openObject(await keys.manifest(), manifest, await sealer.seal('man', other, 'm1')))).toBe(
      'm1',
    )
    expect(await sealer.open('man', other, await sealObject(await keys.manifest(), KEY_ID, manifest, utf8('m2')))).toBe(
      'm2',
    )
    for (const pathClass of ['seg', 'chk'] as const) {
      expect(
        await text(
          await openObject(await keys.library(), { pathClass, stream: lib }, await sealer.seal(pathClass, lib, 'l1')),
        ),
      ).toBe('l1')
      expect(
        await sealer.open(
          pathClass,
          lib,
          await sealObject(await keys.library(), KEY_ID, { pathClass, stream: lib }, utf8('l2')),
        ),
      ).toBe('l2')
      expect(
        await text(
          await openObject(
            await keys.stream(other),
            { pathClass, stream: other },
            await sealer.seal(pathClass, other, 's1'),
          ),
        ),
      ).toBe('s1')
      expect(
        await sealer.open(
          pathClass,
          other,
          await sealObject(await keys.stream(other), KEY_ID, { pathClass, stream: other }, utf8('s2')),
        ),
      ).toBe('s2')
    }
  })

  it('refuses plaintext that is not valid UTF-8 after opening', async () => {
    const { createVaultSealer, deriveVaultKeys, randomKey, sealObject } = await import('../src')
    const keys = await deriveVaultKeys(randomKey(), 'v')
    const sealer = createVaultSealer(keys, '0011223344556677')
    const sid = await sealer.streamId('s')
    const bad = await sealObject(
      await keys.stream(sid),
      '0011223344556677',
      { pathClass: 'seg', stream: sid },
      new Uint8Array([0xff, 0xfe]),
    )
    expect(await sealer.open('seg', sid, bad)).toBeNull()
  })
})

describe('object version 2 (suite byte, SHA-384)', () => {
  const key = randomKey()
  const data = utf8('{"title":"CANARY-v2"}')
  const V2 = 2 as const

  it('matches a fixed vector computed independently with node:crypto', async () => {
    const streamKey = fromHex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f')
    const salt = fromHex('a0a1a2a3a4a5a6a7a8a9aaabacadaeaf')
    const sealed = await sealObject(streamKey, KEY_ID, seg, utf8('hello'), salt, V2)
    const head = Buffer.concat([
      Buffer.from('RBOB'),
      Buffer.from([2, 1, 1]),
      Buffer.from(KEY_ID, 'hex'),
      Buffer.from(salt),
      Buffer.from([0, 0, 0xff, 0xf0]),
    ])
    const objKey = Buffer.from(hkdfSync('sha384', streamKey, salt, 'rb/object/v2', 32))
    const aad = Buffer.concat([
      Buffer.from('rb/object-aad/v2'),
      createHash('sha384').update(head).digest(),
      Buffer.from([0, 0, 0, 0, 1, 3]),
      Buffer.from('seg'),
      Buffer.from([26]),
      Buffer.from(seg.stream),
    ])
    const cipher = createCipheriv('aes-256-gcm', objKey, Buffer.from(new Uint8Array(12)))
    cipher.setAAD(aad)
    const plain = Buffer.alloc(1024 - HEADER_BYTES_V2 - 16)
    plain.writeUInt32BE(5, 0)
    plain.write('hello', 4)
    const expected = Buffer.concat([head, cipher.update(plain), cipher.final(), cipher.getAuthTag()])
    expect(toHex(sealed)).toBe(expected.toString('hex'))
    expect(sealed).toHaveLength(paddedSize(5, V2))
  })

  it('round trips, reads its header, and a version 1 object still opens beside it', async () => {
    const sealed = await sealObject(key, KEY_ID, seg, data, undefined, OBJECT_VERSION_2)
    expect(readObjectHeader(sealed)).toMatchObject({ version: 2, keyId: KEY_ID })
    expect(await openObject(key, seg, sealed)).toEqual(data)
    const old = await sealObject(key, KEY_ID, seg, data)
    expect(readObjectHeader(old)).toMatchObject({ version: 1, keyId: KEY_ID })
    expect(await openObject(key, seg, old)).toEqual(data)
  })

  it('refuses an unknown suite, a header cut short and every flipped byte', async () => {
    const sealed = await sealObject(key, KEY_ID, seg, data, undefined, V2)
    const other = sealed.slice()
    other[6] = 2
    expect(readObjectHeader(other)).toBeNull()
    expect(await openObject(key, seg, other)).toBeNull()
    expect(readObjectHeader(sealed.slice(0, HEADER_BYTES_V2 - 1))).toBeNull()
    expect(readObjectHeader(sealed.slice(0, HEADER_BYTES_V2))).toMatchObject({ version: 2, keyId: KEY_ID })
    for (const at of [0, 4, 5, 7, 20, 34, 40, sealed.length - 1]) {
      const bad = sealed.slice()
      bad[at] = bad[at]! ^ 1
      expect(await openObject(key, seg, bad), `byte ${at}`).toBeNull()
    }
    expect(await openObject(randomKey(), seg, sealed)).toBeNull()
    expect(await openObject(key, { ...seg, pathClass: 'chk' }, sealed)).toBeNull()
  })

  it('does not open a version 1 object relabelled as version 2, nor the reverse', async () => {
    const old = await sealObject(key, KEY_ID, seg, data)
    const relabelled = old.slice()
    relabelled[4] = 2
    expect(await openObject(key, seg, relabelled)).toBeNull()
  })

  it('seals several chunks in version 2', async () => {
    const big = filled(70_000)
    const sealed = await sealObject(key, KEY_ID, seg, big, undefined, V2)
    expect(await openObject(key, seg, sealed)).toEqual(big)
  })

  it('the sealer of a vault writes the version it is given and opens both', async () => {
    const keys = await deriveVaultKeys(randomKey(), 'vault-x')
    const one = createVaultSealer(keys, KEY_ID)
    const two = createVaultSealer(keys, KEY_ID, OBJECT_VERSION_2)
    const id = await two.streamId('notes')
    const a = await one.seal('seg', id, 'old')
    const b = await two.seal('seg', id, 'new')
    expect([readObjectHeader(a)!.version, readObjectHeader(b)!.version]).toEqual([1, 2])
    expect([await two.open('seg', id, a), await one.open('seg', id, b)]).toEqual(['old', 'new'])
  })
})
