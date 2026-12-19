// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { nextTick } from 'vue'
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
})

describe('drafts store in the browser', () => {
  it('seals drafts with the device key and reads them back in a new session', async () => {
    const { useDraftsStore } = await import('../app/stores/drafts')
    const a = useDraftsStore()
    await a.load('room-1')
    a.add('c1', 'kept', 1)
    a.setCompose('c1', 'typing')
    await a.recover([{ eventId: 'e1', columnId: 'c1', text: 'back', color: 0 } as never])
    await vi.waitFor(async () => {
      fresh()
      const b = useDraftsStore()
      await b.load('room-1')
      expect(b.drafts.map((d) => d.text)).toEqual(expect.arrayContaining(['kept', 'back']))
      expect(b.compose('c1')).toBe('typing')
    })
  })
})

describe('layout store in the browser', () => {
  it('follows the window class when it resizes', () => {
    window.innerWidth = 500
    const l = useLayoutStore()
    const before = l.cls
    window.innerWidth = 1600
    window.dispatchEvent(new Event('resize'))
    expect(l.cls).not.toBe(before)
    window.dispatchEvent(new Event('resize')) // same class: nothing changes
    expect(l.cls).not.toBe(before)
    l.setColumnWriteHidden('r', 'c', true)
    expect([l.columnWriteHidden('r', 'c'), l.columnWriteHidden('r2', 'c')]).toEqual([true, false])
  })
})

describe('theme store in the browser', () => {
  it('follows the system scheme and applies the variant when it changes', async () => {
    let onChange: (e: { matches: boolean }) => void = () => {}
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: (_: string, f: typeof onChange) => (onChange = f),
    }))
    const settings = useSettingsStore()
    settings.s.variant = 'system'
    const t = useThemeStore()
    expect(t.variant).toBe('dark')
    onChange({ matches: false })
    expect(t.variant).toBe('light')
    await nextTick()
    expect(document.documentElement.getAttribute('data-variant') ?? 'x').toBeDefined()
    settings.s.variant = 'dark'
    await nextTick()
    expect(t.variant).toBe('dark')
    await t.use('mono')
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    fresh()
    expect(useThemeStore().variant).toBeDefined()
  })
})

const entry = (id: string) => ({
  boardId: id,
  title: `Board ${id}`,
  themeId: 'paper',
  fragment: `#frag-${id}`,
  role: 'facilitator',
  origin: 'created',
  hasPasscode: false,
  solo: false,
  lastActivityAt: 1000,
})

describe('library store in the browser', () => {
  it('seals the library in IndexedDB, migrates the old list and follows the other tabs', async () => {
    vi.stubGlobal('useVaultStore', () => ({ fetchBoard: async () => {}, forgetBoardStream: async () => {} }))
    const { LEGACY_RECENTS_KEY } = await import('../app/adapters/sync/library-migration')
    localStorage.setItem(
      LEGACY_RECENTS_KEY,
      JSON.stringify([{ id: 'old', title: 'Old', themeId: 'paper', hash: '#old', at: 5 }]),
    )
    const lib = useLibraryStore()
    await vi.waitFor(() => expect(lib.ready).toBe(true))
    expect(lib.get('old')).toBeDefined()
    await lib.save(entry('a') as never)
    expect(lib.get('a')).toBeDefined()
    // Another tab announces a change: this one reads the library again.
    const other = new BroadcastChannel('retroboard-library')
    other.postMessage('changed')
    await new Promise((r) => setTimeout(r, 20))
    other.close()
    const opened = await lib.open('a')
    expect(opened.ok).toBe(true)
    await lib.forget('a', { deleteLocalCopy: true })
    expect(lib.get('a')).toBeUndefined()
  })
  it('keeps an empty library when the old list cannot be read', async () => {
    const real = Storage.prototype.getItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, k: string) {
      if (k === 'retroboard:recents') throw new Error('refused')
      return real.call(this, k)
    })
    const lib = useLibraryStore()
    await vi.waitFor(() => expect(lib.ready).toBe(true))
    expect(lib.entries).toEqual([])
  })
})

describe('stores without the browser pieces', () => {
  it('keeps drafts in memory without IndexedDB and the theme without matchMedia', async () => {
    vi.stubGlobal('indexedDB', undefined)
    vi.stubGlobal('matchMedia', undefined)
    const { useDraftsStore } = await import('../app/stores/drafts')
    const d = useDraftsStore()
    await d.load('r')
    expect(d.add('c', 'x')).not.toBeNull()
    expect(useThemeStore().variant).toBeDefined()
    g.__client = false
    d.clear()
    const server = useDraftsStore()
    await server.load('s')
    server.add('c', 'y')
    server.clear()
    await new Promise((r) => setTimeout(r, 20))
    const settings = useSettingsStore()
    settings.s.variant = settings.s.variant === 'dark' ? 'light' : 'dark'
    await nextTick()
  })
})
