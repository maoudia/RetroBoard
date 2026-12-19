import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

const calls: [string, unknown[]][] = []
const runtime = new Proxy(
  {},
  {
    get: (_t, name: string) =>
      name === 'then' // a runtime is awaited: it must not look like a promise
        ? undefined
        : async (...args: unknown[]) => {
            calls.push([name, args])
            return name === 'pairingHost' ? { host: true } : undefined
          },
  },
)
vi.mock('../app/adapters/sync/vault-runtime', () => ({ createVaultRuntime: () => runtime }))

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  calls.length = 0
  const disk = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  })
  vi.stubGlobal('useNuxtApp', () => ({ $ports: { replica: {} } }))
  vi.stubGlobal('useRouter', () => ({ currentRoute: { value: { path: '/board' } } }))
  vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
})

const names = () => calls.map(([n]) => n)

describe('vault store', () => {
  it('starts off, and loads nothing until something is asked of it', async () => {
    const { useVaultStore } = await import('../app/stores/vault')
    const v = useVaultStore()
    expect([v.connected, v.status, v.step, v.busy, v.provider, v.folderName]).toEqual([
      false,
      'unsupported',
      'idle',
      false,
      null,
      '',
    ])
    await v.init()
    await v.loadProviders()
    await v.syncNow()
    await v.fetchBoard('b')
    await v.forgetBoardStream('b')
    expect(await v.pairingHost()).toBeNull()
    v.cancelSetup()
    v.cancelChoice()
    await v.forgetConnection()
    expect(calls).toEqual([])
    v.cancelFile()
    expect(v.fileReady).toBe(false)
  })

  it('hands every action to the runtime, which loads on the first one', async () => {
    const { useVaultStore } = await import('../app/stores/vault')
    const v = useVaultStore()
    await v.chooseFolder()
    await v.useFolderVault()
    await v.createVaultHere()
    await v.copyVaultHere()
    await v.requestAccess()
    await v.create('pw')
    await v.unlock({ password: 'pw' } as never)
    await v.acknowledge()
    await v.reissueRecoveryKey('pw')
    await v.upgradeVault()
    await v.disconnect({ keep: true } as never)
    await v.connectOnedrive('/x')
    await v.signInAgain('/x')
    await v.exportFile()
    await v.chooseFile(new Uint8Array(1))
    await v.openFile({ password: 'pw' } as never)
    await v.adoptPaired({} as never)
    await v.setStayUnlocked(true)
    await v.completeSignIn('?code=1', '#h')
    await v.connectRemote({} as never)
    await v.signInRemote({} as never)
    expect(names()).toEqual([
      'chooseFolder',
      'useFolderVault',
      'createVaultHere',
      'copyVaultHere',
      'requestAccess',
      'create',
      'unlock',
      'acknowledge',
      'reissueRecoveryKey',
      'upgradeVault',
      'disconnect',
      'connectOnedrive',
      'signInAgain',
      'exportFile',
      'chooseFile',
      'openFile',
      'adoptPaired',
      'setStayUnlocked',
      'completeSignIn',
      'connectRemote',
      'signInRemote',
    ])
    calls.length = 0
    await v.syncNow()
    await v.fetchBoard('b')
    await v.forgetBoardStream('b')
    expect(await v.pairingHost()).toEqual({ host: true })
    await v.forgetConnection()
    v.cancelSetup()
    v.cancelChoice()
    v.cancelFile()
    await Promise.resolve()
    expect(names()).toEqual(
      expect.arrayContaining([
        'syncNow',
        'fetchBoard',
        'forgetBoardStream',
        'pairingHost',
        'forgetConnection',
        'cancelSetup',
        'cancelChoice',
        'cancelFile',
      ]),
    )
  })
})
