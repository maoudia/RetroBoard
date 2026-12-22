import { describe, expect, it, vi } from 'vitest'
import { createOnedriveClient, type WorkerLike } from '../app/adapters/sync/onedrive-client'
import { createWorkerCore } from '../app/adapters/sync/onedrive-worker-core'
import type { OnedriveConfig, WorkerReply, WorkerRequest } from '../app/adapters/sync/onedrive-protocol'
import { fakeWithCode, PAGE, REDIRECT } from './onedrive-helpers'

const config: OnedriveConfig = {
  clientId: 'c',
  authority: 'https://login.test/consumers',
  graph: 'https://g.test/v1.0',
  redirectUri: REDIRECT,
}

/** A worker the test answers by hand. */
function manualWorker() {
  const sent: WorkerRequest[] = []
  const worker: WorkerLike = {
    postMessage: (m) => void sent.push(m as WorkerRequest),
    onmessage: null,
    onerror: null,
    terminate: vi.fn(),
  }
  const reply = (r: WorkerReply) => worker.onmessage!({ data: r })
  const ok = (request: WorkerRequest, value: object = {}) => reply({ id: request.id, ok: true, value })
  return { worker, sent, reply, ok }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('onedrive client gaps', () => {
  it('ignores a reply nobody waits for, and carries the wait a refusal asks for', async () => {
    const m = manualWorker()
    const client = createOnedriveClient(config, () => m.worker)
    const pending = client.target.delete('m/abcd1234.rbm')
    await tick()
    m.ok(m.sent[0]!)
    await tick()
    m.reply({ id: 999, ok: true, value: {} })
    m.reply({ id: m.sent[1]!.id, ok: false, code: 'throttled', retryAfterMs: 5_000 })
    await expect(pending).rejects.toMatchObject({ code: 'throttled', retryAfterMs: 5_000 })
  })

  it('takes a list, a put and a stat answered with nothing as empty', async () => {
    const m = manualWorker()
    const client = createOnedriveClient(config, () => m.worker)
    const answerNext = async (i: number, value: object) => {
      await vi.waitFor(() => expect(m.sent.length).toBeGreaterThan(i))
      m.ok(m.sent[i]!, value)
    }
    const listed = (async () => {
      const out = []
      for await (const o of client.target.list('m/')) out.push(o)
      return out
    })()
    await answerNext(0, {})
    await answerNext(1, {})
    expect(await listed).toEqual([])
    const put = client.target.put('m/abcd1234.rbm', new Uint8Array([1]))
    await answerNext(2, {})
    expect(await put).toEqual({ etag: '' })
    const stat = client.target.stat('m/abcd1234.rbm')
    await answerNext(3, {})
    expect(await stat).toBeNull()
  })

  it('treats a worker that fails to load as a target that cannot be reached', async () => {
    const m = manualWorker()
    const client = createOnedriveClient(config, () => m.worker)
    const pending = client.target.delete('m/abcd1234.rbm')
    await tick()
    m.worker.onerror!(new Event('error'))
    await expect(pending).rejects.toMatchObject({ code: 'unreachable' })
    expect(m.worker.terminate).toHaveBeenCalled()
  })

  it('forgets even when the worker refuses to', async () => {
    const m = manualWorker()
    const client = createOnedriveClient(config, () => m.worker)
    const restoring = client.restore('r')
    await vi.waitFor(() => expect(m.sent.length).toBe(1))
    m.ok(m.sent[0]!)
    await vi.waitFor(() => expect(m.sent.length).toBe(2))
    m.ok(m.sent[1]!)
    await restoring
    const forgetting = client.forget()
    await vi.waitFor(() => expect(m.sent.length).toBe(3))
    m.reply({ id: m.sent[2]!.id, ok: false, code: 'unreachable' })
    await forgetting
    expect(m.worker.terminate).toHaveBeenCalled()
  })

  it('forgets without a worker to talk to', async () => {
    const made = vi.fn()
    const client = createOnedriveClient(config, made)
    await client.forget()
    expect(made).not.toHaveBeenCalled()
  })
})

describe('onedrive worker core gaps', () => {
  const request = (r: Omit<WorkerRequest, 'id'> & { op: string }, id = 1) => ({ id, ...r }) as WorkerRequest

  it('refuses every operation before it is configured, and the ones it does not know', async () => {
    const run = createWorkerCore({ fetch: vi.fn(), emit: vi.fn() })
    expect(await run(request({ op: 'list', prefix: '' }))).toEqual({ id: 1, ok: false, code: 'unsupported' })
    expect(await run(request({ op: 'nope' }))).toMatchObject({ ok: false, code: 'unsupported' })
    expect(await run(request({ op: 'toString' }))).toMatchObject({ ok: false, code: 'unsupported' })
  })

  it('answers with the code of a failure only, whatever failed', async () => {
    const run = createWorkerCore({
      fetch: (async () => {
        throw new Error('secret detail')
      }) as unknown as typeof fetch,
      emit: vi.fn(),
    })
    await run(request({ op: 'config', config }))
    const reply = await run(request({ op: 'restore', refreshToken: 'r' }))
    expect(reply).toEqual({ id: 1, ok: true, value: {} })
    expect(await run(request({ op: 'stat', path: 'm/abcd1234.rbm' }))).toMatchObject({ ok: false })
    expect(JSON.stringify(await run(request({ op: 'stat', path: 'm/abcd1234.rbm' })))).not.toContain('secret')
  })

  it('sends the wait a throttled provider asks for, and a plain code for any other failure', async () => {
    const { fake, clock, verifier, code } = await fakeWithCode()
    const flag = { throttle: false }
    const page = fake.fetchFrom(PAGE)
    const run = createWorkerCore({
      fetch: ((url: string, init?: RequestInit) =>
        flag.throttle && String(url).startsWith(fake.graph)
          ? Promise.resolve(new Response('', { status: 429, headers: { 'Retry-After': '120' } }))
          : page(url, init)) as typeof fetch,
      emit: vi.fn(),
      now: () => clock.now,
    })
    await run(
      request({
        op: 'config',
        config: { clientId: fake.clientId, authority: fake.authority, graph: fake.graph, redirectUri: REDIRECT },
      }),
    )
    await run(request({ op: 'exchange', code, verifier }))
    flag.throttle = true
    expect(await run(request({ op: 'get', path: 'm/abcd1234.rbm' }))).toEqual({
      id: 1,
      ok: false,
      code: 'throttled',
      retryAfterMs: 120_000,
    })
    // a request that is not well formed fails with a code, never a message
    expect(await run(request({ op: 'put', path: 'm/abcd1234.rbm' }))).toEqual({ id: 1, ok: false, code: 'unreachable' })
  })

  it('works through a whole session with a clock, and says what is listed and stat', async () => {
    const { fake, clock, verifier, code } = await fakeWithCode()
    const emitted: WorkerReply[] = []
    const run = createWorkerCore({
      fetch: fake.fetchFrom(PAGE),
      emit: (r) => emitted.push(r),
      now: () => clock.now,
      graph: { sleep: async () => {} },
    })
    const full: OnedriveConfig = {
      clientId: fake.clientId,
      authority: fake.authority,
      graph: fake.graph,
      redirectUri: REDIRECT,
    }
    await run(request({ op: 'config', config: full }))
    const exchanged = await run(request({ op: 'exchange', code, verifier }))
    expect(exchanged).toMatchObject({ ok: true, value: { refreshToken: expect.any(String) } })
    expect(emitted.some((e) => 'event' in e)).toBe(true)
    const path = 'm/abcd1234.rbm'
    expect(await run(request({ op: 'put', path, bytes: new Uint8Array([1, 2]) }))).toMatchObject({ ok: true })
    const listed = await run(request({ op: 'list', prefix: 'm/' }))
    expect(listed).toMatchObject({ ok: true, value: { objects: [{ path, size: 2, modifiedAt: expect.any(Number) }] } })
    expect(await run(request({ op: 'stat', path }))).toMatchObject({ ok: true, value: { info: { path, size: 2 } } })
    expect(await run(request({ op: 'stat', path: 'm/zzzzzzzz.rbm' }))).toMatchObject({
      ok: true,
      value: { info: null },
    })
    const refused = await run(request({ op: 'put', path, bytes: new Uint8Array([3]), ifMatch: 'wrong' }))
    expect(refused).toMatchObject({ ok: false, code: 'precondition-failed' })
    expect(await run(request({ op: 'delete', path }))).toMatchObject({ ok: true })
    expect(await run(request({ op: 'forget' }))).toMatchObject({ ok: true })
  })

  it('has no refresh token to give back when none came with the exchange', async () => {
    const { fake, verifier, code } = await fakeWithCode()
    const page = fake.fetchFrom(PAGE)
    const run = createWorkerCore({
      fetch: (async (url: string, init?: RequestInit) => {
        const res = await page(url, init)
        if (!String(url).endsWith('/token')) return res
        const body = (await res.json()) as Record<string, unknown>
        delete body.refresh_token
        return new Response(JSON.stringify(body), { status: res.status })
      }) as typeof fetch,
      emit: vi.fn(),
    })
    await run(
      request({
        op: 'config',
        config: { clientId: fake.clientId, authority: fake.authority, graph: fake.graph, redirectUri: REDIRECT },
      }),
    )
    expect(await run(request({ op: 'exchange', code, verifier }))).toEqual({ id: 1, ok: true, value: {} })
  })

  it('lists an object that has no modification time', async () => {
    const { fake, verifier, code } = await fakeWithCode()
    const page = fake.fetchFrom(PAGE)
    const run = createWorkerCore({
      fetch: (async (url: string, init?: RequestInit) => {
        const res = await page(url, init)
        if (!String(url).includes('/children')) return res
        const body = (await res.json()) as { value: Record<string, unknown>[] }
        for (const v of body.value) delete v.lastModifiedDateTime
        return new Response(JSON.stringify(body), { status: res.status })
      }) as typeof fetch,
      emit: vi.fn(),
    })
    await run(
      request({
        op: 'config',
        config: { clientId: fake.clientId, authority: fake.authority, graph: fake.graph, redirectUri: REDIRECT },
      }),
    )
    await run(request({ op: 'exchange', code, verifier }))
    await run(request({ op: 'put', path: 'm/abcd1234.rbm', bytes: new Uint8Array([1]) }))
    const listed = await run(request({ op: 'list', prefix: 'm/' }))
    expect(listed).toMatchObject({ ok: true, value: { objects: [{ path: 'm/abcd1234.rbm', size: 1 }] } })
    expect(JSON.stringify(listed)).not.toContain('modifiedAt')
  })
})

describe('the default OneDrive worker', () => {
  it('is the first-party script', async () => {
    const made: string[] = []
    vi.stubGlobal(
      'Worker',
      vi.fn(function (url: string) {
        made.push(url)
      }),
    )
    const { createOnedriveWorker, ONEDRIVE_WORKER_URL } = await import('../app/adapters/sync/onedrive-client')
    createOnedriveWorker()
    expect(made).toEqual([ONEDRIVE_WORKER_URL])
    vi.unstubAllGlobals()
  })
})
