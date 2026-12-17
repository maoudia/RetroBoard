/**
 * The sealed vault file, `.rbv` (change sync-ux, group 4). It holds exactly what a folder target would hold: the vault's sealed
 * objects (`info.json` included) under their paths, and nothing else, so an import is a `put` of each object followed by the normal
 * union and no merge rule is added. The file adds no cipher and no readable byte except the vault id (which `info.json` carries
 * in clear already) and the object paths (hashes and counters, never user data).
 *
 * Layout, big endian:
 *   magic "RBVF" | version u8 | vault id length u8 | vault id | object count u32
 *   count x (path length u8 | path | size u32)          the length index, paths strictly ascending
 *   the object bytes, in index order
 *   end marker "RBVE" | CRC-32 of every byte before it    the final-chunk check: a truncated file has no marker
 * The CRC detects damage and truncation; authenticity is the sealing of each object, which only the right key opens.
 */

export const VAULT_FILE_EXTENSION = '.rbv'
export const VAULT_FILE_MIME = 'application/octet-stream'
/** The newest layout this build reads. */
export const VAULT_FILE_VERSION = 1
/** What a share sheet and a phone's memory can carry; larger vaults get a clear message instead of a crash. */
export const VAULT_FILE_MAX_BYTES = 64 * 1024 * 1024
export const VAULT_FILE_MAX_OBJECTS = 20000

export type VaultFileErrorCode =
  'not-a-vault-file' | 'newer-version' | 'truncated' | 'damaged' | 'too-large' | 'wrong-vault' | 'bad-path' | 'no-info'

export class VaultFileError extends Error {
  readonly code: VaultFileErrorCode
  constructor(code: VaultFileErrorCode) {
    super(code)
    this.name = 'VaultFileError'
    this.code = code
  }
}

export interface VaultFileObject {
  readonly path: string
  readonly bytes: Uint8Array
}
export interface VaultFileContent {
  readonly vaultId: string
  readonly objects: readonly VaultFileObject[]
}

const MAGIC = [0x52, 0x42, 0x56, 0x46]
const END = [0x52, 0x42, 0x56, 0x45]
const PATH = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*){0,2}$/
const VAULT_ID = /^[A-Za-z0-9_-]{1,64}$/
const TRAILER = 8

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

export function crc32(bytes: Uint8Array, end = bytes.length): number {
  let c = 0xffffffff
  for (let i = 0; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const ascii = (s: string): Uint8Array => Uint8Array.from(s, (ch) => ch.charCodeAt(0))
const textOf = (bytes: Uint8Array): string => String.fromCharCode(...bytes)

/** Writes the file. Paths are sorted, so the same vault always gives the same layout. */
export function writeVaultFile(
  vaultId: string,
  objects: readonly VaultFileObject[],
  maxBytes = VAULT_FILE_MAX_BYTES,
  maxObjects = VAULT_FILE_MAX_OBJECTS,
): Uint8Array {
  if (!VAULT_ID.test(vaultId)) throw new VaultFileError('damaged')
  if (objects.length > maxObjects) throw new VaultFileError('too-large')
  // Stryker disable next-line EqualityOperator: two equal paths are refused right below, so their order never shows
  const sorted = [...objects].sort((a, b) => (a.path < b.path ? -1 : 1))
  if (!sorted.some((o) => o.path === 'info.json')) throw new VaultFileError('no-info')
  let head = 4 + 1 + 1 + vaultId.length + 4
  let body = 0
  for (const [i, o] of sorted.entries()) {
    if (!PATH.test(o.path) || o.path.length > 90 || (i > 0 && sorted[i - 1]!.path === o.path))
      throw new VaultFileError('bad-path')
    head += 1 + o.path.length + 4
    body += o.bytes.length
  }
  const total = head + body + TRAILER
  if (total > maxBytes) throw new VaultFileError('too-large')
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  out.set(MAGIC, 0)
  out[4] = VAULT_FILE_VERSION
  out[5] = vaultId.length
  out.set(ascii(vaultId), 6)
  let at = 6 + vaultId.length
  view.setUint32(at, sorted.length)
  at += 4
  for (const o of sorted) {
    out[at++] = o.path.length
    out.set(ascii(o.path), at)
    at += o.path.length
    view.setUint32(at, o.bytes.length)
    at += 4
  }
  for (const o of sorted) {
    out.set(o.bytes, at)
    at += o.bytes.length
  }
  out.set(END, at)
  view.setUint32(at + 4, crc32(out, at))
  return out
}

/**
 * Reads the file, refusing anything that is not exactly what `writeVaultFile` makes: wrong magic, a newer version, a truncated or
 * damaged body, paths out of order, a size over the limit. `expectVaultId` refuses a file of another vault.
 */
export function readVaultFile(
  bytes: Uint8Array,
  opts: { readonly expectVaultId?: string; readonly maxBytes?: number; readonly maxObjects?: number } = {},
): VaultFileContent {
  if (bytes.length > (opts.maxBytes ?? VAULT_FILE_MAX_BYTES)) throw new VaultFileError('too-large')
  if (MAGIC.some((b, i) => bytes[i] !== b)) throw new VaultFileError('not-a-vault-file')
  if (bytes[4]! > VAULT_FILE_VERSION || bytes[4] === 0) throw new VaultFileError('newer-version')
  const end = bytes.length - TRAILER
  if (END.some((b, i) => bytes[end + i] !== b)) throw new VaultFileError('truncated')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  if (view.getUint32(end + 4) !== crc32(bytes, end)) throw new VaultFileError('damaged')

  // A cursor over the body: every read says "damaged" when the file claims more than it holds.
  let at = 5
  const take = (n: number): number => {
    if (n > end - at) throw new VaultFileError('damaged')
    at += n
    return at - n
  }
  const u8 = (): number => bytes[take(1)]!
  const u32 = (): number => view.getUint32(take(4))
  const text = (n: number): string => {
    const from = take(n)
    return textOf(bytes.subarray(from, from + n))
  }

  const vaultId = text(u8())
  if (!VAULT_ID.test(vaultId)) throw new VaultFileError('damaged')
  if (opts.expectVaultId !== undefined && vaultId !== opts.expectVaultId) throw new VaultFileError('wrong-vault')
  const count = u32()
  if (count > (opts.maxObjects ?? VAULT_FILE_MAX_OBJECTS)) throw new VaultFileError('too-large')
  const index: { path: string; size: number }[] = []
  for (let i = 0; i < count; i++) {
    const path = text(u8())
    if (!PATH.test(path) || path.length > 90 || (i > 0 && index[i - 1]!.path >= path))
      throw new VaultFileError('bad-path')
    index.push({ path, size: u32() })
  }
  const objects = index.map((entry) => {
    const from = take(entry.size)
    return { path: entry.path, bytes: bytes.slice(from, from + entry.size) }
  })
  if (at !== end) throw new VaultFileError('damaged')
  if (!objects.some((o) => o.path === 'info.json')) throw new VaultFileError('no-info')
  return { vaultId, objects }
}
