/**
 * `SyncTargetPort` over a private GitHub repository (change user-drive-storage, group 4) through the Git Data API: writes are
 * staged as blobs and committed once per sync pass (`flush`), so a pass is one commit and stays within the limits on content
 * creation; the branch moves only forward, so a commit made meanwhile by another device refuses ours and the pass is run again.
 * The repository must be private: it is checked at connect and at the start of every pass, and a public one stops sync.
 */
import { type ObjectInfo, type SyncTargetPort, TargetError } from '@retroboard/application'
import {
  type RemoteDeps,
  type RemoteRequest,
  bytesOf,
  checkPath,
  checkPrefix,
  createSender,
  jsonOf,
  refusal,
  retryAfterMs,
} from './shared'

export interface GithubSettings {
  /** `owner/name`. */
  readonly repository: string
  /** A fine-grained token limited to that repository with `Contents` read and write. */
  readonly token: string
  readonly branch?: string
  /** The API of github.com; a test points it elsewhere. */
  readonly api?: string
}

export const GITHUB_API = 'https://api.github.com'
const REPOSITORY = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/
/** The commit message and the one file of an initialised repository: nothing about the person or their boards. */
const MESSAGE = 'sync'
const MARKER = '.retroboard'

export type GithubRefusal = 'public'
/** A repository that anyone can read is refused: `forbidden`, with the reason. */
export const publicRepository = (): TargetError =>
  new TargetError('forbidden', { cause: 'public' satisfies GithubRefusal })

interface Entry {
  readonly sha: string
  readonly size: number
}
interface Head {
  commit: string
  tree: string
  etag: string
  entries: Map<string, Entry>
}

const toBase64 = (bytes: Uint8Array): string => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export type GithubTarget = SyncTargetPort & { check(): Promise<void>; flush(): Promise<void> }

export function createGithubTarget(settings: GithubSettings, deps: RemoteDeps): GithubTarget {
  if (!REPOSITORY.test(settings.repository)) throw new TargetError('unsupported')
  const api = settings.api ?? GITHUB_API
  const repo = `${api}/repos/${settings.repository}`
  const send = createSender(deps)
  const now = deps.now ?? Date.now
  let branch = settings.branch ?? ''
  let head: Head | null = null
  /** Writes of the pass in progress: a staged blob, or null for a deletion. */
  const pending = new Map<string, Entry | null>()

  async function call(url: string, init: RemoteRequest = {}): Promise<Response> {
    const res = await send(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${settings.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...init.headers,
      },
    })
    // GitHub says "too many requests" with 403 as well: a wait to respect, not a refusal.
    if (
      res.status === 403 &&
      (res.headers.get('Retry-After') !== null || res.headers.get('x-ratelimit-remaining') === '0')
    ) {
      const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000 - now()
      throw new TargetError('throttled', {
        retryAfterMs: retryAfterMs(res.headers.get('Retry-After'), now()) ?? Math.max(0, reset),
      })
    }
    return res
  }
  const json = async <T>(url: string, init: RemoteRequest = {}): Promise<T> => {
    const res = await call(url, init)
    if (!res.ok) throw refusal(res.status)
    return jsonOf<T>(res)
  }
  const post = <T>(url: string, body: unknown, method = 'POST'): Promise<T> =>
    json<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

  async function privateRepository(): Promise<void> {
    const info = await json<{ private?: unknown; default_branch?: unknown }>(repo)
    if (info.private !== true) throw publicRepository()
    branch ||= typeof info.default_branch === 'string' ? info.default_branch : 'main'
  }

  /** The tip of the branch, or null for a repository with no commit yet. */
  async function tip(): Promise<Head> {
    if (!branch) await privateRepository()
    const res = await call(
      `${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
      head ? { headers: { 'If-None-Match': head.etag } } : {},
    )
    if (res.status === 304 && head) return head
    // An empty repository has no ref to read: it is given its first commit.
    if (res.status === 409) {
      await post(
        `${repo}/contents/${MARKER}`,
        { message: MESSAGE, content: toBase64(new Uint8Array(0)), branch },
        'PUT',
      )
      return tip()
    }
    if (!res.ok) throw refusal(res.status)
    const commit = (await jsonOf<{ object: { sha: string } }>(res)).object.sha
    const etag = res.headers.get('ETag') ?? ''
    if (head?.commit === commit) return (head = { ...head, etag })
    const tree = (await json<{ tree: { sha: string } }>(`${repo}/git/commits/${commit}`)).tree.sha
    const listed = await json<{
      truncated?: boolean
      tree: { path: string; type: string; sha: string; size?: number }[]
    }>(`${repo}/git/trees/${tree}?recursive=1`)
    // A tree too large to list whole would look like data that was deleted: stop instead.
    if (listed.truncated) throw new TargetError('target-full')
    const entries = new Map(
      listed.tree.filter((e) => e.type === 'blob').map((e) => [e.path, { sha: e.sha, size: e.size ?? 0 }]),
    )
    return (head = { commit, tree, etag, entries })
  }

  const current = (): Promise<Head> => (pending.size && head ? Promise.resolve(head) : tip())
  const entryOf = (at: Head, path: string): Entry | null =>
    pending.has(path) ? pending.get(path)! : (at.entries.get(path) ?? null)

  async function flush(): Promise<void> {
    if (!pending.size || !head) return
    const base = head
    const changes = [...pending]
    pending.clear()
    const tree = await post<{ sha: string }>(`${repo}/git/trees`, {
      base_tree: base.tree,
      // A deletion of what the base does not hold is refused by GitHub: it is nothing to say.
      tree: changes
        .filter(([path, e]) => e !== null || base.entries.has(path))
        .map(([path, e]) => ({ path, mode: '100644', type: 'blob', sha: e?.sha ?? null })),
    })
    const commit = await post<{ sha: string }>(`${repo}/git/commits`, {
      message: MESSAGE,
      tree: tree.sha,
      parents: [base.commit],
    })
    const moved = await call(`${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: commit.sha, force: false }),
    })
    head = null
    // Not a fast forward: another device committed meanwhile, and the whole pass is to be made again.
    if (moved.status === 422 || moved.status === 409) throw new TargetError('precondition-failed')
    if (!moved.ok) throw refusal(moved.status)
    const entries = new Map(base.entries)
    for (const [path, e] of changes)
      if (e) entries.set(path, e)
      else entries.delete(path)
    head = { commit: commit.sha, tree: tree.sha, etag: '', entries }
  }

  return {
    kind: 'github',
    capabilities: {
      conditionalPut: 'etag',
      atomicPut: true,
      listsModifiedTime: false,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      checkPrefix(prefix)
      // The engine's pass starts by listing `info`: what an interrupted pass staged is dropped, and the repository is checked.
      if (prefix === 'info') {
        pending.clear()
        await privateRepository()
      }
      const at = await current()
      const paths = new Set([...at.entries.keys(), ...pending.keys()])
      for (const path of [...paths].sort()) {
        const e = entryOf(at, path)
        if (e && path !== MARKER && path.startsWith(prefix)) yield { path, size: e.size, etag: e.sha }
      }
    },
    async get(path) {
      checkPath(path)
      const e = entryOf(await current(), path)
      if (!e) return null
      const res = await call(`${repo}/git/blobs/${e.sha}`, { headers: { Accept: 'application/vnd.github.raw+json' } })
      if (!res.ok) throw refusal(res.status)
      return { bytes: await bytesOf(res), etag: e.sha }
    },
    async put(path, bytes, opts) {
      checkPath(path)
      const at = await current()
      const existing = entryOf(at, path)
      const match = opts?.ifMatch
      if (match === 'absent' ? existing !== null : match !== undefined && existing?.sha !== match)
        throw new TargetError('precondition-failed')
      const blob = await post<{ sha: string }>(`${repo}/git/blobs`, { content: toBase64(bytes), encoding: 'base64' })
      pending.set(path, { sha: blob.sha, size: bytes.length })
      return { etag: blob.sha }
    },
    async delete(path) {
      checkPath(path)
      const at = await current()
      if (entryOf(at, path)) pending.set(path, null)
    },
    async stat(path): Promise<ObjectInfo | null> {
      checkPath(path)
      const e = entryOf(await current(), path)
      return e ? { path, size: e.size, etag: e.sha } : null
    },
    flush,
    async check() {
      await privateRepository()
      await tip()
    },
  }
}
