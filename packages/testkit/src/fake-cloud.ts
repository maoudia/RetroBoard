/**
 * In-memory stand-ins of the cloud providers (change user-drive-storage, groups 4 to 6): the parts of GitHub's Git Data API, of
 * Dropbox's files API and of Google Drive's `appDataFolder` that the adapters use, with their refusals.
 */
import { type FakeRemote, type FakeRemoteRequest, type ResponseBody, fakeRemoteServer } from './fake-remote'

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
const jsonBody = <T>(r: FakeRemoteRequest): T => JSON.parse(text(r.body)) as T
const bearer = (r: FakeRemoteRequest, token: () => string) => r.headers.get('Authorization') === `Bearer ${token()}`
const raw = (b: Uint8Array): ResponseBody => b.slice() as Uint8Array<ArrayBuffer>
const status = (code: number, body?: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status: code, headers })
const hex = async (data: string | Uint8Array) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest(
        'SHA-1',
        (typeof data === 'string' ? new TextEncoder().encode(data) : data) as Uint8Array<ArrayBuffer>,
      ),
    ),
  ]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

export interface FakeGithub extends FakeRemote {
  readonly api: string
  readonly repository: string
  setPrivate(on: boolean): void
  /** The commit messages of the branch, oldest first. */
  commits(): string[]
  /** Another device commits: a file appears behind the adapter's back. */
  commitFile(path: string, bytes: Uint8Array): Promise<void>
}

export function createFakeGithub(
  options: { origin?: string; repository?: string; token?: string; empty?: boolean } = {},
): FakeGithub {
  const origin = options.origin ?? 'https://api.github.test'
  const repository = options.repository ?? 'ann/retro-vault'
  const token = options.token ?? 'github_pat_fake'
  let isPrivate = true
  const blobs = new Map<string, Uint8Array>()
  const trees = new Map<string, Map<string, string>>()
  const commits = new Map<string, { tree: string; parent: string | null; message: string }>()
  let head: string | null = null
  let serial = 0

  async function addTree(entries: Map<string, string>): Promise<string> {
    const sha = await hex(`tree ${serial++} ${[...entries].join()}`)
    trees.set(sha, entries)
    return sha
  }
  async function addCommit(tree: string, parent: string | null, message: string): Promise<string> {
    const sha = await hex(`commit ${serial++} ${tree}`)
    commits.set(sha, { tree, parent, message })
    return sha
  }
  async function addBlob(bytes: Uint8Array): Promise<string> {
    const sha = await hex(bytes)
    blobs.set(sha, bytes.slice())
    return sha
  }
  const files = () => (head ? trees.get(commits.get(head)!.tree)! : new Map<string, string>())
  const ready = options.empty
    ? Promise.resolve()
    : (async () => {
        head = await addCommit(await addTree(new Map()), null, 'init')
      })()

  const server = fakeRemoteServer(
    async (r) => {
      await ready
      if (!bearer(r, () => token)) return status(401)
      const prefix = `/repos/${repository}`
      if (!r.url.pathname.startsWith(prefix)) return status(404)
      const path = decodeURIComponent(r.url.pathname.slice(prefix.length))
      if (path === '') return status(200, { private: isPrivate, default_branch: 'main' })
      if (path === '/git/ref/heads/main') {
        if (!head) return status(409, { message: 'Git Repository is empty.' })
        const etag = `"${head}"`
        return r.headers.get('If-None-Match') === etag
          ? status(304, undefined, { ETag: etag })
          : status(200, { object: { sha: head } }, { ETag: etag })
      }
      if (path.startsWith('/contents/') && r.method === 'PUT') {
        const entries = new Map(files())
        entries.set(path.slice('/contents/'.length), await addBlob(new Uint8Array(0)))
        head = await addCommit(await addTree(entries), head, jsonBody<{ message: string }>(r).message)
        return status(201, {})
      }
      if (path.startsWith('/git/commits/')) {
        const c = commits.get(path.slice('/git/commits/'.length))
        return c ? status(200, { tree: { sha: c.tree } }) : status(404)
      }
      if (path.startsWith('/git/trees/') && r.method === 'GET') {
        const entries = trees.get(path.slice('/git/trees/'.length))
        return entries
          ? status(200, {
              truncated: false,
              tree: [...entries].map(([p, sha]) => ({ path: p, type: 'blob', sha, size: blobs.get(sha)!.length })),
            })
          : status(404)
      }
      if (path.startsWith('/git/blobs/')) {
        const b = blobs.get(path.slice('/git/blobs/'.length))
        return b ? new Response(raw(b)) : status(404)
      }
      if (path === '/git/blobs')
        return status(201, {
          sha: await addBlob(Uint8Array.from(atob(jsonBody<{ content: string }>(r).content), (c) => c.charCodeAt(0))),
        })
      if (path === '/git/trees') {
        const body = jsonBody<{ base_tree: string; tree: { path: string; sha: string | null }[] }>(r)
        const entries = new Map(trees.get(body.base_tree))
        for (const e of body.tree) {
          if (e.sha === null) {
            if (!entries.delete(e.path)) return status(422)
          } else entries.set(e.path, e.sha)
        }
        return status(201, { sha: await addTree(entries) })
      }
      if (path === '/git/commits') {
        const body = jsonBody<{ message: string; tree: string; parents: string[] }>(r)
        return status(201, { sha: await addCommit(body.tree, body.parents[0] ?? null, body.message) })
      }
      if (path === '/git/refs/heads/main' && r.method === 'PATCH') {
        const { sha } = jsonBody<{ sha: string }>(r)
        if (commits.get(sha)?.parent !== head) return status(422, { message: 'Update is not a fast forward' })
        head = sha
        return status(200, {})
      }
      return status(404)
    },
    () => new Map([...files()].map(([p, sha]) => [p, blobs.get(sha)!])),
  )

  return Object.assign(server, {
    api: origin,
    repository,
    setPrivate: (on: boolean) => {
      isPrivate = on
    },
    commits: () => {
      const out: string[] = []
      for (let at = head; at; at = commits.get(at)!.parent) out.unshift(commits.get(at)!.message)
      return out
    },
    async commitFile(path: string, bytes: Uint8Array) {
      await ready
      const entries = new Map(files())
      entries.set(path, await addBlob(bytes))
      head = await addCommit(await addTree(entries), head, 'sync')
    },
  })
}

export interface FakeDropbox extends FakeRemote {
  readonly api: string
  readonly content: string
  /** The access token the fake accepts now. */
  accessToken: string
}

export function createFakeDropbox(options: { origin?: string; pageSize?: number } = {}): FakeDropbox {
  const origin = options.origin ?? 'https://dropbox.test'
  const pageSize = options.pageSize ?? 500
  const files = new Map<string, { bytes: Uint8Array; rev: string }>()
  let version = 0
  const meta = (path: string) => ({
    '.tag': 'file',
    path_lower: `/${path}`,
    rev: files.get(path)!.rev,
    size: files.get(path)!.bytes.length,
    server_modified: '2026-12-11T00:00:00Z',
  })
  const conflict = (summary: string) => status(409, { error_summary: summary })
  const page = (after: string) => {
    const all = [...files.keys()].filter((p) => p > after).sort()
    const rows = all.slice(0, pageSize)
    return status(200, { entries: rows.map(meta), cursor: rows.at(-1) ?? after, has_more: all.length > rows.length })
  }
  const fake: FakeDropbox = Object.assign(
    fakeRemoteServer(
      (r) => {
        if (!bearer(r, () => fake.accessToken)) return status(401, { error_summary: 'expired_access_token/' })
        const path = r.url.pathname
        if (path === '/2/files/list_folder') return page('')
        if (path === '/2/files/list_folder/continue') return page(jsonBody<{ cursor: string }>(r).cursor)
        if (path === '/2/files/get_metadata') {
          const p = jsonBody<{ path: string }>(r).path.slice(1)
          return files.has(p) ? status(200, meta(p)) : conflict('path/not_found/..')
        }
        if (path === '/2/files/delete_v2') {
          const p = jsonBody<{ path: string }>(r).path.slice(1)
          return files.delete(p) ? status(200, {}) : conflict('path_lookup/not_found/..')
        }
        if (path !== '/2/files/download' && path !== '/2/files/upload') return status(404)
        const arg = JSON.parse(r.headers.get('Dropbox-API-Arg')!) as {
          path: string
          mode?: string | { update: string }
        }
        const key = arg.path.slice(1)
        const file = files.get(key)
        if (path === '/2/files/download')
          return file
            ? new Response(raw(file.bytes), { headers: { 'Dropbox-API-Result': JSON.stringify(meta(key)) } })
            : conflict('path/not_found/..')
        if (arg.mode === 'add' && file) return conflict('path/conflict/file/..')
        if (typeof arg.mode === 'object' && file?.rev !== arg.mode.update) return conflict('path/conflict/file/..')
        files.set(key, { bytes: r.body.slice(), rev: `rev${++version}` })
        return status(200, meta(key))
      },
      () => new Map([...files].map(([p, f]) => [p, f.bytes])),
    ),
    { api: origin, content: origin, accessToken: 'dropbox-access' },
  )
  return fake
}

export interface FakeGdrive extends FakeRemote {
  readonly api: string
  accessToken: string
}

export function createFakeGdrive(options: { origin?: string; pageSize?: number } = {}): FakeGdrive {
  const origin = options.origin ?? 'https://drive.test'
  const pageSize = options.pageSize ?? 1000
  const files = new Map<string, { id: string; name: string; bytes: Uint8Array; version: number }>()
  let serial = 0
  const meta = (f: { id: string; name: string; bytes: Uint8Array; version: number }) => ({
    id: f.id,
    name: f.name,
    size: String(f.bytes.length),
    version: String(f.version),
    modifiedTime: '2026-12-11T00:00:00Z',
  })

  const find = (haystack: Uint8Array, needle: string, from = 0) => {
    const bytes = new TextEncoder().encode(needle)
    for (let i = from; i <= haystack.length - bytes.length; i++)
      if (bytes.every((b, j) => haystack[i + j] === b)) return i
    return -1
  }
  const fake: FakeGdrive = Object.assign(
    fakeRemoteServer(
      (r) => {
        if (!bearer(r, () => fake.accessToken)) return status(401)
        const { pathname: path, searchParams: query } = r.url
        if (path === '/drive/v3/files' && r.method === 'GET') {
          const name = /^name = '(.*)'$/.exec(query.get('q') ?? '')?.[1]
          const all = [...files.values()].filter((f) => name === undefined || f.name === name)
          const from = Number(query.get('pageToken') ?? 0)
          const next = from + pageSize
          return status(200, {
            files: all.slice(from, next).map(meta),
            ...(next < all.length ? { nextPageToken: String(next) } : {}),
          })
        }
        if (path === '/upload/drive/v3/files' && r.method === 'POST') {
          const boundary = /boundary=(.+)$/.exec(r.headers.get('Content-Type')!)![1]!
          const separator = '\r\n\r\n'
          const first = find(r.body, separator) + separator.length
          const middle = find(r.body, `\r\n--${boundary}`, first)
          const second = find(r.body, separator, middle) + separator.length
          const end = r.body.length - `\r\n--${boundary}--`.length
          const name = (JSON.parse(text(r.body.slice(first, middle))) as { name: string }).name
          const file = {
            id: `f${String(++serial).padStart(8, '0')}`,
            name,
            bytes: r.body.slice(second, end),
            version: 1,
          }
          files.set(file.id, file)
          return status(200, meta(file))
        }
        const upload = /^\/upload\/drive\/v3\/files\/([^/]+)$/.exec(path)
        if (upload && r.method === 'PATCH') {
          const file = files.get(upload[1]!)
          if (!file) return status(404)
          file.bytes = r.body.slice()
          file.version += 1
          return status(200, meta(file))
        }
        const one = /^\/drive\/v3\/files\/([^/]+)$/.exec(path)
        if (!one) return status(404)
        const file = files.get(one[1]!)
        if (!file) return status(404)
        if (r.method === 'DELETE') {
          files.delete(file.id)
          return status(204)
        }
        return new Response(raw(file.bytes))
      },
      () => new Map([...files.values()].map((f) => [f.name, f.bytes])),
    ),
    { api: origin, accessToken: 'drive-access' },
  )
  return fake
}
