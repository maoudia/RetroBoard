/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made IndexedDB and Nuxt doubles */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSyncStateStore } from '../app/adapters/sync/sync-state'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

/** A factory whose database opens, then fails the way the test asks. */
function factory(mode: 'open-error' | 'request-error' | 'tx-error' | 'tx-abort') {
  return {
    open() {
      const open: Record<string, any> = {}
      queueMicrotask(() => {
        if (mode === 'open-error') {
          open.error = new Error('open')
          open.onerror()
          return
        }
        open.result = {
          createObjectStore: () => undefined,
          transaction: () => {
            const tx: Record<string, any> = {
              objectStore: () => ({
                get: () => {
                  const r: Record<string, any> = { error: new Error('req') }
                  queueMicrotask(() => r.onerror())
                  return r
                },
                put: () => {
                  queueMicrotask(() => (mode === 'tx-abort' ? tx.onabort() : tx.onerror()))
                },
                delete: () => undefined,
                clear: () => undefined,
              }),
              error: new Error('tx'),
            }
            return tx
          },
        }
        open.onupgradeneeded()
        open.onsuccess()
      })
      return open
    },
  } as unknown as IDBFactory
}

describe('sync-state failures', () => {
  it('rejects when the database cannot open', async () => {
    await expect(createSyncStateStore(factory('open-error')).get('k')).rejects.toThrow('open')
  })
  it('rejects a failing request', async () => {
    await expect(createSyncStateStore(factory('request-error')).get('k')).rejects.toThrow('req')
  })
  it('rejects a failing or aborted transaction', async () => {
    await expect(createSyncStateStore(factory('tx-error')).set('k', 1)).rejects.toThrow('tx')
    await expect(createSyncStateStore(factory('tx-abort')).set('k', 1)).rejects.toThrow('tx')
  })
})

describe('kdf worker script', () => {
  it('answers a derivation and reports a failure', async () => {
    const posted: unknown[] = []
    const self = { postMessage: (m: unknown) => posted.push(m), onmessage: undefined as any }
    vi.stubGlobal('self', self)
    const derive = vi.fn().mockResolvedValueOnce('K').mockRejectedValueOnce(new Error('x'))
    vi.doMock('@retroboard/crypto', () => ({ deriveWrapKey: derive }))
    await import('../app/adapters/sync/kdf-worker')
    const data = { id: 1, secret: new Uint8Array(1), salt: new Uint8Array(1), kdf: {} }
    await self.onmessage({ data })
    await self.onmessage({ data: { ...data, id: 2 } })
    expect(posted).toEqual([
      { id: 1, key: 'K' },
      { id: 2, error: 'derivation-failed' },
    ])
    vi.doUnmock('@retroboard/crypto')
  })
})

describe('robots plugin', () => {
  it('marks private paths noindex whatever the switch says', async () => {
    let meta: any
    const route = { path: '/room/abc' }
    vi.stubGlobal('defineNuxtPlugin', (fn: () => void) => fn)
    vi.stubGlobal('useRoute', () => route)
    vi.stubGlobal('computed', (fn: () => string) => ({
      get value() {
        return fn()
      },
    }))
    vi.stubGlobal('useHead', (h: any) => (meta = h.meta[0]))
    const plugin = (await import('../app/plugins/robots')).default as () => void
    plugin()
    expect(meta.content.value).toBe('noindex, nofollow')
    route.path = '/'
    expect(['index, follow', 'noindex, nofollow']).toContain(meta.content.value)
  })
})
