import { describe, expect, it } from 'vitest'
import { TargetError } from '@retroboard/application'
import { createGithubTarget, publicRepository } from '../app/adapters/sync/remote/github'

const res = (status: number, body: unknown = null, headers: Record<string, string> = {}) =>
  new Response(
    status === 304
      ? null
      : typeof body === 'string' || body === null || body instanceof Uint8Array
        ? (body as BodyInit | null)
        : JSON.stringify(body),
    {
      status,
      headers,
    },
  )
const codeOf = async (p: Promise<unknown>) => ((await p.catch((e: unknown) => e)) as TargetError).code

type Over = Record<string, (init: RequestInit) => Response>

/** A tiny GitHub: routes are `METHOD path` (path after the repo), overridable per test. */
function fake(over: Over = {}, opts: { api?: string; branch?: string; tree?: unknown[]; truncated?: boolean } = {}) {
  const calls: string[] = []
  const api = opts.api ?? 'https://api.github.com'
  const base: Over = {
    'GET ': () => res(200, { private: true, default_branch: 'dev' }),
    'GET /git/ref/heads/dev': () => res(200, { object: { sha: 'c1' } }, { ETag: 'W/1' }),
    'GET /git/ref/heads/main': () => res(200, { object: { sha: 'c1' } }, { ETag: 'W/1' }),
    'GET /git/commits/c1': () => res(200, { tree: { sha: 't1' } }),
    'GET /git/trees/t1?recursive=1': () =>
      res(200, {
        truncated: opts.truncated,
        tree: opts.tree ?? [
          { path: 'a/one', type: 'blob', sha: 's1', size: 3 },
          { path: 'a/nosize', type: 'blob', sha: 's2' },
          { path: '.retroboard', type: 'blob', sha: 's0', size: 0 },
          { path: 'dir', type: 'tree', sha: 'sd' },
        ],
      }),
    'GET /git/blobs/s1': () => res(200, new Uint8Array([9])),
    'GET /git/blobs/nb': () => res(200, new Uint8Array([5])),
    'POST /git/blobs': () => res(201, { sha: 'nb' }),
    'POST /git/trees': () => res(201, { sha: 't2' }),
    'POST /git/commits': () => res(201, { sha: 'c2' }),
    'PATCH /git/refs/heads/dev': () => res(200, {}),
    'PATCH /git/refs/heads/main': () => res(200, {}),
    'PUT /contents/.retroboard': () => res(201, {}),
  }
  const fetchFn = (async (url: RequestInfo | URL, init: RequestInit) => {
    const path = String(url).replace(`${api}/repos/o/r`, '')
    const key = `${init.method} ${path}`
    calls.push(key)
    const h = over[key] ?? base[key]
    return h ? h(init) : res(500)
  }) as typeof fetch
  const target = createGithubTarget(
    { repository: 'o/r', token: 't', ...(opts.branch ? { branch: opts.branch } : {}), ...(opts.api ? { api } : {}) },
    { fetch: fetchFn, now: () => 10_000 },
  )
  return { target, calls }
}
const list = async (t: ReturnType<typeof fake>['target'], p: string) => {
  const out = []
  for await (const o of t.list(p)) out.push(o)
  return out
}
const bytes = new Uint8Array([1, 2])

describe('remote-a github', () => {
  it('refuses a bad repository name', () => {
    expect(() => createGithubTarget({ repository: 'nope', token: 't' }, { fetch })).toThrow(TargetError)
  })

  it('exposes the public refusal', () => {
    expect(publicRepository().code).toBe('forbidden')
  })

  it('lists, with a custom api and a given branch', async () => {
    const f = fake({}, { api: 'https://gh.test', branch: 'main' })
    expect(await list(f.target, 'a/')).toEqual([
      { path: 'a/nosize', size: 0, etag: 's2' },
      { path: 'a/one', size: 3, etag: 's1' },
    ])
    expect(f.calls).not.toContain('GET ')
  })

  it('checks the repository on the info listing and refuses a public one', async () => {
    const f = fake()
    await list(f.target, 'info')
    expect(f.calls[0]).toBe('GET ')
    const pub = fake({ 'GET ': () => res(200, { private: false }) })
    expect(await codeOf(list(pub.target, 'info'))).toBe('forbidden')
    expect(await codeOf(pub.target.check())).toBe('forbidden')
  })

  it('defaults the branch to main', async () => {
    const f = fake({ 'GET ': () => res(200, { private: true }) })
    await f.target.check()
    expect(f.calls).toContain('GET /git/ref/heads/main')
  })

  it('maps a rate limit on 403 to throttled', async () => {
    const retry = fake({ 'GET ': () => res(403, null, { 'Retry-After': '7' }) })
    const err = (await retry.target.check().catch((e: unknown) => e)) as TargetError
    expect(err).toMatchObject({ code: 'throttled', retryAfterMs: 7000 })
    const reset = fake({ 'GET ': () => res(403, null, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '12' }) })
    expect(await reset.target.check().catch((e: unknown) => e)).toMatchObject({ retryAfterMs: 2000 })
    const bare = fake({ 'GET ': () => res(403, null, { 'x-ratelimit-remaining': '0' }) })
    expect(await bare.target.check().catch((e: unknown) => e)).toMatchObject({ retryAfterMs: 0 })
    expect(await codeOf(fake({ 'GET ': () => res(403) }).target.check())).toBe('forbidden')
  })

  it('refuses a tree too large and a ref error', async () => {
    expect(await codeOf(list(fake({}, { truncated: true }).target, 'a/'))).toBe('target-full')
    expect(await codeOf(list(fake({ 'GET /git/ref/heads/dev': () => res(404) }).target, 'a/'))).toBe('not-found')
  })

  it('gives an empty repository its first commit', async () => {
    let first = true
    const f = fake({
      'GET /git/ref/heads/dev': () => {
        if (first) {
          first = false
          return res(409)
        }
        return res(200, { object: { sha: 'c1' } })
      },
    })
    await f.target.check()
    expect(f.calls).toContain('PUT /contents/.retroboard')
  })

  it('reuses the head: 304 and same commit', async () => {
    let n = 0
    const f = fake({
      'GET /git/ref/heads/dev': (init) => {
        n++
        if (n === 2) {
          expect((init.headers as Record<string, string>)['If-None-Match']).toBe('W/1')
          return res(304)
        }
        return res(200, { object: { sha: 'c1' } }, n === 1 ? { ETag: 'W/1' } : {})
      },
    })
    await f.target.check() // fills head, without ETag
    await f.target.check() // 304
    await f.target.check() // same commit, no etag header
    expect(f.calls.filter((c) => c.startsWith('GET /git/commits')).length).toBe(1)
  })

  it('gets and stats', async () => {
    const f = fake()
    expect(await f.target.get('a/one')).toEqual({ bytes: new Uint8Array([9]), etag: 's1' })
    expect(await f.target.get('a/none')).toBeNull()
    expect(await f.target.stat('a/one')).toEqual({ path: 'a/one', size: 3, etag: 's1' })
    expect(await f.target.stat('a/none')).toBeNull()
    expect(await codeOf(f.target.get('a/nosize'))).toBe('unreachable')
  })

  it('stages writes and commits them once', async () => {
    const f = fake()
    expect(await f.target.put('a/new', bytes)).toEqual({ etag: 'nb' })
    expect(await f.target.put('a/one', bytes, { ifMatch: 's1' })).toEqual({ etag: 'nb' })
    expect((await f.target.get('a/new'))?.etag).toBe('nb') // staged and not in the base
    await f.target.delete('a/nosize')
    await f.target.delete('a/ghost') // nothing there: nothing staged
    await f.target.delete('a/new') // staged then deleted: not in the base
    expect(await list(f.target, 'a/')).toEqual([{ path: 'a/one', size: 2, etag: 'nb' }])
    await f.target.flush()
    expect(f.calls.filter((c) => c === 'POST /git/trees').length).toBe(1)
    await f.target.flush() // nothing pending
    expect(f.calls.filter((c) => c === 'POST /git/trees').length).toBe(1)
  })

  it('flushes nothing when nothing was ever read', async () => {
    await expect(fake().target.flush()).resolves.toBeUndefined()
  })

  it('checks preconditions on put', async () => {
    const f = fake()
    expect(await codeOf(f.target.put('a/one', bytes, { ifMatch: 'absent' }))).toBe('precondition-failed')
    expect(await codeOf(f.target.put('a/one', bytes, { ifMatch: 'other' }))).toBe('precondition-failed')
    expect(await codeOf(f.target.put('a/zzz', bytes, { ifMatch: 'x' }))).toBe('precondition-failed')
    await f.target.put('a/zzz', bytes, { ifMatch: 'absent' })
  })

  it('reports a moved branch and a refused ref update', async () => {
    for (const [status, code] of [
      [422, 'precondition-failed'],
      [409, 'precondition-failed'],
      [500, 'unreachable'],
    ] as const) {
      const f = fake({ 'PATCH /git/refs/heads/dev': () => res(status) })
      await f.target.put('a/new', bytes)
      expect(await codeOf(f.target.flush())).toBe(code)
    }
  })
})
