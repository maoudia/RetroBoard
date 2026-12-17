/**
 * `SyncTargetPort` over a WebDAV folder (change user-drive-storage, group 7): Basic authentication with an app password, `PROPFIND`
 * one level at a time, `GET`, `DELETE`, `MKCOL`, and writes that never show half a file: a plain or create-only write goes to
 * `tmp/` and is moved into place; a write that replaces a known version is a `PUT` with `If-Match`, which the server checks and
 * applies in one step. Credentials go to the origin they were entered for and nowhere else: every URL is built from it.
 */
import { type ObjectInfo, type ObjectPath, type SyncTargetPort, TargetError } from '@retroboard/application'
import {
  type RemoteDeps,
  bytesOf,
  checkPath,
  checkPrefix,
  createSender,
  refusal,
  serverUrl,
  xmlBlocks,
  xmlText,
} from './shared'

export interface WebdavSettings {
  /** The folder the vault lives in, such as `https://cloud.example/remote.php/dav/files/ann/RetroBoard`. */
  readonly url: string
  readonly username: string
  readonly password: string
  /** What the probe found: false for a server that ignores `If-Match` on a `PUT`. */
  readonly conditional?: boolean
}

const PROPFIND =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>'

const basic = (user: string, password: string): string =>
  `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)))}`

interface Entry {
  readonly path: string
  readonly folder: boolean
  readonly size: number
  readonly etag: string
}

export type CheckedTarget = SyncTargetPort & {
  check(): Promise<void>
  /** Writes a probe object twice, create-only: a server that accepts the second ignores preconditions. */
  probe(): Promise<boolean>
}

export function createWebdavTarget(settings: WebdavSettings, deps: RemoteDeps): CheckedTarget {
  const checked = serverUrl(settings.url)
  if (!checked) throw new TargetError('unsupported')
  const base: string = checked
  const send = createSender(deps)
  const auth = { Authorization: basic(settings.username, settings.password) }
  const random = deps.random ?? Math.random
  const root = decodeURIComponent(new URL(base).pathname).replace(/\/+$/, '')
  const urlOf = (path: string): string =>
    path === '' ? base : `${base}/${path.split('/').map(encodeURIComponent).join('/')}`

  /** The entries of one folder (itself excluded), or null when it is not there. */
  async function children(folder: string): Promise<Entry[] | null> {
    const res = await send(`${urlOf(folder)}/`, {
      method: 'PROPFIND',
      headers: { ...auth, Depth: '1', 'Content-Type': 'application/xml' },
      body: PROPFIND,
    })
    if (res.status === 404) return null
    if (res.status !== 207) throw refusal(res.status)
    return parse(await res.text()).filter((e) => e.path !== folder)
  }

  function parse(xml: string): Entry[] {
    return xmlBlocks(xml, 'response').flatMap((block) => {
      const href = xmlText(block, 'href')
      if (!href) return []
      // The server names resources by their path or by a whole URL; only what lies under the folder is ours.
      const full = decodeURIComponent(new URL(href, base).pathname).replace(/\/+$/, '')
      if (full !== root && !full.startsWith(`${root}/`)) return []
      const path = full.slice(root.length + 1)
      return [
        {
          path,
          folder: /<(?:[\w-]+:)?collection\b/.test(block),
          size: Number(xmlText(block, 'getcontentlength') ?? 0),
          etag: xmlText(block, 'getetag') ?? '',
        },
      ]
    })
  }

  async function stat(path: ObjectPath): Promise<ObjectInfo | null> {
    checkPath(path)
    const res = await send(urlOf(path), {
      method: 'PROPFIND',
      headers: { ...auth, Depth: '0', 'Content-Type': 'application/xml' },
      body: PROPFIND,
    })
    if (res.status === 404) return null
    if (res.status !== 207) throw refusal(res.status)
    const [entry] = parse(await res.text())
    return entry && !entry.folder ? { path, size: entry.size, etag: entry.etag } : null
  }

  /** Makes the folders of `path` one level at a time; one that exists answers 405. */
  async function makeFolders(path: string): Promise<void> {
    const parts = path.split('/').slice(0, -1)
    for (let i = 0; i <= parts.length; i++) {
      const res = await send(`${urlOf(parts.slice(0, i).join('/'))}/`, { method: 'MKCOL', headers: auth })
      if (!res.ok && res.status !== 405) throw refusal(res.status)
    }
  }

  const etagOf = async (res: Response, path: string): Promise<string> =>
    res.headers.get('ETag') ?? (await stat(path))?.etag ?? ''

  /** A `PUT` that creates the folders it needs when the server says they are missing. */
  async function putAt(path: string, bytes: Uint8Array, headers: Record<string, string>): Promise<Response> {
    const request = {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/octet-stream', ...headers },
      body: bytes as BodyInit,
    }
    let res = await send(urlOf(path), request)
    if (res.status === 409 || res.status === 404) {
      await makeFolders(path)
      res = await send(urlOf(path), request)
    }
    return res
  }

  return {
    kind: 'webdav',
    capabilities: {
      conditionalPut: settings.conditional === false ? 'none' : 'etag',
      atomicPut: true,
      listsModifiedTime: false,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      checkPrefix(prefix)
      const folders = [prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/')) : '']
      while (folders.length) {
        const folder = folders.shift()!
        for (const e of (await children(folder)) ?? []) {
          if (e.folder) {
            if (`${e.path}/`.startsWith(prefix) || prefix.startsWith(`${e.path}/`)) folders.push(e.path)
          } else if (e.path.startsWith(prefix) && !e.path.startsWith('tmp/'))
            yield { path: e.path, size: e.size, etag: e.etag }
        }
      }
    },
    async get(path) {
      checkPath(path)
      const res = await send(urlOf(path), { headers: auth })
      if (res.status === 404) return null
      if (!res.ok) throw refusal(res.status)
      const bytes = await bytesOf(res)
      return { bytes, etag: await etagOf(res, path) }
    },
    async put(path, bytes, opts) {
      checkPath(path)
      if (opts?.ifMatch !== undefined && opts.ifMatch !== 'absent') {
        // Replacing a version: the object must be there with it, which `If-Match` says for the server.
        const res = await send(urlOf(path), {
          method: 'PUT',
          headers: { ...auth, 'Content-Type': 'application/octet-stream', 'If-Match': opts.ifMatch },
          body: bytes as BodyInit,
        })
        if (res.status === 404 || res.status === 409) throw new TargetError('precondition-failed')
        if (!res.ok) throw refusal(res.status)
        return { etag: await etagOf(res, path) }
      }
      const temp = `tmp/${Math.floor(random() * 0xffffffff)
        .toString(16)
        .padStart(8, '0')}.part`
      const staged = await putAt(temp, bytes, {})
      if (!staged.ok) throw refusal(staged.status)
      const move = () =>
        send(urlOf(temp), {
          method: 'MOVE',
          headers: { ...auth, Destination: urlOf(path), Overwrite: opts?.ifMatch === 'absent' ? 'F' : 'T' },
        })
      let res = await move()
      // A missing folder is 409 to the standard and 403 or 404 to some servers.
      if (res.status === 409 || res.status === 404 || res.status === 403) {
        await makeFolders(path)
        res = await move()
      }
      if (!res.ok) {
        await send(urlOf(temp), { method: 'DELETE', headers: auth }).catch(() => undefined)
        throw refusal(res.status)
      }
      return { etag: (await stat(path))?.etag ?? '' }
    },
    async delete(path) {
      checkPath(path)
      const res = await send(urlOf(path), { method: 'DELETE', headers: auth })
      if (!res.ok && res.status !== 404) throw refusal(res.status)
    },
    stat,
    async probe() {
      const path = 'probe.bin'
      const headers = { ...auth, 'Content-Type': 'application/octet-stream', 'If-None-Match': '*' }
      await send(urlOf(path), { method: 'DELETE', headers: auth })
      const first = await putAt(path, new Uint8Array([1]), { 'If-None-Match': '*' })
      if (!first.ok) throw refusal(first.status)
      const second = await send(urlOf(path), { method: 'PUT', headers, body: new Uint8Array([2]) })
      await send(urlOf(path), { method: 'DELETE', headers: auth })
      return second.status === 412
    },
    /** The folder answers a listing, made if it is not there yet. A refusal of the preflight arrives as `unreachable`. */
    async check() {
      if ((await children('')) !== null) return
      const res = await send(`${base}/`, { method: 'MKCOL', headers: auth })
      if (!res.ok) throw refusal(res.status)
    },
  }
}
