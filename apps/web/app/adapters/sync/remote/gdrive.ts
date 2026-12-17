/**
 * `SyncTargetPort` over the hidden application folder of Google Drive (change user-drive-storage, group 5, scope
 * `drive.appdata` only): a file's name is the object path. Drive has no usable `If-Match`, so a conditional write checks the
 * version and then writes; a write that slips in between is merged by the engine at the next pass, as on a synced folder.
 */
import {
  type ObjectInfo,
  type ObjectPath,
  type SyncTargetPort,
  TargetError,
  isObjectPath,
} from '@retroboard/application'
import {
  type RemoteDeps,
  type RemoteRequest,
  bytesOf,
  checkPath,
  checkPrefix,
  createSender,
  jsonOf,
  refusal,
} from './shared'

export interface GdriveDeps extends RemoteDeps {
  /** A current access token; throws `auth-expired` when the person must sign in again (they last an hour). */
  readonly token: () => Promise<string>
  readonly api?: string
}

export const GDRIVE_API = 'https://www.googleapis.com'

interface DriveFile {
  id: string
  name: string
  size?: string
  version?: string
  modifiedTime?: string
}
const FIELDS = 'id,name,size,version,modifiedTime'

const infoOf = (f: DriveFile): ObjectInfo => {
  const modified = Date.parse(f.modifiedTime ?? '')
  return {
    path: f.name,
    size: Number(f.size ?? 0),
    etag: f.version ?? '',
    ...(Number.isNaN(modified) ? {} : { modifiedAt: modified }),
  }
}

export function createGdriveTarget(deps: GdriveDeps): SyncTargetPort & { check(): Promise<void> } {
  const send = createSender(deps)
  const api = deps.api ?? GDRIVE_API

  async function call(url: string, init: RemoteRequest = {}): Promise<Response> {
    const res = await send(url, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${await deps.token()}` },
    })
    if (res.status !== 403) return res
    const reason = await res
      .clone()
      .text()
      .catch(() => '')
    if (/storageQuotaExceeded/.test(reason)) throw new TargetError('target-full')
    if (/[rR]ateLimitExceeded/.test(reason)) throw new TargetError('throttled', { retryAfterMs: 60_000 })
    return res
  }

  /** Files of the application folder, all of them or those with exactly one name. */
  async function* files(name?: string): AsyncIterable<DriveFile> {
    let page: string | null = null
    do {
      const query = new URLSearchParams({
        spaces: 'appDataFolder',
        pageSize: '1000',
        fields: `nextPageToken,files(${FIELDS})`,
        ...(name === undefined ? {} : { q: `name = '${name}'` }),
        ...(page === null ? {} : { pageToken: page }),
      })
      const res = await call(`${api}/drive/v3/files?${query.toString()}`)
      if (!res.ok) throw refusal(res.status)
      const body = await jsonOf<{ files?: DriveFile[]; nextPageToken?: string }>(res)
      yield* body.files ?? []
      page = body.nextPageToken ?? null
    } while (page !== null)
  }

  /** The file of a path: names are not unique in Drive, so the oldest by id wins on every device. */
  async function find(path: string): Promise<DriveFile | null> {
    let found: DriveFile | null = null
    // The path has no quote or backslash (checked), so the query needs no escaping.
    for await (const f of files(path)) if (!found || f.id < found.id) found = f
    return found
  }

  async function stat(path: ObjectPath): Promise<ObjectInfo | null> {
    checkPath(path)
    const f = await find(path)
    return f ? infoOf(f) : null
  }

  async function upload(
    url: string,
    method: string,
    headers: Record<string, string>,
    body: BodyInit,
  ): Promise<{ etag: string }> {
    const res = await call(url, { method, headers, body })
    if (res.status === 404) throw new TargetError('precondition-failed')
    if (!res.ok) throw refusal(res.status)
    return { etag: (await jsonOf<DriveFile>(res)).version ?? '' }
  }

  return {
    kind: 'gdrive',
    capabilities: {
      conditionalPut: 'etag',
      atomicPut: true,
      listsModifiedTime: true,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      checkPrefix(prefix)
      const seen = new Set<string>()
      for await (const f of files()) {
        if (!isObjectPath(f.name) || !f.name.startsWith(prefix) || seen.has(f.name)) continue
        seen.add(f.name)
        yield infoOf(f)
      }
    },
    async get(path) {
      checkPath(path)
      const f = await find(path)
      if (!f) return null
      const res = await call(`${api}/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`)
      if (res.status === 404) return null
      if (!res.ok) throw refusal(res.status)
      return { bytes: await bytesOf(res), etag: f.version ?? '' }
    },
    async put(path, bytes, opts) {
      checkPath(path)
      const f = await find(path)
      const match = opts?.ifMatch
      if (match === 'absent' ? f !== null : match !== undefined && f?.version !== match)
        throw new TargetError('precondition-failed')
      if (f)
        return upload(
          `${api}/upload/drive/v3/files/${encodeURIComponent(f.id)}?uploadType=media&fields=${FIELDS}`,
          'PATCH',
          { 'Content-Type': 'application/octet-stream' },
          bytes as BodyInit,
        )
      const boundary = `rb-${bytes.length}-${path.length}-part`
      const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: path, parents: ['appDataFolder'] })}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`
      const body = new Blob([head, bytes as Uint8Array<ArrayBuffer>, `\r\n--${boundary}--`])
      return upload(
        `${api}/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`,
        'POST',
        { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      )
    },
    async delete(path) {
      checkPath(path)
      for await (const f of files(path)) {
        const res = await call(`${api}/drive/v3/files/${encodeURIComponent(f.id)}`, { method: 'DELETE' })
        if (!res.ok && res.status !== 404) throw refusal(res.status)
      }
    },
    stat,
    async check() {
      const res = await call(`${api}/drive/v3/files?spaces=appDataFolder&pageSize=1&fields=files(id)`)
      if (!res.ok) throw refusal(res.status)
    },
  }
}
