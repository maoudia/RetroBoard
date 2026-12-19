// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

const calls: string[] = []
const runtime = new Proxy(
  {},
  {
    get: (_t, name: string) =>
      name === 'then'
        ? undefined
        : async () => {
            calls.push(name)
          },
  },
)
let deps: Record<string, () => unknown> = {}
vi.mock('../app/adapters/sync/vault-runtime', () => ({
  createVaultRuntime: (d: typeof deps) => ((deps = d), runtime),
}))

const g = globalThis as Record<string, unknown>
let fresh: () => void
let providers: Promise<unknown>
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  g.__client = true
  fresh()
  calls.length = 0
  localStorage.clear()
  vi.stubGlobal('useNuxtApp', () => ({ $ports: { replica: {} } }))
  vi.stubGlobal('useRouter', () => ({ currentRoute: { value: { path: '/board' } } }))
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { onedriveClientId: '' } }))
  window.showDirectoryPicker = (async () => ({})) as never
  providers = Promise.resolve({
    ok: true,
    json: async () => ({ onedrive: { clientId: '11111111-2222-3333-4444-555555555555' } }),
  })
  vi.stubGlobal('fetch', () => providers)
})

describe('vault store in the browser', () => {
  it('offers the folder, reads the providers once and starts a browser that connected before', async () => {
    const { useVaultStore } = await import('../app/stores/vault')
    localStorage.setItem('retroboard:sync', 'true')
    localStorage.setItem('retroboard:last-backup', '12')
    const v = useVaultStore()
    expect(v.folderSupported).toBe(true)
    expect(v.status).toBe('off')
    await v.init()
    expect(v.onedrive).not.toBeNull()
    expect(calls).toContain('init')
    expect([deps.supported!(), deps.boardOpen!(), deps.replica!()]).toEqual([true, true, {}])
    await v.loadProviders() // read once
  })
  it('leaves OneDrive out when the providers cannot be read, and enables it when they can', async () => {
    delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker
    providers = Promise.reject(new Error('offline'))
    const { useVaultStore } = await import('../app/stores/vault')
    const a = useVaultStore()
    expect(a.status).toBe('unsupported')
    await a.loadProviders()
    expect(a.onedrive).toBeNull()
    expect(a.status).toBe('unsupported')
    fresh()
    providers = Promise.resolve({ ok: false })
    await useVaultStore().loadProviders()
    fresh()
    providers = Promise.resolve({
      ok: true,
      json: async () => ({ onedrive: { clientId: '11111111-2222-3333-4444-555555555555' } }),
    })
    const c = useVaultStore()
    await c.loadProviders()
    expect(c.status).toBe('off')
    // A connection already there keeps its own status.
    fresh()
    vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
    const d = useVaultStore()
    d.connection = { kind: 'onedrive', folderName: 'x' } as never
    await d.loadProviders()
    expect(d.status).toBe('unsupported')
  })
  it('does nothing at start when sync was never switched on', async () => {
    const { useVaultStore } = await import('../app/stores/vault')
    await useVaultStore().init()
    expect(calls).toEqual([])
  })
})
