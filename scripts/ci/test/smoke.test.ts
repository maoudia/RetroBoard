import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { isHybridGroup, runSmoke } from '../../smoke.mjs'

type Frame = Record<string, unknown>
type Sock = {
  onmessage?: (ev: { data: string }) => void
  onerror?: () => void
  onclose?: () => void
  send(data: string): void
  close(): void
  room: string
}

const BASE = 'http://127.0.0.1:8787'
const HOME = '<html><body><div id="__nuxt"></div><script type="module" src="/_nuxt/abc123.js"></script></body></html>'
const SECURE = {
  'content-security-policy': "default-src 'none'; script-src 'self'",
  'x-content-type-options': 'nosniff',
  'strict-transport-security': 'max-age=15552000',
}

/** A site that answers like production; `relay` decides whether /ws2 exists and what a foreign origin gets. */
function fakeSite(
  relay: { present: boolean; foreign: number; crosses: boolean },
  assets: {
    missing?: { status: number; headers?: Record<string, string> }
    script?: { status: number; headers?: Record<string, string> }
  } = {},
) {
  const rooms = new Map<string, Sock[]>()
  class FakeWebSocket implements Sock {
    onmessage?: (ev: { data: string }) => void
    onerror?: () => void
    onclose?: () => void
    room: string
    constructor(url: string) {
      const u = new URL(url)
      this.room = u.searchParams.get('room') ?? ''
      if (!relay.present) {
        queueMicrotask(() => this.onerror?.())
        return
      }
      rooms.set(this.room, [...(rooms.get(this.room) ?? []), this])
      queueMicrotask(() => {
        this.emit({ t: 'welcome', conn: 'abc', peers: [] })
        this.emit({ t: 'hist', envs: [], done: true })
      })
    }
    emit(f: Frame) {
      this.onmessage?.({ data: JSON.stringify(f) })
    }
    send(data: string) {
      if (!relay.crosses) return
      for (const s of rooms.get(this.room) ?? [])
        if (s !== this) (s as unknown as FakeWebSocket).emit(JSON.parse(data) as Frame)
    }
    close() {
      this.onclose?.()
    }
  }
  const html = (body: string) => ({ ok: true, status: 200, headers: new Headers(SECURE), text: async () => body })
  const asset = (status: number, headers: Record<string, string>) => ({
    ok: status === 200,
    status,
    headers: new Headers(headers),
    text: async () => '',
  })
  const js = {
    'content-type': 'text/javascript; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'strict-transport-security': 'max-age=15552000',
  }
  return {
    fetch: async (url: string) => {
      if (url.endsWith('/healthz')) return { ok: true, status: 200, headers: new Headers(), text: async () => 'ok' }
      if (url.endsWith('/_nuxt/abc123.js')) return asset(assets.script?.status ?? 200, assets.script?.headers ?? js)
      if (url.includes('/_nuxt/')) return asset(assets.missing?.status ?? 404, assets.missing?.headers ?? {})
      return html(new URL(url).pathname === '/' ? HOME : 'page')
    },
    WebSocket: FakeWebSocket,
    upgrade: async () => relay.foreign,
    log: () => {},
    waitMs: 50,
    propagationMs: 1,
  }
}

describe('the smoke test', () => {
  it('passes when the relay refuses a foreign origin, opens a board and forwards a live frame', async () => {
    expect(await runSmoke(BASE, fakeSite({ present: true, foreign: 403, crosses: true }))).toEqual([])
  })

  it('records the TLS key exchange, and fails on a classical group only where it is required', async () => {
    const site = fakeSite({ present: true, foreign: 403, crosses: true })
    const logs: string[] = []
    const classical = {
      keyExchange: async () => ({ protocol: 'TLS 1.3', group: 'X25519' }),
      log: (m: string) => logs.push(m),
    }
    expect(await runSmoke(BASE, { ...site, ...classical })).toEqual([])
    expect(logs).toContain('note TLS key exchange: TLS 1.3 X25519 (not hybrid)')
    const failures = (await runSmoke(BASE, { ...site, ...classical, requireHybridTls: true })) as string[]
    expect(failures).toEqual(['TLS key exchange is a hybrid post-quantum group (TLS 1.3 X25519)'])
    expect(
      await runSmoke(BASE, {
        ...site,
        keyExchange: async () => ({ protocol: 'TLS 1.3', group: 'X25519MLKEM768' }),
        requireHybridTls: true,
      }),
    ).toEqual([])
    expect(await runSmoke(BASE, { ...site, keyExchange: async () => null, requireHybridTls: true })).toEqual([])
    expect([isHybridGroup('X25519MLKEM768'), isHybridGroup('X25519Kyber768Draft00'), isHybridGroup('X25519')]).toEqual([
      true,
      true,
      false,
    ])
  })

  it('fails when the relay route is gone (a 404 is not a refusal) and no board can connect', async () => {
    const failures = (await runSmoke(BASE, fakeSite({ present: false, foreign: 404, crosses: false }))) as string[]
    expect(failures.some((f) => f.includes('403 to a foreign origin'))).toBe(true)
    expect(failures.some((f) => f.includes('board connection opens'))).toBe(true)
  })

  it('fails when a foreign origin gets in', async () => {
    const failures = (await runSmoke(BASE, fakeSite({ present: true, foreign: 101, crosses: true }))) as string[]
    expect(failures).toEqual(['relay answers 403 to a foreign origin on /ws2'])
  })

  it('fails when frames do not cross between two connections', async () => {
    const failures = (await runSmoke(BASE, fakeSite({ present: true, foreign: 403, crosses: false }))) as string[]
    expect(failures).toEqual(['a live frame crosses the relay between two connections'])
  })

  it('fails when a missing chunk answers the shell, or an error that a cache can keep', async () => {
    const live = { present: true, foreign: 403, crosses: true }
    const shell = (await runSmoke(
      BASE,
      fakeSite(live, { missing: { status: 200, headers: { 'content-type': 'text/html' } } }),
    )) as string[]
    expect(shell).toEqual(['a missing /_nuxt/ file answers an uncacheable 404'])
    const pinned = (await runSmoke(
      BASE,
      fakeSite(live, { missing: { status: 404, headers: { 'cache-control': 'public, max-age=31536000, immutable' } } }),
    )) as string[]
    expect(pinned).toEqual(['a missing /_nuxt/ file answers an uncacheable 404'])
  })

  it('passes when the Worker answers the missing chunk itself with no-store (the self-host image)', async () => {
    const live = { present: true, foreign: 403, crosses: true }
    const selfHost = {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    }
    expect(await runSmoke(BASE, fakeSite(live, { missing: selfHost }))).toEqual([])
  })

  it('waits for the entry script to reach every edge location after a deploy (a 404 that turns into the file)', async () => {
    const site = fakeSite({ present: true, foreign: 403, crosses: true })
    let hits = 0
    const fetchEntry = site.fetch
    site.fetch = async (url: string) => {
      if (!url.endsWith('/_nuxt/abc123.js')) return fetchEntry(url)
      hits++
      return hits < 3
        ? {
            ok: false,
            status: 404,
            headers: new Headers({ 'x-content-type-options': 'nosniff' }),
            text: async () => '',
          }
        : fetchEntry(url)
    }
    expect(await runSmoke(BASE, site)).toEqual([])
    expect(hits).toBe(3)
  })

  it('follows a stale landing page to the entry script of the new version', async () => {
    const site = fakeSite({ present: true, foreign: 403, crosses: true })
    let homes = 0
    const answer = site.fetch
    site.fetch = async (url: string) => {
      if (new URL(url).pathname !== '/') return answer(url)
      homes++
      const res = await answer(url)
      return { ...res, text: async () => (homes < 3 ? (await res.text()).replace('abc123', 'old999') : res.text()) }
    }
    expect(await runSmoke(BASE, site)).toEqual([])
  })

  it('still fails when the entry script never appears, after a bounded number of tries', async () => {
    const live = { present: true, foreign: 403, crosses: true }
    const site = fakeSite(live, { script: { status: 404, headers: {} } })
    let hits = 0
    const fetchEntry = site.fetch
    site.fetch = async (url: string) => {
      if (url.endsWith('/_nuxt/abc123.js')) hits++
      return fetchEntry(url)
    }
    const failures = (await runSmoke(BASE, site)) as string[]
    expect(failures).toHaveLength(1)
    expect(hits).toBe(10)
  })

  it('reads the body of every response, so that no socket keeps the process alive', async () => {
    const site = fakeSite({ present: true, foreign: 403, crosses: true })
    const unread: string[] = []
    const answer = site.fetch
    site.fetch = async (url: string) => {
      const res = await answer(url)
      unread.push(url)
      return {
        ...res,
        text: async () => {
          unread.splice(unread.indexOf(url), 1)
          return res.text()
        },
      }
    }
    expect(await runSmoke(BASE, site)).toEqual([])
    expect(unread).toEqual([])
  })

  it('fails when the entry script loses its security headers', async () => {
    const live = { present: true, foreign: 403, crosses: true }
    const failures = (await runSmoke(
      BASE,
      fakeSite(live, { script: { status: 200, headers: { 'content-type': 'text/javascript' } } }),
    )) as string[]
    expect(failures).toHaveLength(1)
    expect(failures[0]).toContain('/_nuxt/abc123.js')
  })
})
