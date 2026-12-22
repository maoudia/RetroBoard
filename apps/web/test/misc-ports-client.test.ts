/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made Nuxt and browser doubles */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => {
  const state = {
    idbThrows: false,
    journalThrows: false,
    sessionThrows: false,
    vaultDbThrows: false,
    sessionVaultThrows: false,
    workerThrows: false,
    instances: [] as any[],
  }
  return { state }
})

vi.mock('~/utils/content-key', () => ({ deriveRingContentKey: vi.fn(async (_r: unknown, p?: string) => `ck:${p}`) }))
vi.mock('~/adapters/replica-idb', () => ({
  openReplicaDb: vi.fn(() => 'replica-db'),
  createIdbReplicaStore: vi.fn(() => {
    if (m.state.idbThrows) throw new Error('idb')
    return { name: 'idb', purge: vi.fn(async () => ['room']) }
  }),
}))
vi.mock('~/adapters/replica-journal', () => ({
  withJournal: vi.fn((d: any) => {
    if (m.state.journalThrows) throw new Error('no localStorage')
    return { ...d, name: 'journal' }
  }),
}))
vi.mock('~/adapters/replica-session', () => ({
  createSessionReplicaStore: vi.fn(() => {
    if (m.state.sessionThrows) throw new Error('no storage')
    return { name: 'session' }
  }),
  withSessionFallback: vi.fn((d: any, s: any) => ({
    name: 'fallback',
    durable: d,
    session: s,
    purge: vi.fn(async () => ['room']),
  })),
}))
vi.mock('~/adapters/passcode-vault', () => ({
  openVaultDb: vi.fn(() => {
    if (m.state.vaultDbThrows) throw new Error('vault db')
    return 'vault-db'
  }),
  createIdbVault: vi.fn((db: unknown) => ({ name: 'idb-vault', db })),
  createSessionVault: vi.fn(() => {
    if (m.state.sessionVaultThrows) throw new Error('no storage')
    return { name: 'session-vault' }
  }),
  createVault: vi.fn((durable: any, tab: any, tabOnly: () => boolean) => ({
    durable,
    tab,
    tabOnly,
    purge: vi.fn(async () => 0),
  })),
}))
vi.mock('~/adapters/verify-client', () => ({
  createVerifyWorker: 'worker-factory',
  installVerifyWorkers: vi.fn(() => {
    if (m.state.workerThrows) throw new Error('worker')
  }),
  verifyPoolSize: vi.fn((n: number) => n * 10),
}))
vi.mock('~/adapters/signing', () => ({
  createSessionAgreement: vi.fn(async (_a: unknown, pq: boolean) => `agreement:${pq}`),
  createSessionSigner: vi.fn(async (_a: unknown, hybrid: boolean) => `signer:${hybrid}`),
  ed25519Verifier: 'verifier',
  signerFor: vi.fn(async (secret: string, hybrid: boolean) => `for:${secret}:${hybrid}`),
}))
vi.mock('~/transport/local-relay', () => ({ LocalRelaySocket: function LocalRelaySocket() {} }))
vi.mock('~/transport/encrypted', () => ({
  buildWs2Url: vi.fn((base: string, room: string, _loc: unknown, cap?: number) => `${base}|${room}|${cap}`),
  EncryptedRelayTransport: class {
    constructor(
      public url: string,
      public ring: unknown,
      public handlers: unknown,
      public deps: Promise<any>,
    ) {
      m.state.instances.push(this)
    }
  },
}))
vi.mock('~/adapters/sealed-storage', () => ({ forgetDrafts: vi.fn() }))
vi.mock('~/utils/export', () => ({ download: vi.fn() }))

interface Env {
  indexedDB?: unknown
  localStorage?: unknown
  sessionStorage?: unknown
  crypto?: unknown
  Worker?: unknown
  hardwareConcurrency?: number
  retentionDays?: number
  p2p?: boolean
  iceServers?: unknown
  clipboard?: unknown
  ClipboardItem?: unknown
}

async function load(env: Env = {}) {
  const push = vi.fn()
  const request = vi.fn()
  const settings = { s: { retentionDays: env.retentionDays ?? 0, p2p: env.p2p ?? true } }
  vi.stubGlobal('defineNuxtPlugin', (fn: unknown) => fn)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { wsUrl: 'wss://relay', iceServers: env.iceServers } }))
  vi.stubGlobal('useToasts', () => ({ push }))
  vi.stubGlobal('useSettingsStore', () => settings)
  vi.stubGlobal('usePersistenceStore', () => ({ request }))
  vi.stubGlobal('window', { location: { protocol: 'https:', host: 'retro.test' } })
  const has = (k: keyof Env) => k in env
  vi.stubGlobal('indexedDB', has('indexedDB') ? env.indexedDB : {})
  vi.stubGlobal('localStorage', has('localStorage') ? env.localStorage : { getItem: () => null })
  vi.stubGlobal('sessionStorage', has('sessionStorage') ? env.sessionStorage : {})
  vi.stubGlobal('crypto', has('crypto') ? env.crypto : { subtle: {} })
  vi.stubGlobal('Worker', has('Worker') ? env.Worker : undefined)
  vi.stubGlobal('navigator', { hardwareConcurrency: env.hardwareConcurrency, clipboard: env.clipboard })
  vi.stubGlobal('ClipboardItem', env.ClipboardItem)
  const plugin = (await import('../app/plugins/ports.client')).default as () => { provide: { ports: any } }
  const { ports } = plugin().provide
  return { ports, push, request, settings }
}

const ring = (extra: Record<string, unknown> = {}) => ({ roomId: 'room', ...extra }) as any

beforeEach(() => {
  m.state.idbThrows = false
  m.state.journalThrows = false
  m.state.sessionThrows = false
  m.state.vaultDbThrows = false
  m.state.sessionVaultThrows = false
  m.state.workerThrows = false
  m.state.instances.length = 0
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('ports plugin: where boards and passcodes are kept', () => {
  it('keeps boards in the journalled IndexedDB store with a tab copy, and asks for persistence', async () => {
    const { ports, request } = await load()
    expect(ports.replica.name).toBe('fallback')
    expect(ports.replica.durable.name).toBe('journal')
    expect(ports.replica.session.name).toBe('session')
    expect(request).toHaveBeenCalled()
    expect(ports.vault.durable).toEqual({ name: 'idb-vault', db: 'vault-db' })
    expect(ports.vault.tab.name).toBe('session-vault')
    expect(ports.vault.tabOnly()).toBe(false)
  })

  it('falls back to what the browser allows', async () => {
    const none = await load({ indexedDB: undefined, crypto: undefined })
    expect(none.ports.replica.durable).toBeNull()
    expect(none.request).not.toHaveBeenCalled()
    expect(none.ports.vault.durable).toBeNull()

    m.state.idbThrows = true
    m.state.vaultDbThrows = true
    const broken = await load()
    expect(broken.ports.replica.durable).toBeNull()
    expect(broken.ports.vault.durable).toBeNull()

    vi.resetModules()
    m.state.idbThrows = false
    m.state.vaultDbThrows = false
    m.state.journalThrows = true
    m.state.sessionThrows = true
    m.state.sessionVaultThrows = true
    const plain = await load()
    expect(plain.ports.replica.name).toBe('idb')
    expect(plain.ports.vault.tab.name).toBeUndefined()
    const tab = plain.ports.vault.tab
    expect(await tab.get('r')).toBeNull()
    await tab.set('r', 'x')
    await tab.delete('r')
    expect(await tab.purge(1)).toBe(0)

    const nothing = await load({ indexedDB: undefined })
    expect(nothing.ports.replica).toBeNull()
  })

  it('sweeps old boards and passcodes after a delay, when a retention is set', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] })
    const { ports } = await load({ retentionDays: 2 })
    vi.setSystemTime(10 * 86_400_000)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ports.replica.purge).toHaveBeenCalledWith(10 * 86_400_000 + 20_000 - 2 * 86_400_000)
    expect(ports.vault.purge).toHaveBeenCalledWith(10 * 86_400_000 + 20_000 - 2 * 86_400_000)
    const { forgetDrafts } = await import('~/adapters/sealed-storage')
    expect(forgetDrafts).toHaveBeenCalledWith(['room'])
  })

  it('does not sweep without a retention, nor a board store, and survives a purge that fails', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] })
    const off = await load({ retentionDays: 0 })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(off.ports.replica.purge).not.toHaveBeenCalled()
    expect(off.ports.vault.purge).not.toHaveBeenCalled()

    m.state.sessionThrows = true
    const none = await load({ indexedDB: undefined, retentionDays: 1 })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(none.ports.replica).toBeNull()
    expect(none.ports.vault.purge).toHaveBeenCalled()

    m.state.sessionThrows = false
    const failing = await load({ retentionDays: 1 })
    failing.ports.replica.purge.mockRejectedValue(new Error('x'))
    await vi.advanceTimersByTimeAsync(20_000)
    expect(failing.ports.replica.purge).toHaveBeenCalled()
  })

  it('moves the verification of signatures into workers when the browser has them', async () => {
    const { installVerifyWorkers, verifyPoolSize } = await import('~/adapters/verify-client')
    vi.mocked(installVerifyWorkers).mockClear()
    await load({ Worker: function () {}, hardwareConcurrency: 4 })
    expect(verifyPoolSize).toHaveBeenCalledWith(4)
    expect(installVerifyWorkers).toHaveBeenCalledWith('worker-factory', 40)
    await load({ Worker: function () {} })
    expect(verifyPoolSize).toHaveBeenLastCalledWith(2)
    m.state.workerThrows = true
    await expect(load({ Worker: function () {} })).resolves.toBeDefined()
    vi.mocked(installVerifyWorkers).mockClear()
    await load()
    expect(installVerifyWorkers).not.toHaveBeenCalled()
  })
})

describe('ports plugin: the channels', () => {
  it('opens an encrypted board channel with every dependency of the transport', async () => {
    const { ports } = await load({ iceServers: 'stun:a, ,turn:b', p2p: false })
    const handlers = {} as any
    const channel = ports.encryptedChannelFactory(
      ring({ sig: 3, pq: true, facilitatorSecret: 'fs', maxParticipants: 7 }),
      'pw',
      {
        creator: true,
      },
    )('room', handlers)
    const t = m.state.instances[0]
    expect(channel).toBe(t)
    expect(t.url).toBe('wss://relay|room|7')
    expect(t.handlers).toBe(handlers)
    const deps = await t.deps
    expect(deps).toMatchObject({
      contentKey: 'ck:pw',
      session: 'signer:true',
      agreement: 'agreement:true',
      facilitator: 'for:fs:true',
      verifier: 'verifier',
      p2p: false,
      creator: true,
      iceServers: [{ urls: 'stun:a' }, { urls: 'turn:b' }],
    })
    expect(deps.replica.name).toBe('fallback')
    expect(deps.WS).toBeUndefined()
    expect(await deps.contentKeyFor(ring())).toBe('ck:pw')
  })

  it('runs the relay in the tab for a solo board, and reads no facilitator for a plain ring', async () => {
    m.state.sessionThrows = true
    const { ports } = await load({ indexedDB: undefined })
    ports.encryptedChannelFactory(ring(), undefined, { solo: true })('room', {} as any)
    const deps = await m.state.instances[0].deps
    expect(deps.WS.name).toBe('LocalRelaySocket')
    expect(deps.p2p).toBe(false)
    expect(deps.facilitator).toBeNull()
    expect(deps.creator).toBe(false)
    expect(deps.session).toBe('signer:false')
    expect(deps.iceServers).toEqual([])
    expect(deps.snapshot).toBeUndefined()
    expect(deps.replica).toBeUndefined()
  })

  it('reads the snapshot threshold a test sets, and ignores anything else', async () => {
    const cases: [unknown, unknown][] = [
      ['{"every":500,"lagMs":30}', { every: 500, lagMs: 30 }],
      ['{"every":5,"lagMs":-4}', { every: 200, lagMs: 0 }],
      ['{"every":"x","lagMs":1}', undefined],
      ['{"every":5}', undefined],
      ['null', undefined],
      ['{broken', undefined],
      [null, undefined],
    ]
    for (const [raw, want] of cases) {
      m.state.instances.length = 0
      const { ports } = await load({ localStorage: { getItem: () => raw } })
      ports.encryptedChannelFactory(ring(), undefined)('room', {} as any)
      expect((await m.state.instances[0].deps).snapshot, String(raw)).toEqual(want)
      vi.resetModules()
    }
  })

  it('opens a poker channel signed with the voter key', async () => {
    const { ports } = await load({ iceServers: 'stun:p' })
    const signer = { id: 'voter' } as any
    ports.pokerChannel(ring({ facilitatorSecret: 'fs' }), 'pw', signer, {} as any)
    ports.pokerChannel(ring(), undefined, signer, {} as any)
    const [moderator, voter] = m.state.instances
    expect(moderator.url).toBe('wss://relay|room|undefined')
    const a = await moderator.deps
    expect(a).toMatchObject({ session: signer, facilitator: signer, kind: 'poker', creator: true, p2p: true })
    expect(a.iceServers).toEqual([{ urls: 'stun:p' }])
    const b = await voter.deps
    expect(b.facilitator).toBeNull()
    expect(b.creator).toBe(false)
    expect(b.contentKey).toBe('ck:undefined')
  })

  it('opens a poker channel with no stored copy and no ICE servers', async () => {
    m.state.sessionThrows = true
    const { ports } = await load({ indexedDB: undefined })
    ports.pokerChannel(ring(), undefined, {} as any, {} as any)
    const deps = await m.state.instances[0].deps
    expect(deps.replica).toBeUndefined()
    expect(deps.iceServers).toEqual([])
  })
})

describe('ports plugin: the browser ports', () => {
  it('writes text to the clipboard, or refuses without one', async () => {
    const writeText = vi.fn(async () => {})
    const withClip = await load({ clipboard: { writeText } })
    await withClip.ports.clipboard.writeText('hi')
    expect(writeText).toHaveBeenCalledWith('hi')
    const without = await load()
    await expect(without.ports.clipboard.writeText('hi')).rejects.toThrow('clipboard unavailable')
  })

  it('writes rich text when the browser can, and plain text when it cannot', async () => {
    const none = await load()
    await expect(none.ports.clipboard.writeRich('<b>x</b>', 'x')).rejects.toThrow('clipboard unavailable')

    const writeText = vi.fn(async () => {})
    const noItem = await load({ clipboard: { writeText, write: vi.fn() } })
    await noItem.ports.clipboard.writeRich('<b>x</b>', 'x')
    expect(writeText).toHaveBeenCalledWith('x')

    const noWrite = await load({ clipboard: { writeText }, ClipboardItem: function () {} })
    await noWrite.ports.clipboard.writeRich('<b>y</b>', 'y')
    expect(writeText).toHaveBeenCalledWith('y')

    const write = vi.fn(async () => {})
    const items: any[] = []
    class ClipboardItem {
      constructor(public data: Record<string, Blob>) {
        items.push(this)
      }
    }
    const rich = await load({ clipboard: { writeText, write }, ClipboardItem })
    await rich.ports.clipboard.writeRich('<b>z</b>', 'z')
    expect(write).toHaveBeenCalledWith(items)
    expect(Object.keys(items[0].data)).toEqual(['text/html', 'text/plain'])
    expect(await items[0].data['text/html'].text()).toBe('<b>z</b>')
  })

  it('saves files with the download helper and notifies through the toasts', async () => {
    const { ports, push } = await load()
    const { download } = await import('~/utils/export')
    expect(ports.file.save).toBe(download)
    expect(ports.notifier.notify).toBe(push)
  })
})
