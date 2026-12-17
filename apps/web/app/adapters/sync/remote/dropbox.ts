/**
 * `SyncTargetPort` over a Dropbox app folder (change user-drive-storage, group 6): `list_folder` with its cursor, `rev` as the
 * etag, `add` for a create-only write and `update` with the rev for a conditional one. The access token comes from the caller,
 * which renews it with the refresh token.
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

export interface DropboxDeps extends RemoteDeps {
  /** A current access token; throws a `TargetError` (`auth-expired` when the person must connect again). */
  readonly token: () => Promise<string>
  /** The access token was refused: the next `token()` gets a new one. */
  readonly invalidate: () => void
  readonly api?: string
  readonly content?: string
}

export const DROPBOX_API = 'https://api.dropboxapi.com'
export const DROPBOX_CONTENT = 'https://content.dropboxapi.com'

interface Meta {
  '.tag'?: string
  path_lower?: string
  rev?: string
  size?: number
  server_modified?: string
}

const infoOf = (m: Meta): ObjectInfo | null => {
  const path = (m.path_lower ?? '').slice(1)
  if ((m['.tag'] !== undefined && m['.tag'] !== 'file') || !isObjectPath(path) || !m.rev) return null
  const modified = Date.parse(m.server_modified ?? '')
  return { path, size: m.size ?? 0, etag: m.rev, ...(Number.isNaN(modified) ? {} : { modifiedAt: modified }) }
}

/** What Dropbox's 409 means: its summary starts with the failing field and the reason. */
function conflict(summary: string): TargetError | null {
  if (summary.includes('not_found')) return null
  if (summary.includes('conflict')) return new TargetError('precondition-failed')
  if (summary.includes('insufficient_space')) return new TargetError('target-full')
  return new TargetError('unsupported')
}

export function createDropboxTarget(deps: DropboxDeps): SyncTargetPort & { check(): Promise<void> } {
  const send = createSender(deps)
  const api = deps.api ?? DROPBOX_API
  const content = deps.content ?? DROPBOX_CONTENT

  async function call(url: string, init: RemoteRequest): Promise<Response> {
    for (let refreshed = false; ; refreshed = true) {
      const res = await send(url, {
        ...init,
        method: 'POST',
        headers: { ...init.headers, Authorization: `Bearer ${await deps.token()}` },
      })
      if (res.status !== 401) return res
      if (refreshed) throw new TargetError('auth-expired')
      deps.invalidate()
    }
  }
  const rpc = (path: string, body: unknown) =>
    call(`${api}/2/${path}`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

  /** The answer of a call, or null where Dropbox says the path is not there. */
  async function answer(res: Response): Promise<Response | null> {
    if (res.ok) return res
    if (res.status !== 409) throw refusal(res.status)
    const failed = conflict((await jsonOf<{ error_summary?: string }>(res)).error_summary ?? '')
    if (failed) throw failed
    return null
  }

  async function stat(path: ObjectPath): Promise<ObjectInfo | null> {
    checkPath(path)
    const res = await answer(await rpc('files/get_metadata', { path: `/${path}` }))
    return res ? infoOf(await jsonOf<Meta>(res)) : null
  }

  return {
    kind: 'dropbox',
    capabilities: {
      conditionalPut: 'etag',
      atomicPut: true,
      listsModifiedTime: true,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      checkPrefix(prefix)
      let res = await answer(await rpc('files/list_folder', { path: '', recursive: true, limit: 2000 }))
      while (res) {
        const page = await jsonOf<{ entries: Meta[]; cursor: string; has_more: boolean }>(res)
        for (const entry of page.entries) {
          const info = infoOf(entry)
          if (info && info.path.startsWith(prefix)) yield info
        }
        res = page.has_more ? await answer(await rpc('files/list_folder/continue', { cursor: page.cursor })) : null
      }
    },
    async get(path) {
      checkPath(path)
      const res = await answer(
        await call(`${content}/2/files/download`, {
          headers: { 'Dropbox-API-Arg': JSON.stringify({ path: `/${path}` }) },
        }),
      )
      if (!res) return null
      let rev = ''
      try {
        rev = (JSON.parse(res.headers.get('Dropbox-API-Result') ?? '{}') as Meta).rev ?? ''
      } catch {
        /* asked below */
      }
      const bytes = await bytesOf(res)
      return { bytes, etag: rev || ((await stat(path))?.etag ?? '') }
    },
    async put(path, bytes, opts) {
      checkPath(path)
      const match = opts?.ifMatch
      const mode = match === undefined ? 'overwrite' : match === 'absent' ? 'add' : { '.tag': 'update', update: match }
      const res = await answer(
        await call(`${content}/2/files/upload`, {
          headers: {
            'Content-Type': 'application/octet-stream',
            'Dropbox-API-Arg': JSON.stringify({
              path: `/${path}`,
              mode,
              autorename: false,
              strict_conflict: match !== undefined,
              mute: true,
            }),
          },
          body: bytes as BodyInit,
        }),
      )
      // A rev that is not the file's, or a file that is not there, under `update`.
      if (!res) throw new TargetError('precondition-failed')
      return { etag: (await jsonOf<Meta>(res)).rev ?? '' }
    },
    async delete(path) {
      checkPath(path)
      await answer(await rpc('files/delete_v2', { path: `/${path}` }))
    },
    stat,
    async check() {
      await answer(await rpc('files/list_folder', { path: '', limit: 1 }))
    },
  }
}
