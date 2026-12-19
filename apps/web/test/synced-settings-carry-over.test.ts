import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

let fresh: () => void
let disk: Map<string, string>
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  disk = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('navigator', { languages: ['en'] })
})

const memoryState = () => {
  const m = new Map<string, unknown>()
  return {
    get: async (k: string) => m.get(k),
    set: async (k: string, v: unknown) => void m.set(k, v),
  } as never
}

describe('useSyncedSettings', () => {
  it('stamps what changed and puts a newer remote value into the store', async () => {
    const { useSyncedSettings } = await import('../app/composables/syncedSettings')
    let clock = 1_000
    const sync = useSyncedSettings(memoryState(), () => clock)
    const first = await sync.readSettings()
    expect(first.avatarHue).toBeDefined()
    clock = 2_000
    useSettingsStore().patch({ avatarHue: 8 })
    const second = await sync.readSettings()
    expect(second.avatarHue!.value).toBe(8)
    clock = 3_000
    await sync.applySettings({ avatarHue: { value: 260, stamp: { at: 2_900, device: 'other' } } })
    expect(useSettingsStore().s.avatarHue).toBe(260)
    await sync.applySettings({}) // nothing newer: nothing patched
    expect(useSettingsStore().s.avatarHue).toBe(260)
  })

  it('keeps the identity in step, never the client id', async () => {
    const { useSyncedSettings } = await import('../app/composables/syncedSettings')
    const sync = useSyncedSettings(memoryState(), () => 5_000)
    const id = useIdentityStore()
    id.load()
    id.set({ name: 'Ada', showName: true })
    const mine = await sync.readIdentity()
    expect(mine.name!.value).toBe('Ada')
    expect(JSON.stringify(mine)).not.toContain(id.cid)
    await sync.applyIdentity({ name: { value: 'Bo', stamp: { at: 5_500, device: 'x' } } })
    expect(id.name).toBe('Bo')
  })

  it('merges the workspace of another device', async () => {
    const { useSyncedSettings, keptOffline } = await import('../app/composables/syncedSettings')
    const sync = useSyncedSettings(memoryState(), () => 9_000)
    const team = useTeamStore()
    const mine = team.create('Mine')
    const doc = await sync.readWorkspace()
    expect(Object.keys(doc.teams)).toContain(mine.id)
    await sync.applyWorkspace({
      teams: { remote: { value: { id: 'remote', name: 'Theirs' }, stamp: { at: 8_000, device: 'other' } } } as never,
      retros: [],
      owners: ['Zed'],
    })
    expect(team.owners).toContain('Zed')
    expect(
      keptOffline({
        a: { boardId: 'a', keepOffline: true },
        b: { boardId: 'b', keepOffline: false },
        c: { forgotten: true },
      } as never),
    ).toEqual(['a'])
  })
})

describe('useLiveCarryOver', () => {
  const ringHash = async () => {
    const { newKeyRing, boardHash } = await import('../app/utils/invite')
    const ring = newKeyRing()
    return { ring, url: `https://x.test/boards${boardHash({ kind: 'encrypted', ring } as never, 'participant')}` }
  }
  const ports = (handlers: { current?: Record<string, (...a: unknown[]) => void> } = {}, vault: unknown = null) => ({
    vault: { get: async () => vault },
    encryptedChannelFactory: () => (_room: string, h: Record<string, (...a: unknown[]) => void>) => {
      handlers.current = h
      return { connect: () => {}, close: vi.fn() }
    },
  })

  it('answers null for a link it cannot read', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports() }))
    const c = useLiveCarryOver()
    expect(await c.loadFromLiveBoard('   ')).toBeNull()
    expect(await c.loadFromLiveBoard('https://x.test/board')).toBeNull()
    expect(await c.loadFromLiveBoard('https://x.test/boards#nonsense')).toBeNull()
    expect(await c.loadFromLiveBoard('garbage#nonsense')).toBeNull()
    vi.stubGlobal('useNuxtApp', () => ({ $ports: undefined }))
    expect(await useLiveCarryOver().loadFromLiveBoard('https://x.test/boards#x')).toBeNull()
  })

  it('returns the open actions of a board once synchronised', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    const handlers: { current?: Record<string, (...a: unknown[]) => void> } = {}
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports(handlers) }))
    const { url } = await ringHash()
    const pending = useLiveCarryOver().loadFromLiveBoard(url, 1000)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    handlers.current!.onSnapshot!({
      settings: { title: 'Sprint' },
      actions: [
        { text: 'open', owner: 'Ada', status: 'open', due: '2026-01-01' },
        { text: 'open no date', owner: 'Bo', status: 'doing' },
        { text: 'closed', owner: 'Cy', status: 'done' },
      ],
    })
    expect(await pending).toEqual([
      { text: 'open', owner: 'Ada', status: 'open', due: '2026-01-01', from: 'Sprint' },
      { text: 'open no date', owner: 'Bo', status: 'doing', from: 'Sprint' },
    ])
  })

  it('gives null for a board with no action, a refusal, or a throwing channel, and the last snapshot at the timeout', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    const { url } = await ringHash()
    const handlers: { current?: Record<string, (...a: unknown[]) => void> } = {}
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports(handlers) }))
    const c = useLiveCarryOver()
    const none = c.loadFromLiveBoard(url, 50)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    handlers.current!.onSnapshot!({ actions: [] })
    expect(await none).toBeNull()
    handlers.current = undefined
    const denied = c.loadFromLiveBoard(url, 1000)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    handlers.current!.onAccessDenied!()
    handlers.current!.onSnapshot!({ actions: [{ text: 'late', owner: '', status: 'open' }] }) // closed already
    expect(await denied).toBeNull()
    handlers.current = undefined
    const slow = c.loadBoardSnapshot(url, () => false, 300)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    handlers.current!.onSnapshot!({ actions: [{ text: 'x' }] })
    expect(await slow).toEqual({ actions: [{ text: 'x' }] })
    vi.stubGlobal('useNuxtApp', () => ({
      $ports: {
        vault: { get: async () => null },
        encryptedChannelFactory: () => () => {
          throw new Error('no channel')
        },
      },
    }))
    expect(await useLiveCarryOver().loadBoardSnapshot(url, () => true)).toBeNull()
    vi.stubGlobal('useNuxtApp', () => ({
      $ports: {
        vault: { get: async () => null },
        encryptedChannelFactory: () => {
          throw new Error('boom')
        },
      },
    }))
    expect(await useLiveCarryOver().loadBoardSnapshot(url, () => true)).toBeNull()
  })

  it('needs the remembered passcode of a protected board', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    const { newKeyRing, boardHash } = await import('../app/utils/invite')
    const ring = { ...newKeyRing(), passcode: true }
    const url = `https://x.test/boards${boardHash({ kind: 'encrypted', ring } as never, 'participant')}`
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports({}, null) }))
    expect(await useLiveCarryOver().loadBoardSnapshot(url, () => true)).toBeNull()
    const handlers: { current?: Record<string, (...a: unknown[]) => void> } = {}
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports(handlers, 'secret') }))
    const got = useLiveCarryOver().loadBoardSnapshot(url, () => true)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    handlers.current!.onSnapshot!({ actions: [] })
    expect(await got).toEqual({ actions: [] })
  })
})
