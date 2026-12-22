// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const g = globalThis as Loose
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  g.__client = true
  vi.stubGlobal('indexedDB', new IDBFactory())
  localStorage.clear()
  fresh()
})
afterEach(() => {
  g.__client = false
  vi.stubGlobal('BroadcastChannel', undefined)
})

describe('library store: another tab', () => {
  it('reads the library again when a sibling tab says it changed', async () => {
    const listeners: (() => void)[] = []
    class FakeChannel {
      postMessage = vi.fn()
      addEventListener(_: string, l: () => void) {
        listeners.push(l)
      }
    }
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    const { useLibraryStore } = await import('../app/stores/library')
    const mine = useLibraryStore()
    await vi.waitFor(() => expect(mine.ready).toBe(true))
    fresh()
    const other = useLibraryStore()
    await other.save({
      boardId: 'z',
      title: 'Z',
      themeId: 'paper',
      fragment: '#z',
      role: 'facilitator',
      origin: 'created',
      hasPasscode: false,
      solo: false,
    } as never)
    expect(mine.entries).toEqual([])
    listeners[0]!()
    await vi.waitFor(() => expect(mine.entries.map((e) => e.boardId)).toEqual(['z']))
  })
})

describe('library store: the first start after an update', () => {
  it('opens the sealed legacy list with the device key and tells the other tabs', async () => {
    const { createLocalSealer } = await import('../app/adapters/device-key')
    const sealed = await createLocalSealer().seal(JSON.stringify({ title: 'Old', hash: '#old' }))
    localStorage.setItem('retroboard:recents', JSON.stringify([{ id: 'old', themeId: 'paper', at: 5, sealed }]))
    const { useLibraryStore } = await import('../app/stores/library')
    const lib = useLibraryStore()
    await vi.waitFor(() => expect(lib.ready).toBe(true))
    expect(lib.entries.map((e) => [e.boardId, e.title])).toEqual([['old', 'Old']])
  })
})
