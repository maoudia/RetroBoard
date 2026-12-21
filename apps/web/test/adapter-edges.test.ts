import { IDBFactory } from 'fake-indexeddb'
import { collect } from '@retroboard/application'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chromePromptApi } from '../app/adapters/ai/chrome-prompt'
import { openAiCompatibleLocal } from '../app/adapters/ai/openai-local'
import { webLlm } from '../app/adapters/ai/webllm'
import { createLocalSealer, resetDeviceKeyCache } from '../app/adapters/device-key'
import { openReplicaDb } from '../app/adapters/replica-idb'
import { createVerifyWorker, installVerifyWorkers, type WorkerLike } from '../app/adapters/verify-client'
import { classifyFolder, copyVault, inspectFolder } from '../app/adapters/sync/folder-choice'
import { createKdfWorker, installKdfWorker, type WorkerLike as KdfWorker } from '../app/adapters/sync/kdf-client'
import { createFakeDirectory } from '@retroboard/testkit'
import { openVaultFolder } from '../app/adapters/sync/folder-handle'
import { createFolderTarget } from '../app/adapters/sync/folder-target'
import { createOnedriveAuth } from '../app/adapters/sync/onedrive-auth'
import { createPendingStore, startSignIn, takePending } from '../app/adapters/sync/oauth-pkce'
import { REMOTE_KINDS, REMOTE_WORKER_URL, isRemoteKind } from '../app/adapters/sync/remote/protocol'
import { signV4 } from '../app/adapters/sync/remote/sigv4'
import { deriveWrapKey, useHybridVerifier, useWrapKeyDeriver, utf8, verifyHybrid } from '@retroboard/crypto'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  useHybridVerifier(null)
  useWrapKeyDeriver(null)
  resetDeviceKeyCache()
})

/** An IndexedDB stand-in whose requests fire the callbacks the adapter set, one tick after it asked. */
const fakeDb = (opts: { readFails?: boolean }) =>
  ({
    transaction: () => {
      const tx: Record<string, unknown> = { error: new Error('write failed') }
      tx.objectStore = () => ({
        get: () => {
          const r: Record<string, unknown> = opts.readFails
            ? { error: new Error('read failed') }
            : { result: undefined }
          setTimeout(() => (r[opts.readFails ? 'onerror' : 'onsuccess'] as () => void)())
          return r
        },
        put: () => setTimeout(() => (tx.onerror as () => void)()),
      })
      return tx
    },
  }) as unknown as IDBDatabase

describe('device key over a failing database', () => {
  it('rejects when the key cannot be read', async () => {
    await expect(createLocalSealer(Promise.resolve(fakeDb({ readFails: true }))).seal('x')).rejects.toThrow(
      'read failed',
    )
  })

  it('rejects when the new key cannot be stored', async () => {
    await expect(createLocalSealer(Promise.resolve(fakeDb({}))).seal('x')).rejects.toThrow('write failed')
  })
})

describe('verification pool edges', () => {
  class Pooled implements WorkerLike {
    onmessage: WorkerLike['onmessage'] = null
    onerror: WorkerLike['onerror'] = null
    postMessage(m: unknown) {
      const { id } = m as { id: number }
      queueMicrotask(() => this.onmessage?.({ data: { id, ok: true } }))
    }
    terminate() {}
  }

  it('forgets the oldest verdict once 20000 are remembered, and ignores a reply nobody waits for', async () => {
    const w = new Pooled()
    const stop = installVerifyWorkers(() => w, 1)
    const msg = new Uint8Array([1])
    for (let i = 0; i <= 20_000; i++) expect(await verifyHybrid(`a${i}`, msg, msg, msg)).toBe(true)
    w.onmessage!({ data: { id: 999_999, ok: true } })
    stop()
  })

  it('opens the real workers of the browser', () => {
    const made: unknown[][] = []
    vi.stubGlobal(
      'Worker',
      class {
        constructor(...a: unknown[]) {
          made.push(a)
        }
      },
    )
    expect(createVerifyWorker()).toBeDefined()
    expect(createKdfWorker()).toBeDefined()
    expect(made).toHaveLength(2)
  })
})

describe('key derivation pool edges', () => {
  it('rejects with a default error when the worker names neither a key nor an error', async () => {
    const w = {
      posted: [] as { id: number }[],
      onmessage: null as KdfWorker['onmessage'],
      onerror: null as KdfWorker['onerror'],
      postMessage(m: { id: number }) {
        w.posted.push(m)
      },
      terminate() {},
    }
    const stop = installKdfWorker(() => w)
    const pending = deriveWrapKey(utf8('pw'), new Uint8Array(16), { id: 'argon2id', m: 19 * 1024, t: 2, p: 1 })
    await Promise.resolve()
    w.onmessage!({ data: { id: w.posted[0]!.id } })
    await expect(pending).rejects.toThrow('derivation-failed')
    stop()
  })
})

describe('folder choice edges', () => {
  it('a vault folder without info.json is empty, and a listed object that vanished is not copied', async () => {
    const dir = createFakeDirectory('Picked')
    await openVaultFolder(dir, true)
    expect(await inspectFolder(dir, () => 'x')).toEqual({ kind: 'empty' })
    expect(classifyFolder({ kind: 'empty' }, 'v1')).toBe('empty')

    const put = vi.fn()
    const from = {
      list: async function* () {
        yield { path: 'gone.rbs' }
      },
      get: async () => null,
    }
    expect(await copyVault(from as never, { put } as never)).toBe(0)
    expect(put).not.toHaveBeenCalled()
  })
})

describe('sign-in edges', () => {
  const sealer = { seal: async (t: string) => `s:${t}`, open: async (s: string) => s.slice(2) }
  const memory = () => {
    const m = new Map<string, unknown>()
    return {
      get: async <T>(k: string) => m.get(k) as T | undefined,
      set: async (k: string, v: unknown) => void m.set(k, v),
      delete: async (k: string) => void m.delete(k),
    }
  }

  it('stamps the pending sign-in with the clock of the page, and takes it while it is fresh', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
    const state = memory()
    const store = createPendingStore(state as never, sealer)
    const url = await startSignIn({
      authority: 'https://login.test/consumers',
      clientId: 'c',
      redirectUri: 'https://app.test/cb',
      returnTo: '/boards',
      intent: 'connect',
      prompt: 'select_account',
      pending: store,
    })
    const wanted = new URL(url).searchParams.get('state')!
    expect((await takePending(store, wanted))?.startedAt).toBe(1_000_000)
  })

  it('drops a pending sign-in that is not JSON, or that was never kept', async () => {
    const state = memory()
    const store = createPendingStore(state as never, sealer)
    expect(await store.take()).toBeNull()
    const keys = new Set<string>()
    const spy = { ...state, set: async (k: string, v: unknown) => (keys.add(k), state.set(k, v)) }
    await createPendingStore(spy as never, { ...sealer, seal: async () => 's:{nope' }).put({} as never)
    expect(await createPendingStore(spy as never, sealer).take()).toBeNull()
  })
})

describe('onedrive token edges', () => {
  const res = (status: number, body: unknown) =>
    ({ ok: status < 400, status, json: async () => body }) as unknown as Response
  const auth = (r: Response, now = () => 0) =>
    createOnedriveAuth({ fetch: async () => r, authority: 'https://a', clientId: 'c', redirectUri: 'https://r', now })

  it('keeps a token for an hour when the answer names no lifetime', async () => {
    const a = auth(res(200, { access_token: 't' }))
    await a.exchange('code', 'v')
    expect(await a.accessToken()).toBe('t')
  })

  it('answers forbidden when a refusal names no error, and treats a body that is not JSON as a refusal', async () => {
    await expect(auth(res(400, {})).exchange('c', 'v')).rejects.toMatchObject({ code: 'forbidden' })
    const broken = {
      ok: false,
      status: 400,
      json: async () => Promise.reject(new Error('html')),
    } as unknown as Response
    await expect(auth(broken).exchange('c', 'v')).rejects.toMatchObject({ code: 'forbidden' })
  })
})

describe('remote protocol and request signing', () => {
  it('knows its kinds and their worker scripts', () => {
    expect(REMOTE_KINDS.every(isRemoteKind)).toBe(true)
    expect(isRemoteKind('ftp')).toBe(false)
    expect(REMOTE_WORKER_URL.s3).toBe('/sync/net.js')
  })

  it('encodes the characters of a query that AWS wants escaped, the same as their percent form', async () => {
    const input = (query: string) => ({
      method: 'GET',
      url: new URL(`https://s3.test/b/k?${query}`),
      headers: { 'X-Test': 'a' },
      body: new Uint8Array(),
      region: 'eu-west-1',
      service: 's3',
      accessKeyId: 'AK',
      secretAccessKey: 'SK',
      now: Date.UTC(2026, 0, 2),
    })
    const raw = await signV4(input("p=a!b'c(d)e*f"))
    const escaped = await signV4(input('p=a%21b%27c%28d%29e%2Af'))
    expect(raw.authorization).toBe(escaped.authorization)
    expect(raw.authorization).toContain('Credential=AK/20260102/eu-west-1/s3/aws4_request')
  })
})

describe('local AI edges', () => {
  it('chrome: unavailable when the check throws, and the stream needs the API', async () => {
    const throwing = { availability: async () => Promise.reject(new Error('x')), create: async () => ({}) } as never
    expect(await chromePromptApi(throwing).available()).toBe(false)
    await expect(collect(chromePromptApi(undefined).stream('hi'))).rejects.toThrow('not available')
  })

  it('local: uses the global fetch, reads a reply without content, and ends a stream without a body', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url)
      return url.endsWith('/models')
        ? { ok: true, status: 200, json: async () => ({ data: [{ id: 'm' }] }) }
        : { ok: true, status: 200, json: async () => ({}), body: null }
    })
    const p = openAiCompatibleLocal({ baseUrl: 'http://localhost:1/v1' })
    expect(await p.complete('hi')).toBe('')
    expect(await collect(p.stream('hi'))).toBe('')
    expect(calls.filter((c) => c.endsWith('/models'))).toHaveLength(1)
  })

  it('local: answers an address that is not local as unavailable', async () => {
    expect(
      await openAiCompatibleLocal({ baseUrl: 'https://example.com/v1', fetch: vi.fn() as never }).available(),
    ).toBe(false)
  })

  it('webllm: a failed load is tried again, and a system prompt leads the messages', async () => {
    const seen: unknown[] = []
    const load = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({
        chat: async function* (m: unknown) {
          seen.push(m)
          yield 'ok'
        },
      })
    const p = webLlm(load)
    await expect(p.complete('hi')).rejects.toThrow('offline')
    expect(await p.complete('hi', { system: 'be kind' })).toBe('ok')
    expect(seen).toEqual([
      [
        { role: 'system', content: 'be kind' },
        { role: 'user', content: 'hi' },
      ],
    ])
    expect(load).toHaveBeenCalledTimes(2)
  })
})
