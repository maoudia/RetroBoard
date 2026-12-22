import { nextTick, reactive } from 'vue'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'
import { PERSONA_ICONS } from '../app/utils/avatar'

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => {
  Reflect.deleteProperty(globalThis, '__client')
  Reflect.deleteProperty(globalThis, 'indexedDB')
  Reflect.deleteProperty(globalThis, 'sessionStorage')
})

describe('identity store, shared look', () => {
  it('reads the look back, keeps a nameless sharer private and shares colour and persona by mode', async () => {
    const { useIdentityStore } = await import('../app/stores/identity')
    const settings = useSettingsStore()
    const id = useIdentityStore()
    id.load()
    expect(id.look).toBe('anonymous')
    // "name" mode without a name: nothing to share, so the switch stays off
    id.setLook('name')
    expect(id.showName).toBe(false)
    expect(id.look).toBe('name')
    // a persona and a hue travel with the identity before any look is chosen
    const persona = PERSONA_ICONS[0]!
    settings.s.persona = persona
    id.name = 'Ada'
    id.chosenLook = null
    expect(id.identity).toMatchObject({ persona, hue: settings.s.avatarHue })
    // an anonymous look drops the colour and the persona
    id.setLook('anonymous')
    expect(id.identity.hue).toBeUndefined()
    expect(id.identity.persona).toBeUndefined()
    // "icon and name" shares the colour and the chosen persona
    id.setLook('icon-name')
    expect(id.identity).toMatchObject({ hue: settings.s.avatarHue, persona, look: 'icon-name' })
  })
})

describe('chat store, baseline', () => {
  it('counts every message of others as unread when the board was empty at the baseline', async () => {
    const source = reactive({ ready: true, snapshot: { chat: [] as Loose[] } })
    vi.stubGlobal('useRoomBoard', () => source)
    const { useChatStore } = await import('../app/stores/chat')
    const chat = useChatStore()
    expect(chat.unread).toBe(0)
    source.snapshot = {
      chat: [
        { id: 'm1', mine: false },
        { id: 'm2', mine: true },
      ],
    }
    await nextTick()
    expect(chat.unread).toBe(1)
    source.ready = false
    await nextTick()
    source.ready = true
    await nextTick()
    expect(chat.unread).toBe(0)
  })
})

describe('drafts store, storage choice', () => {
  const lastSetItem = vi.fn()
  it('keeps drafts in memory where there is no IndexedDB, and seals them where there is', async () => {
    const { useDraftsStore } = await import('../app/stores/drafts')
    // prerender: no browser storage at all
    const server = useDraftsStore()
    await server.load('r1')
    server.add('c1', 'kept in memory')
    server.clear()
    expect(server.count).toBe(0)
    // browser without IndexedDB: still memory only
    fresh()
    ;(globalThis as { __client?: boolean }).__client = true
    const memory = useDraftsStore()
    await memory.load('r2')
    memory.add('c1', 'still memory')
    expect(memory.count).toBe(1)
    // browser with IndexedDB: the draft is written sealed
    fresh()
    vi.stubGlobal('indexedDB', new IDBFactory())
    const disk = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => {
        lastSetItem(k)
        disk.set(k, v)
      },
      removeItem: (k: string) => void disk.delete(k),
    })
    const sealed = useDraftsStore()
    await sealed.load('r3')
    sealed.add('c1', 'secret idea')
    await vi.waitFor(() => expect(disk.has('retroboard:drafts:r3')).toBe(true))
    expect(disk.get('retroboard:drafts:r3')).not.toContain('secret idea')
    // reopening the room: what was stored joins what was typed while it loaded
    fresh()
    const reopened = useDraftsStore()
    const loading = reopened.load('r3')
    reopened.add('c1', 'typed meanwhile')
    await loading
    expect(reopened.drafts.map((d) => d.text).sort()).toEqual(['secret idea', 'typed meanwhile'])
  })
})

describe('drafts store, before and between rooms', () => {
  it('keeps what is typed before any room is open, and drops a room read that came too late', async () => {
    const { useDraftsStore } = await import('../app/stores/drafts')
    const d = useDraftsStore()
    d.setCompose('c1', 'typed early')
    d.add('c1', 'early idea')
    expect([d.compose('c1'), d.count]).toEqual(['typed early', 1])
    const first = d.load('a')
    await d.load('b')
    await first
    expect(d.count).toBe(0)
  })
})
