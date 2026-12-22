import { describe, expect, it, vi } from 'vitest'
import { type SyncTargetPort, TargetError } from '@retroboard/application'
import { createRemoteClient, createRemoteWorker, type RemoteWorkerLike } from '../app/adapters/sync/remote/client'
import { createRemoteSession, type OauthProvider, REMOTE_STATE } from '../app/adapters/sync/remote/session'
import { createRemoteWorkerCore, type Builders } from '../app/adapters/sync/remote/worker-core'
import type { RemoteConnection, RemoteReply } from '../app/adapters/sync/remote/protocol'
import { GDRIVE_SCOPE } from '../app/adapters/sync/remote/gdrive-auth'

/** A worker double: answers each message with `answer`, asynchronously, like a real one. */
function worker(answer: (msg: Record<string, unknown>) => RemoteReply | null) {
  const w: RemoteWorkerLike & { sent: Record<string, unknown>[]; terminated: number } = {
    sent: [],
    terminated: 0,
    onmessage: null,
    onerror: null,
    postMessage(message) {
      const m = message as Record<string, unknown>
      w.sent.push(m)
      const reply = answer(m)
      if (reply) queueMicrotask(() => w.onmessage?.({ data: reply }))
    },
    terminate() {
      w.terminated += 1
    },
  }
  return w
}
const ok = (m: Record<string, unknown>, value: object = {}): RemoteReply => ({
  id: m.id as number,
  ok: true,
  value,
})
const gh: RemoteConnection = { kind: 'github', settings: { repository: 'a/b', token: 't' } }

describe('remote-b client', () => {
  it('starts its worker on first use and runs every operation', async () => {
    const made: string[] = []
    const w = worker((m) => {
      switch (m.op) {
        case 'config':
          return ok(m)
        case 'list':
          return ok(m, { objects: [{ path: 's/a', size: 1, etag: 'e' }] })
        case 'get':
          return ok(m, { found: { bytes: new Uint8Array([1]), etag: 'e' } })
        case 'put':
          return ok(m, { etag: 'n' })
        case 'stat':
          return ok(m, { info: { path: 's/a', size: 1, etag: 'e' } })
        case 'check':
          return ok(m, { settings: { ...gh.settings, branch: 'x' } })
        default:
          return ok(m)
      }
    })
    const client = createRemoteClient(gh, (url) => (made.push(url), w))
    expect(made).toEqual([])
    const { target } = client
    expect(target.kind).toBe('github')
    expect(target.capabilities.conditionalPut).toBe('etag')
    const listed = []
    for await (const o of target.list('s/')) listed.push(o)
    expect(listed).toHaveLength(1)
    expect(made).toEqual(['/sync/github.js'])
    expect(await target.get('s/a')).toMatchObject({ etag: 'e' })
    expect(await target.put('s/a', new Uint8Array([1]), { ifMatch: 'e' })).toEqual({ etag: 'n' })
    expect(await target.put('s/b', new Uint8Array([1]))).toEqual({ etag: 'n' })
    await target.delete('s/a')
    expect(await target.stat('s/a')).toMatchObject({ etag: 'e' })
    await target.flush!()
    expect(await client.check()).toMatchObject({ branch: 'x' })
    expect(w.sent.filter((m) => m.op === 'config')).toHaveLength(1)
    expect(w.sent.find((m) => m.op === 'put')).toMatchObject({ ifMatch: 'e' })
    expect(w.sent.filter((m) => m.op === 'put')[1]).not.toHaveProperty('ifMatch')
    client.close()
    expect(w.terminated).toBe(1)
  })

  it('falls back on empty answers and has no flush for other kinds', async () => {
    const w = worker((m) => ok(m))
    const dav: RemoteConnection = {
      kind: 'webdav',
      settings: { url: 'https://d', username: 'a', password: 'b', conditional: false },
    }
    const client = createRemoteClient(dav, () => w)
    expect(client.target.capabilities.conditionalPut).toBe('none')
    expect(client.target.flush).toBeUndefined()
    const listed = []
    for await (const o of client.target.list('')) listed.push(o)
    expect(listed).toEqual([])
    expect(await client.target.get('p')).toBeNull()
    expect(await client.target.put('p', new Uint8Array())).toEqual({ etag: '' })
    expect(await client.target.stat('p')).toBeNull()
    expect(await client.check()).toBe(dav.settings)
  })

  it('turns an error reply into a TargetError and ignores unknown ids', async () => {
    const w = worker((m) => {
      if (m.op === 'config') return ok(m)
      return { id: m.id as number, ok: false, code: 'throttled', retryAfterMs: 5, reason: 'public' }
    })
    const client = createRemoteClient(gh, () => w)
    const err = await client.target.get('p').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(TargetError)
    expect(err).toMatchObject({ code: 'throttled', retryAfterMs: 5, cause: 'public' })
    w.onmessage!({ data: { id: 999, ok: true, value: {} } })
    const plain = worker((m) => (m.op === 'config' ? ok(m) : { id: m.id as number, ok: false, code: 'not-found' }))
    const c2 = createRemoteClient(gh, () => plain)
    const e2 = await c2.target.get('p').catch((e: unknown) => e)
    expect(e2).toMatchObject({ code: 'not-found' })
    expect((e2 as TargetError).retryAfterMs).toBeUndefined()
  })

  it('passes refresh tokens to the listener, if any', async () => {
    const w = worker((m) => ok(m))
    const client = createRemoteClient(gh, () => w)
    await client.check()
    w.onmessage!({ data: { event: 'refresh-token', refreshToken: 'lost' } })
    const got: string[] = []
    client.onRefreshToken((t) => got.push(t))
    w.onmessage!({ data: { event: 'refresh-token', refreshToken: 'r' } })
    expect(got).toEqual(['r'])
  })

  it('treats a failing worker as unreachable and starts a new one after', async () => {
    const first = worker((m) => (m.op === 'config' ? ok(m) : null))
    const second = worker((m) => ok(m))
    const workers = [first, second]
    const client = createRemoteClient(gh, () => workers.shift()!)
    const pending = client.target.get('p')
    await new Promise((r) => setTimeout(r, 0))
    first.onerror!(new Error('blocked'))
    await expect(pending).rejects.toMatchObject({ code: 'unreachable' })
    expect(first.terminated).toBe(1)
    await client.check()
    expect(second.sent[0]).toMatchObject({ op: 'config' })
    client.close()
    client.close()
  })

  it('starts a real Worker by default', () => {
    const instances: string[] = []
    vi.stubGlobal('Worker', function (url: string) {
      instances.push(url)
    })
    try {
      createRemoteWorker('/sync/x.js')
      expect(instances).toEqual(['/sync/x.js'])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('uses createRemoteWorker when no maker is given', async () => {
    const w = worker((m) => ok(m))
    vi.stubGlobal('Worker', function () {
      return w
    })
    try {
      await createRemoteClient(gh).check()
      expect(w.sent[0]).toMatchObject({ op: 'config' })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('remote-b session', () => {
  const memory = () => {
    const map = new Map<string, unknown>()
    return {
      map,
      get: async <T>(k: string) => map.get(k) as T | undefined,
      set: async (k: string, v: unknown) => void map.set(k, v),
      delete: async (k: string) => void map.delete(k),
    }
  }
  const sealer = (fail = false) => ({
    seal: async (t: string) => {
      if (fail) throw new Error('no key')
      return `sealed:${t}`
    },
    open: async (s: string) => (s.startsWith('sealed:') ? s.slice(7) : null),
  })
  const target = {
    kind: 'github',
    capabilities: {},
    async *list() {},
    get: async () => null,
  } as unknown as SyncTargetPort

  const setup = (
    extra: { now?: () => number; state?: ReturnType<typeof memory>; sealer?: ReturnType<typeof sealer> } = {},
  ) => {
    const state = extra.state ?? memory()
    const navigated: string[] = []
    const events: RemoteReply[] = []
    const failing = { current: false }
    const workers: RemoteWorkerLike[] = []
    const builders: Builders = {
      github: (settings, _d, emit) => ({
        target,
        check: async () => {
          emit({ event: 'refresh-token', refreshToken: 'ignored' })
          return settings
        },
      }),
      gdrive: (settings) => ({ target, check: async () => settings }),
      dropbox: (settings, _d, emit) => ({
        target,
        check: async () => {
          if (failing.current) throw new TargetError('auth-expired')
          emit({ event: 'refresh-token', refreshToken: 'fresh' })
          return { clientId: settings.clientId, refreshToken: 'fresh' }
        },
      }),
    }
    const session = createRemoteSession({
      state,
      sealer: extra.sealer ?? sealer(),
      navigate: (u) => navigated.push(u),
      ...(extra.now ? { now: extra.now } : {}),
      makeWorker: () => {
        const w: RemoteWorkerLike = {
          onmessage: null,
          onerror: null,
          terminate: () => {},
          postMessage: (m) => {
            void handle(m as never).then((r) => w.onmessage?.({ data: r }))
          },
        }
        const handle = createRemoteWorkerCore(builders, { fetch }, (r) => w.onmessage?.({ data: r }))
        workers.push(w)
        return w
      },
    })
    return { session, state, navigated, events, failing }
  }
  const tick = () => new Promise((r) => setTimeout(r, 0))

  it('has no target before connect, then connects, restores and forgets', async () => {
    const { session, state } = setup()
    expect(() => session.target).toThrow(TargetError)
    expect(await session.restore()).toBe('missing')
    await session.connect(gh)
    expect(session.target.kind).toBe('github')
    expect(state.map.get('remote')).toMatch(/^sealed:/)
    const again = setup({ state })
    expect(await again.session.restore()).toBe('ready')
    await session.forget()
    expect(state.map.has('remote')).toBe(false)
    expect(() => session.target).toThrow()
    await session.forget()
  })

  it('treats unreadable saved settings as missing', async () => {
    const state = memory()
    const { session } = setup({ state })
    state.map.set('remote', 42)
    expect(await session.restore()).toBe('missing')
    state.map.set('remote', 'plain')
    expect(await session.restore()).toBe('missing')
    state.map.set('remote', 'sealed:{not json')
    expect(await session.restore()).toBe('missing')
  })

  it('asks to sign in again for a Google token about to end', async () => {
    let t = 1_000_000
    const state = memory()
    const { session } = setup({ state, now: () => t })
    await session.connect({ kind: 'gdrive', settings: { accessToken: 'a', expiresAt: t + 120_000 } })
    expect(await session.restore()).toBe('ready')
    t += 61_000
    expect(await session.restore()).toBe('sign-in-again')
  })

  it('keeps a renewed Dropbox refresh token, and survives a sealer that fails', async () => {
    const { session, state } = setup()
    await session.connect({ kind: 'dropbox', settings: { clientId: 'c', code: 'k', verifier: 'v', redirectUri: 'r' } })
    await tick()
    const saved = state.map.get('remote') as string
    expect(JSON.parse(saved.slice(7))).toEqual({
      kind: 'dropbox',
      settings: { clientId: 'c', refreshToken: 'fresh' },
    })
    const broken = setup({ sealer: sealer(true) })
    await expect(broken.session.connect({ kind: 'dropbox', settings: { clientId: 'c' } })).rejects.toThrow('no key')
    const quiet = setup()
    await quiet.session.connect({ kind: 'dropbox', settings: { clientId: 'c' } })
    await tick()
  })

  it('starts the Google and Dropbox redirects', async () => {
    const { session, navigated, state } = setup()
    const g: OauthProvider = {
      kind: 'gdrive',
      clientId: 'gid',
      authorize: 'https://accounts.test/auth',
      redirectUri: 'https://o/cb',
    }
    await session.startSignIn(g, '/boards')
    const gUrl = new URL(navigated[0]!)
    expect(gUrl.searchParams.get('response_type')).toBe('token')
    expect(gUrl.searchParams.get('state')).toMatch(new RegExp(`^${REMOTE_STATE}`))
    expect(state.map.has('remote-oauth')).toBe(true)
    await session.startSignIn({ ...g, kind: 'dropbox', authorize: 'https://dbx.test/a' }, '/boards')
    const dUrl = new URL(navigated[1]!)
    expect(dUrl.searchParams.get('response_type')).toBe('code')
    expect(dUrl.searchParams.get('code_challenge_method')).toBe('S256')
    expect(dUrl.searchParams.get('token_access_type')).toBe('offline')
  })

  const pendingOf = async (
    ctx: ReturnType<typeof setup>,
    provider: OauthProvider,
    returnTo = '/boards/x',
  ): Promise<string> => {
    await ctx.session.startSignIn(provider, returnTo)
    return new URL(ctx.navigated.at(-1)!).searchParams.get('state')!
  }
  const gProvider: OauthProvider = {
    kind: 'gdrive',
    clientId: 'g',
    authorize: 'https://accounts.test/auth',
    redirectUri: 'https://o/cb',
  }
  const dProvider: OauthProvider = { ...gProvider, kind: 'dropbox', authorize: 'https://dbx.test/a' }

  it('completes the Google implicit flow', async () => {
    for (const api of [undefined, 'https://api.test']) {
      const ctx = setup()
      const state = await pendingOf(ctx, { ...gProvider, ...(api ? { api } : {}) })
      const out = await ctx.session.complete(
        '',
        `#state=${state}&access_token=tok&scope=${encodeURIComponent(GDRIVE_SCOPE)}`,
      )
      expect(out).toMatchObject({ kind: 'signed-in', returnTo: '/boards/x' })
      if (out.kind === 'signed-in' && out.connection.kind === 'gdrive') expect(out.connection.settings.api).toBe(api)
      expect(ctx.state.map.has('remote-oauth')).toBe(false)
    }
  })

  it('fails Google without a token', async () => {
    const ctx = setup()
    const state = await pendingOf(ctx, gProvider)
    expect(await ctx.session.complete('', `#state=${state}&error=denied`)).toEqual({
      kind: 'failed',
      returnTo: '/boards/x',
    })
  })

  it('completes the Dropbox code flow, with or without its own endpoints', async () => {
    for (const extra of [{}, { api: 'https://a.test', content: 'https://c.test' }]) {
      const ctx = setup({ now: () => 5 })
      const state = await pendingOf(ctx, { ...dProvider, ...extra })
      const out = await ctx.session.complete(`?state=${state}&code=abc`, '')
      expect(out).toMatchObject({ kind: 'signed-in', returnTo: '/boards/x' })
      if (out.kind === 'signed-in' && out.connection.kind === 'dropbox') {
        expect(out.connection.settings.code).toBe('abc')
        expect(out.connection.settings.api).toBe((extra as { api?: string }).api)
      }
    }
  })

  it('fails Dropbox without a code, or when the connection is refused', async () => {
    const ctx = setup()
    let state = await pendingOf(ctx, dProvider)
    expect(await ctx.session.complete(`?state=${state}`, '')).toMatchObject({ kind: 'failed', returnTo: '/boards/x' })
    ctx.failing.current = true
    state = await pendingOf(ctx, dProvider)
    expect(await ctx.session.complete(`?state=${state}&code=c`, '')).toMatchObject({
      kind: 'failed',
      returnTo: '/boards/x',
    })
  })

  it('loses a sign-in with no pending entry, another state, or an old one', async () => {
    const lost = { kind: 'failed', returnTo: '/boards', lost: true }
    expect(await setup().session.complete('?state=x', '')).toEqual(lost)
    const ctx = setup()
    await pendingOf(ctx, dProvider)
    expect(await ctx.session.complete('?state=other&code=c', '')).toEqual(lost)
    let t = 0
    const old = setup({ now: () => t })
    const state = await pendingOf(old, dProvider)
    t = 16 * 60_000
    expect(await old.session.complete(`?state=${state}&code=c`, '')).toEqual(lost)
  })

  it('uses the real clock when none is given', async () => {
    const ctx = setup()
    const state = await pendingOf(ctx, dProvider)
    expect(await ctx.session.complete(`?state=${state}&code=c`, '')).toMatchObject({ kind: 'signed-in' })
  })
})
