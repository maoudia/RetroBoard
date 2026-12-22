import { describe, expect, it } from 'vitest'
import { TargetError } from '@retroboard/application'
import { createDropboxTarget } from '../app/adapters/sync/remote/dropbox'
import { createS3Target } from '../app/adapters/sync/remote/s3'

const res = (status: number, body: unknown = null, headers: Record<string, string> = {}) =>
  new Response(
    typeof body === 'string' || body === null || body instanceof Uint8Array
      ? (body as BodyInit | null)
      : JSON.stringify(body),
    { status, headers },
  )
const codeOf = async (p: Promise<unknown>) => ((await p.catch((e: unknown) => e)) as TargetError).code
const conflict = (summary?: string) => res(409, summary === undefined ? {} : { error_summary: summary })
const bytes = new Uint8Array([1])

type Handler = (url: string, init: RequestInit) => Response
const asFetch = (h: Handler) => (async (u: RequestInfo | URL, i: RequestInit) => h(String(u), i)) as typeof fetch

describe('remote-a dropbox', () => {
  const make = (h: Handler, token = async () => 'tok', invalidate = () => {}) =>
    createDropboxTarget({ fetch: asFetch(h), token, invalidate })
  const list = async (t: ReturnType<typeof make>, p: string) => {
    const out = []
    for await (const o of t.list(p)) out.push(o)
    return out
  }
  const meta = { '.tag': 'file', path_lower: '/a/b', rev: 'r1', size: 4, server_modified: '2024-01-01T00:00:00Z' }

  it('lists pages and skips what is not an object', async () => {
    const t = make((url) =>
      url.endsWith('list_folder/continue')
        ? res(200, {
            entries: [{ ...meta, path_lower: '/a/c', size: undefined, server_modified: 'x' }],
            cursor: 'c',
            has_more: false,
          })
        : res(200, {
            entries: [
              meta,
              { ...meta, '.tag': 'folder' },
              { ...meta, path_lower: undefined },
              { ...meta, rev: undefined },
              { ...meta, '.tag': undefined, path_lower: '/a/d', server_modified: undefined },
              { ...meta, path_lower: '/z/other' },
            ],
            cursor: 'c',
            has_more: true,
          }),
    )
    expect(await list(t, 'a/')).toEqual([
      { path: 'a/b', size: 4, etag: 'r1', modifiedAt: Date.parse('2024-01-01T00:00:00Z') },
      { path: 'a/d', size: 4, etag: 'r1' },
      { path: 'a/c', size: 0, etag: 'r1' },
    ])
  })

  it('lists nothing when the folder is not there', async () => {
    expect(
      await list(
        make(() => conflict('path/not_found/')),
        '',
      ),
    ).toEqual([])
  })

  it('maps conflicts and refusals', async () => {
    expect(
      await codeOf(
        list(
          make(() => conflict('path/conflict/file')),
          '',
        ),
      ),
    ).toBe('precondition-failed')
    expect(
      await codeOf(
        list(
          make(() => conflict('insufficient_space/')),
          '',
        ),
      ),
    ).toBe('target-full')
    expect(
      await codeOf(
        list(
          make(() => conflict('other')),
          '',
        ),
      ),
    ).toBe('unsupported')
    expect(
      await codeOf(
        list(
          make(() => conflict()),
          '',
        ),
      ),
    ).toBe('unsupported')
    expect(
      await codeOf(
        list(
          make(() => res(500)),
          '',
        ),
      ),
    ).toBe('unreachable')
  })

  it('renews a refused token once, then gives up', async () => {
    let invalidated = 0
    let n = 0
    const t = make(
      () => (n++ === 0 ? res(401) : res(200, { entries: [], cursor: '', has_more: false })),
      async () => 'tok',
      () => void invalidated++,
    )
    await t.check()
    expect(invalidated).toBe(1)
    const stuck = make(() => res(401))
    expect(await codeOf(stuck.check())).toBe('auth-expired')
  })

  it('gets', async () => {
    const t = make((url, init) => {
      const arg = JSON.parse((init.headers as Record<string, string>)['Dropbox-API-Arg'] ?? '{}') as { path: string }
      if (arg.path === '/a/gone') return conflict('path/not_found/')
      if (arg.path === '/a/rev') return res(200, bytes, { 'Dropbox-API-Result': JSON.stringify({ rev: 'r9' }) })
      if (arg.path === '/a/bad') return res(200, bytes, { 'Dropbox-API-Result': '{' })
      if (arg.path === '/a/norev') return res(200, bytes, { 'Dropbox-API-Result': '{}' })
      if (arg.path === '/a/nohead') return res(200, bytes)
      return res(200, meta) // get_metadata
    })
    expect(await t.get('a/gone')).toBeNull()
    expect(await t.get('a/rev')).toEqual({ bytes, etag: 'r9' })
    expect((await t.get('a/bad'))?.etag).toBe('r1')
    expect((await t.get('a/norev'))?.etag).toBe('r1')
    expect((await t.get('a/nohead'))?.etag).toBe('r1')
  })

  it('gets with an empty etag when the metadata is unusable', async () => {
    const t = make((url) => (url.includes('get_metadata') ? conflict('path/not_found/') : res(200, bytes)))
    expect((await t.get('a/b'))?.etag).toBe('')
  })

  it('puts in each mode', async () => {
    const modes: unknown[] = []
    let reply: () => Response = () => res(200, { rev: 'n' })
    const t = make((url, init) => {
      const arg = JSON.parse((init.headers as Record<string, string>)['Dropbox-API-Arg']!) as { mode: unknown }
      modes.push(arg.mode)
      return reply()
    })
    expect(await t.put('a/b', bytes)).toEqual({ etag: 'n' })
    await t.put('a/b', bytes, { ifMatch: 'absent' })
    await t.put('a/b', bytes, { ifMatch: 'r0' })
    expect(modes).toEqual(['overwrite', 'add', { '.tag': 'update', update: 'r0' }])
    reply = () => conflict('path/not_found/')
    expect(await codeOf(t.put('a/b', bytes, { ifMatch: 'r0' }))).toBe('precondition-failed')
    reply = () => res(200, {})
    expect(await t.put('a/b', bytes)).toEqual({ etag: '' })
  })

  it('deletes and stats', async () => {
    let reply: () => Response = () => res(200, meta)
    const t = make(() => reply())
    expect(await t.stat('a/b')).toMatchObject({ path: 'a/b', etag: 'r1' })
    await t.delete('a/b')
    reply = () => conflict('path_lookup/not_found/')
    expect(await t.stat('a/b')).toBeNull()
    await t.delete('a/b')
  })
})

describe('remote-a s3', () => {
  const settings = {
    endpoint: 'https://s3.example',
    region: 'eu',
    bucket: 'bucket',
    accessKeyId: 'AK',
    secretAccessKey: 'SK',
  }
  const make = (h: Handler, extra: { conditional?: boolean } = {}) =>
    createS3Target({ ...settings, ...extra }, { fetch: asFetch(h) })
  const list = async (t: ReturnType<typeof make>, p: string) => {
    const out = []
    for await (const o of t.list(p)) out.push(o)
    return out
  }

  it('refuses bad settings', () => {
    expect(() => createS3Target({ ...settings, endpoint: 'nope' }, { fetch })).toThrow(TargetError)
    expect(() => createS3Target({ ...settings, bucket: 'B' }, { fetch })).toThrow(TargetError)
  })

  it('reports whether preconditions are honoured', () => {
    expect(make(() => res(200)).capabilities.conditionalPut).toBe('etag')
    expect(make(() => res(200), { conditional: false }).capabilities.conditionalPut).toBe('none')
  })

  it('lists pages, with and without optional fields', async () => {
    const urls: string[] = []
    const t = make((url) => {
      urls.push(url)
      return url.includes('continuation-token')
        ? res(200, '<R><IsTruncated>false</IsTruncated><Contents></Contents></R>')
        : res(
            200,
            '<R><IsTruncated>true</IsTruncated><NextContinuationToken>tok</NextContinuationToken>' +
              '<Contents><Key>a/b</Key><Size>3</Size><ETag>"e"</ETag><LastModified>2024-01-01T00:00:00Z</LastModified></Contents></R>',
          )
    })
    expect(await list(t, 'a/')).toEqual([
      { path: 'a/b', size: 3, etag: '"e"', modifiedAt: Date.parse('2024-01-01T00:00:00Z') },
      { path: '', size: 0, etag: '' },
    ])
    expect(urls).toHaveLength(2)
  })

  it('refuses a failing listing and check', async () => {
    expect(
      await codeOf(
        list(
          make(() => res(403)),
          '',
        ),
      ),
    ).toBe('forbidden')
    expect(await codeOf(make(() => res(403)).check())).toBe('forbidden')
    await expect(make(() => res(200)).check()).resolves.toBeUndefined()
  })

  it('gets and stats', async () => {
    const t = make((url, init) => {
      if (url.endsWith('/gone')) return res(404)
      if (url.endsWith('/boom')) return res(500)
      if (init.method === 'HEAD')
        return url.endsWith('/bare') ? res(200) : res(200, null, { 'Content-Length': '7', ETag: 'h' })
      return url.endsWith('/bare') ? res(200, bytes) : res(200, bytes, { ETag: 'g' })
    })
    expect(await t.get('gone')).toBeNull()
    expect(await t.get('bare')).toEqual({ bytes, etag: '' })
    expect((await t.get('a/b'))?.etag).toBe('g')
    expect(await codeOf(t.get('boom'))).toBe('unreachable')
    expect(await t.stat('gone')).toBeNull()
    expect(await t.stat('a/b')).toEqual({ path: 'a/b', size: 7, etag: 'h' })
    expect(await t.stat('bare')).toEqual({ path: 'bare', size: 0, etag: '' })
    expect(await codeOf(t.stat('boom'))).toBe('unreachable')
  })

  it('puts with preconditions', async () => {
    const seen: Record<string, string>[] = []
    let reply: (init: RequestInit) => Response = () => res(200, null, { ETag: 'n' })
    const t = make((url, init) => {
      if (init.method === 'PUT') seen.push(init.headers as Record<string, string>)
      return init.method === 'PUT' ? reply(init) : res(200, null, { ETag: 'head' })
    })
    expect(await t.put('a/b', bytes)).toEqual({ etag: 'n' })
    await t.put('a/b', bytes, { ifMatch: 'absent' })
    await t.put('a/b', bytes, { ifMatch: 'v' })
    expect(Object.keys(seen[0]!).some((k) => /^if-/i.test(k))).toBe(false)
    expect(seen[1]).toMatchObject({ 'if-none-match': '*' })
    expect(seen[2]).toMatchObject({ 'if-match': 'v' })
    reply = () => res(404)
    expect(await codeOf(t.put('a/b', bytes, { ifMatch: 'v' }))).toBe('precondition-failed')
    expect(await codeOf(t.put('a/b', bytes))).toBe('not-found')
    reply = () => res(200)
    expect(await t.put('a/b', bytes)).toEqual({ etag: 'head' })
  })

  it('puts with an empty etag when HEAD says nothing', async () => {
    const t = make((url, init) => (init.method === 'PUT' ? res(200) : res(404)))
    expect(await t.put('a/b', bytes)).toEqual({ etag: '' })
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

  it('probes preconditions', async () => {
    const probe = (second: number) => {
      let puts = 0
      return make((url, init) =>
        init.method === 'PUT' ? (++puts === 1 ? res(200, null, { ETag: 'e' }) : res(second)) : res(204),
      ).probe()
    }
    expect(await probe(412)).toBe(true)
    expect(await probe(409)).toBe(true)
    expect(await probe(200)).toBe(false)
  })
})
