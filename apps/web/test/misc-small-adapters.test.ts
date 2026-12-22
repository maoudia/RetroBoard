import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it, vi } from 'vitest'
import type { ReplicaRecord, ReplicaStorePort } from '@retroboard/application'
import { createSessionReplicaStore, withSessionFallback } from '../app/adapters/replica-session'
import { createIdbVault, createSessionVault, createVault, openVaultDb } from '../app/adapters/passcode-vault'

const memoryStorage = (): Storage => {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => {
      m.delete(k)
    },
    setItem: (k, v) => {
      m.set(k, String(v))
    },
  }
}
const throwingStorage = (): Storage => {
  const boom = () => {
    throw new Error('storage')
  }
  return { length: 0, clear: boom, getItem: boom, key: boom, removeItem: boom, setItem: boom }
}

const rec = (id: string): ReplicaRecord => ({ id, data: id })
const failing: ReplicaStorePort = {
  load: () => Promise.reject(new Error('x')),
  append: () => Promise.reject(new Error('x')),
  purge: () => Promise.reject(new Error('x')),
  delete: () => Promise.reject(new Error('x')),
}

describe('session replica store', () => {
  it('reads nothing from a room whose copy is damaged or not a list', async () => {
    const storage = memoryStorage()
    const store = createSessionReplicaStore(storage)
    storage.setItem('retroboard:rep:broken', '{not json')
    storage.setItem('retroboard:rep:object', '{"a":1}')
    expect(await store.load('broken')).toEqual([])
    expect(await store.load('object')).toEqual([])
  })

  it('stages synchronously, and swallows a storage that refuses', async () => {
    const storage = memoryStorage()
    createSessionReplicaStore(storage).stage!('r', [rec('a')])
    expect(JSON.parse(storage.getItem('retroboard:rep:r')!)).toEqual([rec('a')])
    expect(() => createSessionReplicaStore(throwingStorage()).stage!('r', [rec('a')])).not.toThrow()
    await expect(createSessionReplicaStore(throwingStorage()).append('r', [rec('a')])).rejects.toThrow('storage')
  })

  it('purges only the rooms not used since the limit and leaves other keys alone', async () => {
    const storage = memoryStorage()
    storage.setItem('unrelated', '1')
    const clock = { t: 1 }
    const store = createSessionReplicaStore(storage, () => clock.t)
    await store.append('old', [rec('a')])
    clock.t = 100
    await store.append('new', [rec('a')])
    expect(await store.purge(50)).toEqual(['old'])
    expect(storage.getItem('unrelated')).toBe('1')
    expect(await store.load('new')).toHaveLength(1)
  })
})

describe('session fallback', () => {
  it('stages in both stores', async () => {
    const primary = { ...failing, stage: vi.fn() }
    const session = createSessionReplicaStore(memoryStorage())
    const store = withSessionFallback(primary, session)
    store.stage!('r', [rec('a')])
    expect(primary.stage).toHaveBeenCalledWith('r', [rec('a')])
    expect(await session.load('r')).toEqual([rec('a')])
    // stores without a staging step are tolerated
    expect(() => withSessionFallback(failing, { ...failing }).stage!('r', [])).not.toThrow()
  })

  it('reads what is left of a session that fails, and merges without duplicates', async () => {
    const ok: ReplicaStorePort = {
      load: async () => [rec('a')],
      append: async () => {},
      purge: async () => ['x'],
      delete: async () => {},
    }
    expect(await withSessionFallback(ok, failing).load('r')).toEqual([rec('a')])
    expect(await withSessionFallback(ok, { ...ok, load: async () => [rec('a'), rec('b')] }).load('r')).toEqual([
      rec('a'),
      rec('b'),
    ])
  })

  it('purges both and merges the rooms, whichever fails', async () => {
    const mk = (rooms: string[]): ReplicaStorePort => ({
      load: async () => [],
      append: async () => {},
      purge: async () => rooms,
      delete: async () => {},
    })
    expect(await withSessionFallback(mk(['a', 'b']), mk(['b', 'c'])).purge(1)).toEqual(['a', 'b', 'c'])
    expect(await withSessionFallback(failing, mk(['c'])).purge(1)).toEqual(['c'])
    expect(await withSessionFallback(mk(['a']), failing).purge(1)).toEqual(['a'])
  })

  it('deletes from both, even when one fails', async () => {
    const del = vi.fn(async () => {})
    const ok: ReplicaStorePort = { ...failing, delete: del }
    await withSessionFallback(failing, ok).delete('r')
    await withSessionFallback(ok, failing).delete('r')
    expect(del).toHaveBeenCalledTimes(2)
  })
})

describe('passcode vault gaps', () => {
  it('does not give a code back from a row that was moved to another room', async () => {
    const factory = new IDBFactory()
    const vault = createIdbVault(openVaultDb(factory))
    await vault.set('a', 'secret')
    const db = await openVaultDb(factory)
    const row = await new Promise<Record<string, unknown>>((resolve) => {
      const r = db.transaction('codes').objectStore('codes').get('a')
      r.onsuccess = () => resolve(r.result)
    })
    await new Promise<void>((resolve) => {
      const tx = db.transaction('codes', 'readwrite')
      tx.objectStore('codes').put({ ...row, room: 'b' })
      tx.oncomplete = () => resolve()
    })
    expect(await vault.get('b')).toBeNull()
  })

  it('keeps going with a tab store whose storage refuses', async () => {
    const vault = createSessionVault(throwingStorage())
    await vault.set('r', 'x')
    expect(await vault.get('r')).toBeNull()
    await expect(vault.delete('r')).resolves.toBeUndefined()
    expect(await vault.purge(1)).toBe(0)
  })

  it('falls back to the tab when the durable vault fails, and forgets in both', async () => {
    const session = createSessionVault(memoryStorage())
    const broken = {
      get: () => Promise.reject(new Error('x')),
      set: () => Promise.reject(new Error('x')),
      delete: () => Promise.reject(new Error('x')),
      purge: () => Promise.reject(new Error('x')),
    }
    const vault = createVault(broken, session, () => false)
    await vault.set('r', 'x')
    expect(await vault.get('r')).toBe('x')
    await vault.delete('r')
    expect(await vault.get('missing')).toBeNull()
    expect(await vault.purge(1)).toBe(0)
  })

  it('purges nothing when no code is stale', async () => {
    const vault = createIdbVault(openVaultDb(new IDBFactory()), () => 100)
    await vault.set('a', 'x')
    expect(await vault.purge(50)).toBe(0)
  })

  it('rejects when IndexedDB reports an error or aborts', async () => {
    const fakeDb = (fire: 'request' | 'error' | 'abort') =>
      Promise.resolve({
        transaction: () => {
          const tx: Record<string, unknown> = { error: new Error(fire) }
          const request: Record<string, unknown> = { error: new Error(fire) }
          tx.objectStore = () => ({
            get: () => {
              setTimeout(() => (request.onerror as () => void)())
              return request
            },
            delete: () => {
              setTimeout(() => (tx[fire === 'error' ? 'onerror' : 'onabort'] as () => void)())
            },
          })
          return tx
        },
      }) as unknown as Promise<IDBDatabase>
    await expect(createIdbVault(fakeDb('request')).get('a')).rejects.toThrow('request')
    await expect(createIdbVault(fakeDb('error')).delete('a')).rejects.toThrow('error')
    await expect(createIdbVault(fakeDb('abort')).delete('a')).rejects.toThrow('abort')
  })

  it('has nothing to purge or read without a durable vault', async () => {
    const vault = createVault(null, createSessionVault(memoryStorage()), () => false)
    expect(await vault.get('r')).toBeNull()
    expect(await vault.purge(1)).toBe(0)
    await expect(vault.delete('r')).resolves.toBeUndefined()
  })
})
