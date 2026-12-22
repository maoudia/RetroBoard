import { describe, expect, it } from 'vitest'
import { createGdriveTarget } from '../app/adapters/sync/remote/gdrive'

type File = { id: string; name: string; size?: string; version?: string; modifiedTime?: string }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const fast = { sleep: async () => {}, random: () => 0.5 }

/** A Drive double: `listing` answers the file queries (pages by token), `other` everything else. */
const drive = (opts: {
  pages?: Record<string, { files?: File[]; nextPageToken?: string }>
  other?: (url: URL, init: RequestInit) => Response
}) => {
  const urls: string[] = []
  const bodies: RequestInit[] = []
  const target = createGdriveTarget({
    ...fast,
    token: async () => 'tok',
    api: 'https://g.test',
    fetch: (async (input: RequestInfo | URL, init: RequestInit) => {
      const url = new URL(String(input))
      urls.push(`${init.method} ${url.pathname}${url.search}`)
      bodies.push(init)
      if (url.pathname === '/drive/v3/files' && init.method === 'GET') {
        const page = opts.pages?.[url.searchParams.get('pageToken') ?? ''] ?? { files: [] }
        return json(page)
      }
      return opts.other?.(url, init) ?? new Response('', { status: 500 })
    }) as never,
  })
  return { target, urls, bodies }
}
const one = (extra: Partial<File> = {}): File => ({ id: 'f1', name: 's/a.rbs', size: '3', version: '7', ...extra })

describe('remote-b gdrive target', () => {
  it('lists across pages, skipping foreign names, other prefixes and duplicates', async () => {
    const { target, urls } = drive({
      pages: {
        '': {
          files: [
            one({ modifiedTime: '2026-01-01T00:00:00Z' }),
            { id: 'x', name: 'not a path' },
            { id: 'y', name: 't/b.rbs' },
          ],
          nextPageToken: 'p2',
        },
        p2: { files: [one({ id: 'f2' }), { id: 'z', name: 's/c.rbs', modifiedTime: 'garbage' }] },
      },
    })
    const out = []
    for await (const o of target.list('s/')) out.push(o)
    expect(out).toEqual([
      { path: 's/a.rbs', size: 3, etag: '7', modifiedAt: Date.parse('2026-01-01T00:00:00Z') },
      { path: 's/c.rbs', size: 0, etag: '' },
    ])
    expect(urls[1]).toContain('pageToken=p2')
  })

  it('refuses a bad prefix, a refused listing and an unreadable body', async () => {
    const { target } = drive({})
    await expect(target.list('../x').next()).rejects.toMatchObject({ code: 'unsupported' })
    const refused = createGdriveTarget({
      ...fast,
      token: async () => 't',
      fetch: (async () => new Response('', { status: 401 })) as never,
    })
    await expect(refused.list('s/').next()).rejects.toMatchObject({ code: 'auth-expired' })
    const garbled = createGdriveTarget({
      ...fast,
      token: async () => 't',
      fetch: (async () => new Response('<html>', { status: 200 })) as never,
    })
    await expect(garbled.stat('s/a.rbs')).rejects.toMatchObject({ code: 'unreachable' })
  })

  it('stats the oldest of several files of a name, whatever their order', async () => {
    for (const files of [
      [one({ id: 'b' }), one({ id: 'a' })],
      [one({ id: 'a' }), one({ id: 'b' })],
    ]) {
      const { target } = drive({ pages: { '': { files } } })
      expect(await target.stat('s/a.rbs')).toMatchObject({ path: 's/a.rbs' })
    }
    expect(await drive({}).target.stat('s/a.rbs')).toBeNull()
    expect(await drive({ pages: { '': {} } }).target.stat('s/a.rbs')).toBeNull()
    await expect(drive({}).target.stat('../a')).rejects.toMatchObject({ code: 'unsupported' })
  })

  it('reads an object, or null when it is gone', async () => {
    const found = drive({
      pages: { '': { files: [one()] } },
      other: () => new Response(new Uint8Array([1, 2])),
    })
    expect(await found.target.get('s/a.rbs')).toEqual({ bytes: new Uint8Array([1, 2]), etag: '7' })
    const noVersion = drive({
      pages: { '': { files: [one({ version: undefined })] } },
      other: () => new Response(new Uint8Array([1])),
    })
    expect((await noVersion.target.get('s/a.rbs'))?.etag).toBe('')
    expect(await drive({}).target.get('s/a.rbs')).toBeNull()
    const gone = drive({ pages: { '': { files: [one()] } }, other: () => new Response('', { status: 404 }) })
    expect(await gone.target.get('s/a.rbs')).toBeNull()
    const broken = drive({ pages: { '': { files: [one()] } }, other: () => new Response('', { status: 500 }) })
    await expect(broken.target.get('s/a.rbs')).rejects.toMatchObject({ code: 'unreachable' })
  })

  it('writes: creates, updates and checks preconditions', async () => {
    const created = drive({ other: () => json({ version: '9' }) })
    expect(await created.target.put('s/a.rbs', new Uint8Array([1]), { ifMatch: 'absent' })).toEqual({ etag: '9' })
    expect(created.urls.at(-1)).toContain('POST /upload/drive/v3/files')
    const plain = drive({ other: () => json({}) })
    expect(await plain.target.put('s/a.rbs', new Uint8Array([1]))).toEqual({ etag: '' })

    const existing = { pages: { '': { files: [one()] } }, other: () => json({ version: '8' }) }
    const updated = drive(existing)
    expect(await updated.target.put('s/a.rbs', new Uint8Array([1]), { ifMatch: '7' })).toEqual({ etag: '8' })
    expect(updated.urls.at(-1)).toContain('PATCH /upload/drive/v3/files/f1')
    expect(await drive(existing).target.put('s/a.rbs', new Uint8Array([1]))).toEqual({ etag: '8' })
    await expect(drive(existing).target.put('s/a.rbs', new Uint8Array(), { ifMatch: 'absent' })).rejects.toMatchObject({
      code: 'precondition-failed',
    })
    await expect(drive(existing).target.put('s/a.rbs', new Uint8Array(), { ifMatch: '1' })).rejects.toMatchObject({
      code: 'precondition-failed',
    })
    await expect(drive({}).target.put('s/a.rbs', new Uint8Array(), { ifMatch: '1' })).rejects.toMatchObject({
      code: 'precondition-failed',
    })
    await expect(
      drive({ other: () => new Response('', { status: 404 }) }).target.put('s/a.rbs', new Uint8Array()),
    ).rejects.toMatchObject({
      code: 'precondition-failed',
    })
    await expect(
      drive({ other: () => new Response('', { status: 507 }) }).target.put('s/a.rbs', new Uint8Array()),
    ).rejects.toMatchObject({
      code: 'target-full',
    })
  })

  it('deletes every file of a name, and tolerates one already gone', async () => {
    const two = { '': { files: [one(), one({ id: 'f2' })] } }
    const done = drive({
      pages: two,
      other: (_u, init) => new Response('', { status: init.method === 'DELETE' ? 404 : 500 }),
    })
    await done.target.delete('s/a.rbs')
    expect(done.urls.filter((u) => u.startsWith('DELETE'))).toHaveLength(2)
    const ok = drive({ pages: two, other: () => new Response(null, { status: 204 }) })
    await ok.target.delete('s/a.rbs')
    const refused = drive({ pages: two, other: () => new Response('', { status: 401 }) })
    await expect(refused.target.delete('s/a.rbs')).rejects.toMatchObject({ code: 'auth-expired' })
    await expect(drive({}).target.delete('../a')).rejects.toMatchObject({ code: 'unsupported' })
  })
})
