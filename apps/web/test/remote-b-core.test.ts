import { describe, expect, it, vi } from 'vitest'
import { type ObjectInfo, type SyncTargetPort, TargetError } from '@retroboard/application'
import {
  createFakeDropbox,
  createFakeGdrive,
  createFakeGithub,
  createFakeHttpStore,
  createFakeS3,
  createFakeWebdav,
} from '@retroboard/testkit'
import { createDropboxAuth } from '../app/adapters/sync/remote/dropbox-auth'
import { GDRIVE_SCOPE, gdriveAuthorizeUrl, parseImplicit } from '../app/adapters/sync/remote/gdrive-auth'
import { DROPBOX_AUTHORIZE, remoteLabel, remoteProviders } from '../app/adapters/sync/remote/providers'
import { ALL_BUILDERS, dropbox, gdrive, github, http, s3, webdav } from '../app/adapters/sync/remote/builders'
import { createRemoteWorkerCore, serveRemoteWorker } from '../app/adapters/sync/remote/worker-core'
import type { Builders, BuiltTarget } from '../app/adapters/sync/remote/worker-core'
import { createGdriveTarget } from '../app/adapters/sync/remote/gdrive'
import type { RemoteReply, RemoteRequestMessage } from '../app/adapters/sync/remote/protocol'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const fast = { sleep: async () => {}, random: () => 0.5 }
const fetchOf = (fake: { fetch(u: string, i?: RequestInit): Promise<Response> }) =>
  ((input: RequestInfo | URL, init?: RequestInit) => fake.fetch(String(input), init)) as typeof fetch

describe('remote-b gdrive-auth', () => {
  it('builds the implicit authorize URL', () => {
    const url = new URL(
      gdriveAuthorizeUrl({ authorize: 'https://a.test/auth', clientId: 'c', redirectUri: 'https://r/cb', state: 's' }),
    )
    expect(url.searchParams.get('response_type')).toBe('token')
    expect(url.searchParams.get('scope')).toBe(GDRIVE_SCOPE)
    expect(url.searchParams.get('state')).toBe('s')
  })

  it('parses the fragment of the redirect', () => {
    expect(parseImplicit('#access_token=x', 0)).toBeNull()
    expect(parseImplicit('#state=s', 0)).toEqual({ state: 's', token: null })
    expect(parseImplicit('#state=s&access_token=t&scope=other', 0)).toEqual({ state: 's', token: null })
    expect(parseImplicit(`state=s&access_token=t&scope=${encodeURIComponent(GDRIVE_SCOPE)}&expires_in=10`, 5)).toEqual({
      state: 's',
      token: { accessToken: 't', expiresAt: 10_005 },
    })
    expect(parseImplicit('#state=s&access_token=t', 0)?.token?.expiresAt).toBe(3_600_000)
  })
})

describe('remote-b providers', () => {
  it('offers only the providers with a client id', () => {
    expect(remoteProviders(null, 'https://o')).toEqual({ dropbox: null, gdrive: null, githubApi: null })
    expect(remoteProviders({ dropbox: { clientId: '' }, gdrive: { clientId: 5 } }, 'https://o')).toEqual({
      dropbox: null,
      gdrive: null,
      githubApi: null,
    })
    const out = remoteProviders(
      {
        dropbox: { clientId: 'd', authorize: 'http://auth.test/a//', api: 'https://api.test/', content: 'ftp://x' },
        gdrive: { clientId: 'g', content: 'https://c.test/' },
        github: { api: 'https://gh.test/' },
      },
      'https://o',
    )
    expect(out.dropbox).toEqual({
      kind: 'dropbox',
      clientId: 'd',
      authorize: 'http://auth.test/a',
      redirectUri: 'https://o/storage/callback',
      api: 'https://api.test',
    })
    expect(out.gdrive).toMatchObject({ kind: 'gdrive', content: 'https://c.test' })
    expect(out.gdrive?.authorize).toContain('accounts.google.com')
    expect(remoteProviders({ dropbox: { clientId: 'd' } }, 'https://o').dropbox?.authorize).toBe(DROPBOX_AUTHORIZE)
    expect(out.githubApi).toBe('https://gh.test')
  })

  it('labels connections without credentials', () => {
    expect(remoteLabel({ kind: 'github', settings: { repository: 'a/b' } })).toBe('GitHub a/b')
    expect(remoteLabel({ kind: 'dropbox', settings: {} })).toBe('Dropbox')
    expect(remoteLabel({ kind: 'gdrive', settings: {} })).toBe('Google Drive')
    expect(remoteLabel({ kind: 's3', settings: { bucket: 'bk', endpoint: 'https://s3.test/x' } })).toBe('bk (s3.test)')
    expect(remoteLabel({ kind: 's3', settings: { bucket: 'bk' } })).toBe('bk ()')
    expect(remoteLabel({ kind: 'webdav', settings: { url: 'https://dav.test/p' } })).toBe('dav.test')
    expect(remoteLabel({ kind: 'webdav', settings: { url: 'nope' } })).toBe('nope')
    expect(remoteLabel({ kind: 'http', settings: {} })).toBe('')
  })
})

describe('remote-b dropbox-auth', () => {
  const make = (
    fetchImpl: typeof fetch,
    settings: Record<string, unknown> = { clientId: 'c', refreshToken: 'r' },
    extra: Record<string, unknown> = {},
  ) => {
    const tokens: string[] = []
    const auth = createDropboxAuth({
      fetch: fetchImpl,
      api: 'https://api.test',
      settings: settings as never,
      onRefreshToken: (t) => tokens.push(t),
      ...extra,
    })
    return { auth, tokens }
  }

  it('renews with the refresh token, caches the access token and renews a minute early', async () => {
    let t = 0
    const fetchImpl = vi.fn(async () => json({ access_token: 'a', expires_in: 120, refresh_token: 'r2' }))
    const { auth, tokens } = make(fetchImpl as never, undefined, { now: () => t })
    expect(await auth.token()).toBe('a')
    expect(await auth.token()).toBe('a')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(tokens).toEqual(['r2'])
    t = 61_000
    await auth.token()
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    auth.invalidate()
    await auth.token()
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('uses the default clock and one hour when no expiry is given', async () => {
    const { auth, tokens } = make((async () => json({ access_token: 'a' })) as never)
    expect(await auth.token()).toBe('a')
    expect(tokens).toEqual([])
  })

  it('trades the code once and needs all three fields', async () => {
    const fetchImpl = vi.fn(async (_u: string, _init: RequestInit) => json({ access_token: 'a', refresh_token: 'n' }))
    const { auth } = make(fetchImpl as never, { clientId: 'c', code: 'k', verifier: 'v', redirectUri: 'https://r' })
    await auth.exchange()
    expect(String(fetchImpl.mock.calls[0]![1].body)).toContain('grant_type=authorization_code')
    await expect(make(fetchImpl as never, { clientId: 'c' }).auth.exchange()).rejects.toMatchObject({
      code: 'auth-expired',
    })
  })

  it('maps failures to codes', async () => {
    await expect(make((async () => json({}, 400)) as never).auth.token()).rejects.toMatchObject({
      code: 'auth-expired',
    })
    await expect(make((async () => json({}, 401)) as never).auth.token()).rejects.toMatchObject({
      code: 'auth-expired',
    })
    await expect(make((async () => json({}, 500)) as never).auth.token()).rejects.toMatchObject({ code: 'unreachable' })
    await expect(make((async () => json({}, 200)) as never).auth.token()).rejects.toMatchObject({ code: 'unreachable' })
    await expect(
      make((async () => new Response('not json', { status: 200 })) as never).auth.token(),
    ).rejects.toMatchObject({ code: 'unreachable' })
    await expect(
      make((async () => {
        throw new Error('offline')
      }) as never).auth.token(),
    ).rejects.toMatchObject({ code: 'unreachable' })
    await expect(make(vi.fn() as never, { clientId: 'c' }).auth.token()).rejects.toMatchObject({
      code: 'auth-expired',
    })
  })
})

describe('remote-b worker-core', () => {
  const info: ObjectInfo = { path: 's/a.rbs', size: 1, etag: 'e', modifiedAt: 5 }
  const stubBuilders = (opts: { flush?: boolean; stat?: ObjectInfo | null; probe?: boolean } = {}) => {
    const calls: string[] = []
    const target = {
      kind: 'webdav',
      capabilities: {},
      async *list(prefix: string) {
        calls.push(`list ${prefix}`)
        yield info
        yield { path: 's/b.rbs', size: 2, etag: 'f' }
      },
      get: async (path: string) => (path === 'hit' ? { bytes: new Uint8Array([1]), etag: 'e' } : null),
      put: async (path: string, _b: Uint8Array, o?: { ifMatch?: string }) => {
        calls.push(`put ${path} ${o ? o.ifMatch : '-'}`)
        return { etag: 'new' }
      },
      delete: async (path: string) => void calls.push(`delete ${path}`),
      stat: async () => (opts.stat === undefined ? info : opts.stat),
      ...(opts.flush ? { flush: async () => void calls.push('flush') } : {}),
    } as unknown as SyncTargetPort
    const builders: Builders = {
      webdav: (settings, deps, emit) =>
        ({
          target,
          check: async () => {
            if (opts.probe) await deps.fetch('https://probe.test')
            if (opts.probe) emit({ event: 'refresh-token', refreshToken: 'r' })
            return settings
          },
        }) as BuiltTarget,
    }
    return { builders, calls }
  }
  const msg = <T extends RemoteRequestMessage>(m: T) => m
  const conn = { kind: 'webdav', settings: { url: 'https://d', username: 'a', password: 'b' } } as const

  it('answers every operation of a configured target', async () => {
    const { builders, calls } = stubBuilders({ flush: true })
    const core = createRemoteWorkerCore(builders, { fetch }, () => {})
    expect(await core(msg({ id: 1, op: 'config', connection: conn }))).toEqual({ id: 1, ok: true, value: {} })
    expect(await core(msg({ id: 2, op: 'check' }))).toMatchObject({ ok: true, value: { settings: conn.settings } })
    expect(await core(msg({ id: 3, op: 'list', prefix: 's/' }))).toMatchObject({
      value: {
        objects: [
          { path: 's/a.rbs', size: 1, etag: 'e', modifiedAt: 5 },
          { path: 's/b.rbs', size: 2, etag: 'f' },
        ],
      },
    })
    expect(await core(msg({ id: 4, op: 'get', path: 'hit' }))).toMatchObject({ value: { found: { etag: 'e' } } })
    expect(await core(msg({ id: 5, op: 'put', path: 'p', bytes: new Uint8Array(), ifMatch: 'x' }))).toMatchObject({
      value: { etag: 'new' },
    })
    expect(await core(msg({ id: 6, op: 'put', path: 'q', bytes: new Uint8Array() }))).toMatchObject({
      value: { etag: 'new' },
    })
    expect(await core(msg({ id: 7, op: 'delete', path: 'p' }))).toMatchObject({ ok: true })
    expect(await core(msg({ id: 8, op: 'stat', path: 'p' }))).toMatchObject({ value: { info: { etag: 'e' } } })
    expect(await core(msg({ id: 9, op: 'flush' }))).toMatchObject({ ok: true })
    expect(calls).toEqual(['list s/', 'put p x', 'put q -', 'delete p', 'flush'])
  })

  it('answers null for a missing object and ignores a missing flush', async () => {
    const { builders } = stubBuilders({ stat: null })
    const core = createRemoteWorkerCore(builders, { fetch }, () => {})
    await core(msg({ id: 1, op: 'config', connection: conn }))
    expect(await core(msg({ id: 2, op: 'stat', path: 'p' }))).toMatchObject({ value: { info: null } })
    expect(await core(msg({ id: 3, op: 'flush' }))).toMatchObject({ ok: true })
  })

  it('answers only a code for a failure', async () => {
    const core = createRemoteWorkerCore({}, { fetch }, () => {})
    expect(await core(msg({ id: 1, op: 'list', prefix: '' }))).toEqual({ id: 1, ok: false, code: 'unsupported' })
    expect(await core(msg({ id: 2, op: 'config', connection: conn }))).toEqual({
      id: 2,
      ok: false,
      code: 'unsupported',
    })
    expect(await core({ id: 3, op: 'constructor' } as never)).toEqual({ id: 3, ok: false, code: 'unsupported' })
    expect(await core({ id: 4, op: 'config', connection: { kind: 'toString', settings: {} } } as never)).toMatchObject({
      code: 'unsupported',
    })

    const boom: Builders = {
      webdav: () => {
        throw new Error('secret message')
      },
    }
    expect(
      await createRemoteWorkerCore(boom, { fetch }, () => {})(msg({ id: 5, op: 'config', connection: conn })),
    ).toEqual({ id: 5, ok: false, code: 'unreachable' })

    const throttled: Builders = {
      webdav: () => {
        throw new TargetError('throttled', { retryAfterMs: 7 })
      },
    }
    expect(
      await createRemoteWorkerCore(throttled, { fetch }, () => {})(msg({ id: 6, op: 'config', connection: conn })),
    ).toEqual({ id: 6, ok: false, code: 'throttled', retryAfterMs: 7 })

    const pub: Builders = {
      webdav: () => {
        throw new TargetError('forbidden', { cause: 'public' })
      },
    }
    expect(
      await createRemoteWorkerCore(pub, { fetch }, () => {})(msg({ id: 7, op: 'config', connection: conn })),
    ).toEqual({ id: 7, ok: false, code: 'forbidden', reason: 'public' })
  })

  it('serves a worker scope and hands bytes over', async () => {
    const fetchStub = vi.fn(async () => json({}))
    vi.stubGlobal('fetch', fetchStub)
    try {
      const { builders } = stubBuilders({ probe: true })
      const scope = {
        postMessage: vi.fn(),
        onmessage: null as ((e: MessageEvent<RemoteRequestMessage>) => void) | null,
      }
      serveRemoteWorker(builders, scope)
      const send = async (data: RemoteRequestMessage, origin = '') => {
        scope.onmessage!({ origin, data } as MessageEvent<RemoteRequestMessage>)
        await new Promise((r) => setTimeout(r, 0))
      }
      await send({ id: 1, op: 'config', connection: conn }, 'https://evil')
      expect(scope.postMessage).not.toHaveBeenCalled()
      await send({ id: 1, op: 'config', connection: conn })
      await send({ id: 2, op: 'check' })
      expect(fetchStub).toHaveBeenCalledWith('https://probe.test', undefined)
      await send({ id: 3, op: 'get', path: 'hit' })
      const withBytes = scope.postMessage.mock.calls.at(-1)!
      expect(withBytes[1]).toHaveLength(1)
      await send({ id: 4, op: 'get', path: 'miss' })
      expect(scope.postMessage.mock.calls.at(-1)![1]).toEqual([])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('remote-b builders', () => {
  const core = (builders: Builders, f: typeof fetch, emit: (r: RemoteReply) => void = () => {}) =>
    createRemoteWorkerCore(builders, { fetch: f, ...fast }, emit)

  it('registers every kind', () => {
    expect(Object.keys(ALL_BUILDERS).sort()).toEqual(['dropbox', 'gdrive', 'github', 'http', 's3', 'webdav'])
  })

  it('github keeps its settings', async () => {
    const fake = createFakeGithub()
    const settings = { repository: fake.repository, token: 'github_pat_fake', api: fake.api }
    const built = github(settings, { fetch: fetchOf(fake), ...fast }, () => {})
    expect(await built.check()).toBe(settings)
  })

  it('gdrive refuses an expired token and keeps a live one', async () => {
    const fake = createFakeGdrive()
    const deps = { fetch: fetchOf(fake), ...fast, now: () => 1000 }
    const live = { accessToken: 'drive-access', expiresAt: 1_000_000, api: fake.api }
    expect(await gdrive(live, deps, () => {}).check()).toBe(live)
    await expect(gdrive({ ...live, expiresAt: 1000 + 59_000 }, deps, () => {}).check()).rejects.toMatchObject({
      code: 'auth-expired',
    })
  })

  it('gdrive uses the Google API and the clock by default', async () => {
    const f = vi.fn(async () => json({ files: [] }))
    const settings = { accessToken: 'a', expiresAt: Date.now() + 3_600_000 }
    await gdrive(settings, { fetch: f as never, ...fast }, () => {}).check()
    expect(String(f.mock.calls[0]![0])).toMatch(/^https:\/\/www\.googleapis\.com\//)
  })

  it('dropbox connects with a code, keeps the refresh token and tells the page', async () => {
    const fake = createFakeDropbox()
    const f = (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).endsWith('/oauth2/token')
        ? json({ access_token: fake.accessToken, refresh_token: 'rt' })
        : fake.fetch(String(input), init)) as typeof fetch
    const events: RemoteReply[] = []
    const built = dropbox(
      { clientId: 'c', code: 'k', verifier: 'v', redirectUri: 'https://r', api: fake.api, content: fake.content },
      { fetch: f, ...fast },
      (r) => events.push(r),
    )
    expect(await built.check()).toEqual({
      clientId: 'c',
      refreshToken: 'rt',
      api: fake.api,
      content: fake.content,
    })
    expect(events).toEqual([{ event: 'refresh-token', refreshToken: 'rt' }])
  })

  it('dropbox with a refresh token skips the exchange; default endpoints are kept out of the settings', async () => {
    const calls: string[] = []
    const f = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return String(input).endsWith('/oauth2/token') ? json({ access_token: 'a' }) : json({ entries: [] })
    })
    const out = await dropbox({ clientId: 'c', refreshToken: 'r' }, { fetch: f as never, ...fast }, () => {}).check()
    expect(out).toEqual({ clientId: 'c', refreshToken: 'r' })
    expect(calls[0]).toBe('https://api.dropboxapi.com/oauth2/token')
    expect(
      calls.some(
        (c) => ['content.dropboxapi.com', 'api.dropboxapi.com'].includes(new URL(c).hostname) && c !== calls[0],
      ),
    ).toBe(true)
  })

  it('dropbox without any refresh token answers none', async () => {
    const f = (async (input: RequestInfo | URL) =>
      String(input).endsWith('/oauth2/token') ? json({ access_token: 'a' }) : json({ entries: [] })) as typeof fetch
    expect(
      await dropbox(
        { clientId: 'c', code: 'k', verifier: 'v', redirectUri: 'https://r' },
        { fetch: f, ...fast },
        () => {},
      ).check(),
    ).toEqual({ clientId: 'c' })
  })

  it('webdav and s3 record what the probe found; http keeps its settings', async () => {
    const dav = createFakeWebdav()
    const davSettings = { url: dav.url, username: 'ann', password: 'app-password' }
    expect(await webdav(davSettings, { fetch: fetchOf(dav), ...fast }, () => {}).check()).toEqual({
      ...davSettings,
      conditional: true,
    })
    const bucket = createFakeS3()
    const s3Settings = {
      endpoint: bucket.endpoint,
      region: 'eu-west-3',
      bucket: bucket.bucket,
      accessKeyId: 'AKIAFAKE',
      secretAccessKey: 'secret',
    }
    expect(await s3(s3Settings, { fetch: fetchOf(bucket), ...fast }, () => {}).check()).toEqual({
      ...s3Settings,
      conditional: true,
    })
  })

  it('http returns its settings when the place answers', async () => {
    const store = createFakeHttpStore()
    const settings = { url: store.url, header: 'Authorization', token: 'Bearer secret-token' }
    expect(await http(settings, { fetch: fetchOf(store), ...fast }, () => {}).check()).toBe(settings)
  })

  it('works through the core', async () => {
    const fake = createFakeGdrive()
    const run = core(ALL_BUILDERS, fetchOf(fake))
    await run({
      id: 1,
      op: 'config',
      connection: {
        kind: 'gdrive',
        settings: { accessToken: 'drive-access', expiresAt: Date.now() + 9e6, api: fake.api },
      },
    })
    expect(await run({ id: 2, op: 'check' })).toMatchObject({ ok: true })
  })
})

describe('remote-b gdrive refusals', () => {
  const target = (res: () => Response) =>
    createGdriveTarget({ fetch: (async () => res()) as never, ...fast, token: async () => 't', api: 'https://g.test' })

  it('tells a full drive, a rate limit and a plain refusal apart', async () => {
    await expect(target(() => new Response('storageQuotaExceeded', { status: 403 })).check()).rejects.toMatchObject({
      code: 'target-full',
    })
    await expect(target(() => new Response('userRateLimitExceeded', { status: 403 })).check()).rejects.toMatchObject({
      code: 'throttled',
      retryAfterMs: 60_000,
    })
    await expect(target(() => new Response('nope', { status: 403 })).check()).rejects.toMatchObject({
      code: 'forbidden',
    })
    await expect(target(() => new Response('', { status: 500 })).check()).rejects.toMatchObject({
      code: 'unreachable',
    })
    await expect(target(() => json({ files: [] })).check()).resolves.toBeUndefined()
  })

  it('reads a 403 whose body cannot be read as plain refusal', async () => {
    const res = new Response('x', { status: 403 })
    Object.defineProperty(res, 'clone', {
      value: () => ({
        text: () => Promise.reject(new Error('gone')),
      }),
    })
    await expect(target(() => res).check()).rejects.toMatchObject({ code: 'forbidden' })
  })
})
