/** The sealed vault file (change sync-ux, group 4): fixed vectors, damage in every form, and not one readable byte. */
import { describe, expect, it } from 'vitest'
import { deriveVaultKeys, randomKey, sealObject, utf8 } from '@retroboard/crypto'
import {
  VAULT_FILE_EXTENSION,
  VAULT_FILE_MAX_BYTES,
  VAULT_FILE_MAX_OBJECTS,
  VAULT_FILE_MIME,
  VAULT_FILE_VERSION,
  VaultFileError,
  type VaultFileErrorCode,
  crc32,
  readVaultFile,
  writeVaultFile,
} from '../src'

const bytes = (...n: number[]) => Uint8Array.from(n)
const OBJECTS = [
  { path: 'info.json', bytes: bytes(1, 2, 3) },
  { path: 's/aaaaaaaaaaaaaaaaaaaaaaaaaa/dev1-00000001-abcd.rbs', bytes: bytes(9, 8) },
  { path: 'm/dev1.rbm', bytes: bytes() },
]
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const codeOf = (fn: () => unknown): VaultFileErrorCode | null => {
  try {
    fn()
  } catch (e) {
    return e instanceof VaultFileError ? e.code : null
  }
  return null
}
/** Rewrites the end marker's checksum so the damage under test is the structure, not the checksum. */
const reseal = (b: Uint8Array): Uint8Array => {
  const out = b.slice()
  new DataView(out.buffer).setUint32(out.length - 4, crc32(out, out.length - 8))
  return out
}

describe('crc32', () => {
  it('is the standard one', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926)
    expect(crc32(new Uint8Array())).toBe(0)
    expect(crc32(utf8('123456789'), 4)).toBe(crc32(utf8('1234')))
  })
})

describe('the layout', () => {
  it('matches a fixed vector', () => {
    const file = writeVaultFile('v1', [{ path: 'info.json', bytes: bytes(7, 7) }])
    expect(hex(file)).toBe(
      `${hex(utf8('RBVF'))}01` +
        '02' +
        hex(utf8('v1')) +
        '00000001' +
        '09' +
        hex(utf8('info.json')) +
        '00000002' +
        '0707' +
        hex(utf8('RBVE')) +
        hex(file.slice(-4)),
    )
    expect(file.length).toBe(4 + 1 + 1 + 2 + 4 + 1 + 9 + 4 + 2 + 8)
    expect(VAULT_FILE_VERSION).toBe(1)
  })

  it('reads back what was written, sorted by path, whatever the input order', () => {
    const file = writeVaultFile('vault-1', [...OBJECTS].reverse())
    const back = readVaultFile(file)
    expect(back.vaultId).toBe('vault-1')
    expect(back.objects.map((o) => o.path)).toEqual([
      'info.json',
      'm/dev1.rbm',
      's/aaaaaaaaaaaaaaaaaaaaaaaaaa/dev1-00000001-abcd.rbs',
    ])
    expect(Array.from(back.objects[0]!.bytes)).toEqual([1, 2, 3])
    expect(back.objects[1]!.bytes.length).toBe(0)
    expect(Array.from(back.objects[2]!.bytes)).toEqual([9, 8])
    expect(hex(writeVaultFile('vault-1', OBJECTS))).toBe(hex(file))
  })

  it('reads a file that is a view into a larger buffer', () => {
    const file = writeVaultFile('v1', OBJECTS)
    const padded = new Uint8Array(file.length + 10)
    padded.set(file, 5)
    expect(readVaultFile(padded.subarray(5, 5 + file.length)).objects.length).toBe(3)
  })
})

describe('what the writer refuses', () => {
  it('a vault without info.json, a bad path, a repeated path, a bad vault id', () => {
    expect(codeOf(() => writeVaultFile('v1', [{ path: 'm/a.rbm', bytes: bytes() }]))).toBe('no-info')
    for (const path of ['../x', '/x', 'a//b', 'A.json', 'a/b/c/d', '', 'x'.repeat(91), '.hidden']) {
      expect(codeOf(() => writeVaultFile('v1', [OBJECTS[0]!, { path, bytes: bytes() }]))).toBe('bad-path')
    }
    expect(codeOf(() => writeVaultFile('v1', [OBJECTS[0]!, OBJECTS[0]!]))).toBe('bad-path')
    for (const id of ['', 'a b', 'é', 'x'.repeat(65)]) expect(codeOf(() => writeVaultFile(id, OBJECTS))).toBe('damaged')
  })

  it('a vault over the size limit or the object limit', () => {
    expect(codeOf(() => writeVaultFile('v1', OBJECTS, 20))).toBe('too-large')
    const size = writeVaultFile('v1', OBJECTS).length
    expect(codeOf(() => writeVaultFile('v1', OBJECTS, size))).toBeNull()
    expect(codeOf(() => writeVaultFile('v1', OBJECTS, size - 1))).toBe('too-large')
    expect(codeOf(() => writeVaultFile('v1', OBJECTS, VAULT_FILE_MAX_BYTES, 2))).toBe('too-large')
    expect(codeOf(() => writeVaultFile('v1', OBJECTS, VAULT_FILE_MAX_BYTES, 3))).toBeNull()
    expect(VAULT_FILE_MAX_BYTES).toBe(64 * 1024 * 1024)
  })
})

describe('what the reader refuses', () => {
  const file = writeVaultFile('vault-1', OBJECTS)

  it('a file that is not ours', () => {
    expect(codeOf(() => readVaultFile(utf8('{"title":"hello"}')))).toBe('not-a-vault-file')
    expect(codeOf(() => readVaultFile(new Uint8Array()))).toBe('not-a-vault-file')
    expect(codeOf(() => readVaultFile(file.subarray(0, 3)))).toBe('not-a-vault-file')
  })

  it('a newer version, and version zero', () => {
    const newer = file.slice()
    newer[4] = 2
    expect(codeOf(() => readVaultFile(newer))).toBe('newer-version')
    const zero = file.slice()
    zero[4] = 0
    expect(codeOf(() => readVaultFile(zero))).toBe('newer-version')
  })

  it('a truncated file at every length', () => {
    for (let n = 4; n < file.length; n++)
      expect(
        codeOf(() => readVaultFile(file.subarray(0, n))),
        `length ${n}`,
      ).toBe('truncated')
  })

  it('a flipped byte anywhere after the header, caught by the checksum', () => {
    for (let i = 6; i < file.length - 8; i++) {
      const bad = file.slice()
      bad[i] = bad[i]! ^ 0xff
      expect(
        codeOf(() => readVaultFile(bad)),
        `byte ${i}`,
      ).not.toBeNull()
    }
    const bad = file.slice()
    bad[file.length - 1] = bad[file.length - 1]! ^ 1
    expect(codeOf(() => readVaultFile(bad))).toBe('damaged')
  })

  it('objects out of order, even with a good checksum', () => {
    const swapped = writeVaultFile('v1', [
      OBJECTS[0]!,
      { path: 'm/a.rbm', bytes: bytes() },
      { path: 'm/b.rbm', bytes: bytes() },
    ])
    // Index starts after: magic 4 + version 1 + id length 1 + id 2 + count 4 = 12. Entries: info.json (14), m/a.rbm (12), m/b.rbm (12).
    const at = 12 + 14
    const bad = swapped.slice()
    bad.set(swapped.subarray(at + 12, at + 24), at)
    bad.set(swapped.subarray(at, at + 12), at + 12)
    expect(codeOf(() => readVaultFile(reseal(bad)))).toBe('bad-path')
    const repeated = swapped.slice()
    repeated.set(swapped.subarray(at, at + 12), at + 12)
    expect(codeOf(() => readVaultFile(reseal(repeated)))).toBe('bad-path')
  })

  it('a size in the index that does not match the bytes, and a count that does not match the index', () => {
    const one = writeVaultFile('v1', [OBJECTS[0]!])
    const long = one.slice()
    new DataView(long.buffer).setUint32(6 + 2 + 4 + 1 + 9, 99)
    expect(codeOf(() => readVaultFile(reseal(long)))).toBe('damaged')
    const short = one.slice()
    new DataView(short.buffer).setUint32(6 + 2 + 4 + 1 + 9, 1)
    expect(codeOf(() => readVaultFile(reseal(short)))).toBe('damaged')
    const more = one.slice()
    new DataView(more.buffer).setUint32(6 + 2, 5)
    expect(codeOf(() => readVaultFile(reseal(more)))).toBe('bad-path')
    const huge = one.slice()
    new DataView(huge.buffer).setUint32(6 + 2, 20001)
    expect(codeOf(() => readVaultFile(reseal(huge)))).toBe('too-large')
  })

  it('a path that is not a vault path, with a good checksum', () => {
    const one = writeVaultFile('v1', [OBJECTS[0]!])
    const bad = one.slice()
    bad[6 + 2 + 4 + 1] = 'I'.charCodeAt(0)
    expect(codeOf(() => readVaultFile(reseal(bad)))).toBe('bad-path')
  })

  it('a file with no info.json, with a good checksum', () => {
    const one = writeVaultFile('v1', [OBJECTS[0]!])
    const renamed = one.slice()
    renamed[6 + 2 + 4 + 1] = 'x'.charCodeAt(0)
    expect(codeOf(() => readVaultFile(reseal(renamed)))).toBe('no-info')
  })

  it('a vault id that is not an id, with a good checksum', () => {
    const one = writeVaultFile('v1', [OBJECTS[0]!])
    const bad = one.slice()
    bad[6] = ' '.charCodeAt(0)
    expect(codeOf(() => readVaultFile(reseal(bad)))).toBe('damaged')
  })

  it('another vault when one is expected, and a file over the limit', () => {
    expect(codeOf(() => readVaultFile(file, { expectVaultId: 'other' }))).toBe('wrong-vault')
    expect(readVaultFile(file, { expectVaultId: 'vault-1' }).vaultId).toBe('vault-1')
    expect(codeOf(() => readVaultFile(file, { maxBytes: file.length - 1 }))).toBe('too-large')
    expect(codeOf(() => readVaultFile(file, { maxBytes: file.length }))).toBeNull()
  })
})

describe('nothing readable', () => {
  const CANARIES = ['CANARY-title-7f3a', 'CANARY-note-91bc', 'CANARY-name-c04e']
  const forms = (s: string): Uint8Array[] => {
    const b64 = btoa(s)
    const u16 = new Uint8Array(s.length * 2)
    for (let i = 0; i < s.length; i++) {
      u16[2 * i] = s.charCodeAt(i)
      u16[2 * i + 1] = 0
    }
    const u16be = new Uint8Array(s.length * 2)
    for (let i = 0; i < s.length; i++) {
      u16be[2 * i + 1] = s.charCodeAt(i)
    }
    return [utf8(s), u16, u16be, utf8(b64), utf8(encodeURIComponent(s)), utf8(s.toLowerCase())]
  }
  const contains = (hay: Uint8Array, needle: Uint8Array): boolean => {
    outer: for (let i = 0; i + needle.length <= hay.length; i++) {
      for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer
      return true
    }
    return false
  }

  it('finds no canary, in any encoding, in a file of sealed objects', async () => {
    const keys = await deriveVaultKeys(randomKey(), 'vault-1')
    const stream = await keys.streamId('board:CANARY-board-id-b7a9')
    const seal = async (text: string) =>
      sealObject(
        await keys.stream(stream),
        '0000000000000001',
        { pathClass: 'seg', stream },
        utf8(JSON.stringify({ text })),
      )
    const objects = [
      { path: 'info.json', bytes: utf8('{"vaultId":"vault-1"}') },
      ...(await Promise.all(
        CANARIES.map(async (c, i) => ({ path: `s/${stream}/dev1-0000000${i}-abcd.rbs`, bytes: await seal(c) })),
      )),
    ]
    const file = writeVaultFile('vault-1', objects)
    for (const c of CANARIES) for (const form of forms(c)) expect(contains(file, form), c).toBe(false)
    // The guard itself works: planted in the clear, it is found.
    const leaked = writeVaultFile('vault-1', [...objects, { path: 'm/leak.rbm', bytes: utf8(CANARIES[0]!) }])
    expect(contains(leaked, utf8(CANARIES[0]!))).toBe(true)
    expect(contains(file, utf8('RBVF'))).toBe(true)
  })
})

/** A file built by hand, with the right end marker and checksum, so the structure under test is the only thing wrong. */
function raw(parts: { id?: string; count: number; index: number[]; payload?: number }): Uint8Array {
  const id = parts.id ?? 'v1'
  const head = [0x52, 0x42, 0x56, 0x46, 1, id.length, ...Array.from(id, (c) => c.charCodeAt(0)), 0, 0, 0, 0]
  const body = [...head, ...parts.index, ...new Array<number>(parts.payload ?? 0).fill(7)]
  const out = new Uint8Array(body.length + 8)
  out.set(body, 0)
  out.set([0x52, 0x42, 0x56, 0x45], body.length)
  const view = new DataView(out.buffer)
  view.setUint32(6 + id.length, parts.count)
  view.setUint32(out.length - 4, crc32(out, out.length - 8))
  return out
}
const entry = (path: string, size: number) => [path.length, ...Array.from(path, (c) => c.charCodeAt(0)), 0, 0, 0, size]

describe('the edges, one by one', () => {
  it('names the constants other code relies on', () => {
    expect(VAULT_FILE_MIME).toBe('application/octet-stream')
    expect(VAULT_FILE_EXTENSION).toBe('.rbv')
    const e = new VaultFileError('damaged')
    expect(e.name).toBe('VaultFileError')
    expect(e.message).toBe('damaged')
    expect(e instanceof Error).toBe(true)
  })

  it('a wrong byte in the magic is refused wherever it is', () => {
    const good = writeVaultFile('v1', [OBJECTS[0]!])
    for (let i = 0; i < 4; i++) {
      const bad = good.slice()
      bad[i] = bad[i]! ^ 1
      expect(
        codeOf(() => readVaultFile(bad)),
        `byte ${i}`,
      ).toBe('not-a-vault-file')
    }
    expect(codeOf(() => readVaultFile(good.subarray(0, 4)))).toBe('truncated')
    expect(codeOf(() => readVaultFile(good.subarray(0, 5)))).toBe('truncated')
  })

  it('a damaged end marker is a truncated file, whichever byte of it is wrong', () => {
    const good = writeVaultFile('v1', [OBJECTS[0]!])
    for (let i = 0; i < 4; i++) {
      const bad = good.slice()
      bad[good.length - 8 + i] = bad[good.length - 8 + i]! ^ 1
      expect(
        codeOf(() => readVaultFile(bad)),
        `marker byte ${i}`,
      ).toBe('truncated')
    }
  })

  it('the shortest possible file is read as what it is, and one byte less is truncated', () => {
    const shortest = new Uint8Array([0x52, 0x42, 0x56, 0x46, 1, 0, 0x52, 0x42, 0x56, 0x45, 0, 0, 0, 0])
    new DataView(shortest.buffer).setUint32(10, crc32(shortest, 6))
    expect(shortest.length).toBe(14)
    expect(codeOf(() => readVaultFile(shortest))).toBe('damaged')
    expect(codeOf(() => readVaultFile(shortest.subarray(0, 13)))).toBe('truncated')
  })

  it('an object whose size runs past the end, a path longer than what is left, and an index that runs out are damaged', () => {
    expect(codeOf(() => readVaultFile(raw({ count: 1, index: entry('info.json', 3), payload: 2 })))).toBe('damaged')
    expect(codeOf(() => readVaultFile(raw({ count: 1, index: entry('info.json', 3), payload: 3 })))).toBeNull()
    expect(codeOf(() => readVaultFile(raw({ count: 1, index: [200, 0x61, 0x62] })))).toBe('damaged')
    expect(codeOf(() => readVaultFile(raw({ count: 1, index: [5] })))).toBe('damaged')
    expect(codeOf(() => readVaultFile(raw({ count: 20000, index: [] })))).toBe('damaged')
    expect(codeOf(() => readVaultFile(raw({ count: 20001, index: [] })))).toBe('too-large')
    expect(
      codeOf(() => readVaultFile(raw({ count: 1, index: [9, 0x69, 0x6e, 0x66, 0x6f, 0x2e, 0x6a, 0x73, 0x6f, 0x6e] }))),
    ).toBe('damaged')
  })

  it('an object that fills the file to the last byte is fine, and one byte of slack is not', () => {
    expect(codeOf(() => readVaultFile(raw({ count: 1, index: entry('info.json', 0), payload: 0 })))).toBeNull()
    expect(codeOf(() => readVaultFile(raw({ count: 1, index: entry('info.json', 0), payload: 1 })))).toBe('damaged')
  })

  it('a path of 90 characters is a path, 91 is not, in the reader and in the writer', () => {
    const ninety = `m/${'a'.repeat(88)}`
    const ninetyOne = `m/${'a'.repeat(89)}`
    expect(ninety.length).toBe(90)
    const ok = raw({ count: 2, index: [...entry('info.json', 0), ...entry(ninety, 0)] })
    expect(readVaultFile(ok).objects.map((o) => o.path)).toEqual(['info.json', ninety])
    expect(
      codeOf(() => readVaultFile(raw({ count: 2, index: [...entry('info.json', 0), ...entry(ninetyOne, 0)] }))),
    ).toBe('bad-path')
    expect(codeOf(() => writeVaultFile('v1', [OBJECTS[0]!, { path: ninety, bytes: bytes() }]))).toBeNull()
    expect(codeOf(() => writeVaultFile('v1', [OBJECTS[0]!, { path: ninetyOne, bytes: bytes() }]))).toBe('bad-path')
  })

  it('exactly the most objects is accepted, one more is not, and the default is twenty thousand', () => {
    const file = writeVaultFile('v1', OBJECTS)
    expect(codeOf(() => readVaultFile(file, { maxObjects: 3 }))).toBeNull()
    expect(codeOf(() => readVaultFile(file, { maxObjects: 2 }))).toBe('too-large')
    expect(VAULT_FILE_MAX_OBJECTS).toBe(20000)
  })

  it('whatever the input order, the file is the same', () => {
    const six = [
      'info.json',
      'm/a.rbm',
      'm/b.rbm',
      's/aaaaaaaaaaaaaaaaaaaaaaaaaa/x.rbs',
      's/aaaaaaaaaaaaaaaaaaaaaaaaaa/y.rbs',
      's/bbbbbbbbbbbbbbbbbbbbbbbbbb/x.rbs',
    ].map((path, i) => ({ path, bytes: bytes(i) }))
    const expected = hex(writeVaultFile('v1', six))
    for (let shift = 0; shift < 6; shift++) {
      const rotated = [...six.slice(shift), ...six.slice(0, shift)]
      expect(hex(writeVaultFile('v1', rotated)), `rotated ${shift}`).toBe(expected)
      expect(hex(writeVaultFile('v1', [...rotated].reverse())), `reversed ${shift}`).toBe(expected)
    }
  })
})
