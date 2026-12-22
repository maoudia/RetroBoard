import { describe, expect, it } from 'vitest'
import { TargetError } from '@retroboard/application'
import { createWebdavTarget } from '../app/adapters/sync/remote/webdav'

const res = (status: number, body: BodyInit | null = null, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers })
const codeOf = async (p: Promise<unknown>) => ((await p.catch((e: unknown) => e)) as TargetError).code
const bytes = new Uint8Array([1])

const BASE = 'https://dav.example/dav'
const entry = (href: string, opts: { folder?: boolean; size?: string; etag?: string } = {}) =>
  `<d:response><d:href>${href}</d:href><d:propstat><d:prop>` +
  (opts.etag === undefined ? '' : `<d:getetag>${opts.etag}</d:getetag>`) +
  (opts.size === undefined ? '' : `<d:getcontentlength>${opts.size}</d:getcontentlength>`) +
  `<d:resourcetype>${opts.folder ? '<d:collection/>' : ''}</d:resourcetype></d:prop></d:propstat></d:response>`
const multi = (...entries: string[]) => res(207, `<d:multistatus xmlns:d="DAV:">${entries.join('')}</d:multistatus>`)

type Handler = (method: string, url: string, init: RequestInit) => Response
const make = (h: Handler, extra: { conditional?: boolean } = {}) =>
  createWebdavTarget(
    { url: BASE, username: 'ann', password: 'pw', ...extra },
    { fetch: (async (u: RequestInfo | URL, i: RequestInit) => h(i.method!, String(u), i)) as typeof fetch },
  )
const list = async (t: ReturnType<typeof make>, p: string) => {
  const out = []
  for await (const o of t.list(p)) out.push(o)
  return out
}

describe('remote-a webdav', () => {
  it('refuses a bad url and reports conditional support', () => {
    expect(() => createWebdavTarget({ url: 'nope', username: 'a', password: 'b' }, { fetch })).toThrow(TargetError)
    expect(make(() => res(200)).capabilities.conditionalPut).toBe('etag')
    expect(make(() => res(200), { conditional: false }).capabilities.conditionalPut).toBe('none')
  })

  it('lists folders level by level', async () => {
    const t = make((m, url) => {
      if (url === `${BASE}/`)
        return multi(
          entry('/dav/'),
          entry('/dav/a/', { folder: true }),
          entry('/dav/zzz/', { folder: true }),
          entry('/dav/tmp/', { folder: true }),
          entry('/dav/top', { size: '2', etag: '"t"' }),
          entry('/elsewhere/x', { size: '1' }),
          entry('/dav-other/x', { size: '1' }),
          '<d:response></d:response>',
        )
      if (url === `${BASE}/a/`)
        return multi(
          entry(`${BASE}/a/`, { folder: true }),
          entry('/dav/a/b', { size: '5', etag: 'e' }),
          entry('/dav/a/bare'),
        )
      if (url === `${BASE}/tmp/`) return multi(entry('/dav/tmp/x.part', { size: '1' }))
      return res(404)
    })
    expect(await list(t, '')).toEqual([
      { path: 'top', size: 2, etag: '"t"' },
      { path: 'a/b', size: 5, etag: 'e' },
      { path: 'a/bare', size: 0, etag: '' },
    ])
    expect(await list(t, 'a/')).toEqual([
      { path: 'a/b', size: 5, etag: 'e' },
      { path: 'a/bare', size: 0, etag: '' },
    ])
    expect((await list(t, 'a/b')).map((o) => o.path)).toEqual(['a/b', 'a/bare'])
    expect(await list(t, 'tmp/')).toEqual([])
    expect(await list(t, 'nothere/x')).toEqual([])
  })

  it('follows a folder that leads to the prefix, however the server reports it', async () => {
    const t = make((m, url) => {
      if (url === `${BASE}/a/b/`)
        return multi(
          entry('/dav/a/', { folder: true }),
          entry('/dav/a/b/', { folder: true }),
          entry('/dav/a/b/x/', { folder: true }),
        )
      if (url === `${BASE}/a/`) return multi(entry('/dav/a/b/c', { size: '1', etag: 'e' }))
      return res(404)
    })
    expect(await list(t, 'a/b/c')).toEqual([{ path: 'a/b/c', size: 1, etag: 'e' }])
  })

  it('refuses a failing listing', async () => {
    expect(
      await codeOf(
        list(
          make(() => res(500)),
          '',
        ),
      ),
    ).toBe('unreachable')
  })

  it('gets', async () => {
    const t = make((m, url) => {
      if (m === 'PROPFIND') return multi(entry('/dav/a/b', { size: '1', etag: 'p' }))
      if (url.endsWith('/gone')) return res(404)
      if (url.endsWith('/boom')) return res(500)
      return url.endsWith('/etag') ? res(200, bytes, { ETag: 'h' }) : res(200, bytes)
    })
    expect(await t.get('gone')).toBeNull()
    expect(await t.get('etag')).toEqual({ bytes, etag: 'h' })
    expect((await t.get('a/b'))?.etag).toBe('p')
    expect(await codeOf(t.get('boom'))).toBe('unreachable')
  })

  it('stats', async () => {
    let reply: () => Response = () => multi(entry('/dav/a/b', { size: '1', etag: 'p' }))
    const t = make(() => reply())
    expect(await t.stat('a/b')).toEqual({ path: 'a/b', size: 1, etag: 'p' })
    reply = () => multi(entry('/dav/a/b', { folder: true }))
    expect(await t.stat('a/b')).toBeNull()
    reply = () => multi()
    expect(await t.stat('a/b')).toBeNull()
    reply = () => res(404)
    expect(await t.stat('a/b')).toBeNull()
    reply = () => res(500)
    expect(await codeOf(t.stat('a/b'))).toBe('unreachable')
  })

  it('replaces a known version with If-Match', async () => {
    let reply: () => Response = () => res(204, null, { ETag: 'n' })
    const heads: Record<string, string>[] = []
    const t = make((m, url, init) => {
      if (m === 'PUT') {
        heads.push(init.headers as Record<string, string>)
        return reply()
      }
      return res(404) // PROPFIND for a missing etag
    })
    expect(await t.put('a/b', bytes, { ifMatch: 'v' })).toEqual({ etag: 'n' })
    expect(heads[0]).toMatchObject({ 'If-Match': 'v' })
    for (const status of [404, 409]) {
      reply = () => res(status)
      expect(await codeOf(t.put('a/b', bytes, { ifMatch: 'v' }))).toBe('precondition-failed')
    }
    reply = () => res(500)
    expect(await codeOf(t.put('a/b', bytes, { ifMatch: 'v' }))).toBe('unreachable')
    reply = () => res(204)
    expect(await t.put('a/b', bytes, { ifMatch: 'v' })).toEqual({ etag: '' })
  })

  it('writes through tmp/ and moves into place', async () => {
    const log: string[] = []
    const t = make((m, url, init) => {
      log.push(`${m} ${url.replace(BASE, '')}`)
      if (m === 'MOVE') {
        expect((init.headers as Record<string, string>).Overwrite).toBe('T')
        return res(201)
      }
      if (m === 'PROPFIND') return multi(entry('/dav/a/b', { size: '1', etag: 'p' }))
      return res(201)
    })
    expect(await t.put('a/b', bytes)).toEqual({ etag: 'p' })
    expect(log[0]).toMatch(/^PUT \/tmp\/[0-9a-f]{8}\.part$/)
    expect(log[1]).toMatch(/^MOVE \/tmp\//)
  })

  it('refuses to overwrite on create-only and falls back to an empty etag', async () => {
    const t = make((m, url, init) => {
      if (m === 'MOVE') {
        expect((init.headers as Record<string, string>).Overwrite).toBe('F')
        return res(201)
      }
      return m === 'PROPFIND' ? res(404) : res(201)
    })
    expect(await t.put('a/b', bytes, { ifMatch: 'absent' })).toEqual({ etag: '' })
  })

  it('makes missing folders for the temp file and for the move', async () => {
    for (const missing of [403, 404, 409]) {
      const log: string[] = []
      let putTries = 0
      let moveTries = 0
      const t = make((m, url) => {
        log.push(m)
        if (m === 'PUT') return ++putTries === 1 ? res(409) : res(201)
        if (m === 'MOVE') return ++moveTries === 1 ? res(missing) : res(201)
        if (m === 'MKCOL') return url.endsWith('/tmp/') ? res(405) : res(201)
        return res(404)
      })
      await t.put('a/b', bytes)
      expect(log.filter((m) => m === 'MKCOL').length).toBeGreaterThan(1)
      expect(putTries).toBe(2)
      expect(moveTries).toBe(2)
    }
  })

  it('refuses when a folder cannot be made', async () => {
    const t = make((m) => (m === 'PUT' ? res(409) : res(500)))
    expect(await codeOf(t.put('a/b', bytes))).toBe('unreachable')
  })

  it('refuses a failed temp write', async () => {
    expect(await codeOf(make(() => res(507)).put('a/b', bytes))).toBe('target-full')
  })

  it('cleans up the temp file when the move fails', async () => {
    const log: string[] = []
    const t = make((m) => {
      log.push(m)
      if (m === 'MOVE') return res(500)
      if (m === 'DELETE') throw new Error('network')
      return res(201)
    })
    expect(await codeOf(t.put('a/b', bytes))).toBe('unreachable')
    expect(log).toContain('DELETE')
  })

  it('deletes', async () => {
    let status = 204
    const t = make(() => res(status))
    await t.delete('a/b')
    status = 404
    await t.delete('a/b')
    status = 500
    expect(await codeOf(t.delete('a/b'))).toBe('unreachable')
  })

  it('probes whether If-None-Match is honoured', async () => {
    const probe = (second: number, first = 201) => {
      let puts = 0
      return make((m) => (m === 'PUT' ? (++puts === 1 ? res(first) : res(second)) : res(204))).probe()
    }
    expect(await probe(412)).toBe(true)
    expect(await probe(201)).toBe(false)
    expect(await codeOf(probe(412, 500))).toBe('unreachable')
  })

  it('checks the folder, making it when absent', async () => {
    await expect(make(() => multi()).check()).resolves.toBeUndefined()
    const made: string[] = []
    const absent = make((m) => {
      made.push(m)
      return m === 'PROPFIND' ? res(404) : res(201)
    })
    await absent.check()
    expect(made).toEqual(['PROPFIND', 'MKCOL'])
    expect(await codeOf(make((m) => (m === 'PROPFIND' ? res(404) : res(403))).check())).toBe('forbidden')
  })
})
