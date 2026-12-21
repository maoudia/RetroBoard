// @vitest-environment happy-dom
/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made IndexedDB doubles */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createIdbReplicaStore, openReplicaDb, requestPersistence } from '../app/adapters/replica-idb'
import { downloadBytes } from '../app/adapters/sync/vault-file'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const failing = (how: 'request' | 'abort' | 'error') =>
  Promise.resolve({
    transaction: () => {
      const tx: Record<string, any> = { error: new Error(how) }
      const request = () => {
        const r: Record<string, any> = { error: new Error(how) }
        queueMicrotask(() => r.onerror())
        return r
      }
      tx.objectStore = () => ({
        put: () => queueMicrotask(() => (how === 'abort' ? tx.onabort() : tx.onerror())),
        index: () => ({ getAll: request }),
      })
      return tx
    },
  } as unknown as IDBDatabase)

describe('replica store failures', () => {
  it('rejects a failing read', async () => {
    await expect(createIdbReplicaStore(failing('request')).load('r')).rejects.toThrow('request')
  })
  it('rejects an aborted or failed write', async () => {
    await expect(createIdbReplicaStore(failing('abort')).append('r', [{ id: 'a', data: 'd' }])).rejects.toThrow('abort')
    await expect(createIdbReplicaStore(failing('error')).append('r', [])).rejects.toThrow('error')
  })
  it('rejects when the database cannot open', async () => {
    const open: Record<string, any> = { error: new Error('open') }
    const factory = { open: () => (queueMicrotask(() => open.onerror()), open) } as unknown as IDBFactory
    await expect(openReplicaDb(factory)).rejects.toThrow('open')
  })
})

describe('requestPersistence', () => {
  it('answers false when storage is missing or throws', async () => {
    vi.stubGlobal('navigator', {})
    expect(await requestPersistence()).toBe(false)
    vi.stubGlobal('navigator', { storage: { persist: () => Promise.reject(new Error('no')) } })
    expect(await requestPersistence()).toBe(false)
    vi.stubGlobal('navigator', { storage: { persist: () => Promise.resolve(true) } })
    expect(await requestPersistence()).toBe(true)
  })
})

describe('downloadBytes', () => {
  it('clicks an anchor on a blob url and revokes it later', () => {
    vi.useFakeTimers()
    const create = vi.fn(() => 'blob:x')
    const revoke = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    downloadBytes('v.rbvault', new Uint8Array([1]))
    expect(click).toHaveBeenCalled()
    expect(revoke).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(revoke).toHaveBeenCalledWith('blob:x')
  })
})
