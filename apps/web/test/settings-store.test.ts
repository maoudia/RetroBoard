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
  vi.stubGlobal('navigator', { languages: ['fr-FR'] })
})

describe('settings store', () => {
  it('starts from the defaults and from what is stored, repairing an invalid chat place', async () => {
    const { useSettingsStore, DEFAULTS } = await import('../app/stores/settings')
    expect(useSettingsStore().s.density).toBe(DEFAULTS.density)
    fresh()
    disk.set('retroboard:settings', JSON.stringify({ sound: true, chatDock: 'bogus', chatPlace: { edge: 'nowhere' } }))
    const s = useSettingsStore().s
    expect(s.sound).toBe(true)
    expect(s.chatDock).toBe(DEFAULTS.chatDock)
    expect(s.chatPlace).toEqual(DEFAULTS.chatPlace)
  })

  it('patches, persists and applies to the page', async () => {
    const { useSettingsStore } = await import('../app/stores/settings')
    const store = useSettingsStore()
    store.patch({ motion: 'reduced', notifyPos: 'left', locale: 'fr' })
    const root = document.documentElement
    expect([root.dataset.motion, root.dataset.notify, root.dataset.density, root.dataset.zoom]).toEqual([
      'reduced',
      'left',
      'comfortable',
      '100',
    ])
    expect(JSON.parse(disk.get('retroboard:settings')!).motion).toBe('reduced')
    store.patch({ chatDock: 'x' as never })
    expect(store.s.chatDock).toBe('snap')
  })

  it('puts the chat button back to its default place', async () => {
    const { useSettingsStore, DEFAULTS } = await import('../app/stores/settings')
    const store = useSettingsStore()
    store.patch({ chatDock: 'free', chatPlace: { edge: 'left', at: 0.1 } as never })
    store.resetChatPlace()
    expect(store.s.chatDock).toBe('snap')
    expect(store.s.chatPlace).toEqual(DEFAULTS.chatPlace)
  })
})
