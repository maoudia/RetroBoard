import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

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
  vi.stubGlobal('navigator', { languages: ['fr-FR'] })
})

describe('join-host store', () => {
  it('opens the channel on an empty relay url when none is configured', async () => {
    const open = vi.fn(() => ({ send: vi.fn(), close: vi.fn() }))
    vi.doMock('~/adapters/join-channel', () => ({ openJoinChannel: open }))
    vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
    vi.resetModules()
    const { useJoinHostStore } = await import('../app/stores/join-host')
    await useJoinHostStore().start(() => 'https://x.test/b#q=1')
    expect(open).toHaveBeenCalledWith(expect.any(String), '', expect.any(Object))
    vi.doUnmock('~/adapters/join-channel')
  })
})

describe('recents store', () => {
  it('shows an empty theme for a board saved without one', async () => {
    const { useLibraryStore } = await import('../app/stores/library')
    const { useRecentsStore } = await import('../app/stores/recents')
    const lib = useLibraryStore()
    await lib.save({
      boardId: 'n',
      title: 'No theme',
      fragment: '#n',
      role: 'facilitator',
      origin: 'created',
      hasPasscode: false,
      solo: false,
    } as never)
    expect(useRecentsStore().items[0]).toMatchObject({ id: 'n', themeId: '' })
  })
})

describe('settings store', () => {
  it('applies the language when the browser lists none', async () => {
    vi.stubGlobal('navigator', {})
    const { useSettingsStore } = await import('../app/stores/settings')
    const store = useSettingsStore()
    expect(() => store.patch({ locale: 'en' })).not.toThrow()
  })

  it('writes the layout density and zoom to the page, else the setting', async () => {
    const { useSettingsStore } = await import('../app/stores/settings')
    const store = useSettingsStore()
    store.patch({ density: 'compact' })
    expect(document.documentElement.dataset.density).toBe('compact')
  })
})

describe('team store', () => {
  it('carries an action without a due date, and saves actions of a board already assigned', async () => {
    const { useTeamStore } = await import('../app/stores/team')
    const t = useTeamStore()
    const team = t.ensureTeam()
    t.assign('b1', team.id, 'p')
    t.saveActions('b1', 'S1', [{ text: 'undated', owner: 'Bob', status: 'open' }] as Loose)
    expect(t.ws.retros.find((r) => r.boardId === 'b1')?.teamId).toBe(team.id)
    const carried = t.carryActions(team.id)
    expect(carried.map((a) => a.text)).toEqual(['undated'])
    expect(carried[0]).not.toHaveProperty('due')
  })
})
