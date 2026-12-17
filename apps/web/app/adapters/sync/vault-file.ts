/**
 * The vault as one file the person saves and carries themselves (change sync-ux, group 4). The bytes are the sealed objects of the
 * vault under their paths, written by `@retroboard/sync` (`.rbv`): nothing readable, so it can be mailed or kept in any cloud.
 * Saving goes through the system share sheet when the browser can share files and through a download otherwise; opening one is a
 * file input. This module holds the parts that touch the browser or a target; the format itself is pure.
 */
import { type ObjectInfo, type SyncTargetPort, TargetError } from '@retroboard/application'
import {
  type InfoDoc,
  VAULT_FILE_EXTENSION,
  VAULT_FILE_MIME,
  VaultFileError,
  parseInfo,
  readVaultFile,
  writeVaultFile,
} from '@retroboard/sync'
import { safeStorage } from '~/utils/storage'

/** When the last file was saved on this device (a per-device hint, never synced). */
export const LAST_BACKUP_KEY = 'rb.vault-file.last'

export const lastBackupAt = (): number | null => {
  const v = safeStorage.get<unknown>(LAST_BACKUP_KEY, null)
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}
export const rememberBackup = (at: number): void => safeStorage.set(LAST_BACKUP_KEY, at)

/** `retroboard-2026-12-05.rbv`: the day in local time, no vault data in the name. */
export function vaultFileName(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `retroboard-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}${VAULT_FILE_EXTENSION}`
}

/** Every sealed object of a target as one file. A target without a readable `info.json` holds no vault. */
export async function buildVaultFile(target: SyncTargetPort): Promise<Uint8Array> {
  const info = await target.get('info.json')
  const vaultId = info ? (parseInfo<InfoDoc>(new TextDecoder().decode(info.bytes))?.vaultId ?? null) : null
  if (!vaultId) throw new VaultFileError('no-info')
  const objects: { path: string; bytes: Uint8Array }[] = []
  const listed: ObjectInfo[] = []
  for await (const o of target.list('')) listed.push(o)
  for (const o of listed) {
    const got = o.path === 'info.json' ? info : await target.get(o.path)
    if (got) objects.push({ path: o.path, bytes: got.bytes })
  }
  return writeVaultFile(vaultId, objects)
}

/** A target that lives in memory: the place a file is opened into before its objects are unioned into the local data. */
export function createMemoryVaultTarget(): SyncTargetPort {
  const rows = new Map<string, { bytes: Uint8Array; etag: string }>()
  let n = 0
  const info = (path: string): ObjectInfo => ({ path, size: rows.get(path)!.bytes.length, etag: rows.get(path)!.etag })
  return {
    kind: 'idb',
    capabilities: {
      conditionalPut: 'etag',
      atomicPut: true,
      listsModifiedTime: false,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      for (const path of [...rows.keys()].sort()) if (path.startsWith(prefix)) yield info(path)
    },
    async get(path) {
      const r = rows.get(path)
      return r ? { bytes: r.bytes.slice(), etag: r.etag } : null
    },
    async put(path, bytes, opts) {
      const current = rows.get(path)
      if (opts?.ifMatch === 'absent' ? current : opts?.ifMatch !== undefined && current?.etag !== opts.ifMatch)
        throw new TargetError('precondition-failed')
      const etag = `e${++n}`
      rows.set(path, { bytes: bytes.slice(), etag })
      return { etag }
    },
    async delete(path) {
      rows.delete(path)
    },
    async stat(path) {
      return rows.has(path) ? info(path) : null
    },
  }
}

/** Opens a file into a fresh memory target. Throws `VaultFileError` for anything that is not a good file of `expectVaultId` (when given). */
export async function openVaultFile(
  bytes: Uint8Array,
  expectVaultId?: string,
): Promise<{ target: SyncTargetPort; vaultId: string }> {
  const content = readVaultFile(bytes, expectVaultId === undefined ? {} : { expectVaultId })
  const target = createMemoryVaultTarget()
  for (const o of content.objects) await target.put(o.path, o.bytes)
  return { target, vaultId: content.vaultId }
}

export type SaveOutcome = 'shared' | 'downloaded' | 'cancelled'

interface ShareNavigator {
  canShare?: (data: { files: File[] }) => boolean
  share?: (data: { files: File[]; title?: string }) => Promise<void>
}

/**
 * The share sheet when `canShare({ files })` allows it, a download otherwise (older Safari, desktop). A person who closes the sheet
 * has cancelled, which is not a failure. A sheet that errors for another reason falls back to the download, so the file is never lost.
 */
export async function saveVaultFile(
  bytes: Uint8Array,
  name: string,
  env: { nav: ShareNavigator; download: (name: string, bytes: Uint8Array) => void },
): Promise<SaveOutcome> {
  const file = new File([bytes as BlobPart], name, { type: VAULT_FILE_MIME })
  if (env.nav.share && env.nav.canShare?.({ files: [file] }) === true) {
    try {
      await env.nav.share({ files: [file], title: name })
      return 'shared'
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled'
    }
  }
  env.download(name, bytes)
  return 'downloaded'
}

/** A browser download of the bytes (an anchor on a blob URL, revoked right after). */
export function downloadBytes(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: VAULT_FILE_MIME }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
