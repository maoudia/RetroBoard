/**
 * In-memory stand-ins of the servers a person may own (change user-drive-storage, groups 7 to 9): a WebDAV folder, an S3
 * bucket and a store of the generic HTTP profile, each a `fetch` over one map of objects. Faults are injected like the other
 * fakes: a status for the next requests, or the network gone.
 */
export interface FakeRemoteRequest {
  readonly method: string
  readonly url: URL
  readonly headers: Headers
  readonly body: Uint8Array
}

export interface FakeRemote {
  /** `fetch` of this server: cross-origin preflights are answered, and every answer allows the page's origin. */
  fetch(input: string | URL, init?: RequestInit): Promise<Response>
  /** Stored objects by their path under the vault's root. */
  objects(): ReadonlyMap<string, Uint8Array>
  readonly requests: FakeRemoteRequest[]
  /** The next `times` requests answer `status` (with `Retry-After` when given). */
  fail(status: number, times?: number, headers?: Record<string, string>): void
  offline(times?: number): void
}

interface Stored {
  bytes: Uint8Array
  etag: string
  modifiedAt: number
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, PROPFIND, MKCOL, MOVE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, content-type, depth, destination, overwrite, if-match, if-none-match, x-api-key, x-amz-content-sha256, x-amz-date, x-github-api-version, dropbox-api-arg',
  'Access-Control-Expose-Headers': 'ETag, Retry-After, Dropbox-API-Result',
}

/** What a `Response` takes: named through it, because a package with no DOM types imports this one. */
export type ResponseBody = ConstructorParameters<typeof Response>[0]
const bytesBody = (b: Uint8Array): ResponseBody => b.slice() as Uint8Array<ArrayBuffer>

/** The shared front of a fake server: preflights, injected faults, a record of the requests, and the page's origin allowed. */
export function fakeRemoteServer(
  handle: (r: FakeRemoteRequest) => Response | Promise<Response>,
  objects: () => ReadonlyMap<string, Uint8Array>,
): FakeRemote {
  const requests: FakeRemoteRequest[] = []
  const faults: { status: number; headers: Record<string, string> }[] = []
  let down = 0
  return {
    requests,
    objects,
    fail(status, times = 1, headers = {}) {
      for (let i = 0; i < times; i++) faults.push({ status, headers })
    },
    offline(times = 1) {
      down += times
    },
    async fetch(input, init = {}) {
      if (down > 0) {
        down -= 1
        throw new TypeError('Failed to fetch')
      }
      const request: FakeRemoteRequest = {
        method: (init.method ?? 'GET').toUpperCase(),
        url: new URL(String(input)),
        headers: new Headers(init.headers),
        body: init.body ? new Uint8Array(await new Response(init.body).arrayBuffer()) : new Uint8Array(0),
      }
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
      requests.push(request)
      const fault = faults.shift()
      const answer = fault
        ? new Response(null, { status: fault.status, headers: fault.headers })
        : await handle(request)
      for (const [k, v] of Object.entries(CORS)) answer.headers.set(k, v)
      return answer
    },
  }
}

const stored = (files: Map<string, Stored>) => () => new Map([...files].map(([k, v]) => [k, v.bytes]))

function writer(files: Map<string, Stored>) {
  let version = 0
  return (path: string, bytes: Uint8Array): Stored => {
    const stored = { bytes: bytes.slice(), etag: `"v${++version}"`, modifiedAt: 1_700_000_000_000 + version }
    files.set(path, stored)
    return stored
  }
}

/** Whether `If-Match` and `If-None-Match: *` let a write through. */
function allowed(r: FakeRemoteRequest, current: Stored | undefined, honoured = true): boolean {
  if (!honoured) return true
  if (r.headers.get('If-None-Match') === '*') return !current
  const match = r.headers.get('If-Match')
  return match === null || current?.etag === match
}

const underRoot = (url: URL, root: string): string | null => {
  const path = decodeURIComponent(url.pathname).replace(/\/+$/, '')
  if (path === root) return ''
  return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : null
}

const basicOf = (user: string, password: string): string => `Basic ${btoa(`${user}:${password}`)}`

export interface FakeWebdavOptions {
  readonly origin?: string
  readonly root?: string
  readonly username?: string
  readonly password?: string
  /** False: a server that ignores preconditions on `PUT`. */ readonly conditional?: boolean
}

export function createFakeWebdav(
  options: FakeWebdavOptions = {},
): FakeRemote & { readonly url: string; readonly folders: ReadonlySet<string> } {
  const origin = options.origin ?? 'https://dav.test'
  const root = options.root ?? '/dav/vault'
  const credentials = basicOf(options.username ?? 'ann', options.password ?? 'app-password')
  const files = new Map<string, Stored>()
  const folders = new Set<string>([''])
  const write = writer(files)
  const parent = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')

  function entry(path: string, folder: boolean): string {
    const f = files.get(path)
    const props = folder
      ? '<d:resourcetype><d:collection/></d:resourcetype>'
      : `<d:resourcetype/><d:getcontentlength>${f!.bytes.length}</d:getcontentlength><d:getetag>${f!.etag.replace(/"/g, '&quot;')}</d:getetag>`
    const href = `${root}${path === '' ? '' : `/${path}`}${folder ? '/' : ''}`
    return `<d:response><d:href>${href}</d:href><d:propstat><d:prop>${props}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`
  }
  const multistatus = (entries: string[]) =>
    new Response(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${entries.join('')}</d:multistatus>`, {
      status: 207,
      headers: { 'Content-Type': 'application/xml' },
    })

  const fake = fakeRemoteServer((r) => {
    if (r.headers.get('Authorization') !== credentials) return new Response(null, { status: 401 })
    const path = underRoot(r.url, root)
    if (path === null) return new Response(null, { status: 403 })
    const file = files.get(path)
    if (r.method === 'PROPFIND') {
      if (file) return multistatus([entry(path, false)])
      if (!folders.has(path)) return new Response(null, { status: 404 })
      if (r.headers.get('Depth') === '0') return multistatus([entry(path, true)])
      const under = (all: Iterable<string>) => [...all].filter((p) => p !== '' && parent(p) === path).sort()
      return multistatus([
        entry(path, true),
        ...under(folders).map((p) => entry(p, true)),
        ...under(files.keys()).map((p) => entry(p, false)),
      ])
    }
    if (r.method === 'MKCOL') {
      if (folders.has(path)) return new Response(null, { status: 405 })
      if (path !== '' && !folders.has(parent(path))) return new Response(null, { status: 409 })
      folders.add(path)
      return new Response(null, { status: 201 })
    }
    if (r.method === 'GET')
      return file
        ? new Response(bytesBody(file.bytes), { headers: { ETag: file.etag } })
        : new Response(null, { status: 404 })
    if (r.method === 'PUT') {
      if (!folders.has(parent(path))) return new Response(null, { status: 409 })
      if (!allowed(r, file, options.conditional !== false)) return new Response(null, { status: 412 })
      return new Response(null, { status: file ? 204 : 201, headers: { ETag: write(path, r.body).etag } })
    }
    if (r.method === 'MOVE') {
      const to = underRoot(new URL(r.headers.get('Destination')!), root)
      if (!file || to === null) return new Response(null, { status: 404 })
      if (!folders.has(parent(to))) return new Response(null, { status: 409 })
      if (r.headers.get('Overwrite') === 'F' && files.has(to)) return new Response(null, { status: 412 })
      write(to, file.bytes)
      files.delete(path)
      return new Response(null, { status: 201 })
    }
    if (r.method === 'DELETE')
      return new Response(null, { status: files.delete(path) || folders.delete(path) ? 204 : 404 })
    return new Response(null, { status: 405 })
  }, stored(files))
  // The root folder is not there until the adapter makes it: only its parent is.
  return Object.assign(fake, { url: `${origin}${root}`, folders })
}

export interface FakeS3Options {
  readonly origin?: string
  readonly bucket?: string
  readonly accessKeyId?: string
  readonly pageSize?: number
  /** False: a store that ignores `If-Match` and `If-None-Match`. */ readonly conditional?: boolean
}

export function createFakeS3(
  options: FakeS3Options = {},
): FakeRemote & { readonly endpoint: string; readonly bucket: string } {
  const origin = options.origin ?? 'https://s3.test'
  const bucket = options.bucket ?? 'retro-vault'
  const keyId = options.accessKeyId ?? 'AKIAFAKE'
  const pageSize = options.pageSize ?? 1000
  const files = new Map<string, Stored>()
  const write = writer(files)
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

  const fake = fakeRemoteServer((r) => {
    if (!r.headers.get('authorization')?.startsWith(`AWS4-HMAC-SHA256 Credential=${keyId}/`))
      return new Response(null, { status: 403 })
    const parts = decodeURIComponent(r.url.pathname).slice(1).split('/')
    if (parts[0] !== bucket) return new Response(null, { status: 404 })
    const key = parts.slice(1).join('/')
    if (key === '') {
      const prefix = r.url.searchParams.get('prefix') ?? ''
      const after = r.url.searchParams.get('continuation-token') ?? ''
      const max = Math.min(Number(r.url.searchParams.get('max-keys') ?? pageSize), pageSize)
      const all = [...files.keys()].filter((k) => k.startsWith(prefix) && k > after).sort()
      const page = all.slice(0, max)
      const rows = page
        .map((k) => {
          const f = files.get(k)!
          return `<Contents><Key>${escape(k)}</Key><LastModified>${new Date(f.modifiedAt).toISOString()}</LastModified><ETag>${escape(f.etag)}</ETag><Size>${f.bytes.length}</Size></Contents>`
        })
        .join('')
      const more = all.length > page.length
      return new Response(
        `<ListBucketResult><IsTruncated>${more}</IsTruncated>${rows}${more ? `<NextContinuationToken>${escape(page.at(-1)!)}</NextContinuationToken>` : ''}</ListBucketResult>`,
      )
    }
    const file = files.get(key)
    if (r.method === 'HEAD')
      return file
        ? new Response(null, { headers: { ETag: file.etag, 'Content-Length': String(file.bytes.length) } })
        : new Response(null, { status: 404 })
    if (r.method === 'GET')
      return file
        ? new Response(bytesBody(file.bytes), { headers: { ETag: file.etag } })
        : new Response(null, { status: 404 })
    if (r.method === 'PUT') {
      if (options.conditional !== false && r.headers.get('if-match') !== null && !file)
        return new Response(null, { status: 404 })
      if (!allowed(r, file, options.conditional !== false)) return new Response(null, { status: 412 })
      return new Response(null, { headers: { ETag: write(key, r.body).etag } })
    }
    if (r.method === 'DELETE') {
      files.delete(key)
      return new Response(null, { status: 204 })
    }
    return new Response(null, { status: 405 })
  }, stored(files))
  return Object.assign(fake, { endpoint: origin, bucket })
}

export interface FakeHttpStoreOptions {
  readonly origin?: string
  readonly root?: string
  readonly header?: string
  readonly token?: string
}

export function createFakeHttpStore(options: FakeHttpStoreOptions = {}): FakeRemote & { readonly url: string } {
  const origin = options.origin ?? 'https://store.test'
  const root = options.root ?? '/vault'
  const header = options.header ?? 'Authorization'
  const token = options.token ?? 'Bearer secret-token'
  const files = new Map<string, Stored>()
  const write = writer(files)

  const fake = fakeRemoteServer((r) => {
    if (r.headers.get(header) !== token) return new Response(null, { status: 401 })
    const path = underRoot(r.url, root)
    if (path === null) return new Response(null, { status: 404 })
    if (path === '') {
      const prefix = r.url.searchParams.get('prefix') ?? ''
      const rows = [...files]
        .filter(([k]) => k.startsWith(prefix))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, f]) => ({ path: k, size: f.bytes.length, etag: f.etag }))
      return Response.json(rows)
    }
    const file = files.get(path)
    if (r.method === 'GET')
      return file
        ? new Response(bytesBody(file.bytes), { headers: { ETag: file.etag } })
        : new Response(null, { status: 404 })
    if (r.method === 'PUT') {
      if (!allowed(r, file)) return new Response(null, { status: 412 })
      return new Response(null, { status: file ? 200 : 201, headers: { ETag: write(path, r.body).etag } })
    }
    if (r.method === 'DELETE') return new Response(null, { status: files.delete(path) ? 204 : 404 })
    return new Response(null, { status: 405 })
  }, stored(files))
  return Object.assign(fake, { url: `${origin}${root}` })
}
