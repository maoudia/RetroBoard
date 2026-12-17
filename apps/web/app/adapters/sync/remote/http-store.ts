/**
 * `SyncTargetPort` over the generic HTTP profile (change user-drive-storage, group 9, `docs/storage-http.md`): `GET`, `PUT` and
 * `DELETE` on `<base>/<path>`, preconditions as `If-Match` and `If-None-Match: *`, and a listing `GET <base>/?prefix=<p>` that
 * answers JSON `[{ "path", "size", "etag" }]`. A store without a listing is refused: the vault needs it.
 */
import {
  type ObjectInfo,
  type ObjectPath,
  type SyncTargetPort,
  TargetError,
  isObjectPath,
} from '@retroboard/application'
import { type RemoteDeps, bytesOf, checkPath, checkPrefix, createSender, jsonOf, refusal, serverUrl } from './shared'

export interface HttpSettings {
  readonly url: string
  /** The header the token goes in, such as `Authorization` or `X-Api-Key`. */
  readonly header: string
  /** Its whole value, such as `Bearer abc`. */
  readonly token: string
}

const HEADER = /^[A-Za-z][A-Za-z0-9-]{0,63}$/

export function createHttpTarget(
  settings: HttpSettings,
  deps: RemoteDeps,
): SyncTargetPort & { check(): Promise<void> } {
  const base = serverUrl(settings.url)
  if (!base || !HEADER.test(settings.header)) throw new TargetError('unsupported')
  const send = createSender(deps)
  const auth = { [settings.header]: settings.token }
  const urlOf = (path: string): string => `${base}/${path.split('/').map(encodeURIComponent).join('/')}`

  /** The listing of a prefix; anything that is not the profile's JSON is `unsupported`. */
  async function listing(prefix: string): Promise<ObjectInfo[]> {
    const res = await send(`${base}/?prefix=${encodeURIComponent(prefix)}`, { headers: auth })
    if (res.status === 404 || res.status === 405) throw new TargetError('unsupported')
    if (!res.ok) throw refusal(res.status)
    let rows: unknown
    try {
      rows = await res.json()
    } catch {
      throw new TargetError('unsupported')
    }
    if (!Array.isArray(rows)) throw new TargetError('unsupported')
    return rows.flatMap((row) => {
      const r = row as { path?: unknown; size?: unknown; etag?: unknown } | null
      return typeof r?.path === 'string' &&
        isObjectPath(r.path) &&
        r.path.startsWith(prefix) &&
        Number.isSafeInteger(r.size) &&
        typeof r.etag === 'string'
        ? [{ path: r.path, size: r.size as number, etag: r.etag }]
        : []
    })
  }

  const stat = async (path: ObjectPath): Promise<ObjectInfo | null> => {
    checkPath(path)
    return (await listing(path)).find((o) => o.path === path) ?? null
  }

  return {
    kind: 'http',
    capabilities: {
      conditionalPut: 'etag',
      atomicPut: true,
      listsModifiedTime: false,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      checkPrefix(prefix)
      yield* await listing(prefix)
    },
    async get(path) {
      checkPath(path)
      const res = await send(urlOf(path), { headers: auth })
      if (res.status === 404) return null
      if (!res.ok) throw refusal(res.status)
      const bytes = await bytesOf(res)
      return { bytes, etag: res.headers.get('ETag') ?? (await stat(path))?.etag ?? '' }
    },
    async put(path, bytes, opts) {
      checkPath(path)
      const match = opts?.ifMatch
      const res = await send(urlOf(path), {
        method: 'PUT',
        headers: {
          ...auth,
          'Content-Type': 'application/octet-stream',
          ...(match === undefined ? {} : match === 'absent' ? { 'If-None-Match': '*' } : { 'If-Match': match }),
        },
        body: bytes as BodyInit,
      })
      if (res.status === 404 && match !== undefined) throw new TargetError('precondition-failed')
      if (!res.ok) throw refusal(res.status)
      const given = res.headers.get('ETag')
      if (given !== null) return { etag: given }
      const made = await jsonOf<{ etag?: unknown }>(res).catch(() => null)
      return { etag: typeof made?.etag === 'string' ? made.etag : ((await stat(path))?.etag ?? '') }
    },
    async delete(path) {
      checkPath(path)
      const res = await send(urlOf(path), { method: 'DELETE', headers: auth })
      if (!res.ok && res.status !== 404) throw refusal(res.status)
    },
    stat,
    async check() {
      await listing('')
    },
  }
}
