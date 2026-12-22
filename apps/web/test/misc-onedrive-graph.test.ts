import { describe, expect, it, vi } from 'vitest'
import { TargetError } from '@retroboard/application'
import { FRAGMENT_UNIT, type GraphClientDeps, createGraphTarget } from '../app/adapters/sync/onedrive-graph'

const GRAPH = 'https://graph.test/v1.0'
const UP = 'https://up.test/session'
const PATH = 'm/abcd1234.rbm'
const bytes = (...n: number[]) => new Uint8Array(n)

type Step = Response | Error | ((url: string, init: RequestInit) => Response)

const json = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers })
const empty = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers })
const item = (extra: Record<string, unknown> = {}) => json(200, { id: 'i', size: 3, eTag: 'e1', ...extra })

/** A Graph that answers from a script, one response per request, in order. */
function scripted(steps: Step[], deps: Partial<GraphClientDeps> = {}) {
  const calls: { url: string; method: string }[] = []
  const invalidate = vi.fn()
  const fetchFn = async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), method: String(init.method) })
    const step = steps.shift()
    if (!step) throw new Error(`unscripted ${init.method} ${url}`)
    if (step instanceof Error) throw step
    return typeof step === 'function' ? step(String(url), init) : step
  }
  const target = createGraphTarget({
    fetch: fetchFn as unknown as typeof fetch,
    graph: GRAPH,
    token: async () => 'token',
    invalidate,
    sleep: async () => {},
    random: () => 1,
    ...deps,
  })
  return { target, calls, invalidate, steps }
}

const code = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: TargetError) => e.code,
  )
const collect = async (it: AsyncIterable<unknown>) => {
  const out: unknown[] = []
  for await (const o of it) out.push(o)
  return out
}

describe('graph target: what a refusal means', () => {
  it('maps the statuses of a refusal to the codes the engine understands', async () => {
    const cases: [number, string][] = [
      [403, 'forbidden'],
      [409, 'precondition-failed'],
      [413, 'too-large'],
      [507, 'target-full'],
      [405, 'unsupported'],
      [500, 'unreachable'],
    ]
    for (const [status, want] of cases) {
      const { target } = scripted([empty(status)])
      expect(await code(target.delete(PATH)), String(status)).toBe(want)
    }
  })

  it('asks the person to sign in again when a fresh token is refused too', async () => {
    const { target, invalidate } = scripted([empty(401), empty(401)])
    expect(await code(target.delete(PATH))).toBe('auth-expired')
    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('says not-found for a write whose parents cannot be made good', async () => {
    const { target } = scripted([empty(404), empty(201), empty(404)])
    expect(await code(target.put(PATH, bytes(1)))).toBe('not-found')
  })

  it('passes on a TargetError of the transport, and wraps any other failure', async () => {
    const forbidden = scripted([new TargetError('forbidden')])
    expect(await code(forbidden.target.delete(PATH))).toBe('forbidden')
    const dropped = scripted([new TypeError('Failed to fetch')])
    expect(await code(dropped.target.delete(PATH))).toBe('unreachable')
  })

  it('waits on throttling with the real timer when none is injected, and gives up when it is told to wait long', async () => {
    const { target } = scripted([empty(429, { 'Retry-After': '0' }), empty(204)], { sleep: undefined })
    await expect(target.delete(PATH)).resolves.toBeUndefined()
    const long = scripted([empty(429, { 'Retry-After': '120' })])
    await expect(long.target.delete(PATH)).rejects.toMatchObject({ code: 'throttled', retryAfterMs: 120_000 })
  })

  it('refuses a body that is not JSON', async () => {
    const { target } = scripted([new Response('not json', { status: 200 })])
    expect(await code(target.stat(PATH))).toBe('unreachable')
  })
})

describe('graph target: list, stat', () => {
  it('fails a listing the provider refuses, and reads entries as sparse as Graph sends them', async () => {
    expect(await code(collect(scripted([empty(500)]).target.list('m/')))).toBe('unreachable')
    const { target } = scripted([
      json(200, {}),
      json(200, { value: [{ folder: {} }, { file: {}, eTag: 'x' }, { name: 'abcd1234.rbm', eTag: 'e', file: {} }] }),
    ])
    expect(await collect(target.list('m/'))).toEqual([])
    expect(await collect(target.list('m/'))).toEqual([{ path: PATH, size: 0, etag: 'e' }])
  })

  it('reads a stat with no size and no time', async () => {
    const { target } = scripted([json(200, { id: 'i', eTag: 'e' }), json(200, { id: 'i', eTag: 'e', size: 4 })])
    expect(await target.stat(PATH)).toEqual({ path: PATH, size: 0, etag: 'e' })
    expect(await target.stat(PATH)).toEqual({ path: PATH, size: 4, etag: 'e' })
  })

  it('has no object where there is a folder', async () => {
    expect(await scripted([json(200, { folder: {}, eTag: 'e' })]).target.stat(PATH)).toBeNull()
  })

  it('fails a stat the provider refuses', async () => {
    expect(await code(scripted([empty(500)]).target.stat(PATH))).toBe('unreachable')
  })
})

describe('graph target: get', () => {
  it('asks again for a download link that expired, and reads the bytes', async () => {
    const link = { '@microsoft.graph.downloadUrl': 'https://dl.test/x' }
    const { target, calls } = scripted([item(link), empty(404), item(link), new Response(bytes(1, 2, 3))])
    expect(await target.get(PATH)).toEqual({ bytes: bytes(1, 2, 3), etag: 'e1' })
    expect(calls.map((c) => c.url).filter((u) => u.startsWith('https://dl.test'))).toHaveLength(2)
  })

  it('refuses a link that is still bad on the second look, and a body of the wrong length', async () => {
    const link = { '@microsoft.graph.downloadUrl': 'https://dl.test/x' }
    expect(await code(scripted([item(link), empty(403), item(link), empty(403)]).target.get(PATH))).toBe('forbidden')
    expect(await code(scripted([item(link), new Response(bytes(1))]).target.get(PATH))).toBe('unreachable')
  })

  it('refuses an item with no link, a link on a weaker scheme, and a link that is not a URL', async () => {
    expect(await code(scripted([item()]).target.get(PATH))).toBe('unreachable')
    expect(await code(scripted([item({ '@microsoft.graph.downloadUrl': 'http://dl.test/x' })]).target.get(PATH))).toBe(
      'unreachable',
    )
    expect(await code(scripted([item({ '@microsoft.graph.downloadUrl': 'nope' })]).target.get(PATH))).toBe(
      'unreachable',
    )
  })

  it('reads an item with no size as empty, and nothing from a missing or failing one', async () => {
    expect(await scripted([json(200, { id: 'i', eTag: 'e' })]).target.get(PATH)).toEqual({
      bytes: new Uint8Array(0),
      etag: 'e',
    })
    expect(await scripted([empty(404)]).target.get(PATH)).toBeNull()
    expect(await code(scripted([empty(500)]).target.get(PATH))).toBe('unreachable')
  })
})

describe('graph target: simple writes', () => {
  it('asks for the etag when the answer carries none', async () => {
    const ok = scripted([json(200, {}), json(200, { id: 'i', eTag: 'e9' })])
    expect(await ok.target.put(PATH, bytes(1))).toEqual({ etag: 'e9' })
    const lost = scripted([json(200, {}), json(200, { id: 'i' })])
    expect(await code(lost.target.put(PATH, bytes(1)))).toBe('unreachable')
    const gone = scripted([json(200, {}), empty(404)])
    expect(await code(gone.target.put(PATH, bytes(1)))).toBe('unreachable')
  })

  it('creates the folders on the way, and carries on when one is there already', async () => {
    const path = 's/abcdefghijklmnopqrstuvwxyz/dev1-00000001-aaaaaaaa.rbs'
    const { target, calls } = scripted([empty(404), empty(201), empty(409), json(201, { eTag: 'e2' })])
    expect(await target.put(path, bytes(1))).toEqual({ etag: 'e2' })
    expect(calls.map((c) => c.method)).toEqual(['PUT', 'POST', 'POST', 'PUT'])
  })

  it('fails when a folder cannot be made', async () => {
    expect(await code(scripted([empty(404), empty(500)]).target.put(PATH, bytes(1)))).toBe('unreachable')
  })
})

describe('graph target: upload sessions', () => {
  const session = () => json(200, { uploadUrl: UP })
  const put = (target: ReturnType<typeof scripted>['target']) => target.put(PATH, bytes(1, 2, 3), { ifMatch: 'e0' })

  it('refuses a session with no upload URL', async () => {
    expect(await code(put(scripted([json(200, {})]).target))).toBe('unreachable')
  })

  it('starts over once when the session expired, and then gives up', async () => {
    const again = scripted([session(), empty(404), session(), json(201, { eTag: 'e3' })])
    expect(await put(again.target)).toEqual({ etag: 'e3' })
    const never = scripted([session(), empty(404), session(), empty(404)])
    expect(await code(put(never.target))).toBe('unreachable')
  })

  it('resumes where the session stands after a dropped connection or a server error', async () => {
    const dropped = scripted([
      session(),
      new TypeError('drop'),
      json(200, { nextExpectedRanges: ['0-'] }),
      json(201, { eTag: 'e4' }),
    ])
    expect(await put(dropped.target)).toEqual({ etag: 'e4' })
    const server = scripted([session(), empty(500), json(200, {}), json(201, { eTag: 'e5' })])
    expect(await put(server.target)).toEqual({ etag: 'e5' })
    const odd = scripted([session(), empty(416), json(200, { nextExpectedRanges: ['x'] }), json(201, { eTag: 'e6' })])
    expect(await put(odd.target)).toEqual({ etag: 'e6' })
  })

  it('starts a new session when the old one is gone while resuming', async () => {
    const dropped = scripted([session(), new TypeError('drop'), empty(404), session(), json(201, { eTag: 'e7' })])
    expect(await put(dropped.target)).toEqual({ etag: 'e7' })
    const server = scripted([session(), empty(503 - 3), empty(404), session(), json(201, { eTag: 'e8' })])
    expect(await put(server.target)).toEqual({ etag: 'e8' })
  })

  it('fails when the session cannot say where it stands, and cleans it up', async () => {
    const { target, calls } = scripted([session(), empty(500), empty(500), empty(204)])
    expect(await code(put(target))).toBe('unreachable')
    await vi.waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true))
  })

  it('does not resume after a refusal that is not a dropped connection, or when it has tried enough', async () => {
    // the cleanup of the session fails too (nothing is scripted for it): the first error is the one that counts
    const throttled = scripted([session(), empty(429, { 'Retry-After': '120' })])
    expect(await code(put(throttled.target))).toBe('throttled')
    await vi.waitFor(() => expect(throttled.calls.at(-1)?.method).toBe('DELETE'))
    const tired = scripted([session(), new TypeError('drop'), empty(204)], { attempts: 1 })
    expect(await code(put(tired.target))).toBe('unreachable')
  })

  it('sends a large write in fragments', async () => {
    const big = new Uint8Array(FRAGMENT_UNIT + 10)
    const { target, calls } = scripted(
      [session(), json(202, { nextExpectedRanges: [`${FRAGMENT_UNIT}-`] }), json(201, { eTag: 'big' })],
      { fragmentBytes: FRAGMENT_UNIT, simpleMaxBytes: 10 },
    )
    expect(await target.put(PATH, big)).toEqual({ etag: 'big' })
    expect(calls.filter((c) => c.url === UP)).toHaveLength(2)
  })
})
