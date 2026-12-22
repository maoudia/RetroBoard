import { describe, expect, it, vi } from 'vitest'
import { TargetError } from '@retroboard/application'
import {
  MAX_AUTO_WAIT_MS,
  bytesOf,
  checkPath,
  checkPrefix,
  createSender,
  jsonOf,
  refusal,
  retryAfterMs,
  serverUrl,
  unescapeXml,
  xmlBlocks,
  xmlText,
} from '../app/adapters/sync/remote/shared'
import { createHttpTarget } from '../app/adapters/sync/remote/http-store'

const res = (status: number, body: BodyInit | null = null, headers: Record<string, string> = {}) =>
  new Response(status === 204 || status === 304 ? null : body, { status, headers })
const codeOf = async (p: Promise<unknown>) => ((await p.catch((e: unknown) => e)) as TargetError).code

describe('remote-a shared', () => {
  it('reads Retry-After', () => {
    expect(retryAfterMs(null, 0)).toBeNull()
    expect(retryAfterMs('  ', 0)).toBeNull()
    expect(retryAfterMs('3', 0)).toBe(3000)
    expect(retryAfterMs('nonsense', 0)).toBeNull()
    expect(retryAfterMs(new Date(5000).toUTCString(), 2000)).toBe(3000)
    expect(retryAfterMs(new Date(1000).toUTCString(), 2000)).toBe(0)
  })

  it('maps statuses to refusals', () => {
    expect(refusal(401).code).toBe('auth-expired')
    expect(refusal(418).code).toBe('unreachable')
  })

  it('sends with the policy and the default timers', async () => {
    const fetch = vi.fn(async () => res(200, 'ok'))
    const send = createSender({ fetch })
    expect((await send('https://x/')).status).toBe(200)
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'GET', credentials: 'omit', body: null })
    await send('https://x/', { method: 'PUT', headers: { a: 'b' }, body: 'z' })
    expect(fetch.mock.calls[1]![1]).toMatchObject({ method: 'PUT', headers: { a: 'b' }, body: 'z' })
  })

  it('waits on throttling with the real timer, then succeeds', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(res(429, null, { 'Retry-After': '0' }))
      .mockResolvedValueOnce(res(200))
    expect((await createSender({ fetch })('https://x/')).status).toBe(200)
  })

  it('backs off without Retry-After and gives up', async () => {
    const sleeps: number[] = []
    const fetch = vi.fn(async () => res(503))
    const send = createSender({ fetch, sleep: async (ms) => void sleeps.push(ms), random: () => 1, attempts: 3 })
    const err = (await send('https://x/').catch((e: unknown) => e)) as TargetError
    expect(err.code).toBe('throttled')
    expect(sleeps).toEqual([1000, 2000])
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('does not hold a pass for a long wait', async () => {
    const fetch = vi.fn(async () => res(429, null, { 'Retry-After': String(MAX_AUTO_WAIT_MS / 1000 + 1) }))
    const err = (await createSender({ fetch, now: () => 0 })('https://x/').catch((e: unknown) => e)) as TargetError
    expect(err.code).toBe('throttled')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('turns network failures into unreachable and keeps TargetErrors', async () => {
    const boom = createSender({
      fetch: async () => {
        throw new Error('cors')
      },
    })
    expect(await codeOf(boom('https://x/'))).toBe('unreachable')
    const typed = createSender({
      fetch: async () => {
        throw new TargetError('forbidden')
      },
    })
    expect(await codeOf(typed('https://x/'))).toBe('forbidden')
  })

  it('bounds the requests in flight', async () => {
    let running = 0
    let peak = 0
    const fetch = vi.fn(async () => {
      running++
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, 5))
      running--
      return res(200)
    })
    const send = createSender({ fetch, maxInFlight: 1 })
    await Promise.all([send('a'), send('b'), send('c')])
    expect(peak).toBe(1)
  })

  it('checks paths and prefixes', () => {
    expect(() => checkPath('a/b')).not.toThrow()
    expect(() => checkPath('../x')).toThrow(TargetError)
    expect(() => checkPrefix('a/')).not.toThrow()
    expect(() => checkPrefix('../')).toThrow(TargetError)
  })

  it('reads bytes and json', async () => {
    expect(await bytesOf(res(200, new Uint8Array([1, 2])))).toEqual(new Uint8Array([1, 2]))
    expect(await jsonOf<{ a: number }>(res(200, '{"a":1}'))).toEqual({ a: 1 })
    expect(await codeOf(jsonOf(res(200, 'not json')))).toBe('unreachable')
  })

  it('validates server urls', () => {
    expect(serverUrl(' https://a.example/dav/// ')).toBe('https://a.example/dav')
    expect(serverUrl('http://localhost:8080/x')).toBe('http://localhost:8080/x')
    expect(serverUrl('http://example.com')).toBeNull()
    expect(serverUrl('nope')).toBeNull()
    expect(serverUrl('https://u:p@a.example')).toBeNull()
    expect(serverUrl('https://a.example/?q=1')).toBeNull()
  })

  it('reads xml', () => {
    expect(xmlText('<d:a x="1">&lt;v&amp;</d:a>', 'a')).toBe('<v&')
    expect(xmlText('<b/>', 'a')).toBeNull()
    expect(xmlBlocks('<a>1</a><x:a>2</x:a>', 'a')).toEqual(['1', '2'])
    expect(unescapeXml('&quot;&apos;&gt;')).toBe('"\'>')
  })
})

describe('remote-a http store', () => {
  const settings = { url: 'https://h.example/store', header: 'X-Api-Key', token: 'tok' }
  const target = (handler: (url: string, init: RequestInit) => Response | Promise<Response>) =>
    createHttpTarget(settings, {
      fetch: (async (u: RequestInfo | URL, i: RequestInit) => handler(String(u), i)) as typeof fetch,
    })
  const list = async (t: ReturnType<typeof target>, p = '') => {
    const out = []
    for await (const o of t.list(p)) out.push(o)
    return out
  }

  it('refuses bad settings', () => {
    expect(() => createHttpTarget({ ...settings, url: 'nope' }, { fetch })).toThrow(TargetError)
    expect(() => createHttpTarget({ ...settings, header: 'bad header' }, { fetch })).toThrow(TargetError)
  })

  it('lists, dropping malformed rows', async () => {
    const rows = [
      { path: 'a/ok', size: 1, etag: 'e' },
      { path: 'b/other', size: 1, etag: 'e' },
      { path: 'a/bad size', size: 1, etag: 'e' },
      { path: 'a/frac', size: 1.5, etag: 'e' },
      { path: 'a/noetag', size: 1 },
      { path: 5 },
      null,
    ]
    const t = target(() => res(200, JSON.stringify(rows)))
    expect(await list(t, 'a/')).toEqual([{ path: 'a/ok', size: 1, etag: 'e' }])
  })

  it('refuses a listing that is not the profile', async () => {
    expect(await codeOf(list(target(() => res(404))))).toBe('unsupported')
    expect(await codeOf(list(target(() => res(405))))).toBe('unsupported')
    expect(await codeOf(list(target(() => res(500))))).toBe('unreachable')
    expect(await codeOf(list(target(() => res(200, 'x'))))).toBe('unsupported')
    expect(await codeOf(list(target(() => res(200, '{}'))))).toBe('unsupported')
    await expect(target(() => res(200, '[]')).check()).resolves.toBeUndefined()
  })

  it('gets', async () => {
    const t = target((url) => {
      if (url.includes('?prefix=')) return res(200, JSON.stringify([{ path: 'a/b', size: 1, etag: 'listed' }]))
      if (url.endsWith('/a/b')) return res(200, new Uint8Array([7]))
      if (url.endsWith('/a/etag')) return res(200, new Uint8Array([7]), { ETag: 'h' })
      if (url.endsWith('/a/gone')) return res(404)
      return res(500)
    })
    expect(await t.get('a/b')).toEqual({ bytes: new Uint8Array([7]), etag: 'listed' })
    expect((await t.get('a/etag'))?.etag).toBe('h')
    expect(await t.get('a/gone')).toBeNull()
    expect(await codeOf(t.get('a/boom'))).toBe('unreachable')
  })

  it('gets with an empty etag when the listing lacks the object', async () => {
    const t = target((url) => (url.includes('?prefix=') ? res(200, '[]') : res(200, new Uint8Array([1]))))
    expect((await t.get('a/b'))?.etag).toBe('')
  })

  it('puts with preconditions', async () => {
    const seen: Record<string, string>[] = []
    let answer: () => Response = () => res(200, null, { ETag: 'n' })
    const t = target((url, init) => {
      if (init.method === 'PUT') {
        seen.push(init.headers as Record<string, string>)
        return answer()
      }
      return res(200, JSON.stringify([{ path: 'a/b', size: 1, etag: 'listed' }]))
    })
    expect(await t.put('a/b', new Uint8Array([1]))).toEqual({ etag: 'n' })
    await t.put('a/b', new Uint8Array([1]), { ifMatch: 'absent' })
    await t.put('a/b', new Uint8Array([1]), { ifMatch: 'v1' })
    expect(seen[0]).not.toHaveProperty('If-Match')
    expect(seen[1]).toMatchObject({ 'If-None-Match': '*' })
    expect(seen[2]).toMatchObject({ 'If-Match': 'v1' })

    answer = () => res(404)
    expect(await codeOf(t.put('a/b', new Uint8Array(), { ifMatch: 'v1' }))).toBe('precondition-failed')
    expect(await codeOf(t.put('a/b', new Uint8Array()))).toBe('not-found')

    answer = () => res(200, JSON.stringify({ etag: 'body' }))
    expect(await t.put('a/b', new Uint8Array())).toEqual({ etag: 'body' })
    answer = () => res(200, 'not json')
    expect(await t.put('a/b', new Uint8Array())).toEqual({ etag: 'listed' })
    answer = () => res(200, JSON.stringify({ etag: 3 }))
    expect(await t.put('a/b', new Uint8Array())).toEqual({ etag: 'listed' })
  })

  it('puts with an empty etag when nothing names one', async () => {
    const t = target((url, init) => (init.method === 'PUT' ? res(200, '{}') : res(200, '[]')))
    expect(await t.put('a/b', new Uint8Array())).toEqual({ etag: '' })
  })

  it('deletes and stats', async () => {
    let status = 200
    const t = target((url, init) =>
      init.method === 'DELETE' ? res(status) : res(200, JSON.stringify([{ path: 'a/b', size: 4, etag: 'e' }])),
    )
    await t.delete('a/b')
    status = 404
    await t.delete('a/b')
    status = 500
    expect(await codeOf(t.delete('a/b'))).toBe('unreachable')
    expect(await t.stat('a/b')).toEqual({ path: 'a/b', size: 4, etag: 'e' })
    expect(await t.stat('a/c')).toBeNull()
  })
})
