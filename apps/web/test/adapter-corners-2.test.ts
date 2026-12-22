/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made doubles */
import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it, vi } from 'vitest'
import { createFakeGraph } from '@retroboard/testkit'
import type { ReplicaStorePort } from '@retroboard/application'
import { createLocalSealer, resetDeviceKeyCache } from '../app/adapters/device-key'
import { openReplicaDb } from '../app/adapters/replica-idb'
import { withJournal } from '../app/adapters/replica-journal'
import { createIdbTarget } from '../app/adapters/sync/idb-target'
import { folderAccess } from '../app/adapters/sync/folder-handle'
import { createOnedriveSession } from '../app/adapters/sync/onedrive-session'
import { createSyncStateStore } from '../app/adapters/sync/sync-state'
import { LocalRelaySocket } from '../app/transport/local-relay'
import type { WorkerLike } from '../app/adapters/sync/onedrive-client'
import { REDIRECT } from './onedrive-helpers'

describe('journal stage over a staged room', () => {
  it('merges new records into the ones already staged', async () => {
    const m = new Map<string, string>()
    const storage = {
      length: 0,
      key: () => null,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    } as unknown as Storage
    const store = { load: async () => [] } as unknown as ReplicaStorePort
    const j = withJournal(store, storage)
    j.stage('r', [{ id: '1', data: 'a' }])
    j.stage('r', [
      { id: '1', data: 'b' },
      { id: '2', data: 'c' },
    ])
    expect((await j.load('r')).map((r) => r.data)).toEqual(['b', 'c'])
  })
})

describe('idb target write failures', () => {
  it('maps a failed or aborted commit to unreachable', async () => {
    for (const how of ['abort', 'error'] as const) {
      const db = Promise.resolve({
        transaction: () => {
          const tx: Record<string, any> = { error: new Error(how) }
          tx.objectStore = () => ({
            get: () => {
              const r: Record<string, any> = { result: undefined }
              queueMicrotask(() => r.onsuccess())
              return r
            },
            put: () => queueMicrotask(() => (how === 'abort' ? tx.onabort() : tx.onerror())),
          })
          return tx
        },
      } as unknown as IDBDatabase)
      await expect(createIdbTarget(db).put('a', new Uint8Array(1))).rejects.toMatchObject({ code: 'unreachable' })
    }
  })
})

describe('folder access of a folder with content', () => {
  it('is granted', async () => {
    const handle = {
      entries: async function* () {
        yield ['a', {}]
        yield ['b', {}]
      },
    } as any
    expect(await folderAccess(handle)).toBe('granted')
  })
})

describe('local relay frames', () => {
  it('lets an eph frame and garbage pass without keeping them', async () => {
    const ws = new LocalRelaySocket('/ws?room=corner')
    await new Promise((r) => setTimeout(r, 0))
    const env = { v: 2, room: 'Ab3dEfGhIjKlMnOpQrStUv', id: `01J${'1'.padStart(23, '0')}`, hlc: 1, ct: 'AAAA' }
    ws.send(JSON.stringify({ t: 'eph', env }))
    ws.send('garbage')
    expect(ws.readyState).toBe(1)
  })
})

describe('onedrive session corners', () => {
  const scripted = (reply: (op: string) => unknown): WorkerLike => {
    const w: WorkerLike = {
      onerror: null,
      onmessage: null,
      terminate: () => undefined,
      postMessage(message: any) {
        queueMicrotask(() => w.onmessage?.({ data: { id: message.id, ...(reply(message.op) as object) } as any }))
      },
    }
    return w
  }
  const build = (worker: () => WorkerLike, state = createSyncStateStore(new IDBFactory())) => {
    const fake = createFakeGraph({ redirectUris: [REDIRECT] })
    const navigations: string[] = []
    const factory = new IDBFactory()
    const session = createOnedriveSession({
      config: { clientId: fake.clientId, authority: fake.authority, graph: fake.graph, redirectUri: REDIRECT },
      state,
      sealer: createLocalSealer(openReplicaDb(factory)),
      navigate: (url) => void navigations.push(url),
      makeWorker: worker,
    })
    return { session, fake, navigations }
  }
  const comeBack = async (t: ReturnType<typeof build>) => {
    await t.session.start('/boards', 'connect', 'select_account')
    const back = (await t.fake.fetch(t.navigations[0]!)).headers.get('Location')!
    return new URL(back).search
  }

  it('fails when the worker brings no refresh token, or the exchange fails', async () => {
    resetDeviceKeyCache()
    const none = build(() => scripted(() => ({ ok: true, value: {} })))
    expect(await none.session.complete(await comeBack(none))).toEqual({ kind: 'failed', returnTo: '/boards' })
    const broken = build(() => scripted(() => ({ ok: false, code: 'unreachable' })))
    expect(await broken.session.complete(await comeBack(broken))).toEqual({ kind: 'failed', returnTo: '/boards' })
  })
  it('ignores a rotated token that cannot be kept', async () => {
    resetDeviceKeyCache()
    const state = { get: () => Promise.reject(new Error('x')), set: vi.fn(), delete: vi.fn(), clear: vi.fn() }
    let worker!: WorkerLike
    const t = build(() => (worker = scripted(() => ({ ok: true, value: {} }))), state as any)
    await t.session.target.get('a').catch(() => undefined)
    worker.onmessage?.({ data: { event: 'refresh-token', refreshToken: 'rt' } as any })
    await new Promise((r) => setTimeout(r, 0))
    expect(worker).toBeDefined()
  })
})
