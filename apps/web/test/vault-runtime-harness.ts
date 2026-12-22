/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made doubles of the vault runtime's collaborators */
import { beforeEach, vi } from 'vitest'
import { reactive, ref } from 'vue'

const h = vi.hoisted(() => ({
  createVault: vi.fn(),
  unlockVault: vi.fn(),
  syncVault: vi.fn(),
  disconnectAndForget: vi.fn(),
  readVaultFile: vi.fn(),
  pickFolder: vi.fn(),
  folderAccess: vi.fn(),
  openVaultFolder: vi.fn(),
  requestFolderAccess: vi.fn(),
  classifyFolder: vi.fn(),
  copyVault: vi.fn(),
  inspectFolder: vi.fn(),
  createFolderTarget: vi.fn(),
  buildVaultFile: vi.fn(),
  downloadBytes: vi.fn(),
  lastBackupAt: vi.fn(),
  openVaultFile: vi.fn(),
  rememberBackup: vi.fn(),
  saveVaultFile: vi.fn(),
  vaultFileName: vi.fn(),
  installKdfWorker: vi.fn(),
  createKdfWorker: vi.fn(),
  createLocalSealer: vi.fn(),
  createSyncStateStore: vi.fn(),
  createRemoteSession: vi.fn(),
  createOnedriveSession: vi.fn(),
  createVaultKit: vi.fn(),
  createVaultScheduler: vi.fn(),
  keptOffline: vi.fn(),
  useSyncedSettings: vi.fn(),
  deviceId: vi.fn(),
}))

vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<object>()),
  createVault: h.createVault,
  unlockVault: h.unlockVault,
  syncVault: h.syncVault,
  disconnectAndForget: h.disconnectAndForget,
}))
vi.mock('@retroboard/sync', async (orig) => ({ ...(await orig<object>()), readVaultFile: h.readVaultFile }))
vi.mock('~/adapters/sync/folder-handle', () => ({
  SUGGESTED_SUBFOLDER: 'RetroBoard-vault',
  pickFolder: h.pickFolder,
  folderAccess: h.folderAccess,
  openVaultFolder: h.openVaultFolder,
  requestFolderAccess: h.requestFolderAccess,
}))
vi.mock('~/adapters/sync/folder-choice', () => ({
  classifyFolder: h.classifyFolder,
  copyVault: h.copyVault,
  inspectFolder: h.inspectFolder,
}))
vi.mock('~/adapters/sync/folder-target', () => ({ createFolderTarget: h.createFolderTarget }))
vi.mock('~/adapters/sync/vault-file', () => ({
  buildVaultFile: h.buildVaultFile,
  downloadBytes: h.downloadBytes,
  lastBackupAt: h.lastBackupAt,
  openVaultFile: h.openVaultFile,
  rememberBackup: h.rememberBackup,
  saveVaultFile: h.saveVaultFile,
  vaultFileName: h.vaultFileName,
}))
vi.mock('~/adapters/sync/kdf-client', () => ({
  createKdfWorker: h.createKdfWorker,
  installKdfWorker: h.installKdfWorker,
}))
vi.mock('~/adapters/device-key', () => ({ createLocalSealer: h.createLocalSealer }))
vi.mock('~/adapters/sync/sync-state', () => ({ createSyncStateStore: h.createSyncStateStore }))
vi.mock('~/adapters/sync/remote/session', async (orig) => ({
  ...(await orig<object>()),
  createRemoteSession: h.createRemoteSession,
}))
vi.mock('~/adapters/sync/onedrive-session', () => ({ createOnedriveSession: h.createOnedriveSession }))
vi.mock('~/adapters/sync/vault-kit', () => ({ createVaultKit: h.createVaultKit }))
vi.mock('~/utils/vault-scheduler', () => ({ createVaultScheduler: h.createVaultScheduler }))
vi.mock('~/composables/syncedSettings', () => ({
  keptOffline: h.keptOffline,
  useSyncedSettings: h.useSyncedSettings,
}))
vi.mock('~/utils/device-id', () => ({ deviceId: h.deviceId }))

const { createVaultRuntime } = await import('~/adapters/sync/vault-runtime')
const { SYNC_FLAG } = await import('~/utils/sync-status')

export { h, createVaultRuntime, SYNC_FLAG }

export const makeVault = (over: Record<string, unknown> = {}): any => ({
  info: { vaultId: 'v1', version: 2 },
  newRecoveryKey: vi.fn(async () => ({ words: 'rk' })),
  exportKey: () => new Uint8Array([1, 2, 3]),
  upgradeFormat: vi.fn(async () => undefined),
  engine: { deleteStream: vi.fn(async () => undefined) },
  ...over,
})

export const dir = (name = 'Folder'): any => ({ name, getDirectoryHandle: vi.fn(async (n: string) => dir(n)) })

export const infoBytes = (vaultId = 'v1'): Uint8Array => new TextEncoder().encode(JSON.stringify({ vaultId }))

export function makeState() {
  return {
    connection: ref<any>(null),
    status: ref<any>('off'),
    reason: ref<any>(null),
    lastSyncAt: ref<number | null>(null),
    devices: ref<any[]>([]),
    step: ref<any>('idle'),
    recoveryKey: ref<any>(null),
    recoveryMode: ref<'first' | 'again'>('first'),
    error: ref<any>(null),
    busy: ref(false),
    pendingFolder: ref(''),
    unlocked: ref(false),
    onedrive: ref<any>(null),
    pendingKind: ref<any>(null),
    choice: ref<any>(null),
    fileReady: ref(false),
    stayUnlocked: ref(false),
    oldFormat: ref(false),
    lastBackup: ref<number | null>(null),
    fileDone: ref<any>(null),
  }
}

export function mount(over: { supported?: boolean; boardOpen?: boolean; replica?: any } = {}) {
  const s = makeState()
  const stores = {
    library: reactive({ records: {}, read: vi.fn(async () => ({})), mergeRemote: vi.fn(async () => undefined) }),
    settings: reactive({ s: { a: 1 } }),
    identity: reactive({ name: '', showName: false, named: false, chosenLook: null as unknown }),
    team: reactive({ ws: {} as Record<string, unknown> }),
  }
  const replica =
    over.replica === undefined ? { load: vi.fn(async () => []), append: vi.fn(async () => undefined) } : over.replica
  const rt = createVaultRuntime({
    state: s as any,
    supported: () => over.supported ?? true,
    ...(stores as any),
    boardOpen: () => over.boardOpen ?? false,
    replica: () => replica,
  })
  return { rt, s, stores, replica }
}

export type Mounted = ReturnType<typeof mount>

/** Wires every collaborator to a working double before each test; the doubles are read back through `d`. */
export const d = {
  mem: new Map<string, unknown>(),
  store: {} as any,
  sealer: {} as any,
  target: {} as any,
  kit: {} as any,
  sched: {} as any,
  schedOpts: {} as any,
  kitOpts: {} as any,
  remote: {} as any,
  session: {} as any,
  synced: {} as any,
  vault: {} as any,
}

export function useHarness() {
  beforeEach(() => {
    vi.resetAllMocks()
    ;(globalThis as any).__client = true
    localStorage.clear()
    d.mem = new Map()
    d.store = {
      get: vi.fn(async (k: string) => d.mem.get(k)),
      set: vi.fn(async (k: string, v: unknown) => void d.mem.set(k, v)),
      delete: vi.fn(async (k: string) => void d.mem.delete(k)),
      clear: vi.fn(async () => d.mem.clear()),
    }
    d.sealer = {
      seal: vi.fn(async (t: string) => `sealed:${t}`),
      open: vi.fn(async (t: string) => (t.startsWith('sealed:') ? t.slice(7) : null)),
    }
    d.target = { get: vi.fn(async () => null), put: vi.fn() }
    d.kit = {
      parseInfo: vi.fn(() => ({ vaultId: 'v1' })),
      tooNew: vi.fn(() => false),
      adopt: vi.fn(async () => d.vault),
    }
    d.sched = {
      trigger: vi.fn(async () => undefined),
      resume: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }
    d.remote = {
      target: d.target,
      restore: vi.fn(async () => 'ready'),
      connect: vi.fn(async () => undefined),
      complete: vi.fn(),
      startSignIn: vi.fn(async () => undefined),
      forget: vi.fn(async () => undefined),
    }
    d.session = {
      target: d.target,
      restore: vi.fn(async () => 'ready'),
      start: vi.fn(async () => undefined),
      complete: vi.fn(),
      forget: vi.fn(async () => undefined),
    }
    d.synced = {
      readSettings: vi.fn(async () => 'settings'),
      readIdentity: vi.fn(async () => 'identity'),
      readWorkspace: vi.fn(async () => 'workspace'),
      applySettings: vi.fn(async () => undefined),
      applyIdentity: vi.fn(async () => undefined),
      applyWorkspace: vi.fn(async () => undefined),
    }
    d.vault = makeVault()
    h.createSyncStateStore.mockImplementation(() => d.store)
    h.createLocalSealer.mockImplementation(() => d.sealer)
    h.createFolderTarget.mockImplementation(() => d.target)
    h.openVaultFolder.mockImplementation(async (r: unknown) => r)
    h.createVaultKit.mockImplementation((o: unknown) => {
      d.kitOpts = o
      return d.kit
    })
    h.createVaultScheduler.mockImplementation((o: unknown) => {
      d.schedOpts = o
      return d.sched
    })
    h.createRemoteSession.mockImplementation(() => d.remote)
    h.createOnedriveSession.mockImplementation(() => d.session)
    h.useSyncedSettings.mockImplementation(() => d.synced)
    h.keptOffline.mockReturnValue(['kept'])
    h.deviceId.mockReturnValue('dev1')
    h.folderAccess.mockResolvedValue('granted')
    h.unlockVault.mockImplementation(async () => ({ ok: true, vault: d.vault }))
    h.createVault.mockImplementation(async () => ({ ok: true, vault: d.vault, recoveryKey: { words: 'rk' } }))
    h.syncVault.mockResolvedValue({ status: 'synced' })
    h.disconnectAndForget.mockImplementation(async (_v: unknown, o: any) => {
      await o.clearLocal()
      return { ok: true }
    })
    h.inspectFolder.mockResolvedValue({ kind: 'empty' })
    h.classifyFolder.mockReturnValue('new')
    h.vaultFileName.mockReturnValue('x.rbv')
    h.lastBackupAt.mockReturnValue(42)
    h.installKdfWorker.mockReturnValue(vi.fn())
    vi.stubGlobal('Worker', vi.fn())
  })
}

/** A folder connection that was kept from an earlier visit, and the page that reads it back. */
export async function reconnect(t: Mounted, over: Record<string, unknown> = {}, handle: unknown = dir('Kept')) {
  localStorage.setItem(SYNC_FLAG, 'true')
  d.mem.set('connection', { kind: 'folder', vaultId: 'v1', folderName: 'Kept', acknowledged: true, ...over })
  if (handle) d.mem.set('handle', handle)
  await t.rt.init()
}

/** A folder connection that is open: reloaded, then unlocked with the password, so the scheduler runs. */
export async function openFolder(t: Mounted, over: Record<string, unknown> = {}) {
  await reconnect(t, over)
  await t.rt.unlock({ password: 'pw' })
}
