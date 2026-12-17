import { watch } from 'vue'
import type { Ref } from 'vue'
import {
  type AttentionReason,
  type DirectoryHandleLike,
  type Library,
  type RecoveryKeyView,
  type StampedMap,
  type SyncOutcome,
  type SyncTargetPort,
  type UnlockSecret,
  type UnlockedVault,
  type VaultDevice,
  type VaultStatus,
  type ReplicaStorePort,
  type WorkspaceDoc,
  createVault,
  disconnectAndForget,
  libraryCodec,
  stampedCodec,
  syncVault,
  unlockVault,
  workspaceCodec,
} from '@retroboard/application'
import {
  type BoardEvent,
  type EngineMemory,
  type InfoDoc,
  type StreamCodec,
  type VaultFileErrorCode,
  type VaultLocal,
  VaultFileError,
  boardCodec,
  boardStream,
  isBoardStream,
  mergeEvents,
  parseInfo,
  readVaultFile,
} from '@retroboard/sync'
import {
  type FolderAccess,
  SUGGESTED_SUBFOLDER,
  folderAccess,
  openVaultFolder,
  pickFolder,
  requestFolderAccess,
} from '~/adapters/sync/folder-handle'
import { classifyFolder, copyVault, inspectFolder } from '~/adapters/sync/folder-choice'
import { createFolderTarget } from '~/adapters/sync/folder-target'
import {
  type SaveOutcome,
  buildVaultFile,
  downloadBytes,
  lastBackupAt,
  openVaultFile,
  rememberBackup,
  saveVaultFile,
  vaultFileName,
} from '~/adapters/sync/vault-file'
import { fromBase64Url, toBase64Url } from '@retroboard/crypto'
import { createKdfWorker, installKdfWorker } from '~/adapters/sync/kdf-client'
import { createLocalSealer } from '~/adapters/device-key'
import { ONEDRIVE_FOLDER } from '~/adapters/sync/onedrive-config'
import type { OnedriveConfig } from '~/adapters/sync/onedrive-protocol'
import type { OnedriveSession, SignInOutcome } from '~/adapters/sync/onedrive-session'
import {
  type Connection,
  type ProviderKind,
  type SyncStateStore,
  createSyncStateStore,
} from '~/adapters/sync/sync-state'
import { type RemoteConnection, isRemoteKind } from '~/adapters/sync/remote/protocol'
import {
  type OauthProvider,
  type RemoteSession,
  type RemoteSignIn,
  REMOTE_STATE,
  createRemoteSession,
} from '~/adapters/sync/remote/session'
import { remoteLabel } from '~/adapters/sync/remote/providers'
import { createVaultKit } from '~/adapters/sync/vault-kit'
import { type SyncReason, createVaultScheduler, type VaultScheduler } from '~/utils/vault-scheduler'
import { keptOffline, useSyncedSettings } from '~/composables/syncedSettings'
import { deviceId } from '~/utils/device-id'
import { SYNC_FLAG } from '~/utils/sync-status'
import { safeStorage } from '~/utils/storage'

/** The vault key kept on this device, when the person turned "stay unlocked" on. */
const STAY_KEY = 'stay-unlocked'
interface StoredKey {
  readonly vaultId: string
  readonly sealed: string
}

export type SetupStep = 'idle' | 'create' | 'unlock' | 'recovery' | 'ready'
/** A picked folder that needs the person's word before anything moves: it holds another vault, or nothing at all (change sync-ux, group 2). */
export interface FolderChoice {
  readonly kind: 'other' | 'empty'
  readonly folder: string
}
/** The i18n key of what went wrong in the last action, or null. */
export type SetupError =
  | 'sync.error.public'
  | 'sync.error.server'
  | 'sync.error.signin'
  | 'sync.error.signin.lost'
  | 'sync.error.wrong'
  | 'sync.error.key'
  | 'sync.error.wrongKey'
  | 'sync.error.exists'
  | 'sync.error.otherVault'
  | 'sync.error.none'
  | 'sync.error.unreadable'
  | 'sync.error.newer'
  | 'sync.error.target'
  | 'sync.error.refused'
  | FileError
  | null
/** What went wrong with a vault file: not one of ours or damaged, from a newer version, too large for this device, or of another vault. */
export type FileError =
  'sync.error.file.damaged' | 'sync.error.file.newer' | 'sync.error.file.large' | 'sync.error.file.foreign'

/** The i18n key a refused vault file is told with. */
export const fileErrorOf = (code: VaultFileErrorCode): FileError =>
  code === 'newer-version'
    ? 'sync.error.file.newer'
    : code === 'too-large'
      ? 'sync.error.file.large'
      : code === 'wrong-vault'
        ? 'sync.error.file.foreign'
        : 'sync.error.file.damaged'

const deviceName = (): string => {
  const platform =
    (navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? ''
  return platform.slice(0, 40) || 'Browser'
}

/** What the thin store (`stores/vault.ts`) keeps for the interface; this module moves it. */
export interface VaultState {
  connection: Ref<Connection | null>
  status: Ref<VaultStatus>
  reason: Ref<AttentionReason | null>
  lastSyncAt: Ref<number | null>
  devices: Ref<readonly VaultDevice[]>
  step: Ref<SetupStep>
  recoveryKey: Ref<RecoveryKeyView | null>
  /** 'first' after creating a vault (the first sync waits for the acknowledgements), 'again' for a replacement key. */
  recoveryMode: Ref<'first' | 'again'>
  error: Ref<SetupError>
  busy: Ref<boolean>
  pendingFolder: Ref<string>
  unlocked: Ref<boolean>
  /** What this deployment offers for OneDrive, once `/providers.json` has been read; null when nothing is configured. */
  onedrive: Ref<OnedriveConfig | null>
  /** The provider a setup in progress is for (a connection carries its own). */
  pendingKind: Ref<ProviderKind | null>
  /** A folder picked to move the vault to, waiting for the person's answer. */
  choice: Ref<FolderChoice | null>
  /** A vault file that was read and waits for its password. */
  fileReady: Ref<boolean>
  /** "Stay unlocked on this device" is on. */
  stayUnlocked: Ref<boolean>
  /** The unlocked vault is in the first object format and can be upgraded (change post-quantum-encryption, 5.2). */
  oldFormat: Ref<boolean>
  /** When a file was last saved on this device, or null. */
  lastBackup: Ref<number | null>
  /** A file saved or opened just now, for the polite message. */
  fileDone: Ref<'saved' | 'opened' | null>
}

export interface VaultRuntimeContext {
  readonly state: VaultState
  /** Can this browser sync at all? Asked each time: OneDrive's availability is read after the store is made. */
  readonly supported: () => boolean
  readonly library: ReturnType<typeof useLibraryStore>
  readonly settings: ReturnType<typeof useSettingsStore>
  readonly identity: ReturnType<typeof useIdentityStore>
  readonly team: ReturnType<typeof useTeamStore>
  readonly boardOpen: () => boolean
  readonly replica: () => ReplicaStorePort | null
}

/**
 * Sync with a folder (change user-drive-storage, group 2): the connection, the vault session and the scheduler. The master
 * key lives in memory only; after a reload the vault is locked until the password or the recovery key is typed again. Local
 * editing never waits on any of it: a failure here is a status the person reads, not an exception.
 */
export function createVaultRuntime(ctx: VaultRuntimeContext) {
  const { library, settings, identity, team } = ctx
  const {
    connection,
    status,
    reason,
    lastSyncAt,
    devices,
    step,
    recoveryKey,
    recoveryMode,
    error,
    busy,
    pendingFolder,
    unlocked,
    onedrive,
    pendingKind,
    choice,
    fileReady,
    lastBackup,
    fileDone,
    stayUnlocked,
    oldFormat,
  } = ctx.state

  let state: SyncStateStore | null = null
  let handle: DirectoryHandleLike | null = null
  let pending: DirectoryHandleLike | null = null
  let vault: UnlockedVault | null = null
  let scheduler: VaultScheduler | null = null
  let removeListeners: (() => void) | null = null
  let stopWatch: (() => void) | null = null
  let stopKdf: (() => void) | null = null
  let session: OnedriveSession | null = null
  let remote: RemoteSession | null = null
  let pendingFile: Uint8Array | null = null
  let synced: ReturnType<typeof useSyncedSettings> | null = null
  const openQueue: string[] = []
  const device = import.meta.client ? deviceId() : ''

  // ---- the local side of the engine ----

  const replica = ctx.replica
  const local: VaultLocal = {
    codec: (stream) =>
      (isBoardStream(stream)
        ? boardCodec
        : stream === 'library'
          ? libraryCodec
          : stream === 'workspace'
            ? workspaceCodec
            : stampedCodec) as unknown as StreamCodec,
    async eager() {
      return ['library', 'settings', 'identity', 'workspace', ...keptOffline(await library.read()).map(boardStream)]
    },
    async read(stream) {
      synced ??= useSyncedSettings(ensureState()!)
      if (isBoardStream(stream)) return (await replica()?.load(stream.slice(6))) ?? []
      if (stream === 'library') return library.read()
      if (stream === 'settings') return synced.readSettings()
      if (stream === 'identity') return synced.readIdentity()
      return synced.readWorkspace()
    },
    async apply(stream, delta) {
      synced ??= useSyncedSettings(ensureState()!)
      if (isBoardStream(stream)) {
        const id = stream.slice(6)
        const records = delta as BoardEvent[]
        await replica()?.append(id, mergeEvents([], records))
      } else if (stream === 'library') await library.mergeRemote(delta as Library)
      else if (stream === 'settings') await synced.applySettings(delta as StampedMap)
      else if (stream === 'identity') await synced.applyIdentity(delta as StampedMap)
      else await synced.applyWorkspace(delta as WorkspaceDoc)
    },
  }

  const memory = () => ({
    load: async () => (await ensureState()?.get<EngineMemory>('engine')) ?? null,
    save: async (m: EngineMemory) => {
      await ensureState()?.set('engine', m)
    },
  })

  /** The provider of the connection, or of the setup in progress. */
  const providerNow = (): ProviderKind | null => connection.value?.kind ?? pendingKind.value
  const isFolder = (): boolean => (providerNow() ?? 'folder') === 'folder'

  /** The network connection of this browser (GitHub, a server, Dropbox, Google Drive). */
  function ensureRemote(): RemoteSession | null {
    const store = ensureState()
    if (!store) return null
    return (remote ??= createRemoteSession({
      state: store,
      sealer: createLocalSealer(),
      navigate: (url) => window.location.assign(url),
    }))
  }

  /** The OneDrive connection of this browser, made once its configuration is known. */
  async function ensureSession(): Promise<OnedriveSession | null> {
    if (session) return session
    const config = onedrive.value
    const store = ensureState()
    if (!config || !store) return null
    // A chunk of its own: nothing of the sign-in or the worker proxy is fetched unless OneDrive is used.
    const { createOnedriveSession } = await import('~/adapters/sync/onedrive-session')
    return (session ??= createOnedriveSession({
      config,
      state: store,
      sealer: createLocalSealer(),
      navigate: (url) => window.location.assign(url),
    }))
  }

  async function targetFor(root: DirectoryHandleLike | null, create: boolean): Promise<SyncTargetPort | null> {
    const kind = providerNow()
    if (kind === 'onedrive') return (await ensureSession())?.target ?? null
    if (isRemoteKind(kind)) return ensureRemote()?.target ?? null
    return root ? createFolderTarget(await openVaultFolder(root, create)) : null
  }

  async function kitFor(root: DirectoryHandleLike | null, create: boolean) {
    const target = await targetFor(root, create)
    if (!target) throw new Error('no target')
    return {
      target,
      crypto: createVaultKit({ target, local, memory: memory(), device, deviceName: deviceName(), now: Date.now }),
      clock: { now: Date.now },
    }
  }

  // ---- connection ----

  /** The small database of this connection, opened only once someone connects (or has connected before). */
  function ensureState(): SyncStateStore | null {
    if (!state) {
      try {
        state = createSyncStateStore()
      } catch {
        state = null
      }
    }
    return state
  }

  async function init() {
    if (!import.meta.client || connection.value || !safeStorage.get(SYNC_FLAG, false)) return
    const store = ensureState()
    try {
      connection.value = (await store?.get<Connection>('connection')) ?? null
      handle = (await store?.get<DirectoryHandleLike>('handle')) ?? null
    } catch {
      return
    }
    if (connection.value?.kind === 'onedrive') {
      await initOnedrive()
      return
    }
    if (isRemoteKind(connection.value?.kind)) {
      await initRemote()
      return
    }
    if (!connection.value || !handle) {
      status.value = ctx.supported() ? 'off' : 'unsupported'
      return
    }
    await refreshAccess()
  }

  /** A browser that connected OneDrive before: its sign-in is back in the worker, or it must be done again (24 hours at most). */
  async function initOnedrive() {
    const current = await ensureSession()
    if (!current) {
      status.value = 'off'
      return
    }
    step.value = 'unlock'
    const back = await current.restore().catch(() => 'sign-in-again' as const)
    status.value = back === 'ready' ? 'locked' : 'sign-in-again'
    if (back === 'ready') await resumeUnlocked()
  }

  /** A browser that connected a server or a service before: its sealed settings come back, then the vault asks to be opened. */
  async function initRemote() {
    step.value = 'unlock'
    const back =
      (await ensureRemote()
        ?.restore()
        .catch(() => 'missing' as const)) ?? 'missing'
    status.value = back === 'ready' ? 'locked' : back === 'sign-in-again' ? 'sign-in-again' : 'off'
    if (back === 'ready') await resumeUnlocked()
  }

  async function remember() {
    safeStorage.set(SYNC_FLAG, true)
    if (connection.value?.kind === 'folder') await ensureState()?.set('handle', handle)
    await ensureState()?.set('connection', { ...connection.value })
  }

  async function refreshAccess(): Promise<FolderAccess> {
    const access = handle ? await folderAccess(handle) : 'missing'
    if (access === 'granted') {
      if (!unlocked.value) {
        status.value = 'locked'
        step.value = 'unlock'
        await resumeUnlocked()
      }
    } else status.value = access === 'prompt' ? 'allow-folder' : 'folder-not-found'
    return access
  }

  const vaultIdOf = (bytes: Uint8Array): string | null =>
    parseInfo<InfoDoc>(new TextDecoder().decode(bytes))?.vaultId ?? null

  /** A folder of a vault that is not connected yet: its password, or a new vault in it. */
  async function startSetupIn(dir: DirectoryHandleLike, label: string) {
    const content = await inspectFolder(dir, vaultIdOf)
    pending = dir
    pendingFolder.value = label
    pendingKind.value = 'folder'
    step.value = content.kind === 'vault' ? 'unlock' : 'create'
  }

  /** Re-points the connected vault at `picked` (the same vault id): sync goes on from there. */
  async function repoint(picked: DirectoryHandleLike) {
    handle = picked
    connection.value = { ...connection.value!, folderName: picked.name }
    await remember()
    scheduler?.resume()
    status.value = unlocked.value ? 'syncing' : 'locked'
    if (unlocked.value) void scheduler?.trigger('manual')
    else step.value = 'unlock'
  }

  async function chooseFolder() {
    error.value = null
    choice.value = null
    const pick = await pickFolder()
    if (pick.kind === 'unavailable') return
    if (pick.kind === 'refused') {
      error.value = 'sync.error.refused'
      return
    }
    const picked = pick.handle
    busy.value = true
    try {
      const content = await inspectFolder(picked, vaultIdOf)
      const move = classifyFolder(content, connection.value?.vaultId ?? null)
      if (move === 'same') {
        await repoint(picked)
        return
      }
      if (move === 'other' || move === 'empty') {
        pending = picked
        choice.value = { kind: move, folder: picked.name }
        return
      }
      await startSetupIn(picked, picked.name)
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  /** "Use this vault": this browser leaves the vault it had and opens the one in the folder. Its password is asked next; nothing is merged without it. */
  async function useFolderVault() {
    const picked = pending
    if (!picked || choice.value?.kind !== 'other') return
    busy.value = true
    try {
      choice.value = null
      await clearLocal()
      await startSetupIn(picked, picked.name)
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  /** "Create a new one here": a new vault in a subfolder of the picked folder, so the one that is there is left untouched. */
  async function createVaultHere() {
    const picked = pending
    if (!picked || choice.value?.kind !== 'other') return
    busy.value = true
    try {
      const sub = await picked.getDirectoryHandle(SUGGESTED_SUBFOLDER, { create: true })
      choice.value = null
      await clearLocal()
      await startSetupIn(sub, `${picked.name}/${SUGGESTED_SUBFOLDER}`)
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  /** "Copy the vault here": the sealed files of the connected vault are copied into the empty folder, which then carries it. */
  async function copyVaultHere() {
    const picked = pending
    if (!picked || choice.value?.kind !== 'empty' || !handle) return
    busy.value = true
    try {
      await copyVault(
        createFolderTarget(await openVaultFolder(handle, false)),
        createFolderTarget(await openVaultFolder(picked, true)),
      )
      choice.value = null
      await repoint(picked)
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  function cancelChoice() {
    choice.value = null
    if (connection.value) pending = null
  }

  async function requestAccess() {
    if (!handle) return
    const access = await requestFolderAccess(handle)
    if (access === 'granted') {
      scheduler?.resume()
      if (unlocked.value) void scheduler?.trigger('manual')
      else {
        status.value = 'locked'
        step.value = 'unlock'
        await resumeUnlocked()
      }
    } else status.value = access === 'prompt' ? 'allow-folder' : 'folder-not-found'
  }

  /** The name of the place, where a folder name is shown. */
  const placeName = (kind: ProviderKind): string =>
    kind === 'folder' ? (pending?.name ?? '') : kind === 'onedrive' ? ONEDRIVE_FOLDER : pendingFolder.value

  async function create(password: string) {
    const kind = providerNow()
    if (!kind || (kind === 'folder' && !pending)) return
    error.value = null
    busy.value = true
    try {
      installWorker()
      const deps = await kitFor(pending, true)
      const result = await createVault(deps, password)
      if (!result.ok) {
        error.value = result.error === 'vault-exists' ? 'sync.error.exists' : 'sync.error.target'
        return
      }
      vault = result.vault
      unlocked.value = true
      markFormat()
      recoveryKey.value = result.recoveryKey
      recoveryMode.value = 'first'
      if (kind === 'folder') handle = pending
      connection.value = {
        kind,
        vaultId: vault.info.vaultId,
        folderName: placeName(kind),
        acknowledged: false,
        connectedAt: Date.now(),
      }
      await remember()
      step.value = 'recovery'
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  const unlockError = (e: string): SetupError =>
    e === 'wrong-secret'
      ? 'sync.error.wrong'
      : e === 'malformed-key'
        ? 'sync.error.key'
        : e === 'no-vault'
          ? 'sync.error.none'
          : e === 'unreadable'
            ? 'sync.error.unreadable'
            : e === 'newer-reader'
              ? 'sync.error.newer'
              : 'sync.error.target'

  /** Opens the vault with the password or the recovery key. Used by the unlock form and by the actions that ask for the password again. */
  async function open(secret: UnlockSecret): Promise<UnlockedVault | null> {
    const root = pending ?? handle
    if (!root && isFolder()) return null
    installWorker()
    const result = await unlockVault(await kitFor(root, false), secret)
    if (!result.ok) {
      error.value =
        result.error === 'wrong-secret' && 'recoveryKey' in secret ? 'sync.error.wrongKey' : unlockError(result.error)
      return null
    }
    return result.vault
  }

  async function unlock(secret: UnlockSecret) {
    error.value = null
    busy.value = true
    try {
      const opened = await open(secret)
      if (!opened) return
      if (connection.value && opened.info.vaultId !== connection.value.vaultId) {
        error.value = 'sync.error.otherVault'
        return
      }
      vault = opened
      unlocked.value = true
      markFormat()
      if (!connection.value) {
        const kind = providerNow() ?? 'folder'
        if (kind === 'folder') handle = pending
        connection.value = {
          kind,
          vaultId: opened.info.vaultId,
          folderName: placeName(kind),
          acknowledged: true,
          connectedAt: Date.now(),
        }
        await remember()
        activate()
      } else if (!connection.value.acknowledged) {
        // The vault was made here but the person never confirmed the recovery key: show a new one, the old was never seen.
        recoveryKey.value = await opened.newRecoveryKey(Date.now())
        recoveryMode.value = 'first'
        step.value = 'recovery'
      } else activate()
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  const markFormat = () => {
    oldFormat.value = vault !== null && vault.upgradeFormat !== undefined && Number(vault.info.version) < 2
  }

  /** The person chose to move this vault to the newest object format: later writes use it, older builds are told to update. */
  async function upgradeVault() {
    error.value = null
    if (!vault?.upgradeFormat) return
    busy.value = true
    try {
      await vault.upgradeFormat()
      markFormat()
      void scheduler?.trigger('manual')
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  /** Both acknowledgement boxes are ticked: the first sync may run. */
  async function acknowledge() {
    recoveryKey.value = null
    if (recoveryMode.value === 'again') {
      step.value = 'ready'
      void scheduler?.trigger('manual')
      return
    }
    if (connection.value) {
      connection.value = { ...connection.value, acknowledged: true }
      await remember()
    }
    activate()
  }

  /** The person typed their password again and wants another recovery key (the old one stops working). */
  async function reissueRecoveryKey(password: string) {
    error.value = null
    busy.value = true
    try {
      const opened = await open({ password })
      if (!opened) return
      recoveryKey.value = await opened.newRecoveryKey(Date.now())
      recoveryMode.value = 'again'
      step.value = 'recovery'
      void scheduler?.trigger('manual')
    } catch {
      error.value = 'sync.error.target'
    } finally {
      busy.value = false
    }
  }

  // ---- stay unlocked on this device (change sync-ux, group 6) ----

  /**
   * The vault key kept for the next page load, only when the person asked for it: sealed with the device key, a non-extractable key
   * of this browser's IndexedDB, so nothing readable is stored. A script running in this page could use it, which the switch says.
   */
  async function setStayUnlocked(on: boolean) {
    const store = ensureState()
    if (!store) return
    if (!on) {
      await store.delete(STAY_KEY)
      stayUnlocked.value = false
      return
    }
    if (!vault?.exportKey) return
    await store.set(STAY_KEY, {
      vaultId: vault.info.vaultId,
      sealed: await createLocalSealer().seal(toBase64Url(vault.exportKey())),
    } satisfies StoredKey)
    stayUnlocked.value = true
  }

  /** After a reload: opens the connected vault with the kept key. Anything that does not fit leaves it locked, as before. */
  async function resumeUnlocked(): Promise<void> {
    const stored = await ensureState()?.get<StoredKey>(STAY_KEY)
    stayUnlocked.value = stored !== undefined
    if (!stored || stored.vaultId !== connection.value?.vaultId) return
    try {
      const text = await createLocalSealer().open(stored.sealed)
      const key = text === null ? null : fromBase64Url(text)
      if (!key) return
      installWorker()
      const { target, crypto: kit } = await kitFor(handle, false)
      const got = await target.get('info.json')
      const info = got && kit.parseInfo(got.bytes)
      if (!info || info.vaultId !== stored.vaultId || kit.tooNew(info)) return
      vault = await kit.adopt!(info, key)
      unlocked.value = true
      markFormat()
      if (connection.value.acknowledged) activate()
    } catch {
      /* still locked: the password opens it */
    }
  }

  // ---- sync ----

  function installWorker() {
    if (stopKdf || typeof Worker === 'undefined') return
    try {
      stopKdf = installKdfWorker(createKdfWorker)
    } catch {
      /* no worker: the derivation runs in the page */
    }
  }

  async function run(): Promise<SyncOutcome> {
    if (!vault) return { status: 'locked' }
    const request = openQueue.length > 0 ? { open: openQueue.splice(0) } : undefined
    const out = await syncVault({ clock: { now: Date.now } }, vault, request)
    if (out.report) {
      devices.value = out.report.devices
      // A document merged from another device (a new recovery wrap) is the vault's now.
    }
    return out
  }

  function activate() {
    step.value = 'ready'
    if (scheduler) return
    const lockName = `retroboard-vault-${connection.value?.vaultId ?? 'x'}`
    scheduler = createVaultScheduler({
      run,
      locks:
        typeof navigator !== 'undefined'
          ? (navigator.locks as unknown as Parameters<typeof createVaultScheduler>[0]['locks'])
          : undefined,
      lockName,
      now: Date.now,
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
      visible: () => document.visibilityState === 'visible',
      boardOpen: ctx.boardOpen,
      onState: (s) => {
        status.value = s.status
        reason.value = s.outcome?.reason ?? null
        if (s.at !== undefined && (s.status === 'synced' || s.status === 'waiting-for-file')) lastSyncAt.value = s.at
        if (s.status === 'allow-folder' || s.status === 'folder-not-found') void refreshAccess()
      },
    })
    const trigger = (r: SyncReason) => () => {
      void scheduler?.trigger(r)
    }
    const onVisibility = () => {
      void scheduler?.trigger(document.visibilityState === 'visible' ? 'visible' : 'hidden')
    }
    const onFocus = trigger('focus')
    const onOnline = trigger('online')
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    removeListeners = () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
    }
    // Local edits, debounced by the scheduler: preferences, identity, workspace and the library.
    stopWatch = watch(
      [
        () => settings.s,
        () => identity.name,
        () => identity.showName,
        () => identity.named,
        () => identity.chosenLook,
        () => team.ws,
        () => library.records,
      ],
      () => {
        void scheduler?.trigger('edit')
      },
      { deep: true },
    )
    scheduler.start()
  }

  const syncNow = () => scheduler?.trigger('manual') ?? Promise.resolve()

  /** `openLibraryBoard` restoring a board's events from the target into the replica before the live path continues. */
  async function fetchBoard(boardId: string): Promise<void> {
    if (!vault || !scheduler) return
    openQueue.push(boardStream(boardId))
    await scheduler.trigger('manual')
  }

  /** "Forget" with the board's copies deleted: its stream goes from the target too. */
  async function forgetBoardStream(boardId: string): Promise<void> {
    try {
      await vault?.engine.deleteStream(boardStream(boardId))
    } catch {
      /* the next pass tells the status */
    }
  }

  async function clearLocal() {
    stopWatch?.()
    removeListeners?.()
    scheduler?.stop()
    stopKdf?.()
    stopWatch = removeListeners = scheduler = stopKdf = null
    vault = null
    handle = null
    pending = null
    synced = null
    safeStorage.remove(SYNC_FLAG)
    // The tokens and the worker that holds the access token go first: nothing here can act on the account any more.
    try {
      await session?.forget()
    } catch {
      /* the worker is already gone */
    }
    session = null
    try {
      await remote?.forget()
    } catch {
      /* nothing kept */
    }
    remote = null
    try {
      await state?.clear()
    } catch {
      /* the browser refused: nothing more to forget */
    }
    connection.value = null
    unlocked.value = false
    oldFormat.value = false
    stayUnlocked.value = false
    status.value = ctx.supported() ? 'off' : 'unsupported'
    reason.value = null
    lastSyncAt.value = null
    devices.value = []
    step.value = 'idle'
    recoveryKey.value = null
    pendingFolder.value = ''
    pendingKind.value = null
  }

  /** Stops sync and forgets the connection; with `deleteFiles`, the vault files go first (the password is asked again). */
  async function disconnect(opts: { deleteFiles: boolean; password?: string }): Promise<boolean> {
    error.value = null
    busy.value = true
    try {
      let opened = vault
      if (opts.deleteFiles && opts.password !== undefined) opened = await open({ password: opts.password })
      if (opts.deleteFiles && !opened) return false
      const result = await disconnectAndForget(opened, { deleteFiles: opts.deleteFiles, clearLocal })
      if (!result.ok) {
        error.value = 'sync.error.target'
        return false
      }
      return true
    } finally {
      busy.value = false
    }
  }

  /** "Erase my local data": the connection goes with the rest, the folder and its files are left alone. */
  const forgetConnection = () => clearLocal()

  /** Back to the start of the setup, for the person who closed the dialog half way. */
  function cancelSetup() {
    if (connection.value) return
    if (pendingKind.value === 'onedrive') {
      void session?.forget().catch(() => undefined)
      session = null
    }
    if (isRemoteKind(pendingKind.value)) {
      void remote?.forget().catch(() => undefined)
      remote = null
    }
    pending = null
    pendingFolder.value = ''
    pendingKind.value = null
    error.value = null
    step.value = 'idle'
  }

  // ---- the sealed vault file (change sync-ux, group 4) ----

  /** Saves the connected vault as one `.rbv` file: the sealed objects as they are, through the share sheet or a download. */
  async function exportFile(): Promise<SaveOutcome | null> {
    error.value = null
    fileDone.value = null
    if (!connection.value) return null
    busy.value = true
    try {
      const bytes = await buildVaultFile((await targetFor(handle, false))!)
      const outcome = await saveVaultFile(bytes, vaultFileName(new Date()), {
        nav: navigator as never,
        download: downloadBytes,
      })
      if (outcome !== 'cancelled') {
        rememberBackup(Date.now())
        lastBackup.value = lastBackupAt()
        fileDone.value = 'saved'
      }
      return outcome
    } catch (e) {
      error.value = e instanceof VaultFileError ? fileErrorOf(e.code) : 'sync.error.target'
      return null
    } finally {
      busy.value = false
    }
  }

  /** A file the person picked: checked now (and against the connected vault), then its password is asked. */
  function chooseFile(bytes: Uint8Array): boolean {
    error.value = null
    fileDone.value = null
    try {
      readVaultFile(bytes, connection.value ? { expectVaultId: connection.value.vaultId } : {})
    } catch (e) {
      error.value = e instanceof VaultFileError ? fileErrorOf(e.code) : 'sync.error.file.damaged'
      return false
    }
    pendingFile = bytes
    fileReady.value = true
    return true
  }

  function cancelFile() {
    pendingFile = null
    fileReady.value = false
    error.value = null
  }

  /**
   * Merges another copy of the vault into the local data with the engine's own pass: what it holds is united with what is here, with no
   * rule of its own, and what this device has is written into it. The boards of the library are pulled too, so they open at once.
   * The local copy is unchanged when anything fails. Returns the error, or null.
   */
  async function mergeFrom(
    target: SyncTargetPort,
    unlockIt: (deps: Parameters<typeof unlockVault>[0]) => ReturnType<typeof unlockVault>,
  ): Promise<SetupError> {
    let mem: EngineMemory | null = null
    const deps = {
      target,
      crypto: createVaultKit({
        target,
        local,
        memory: {
          load: async () => mem,
          save: async (m) => {
            mem = m
          },
        },
        device,
        deviceName: deviceName(),
        now: Date.now,
      }),
      clock: { now: Date.now },
    }
    installWorker()
    const result = await unlockIt(deps)
    if (!result.ok) return unlockError(result.error)
    const first = await syncVault(deps, result.vault)
    if (first.status !== 'synced' && first.status !== 'waiting-for-file') return 'sync.error.file.damaged'
    const boards = Object.keys(await library.read()).map(boardStream)
    if (boards.length > 0) await syncVault(deps, result.vault, { open: boards })
    if (connection.value && unlocked.value) void scheduler?.trigger('manual')
    return null
  }

  /** Opens the file with the password or the recovery key into a memory target and merges it. */
  async function openFile(secret: UnlockSecret): Promise<boolean> {
    const bytes = pendingFile
    if (!bytes) return false
    error.value = null
    busy.value = true
    try {
      const { target } = await openVaultFile(bytes, connection.value?.vaultId)
      const failed = await mergeFrom(target, (deps) => unlockVault(deps, secret))
      if (failed) {
        error.value = failed === 'sync.error.wrong' && 'recoveryKey' in secret ? 'sync.error.wrongKey' : failed
        return false
      }
      pendingFile = null
      fileReady.value = false
      fileDone.value = 'opened'
      return true
    } catch (e) {
      error.value = e instanceof VaultFileError ? fileErrorOf(e.code) : 'sync.error.target'
      return false
    } finally {
      busy.value = false
    }
  }

  // ---- device pairing (change sync-ux, group 5) ----

  /** What this device gives a paired one; null unless a vault is connected and unlocked. */
  async function pairingHost() {
    if (!vault?.exportKey || !connection.value) return null
    const target = await targetFor(handle, false)
    if (!target) return null
    return {
      target,
      grant: {
        vaultId: vault.info.vaultId,
        key: toBase64Url(vault.exportKey()),
        kind: connection.value.kind,
        name: connection.value.folderName,
      },
      /** The paired device wrote its own objects into the target: take them in. */
      merged: () => {
        void scheduler?.trigger('manual')
      },
    }
  }

  /** The copy a paired device received, opened with the key that came with it and merged like any other copy. */
  async function adoptPaired(target: SyncTargetPort, key: string, vaultId: string): Promise<boolean> {
    if (connection.value && connection.value.vaultId !== vaultId) {
      error.value = 'sync.error.otherVault'
      return false
    }
    error.value = null
    const raw = fromBase64Url(key)
    if (!raw) return false
    try {
      const failed = await mergeFrom(target, async (deps) => {
        const got = await deps.target.get('info.json')
        const info = got && deps.crypto.parseInfo(got.bytes)
        if (!info || info.vaultId !== vaultId || deps.crypto.tooNew(info)) return { ok: false, error: 'unreadable' }
        return { ok: true, vault: await deps.crypto.adopt!(info, raw) }
      })
      error.value = failed
      return failed === null
    } catch {
      error.value = 'sync.error.target'
      return false
    }
  }

  // ---- OneDrive ----

  /** "Sign in with Microsoft": the window goes to Microsoft and comes back to `/storage/callback`. */
  async function connectOnedrive(returnTo: string) {
    error.value = null
    const current = await ensureSession()
    if (!current) {
      error.value = 'sync.error.target'
      return
    }
    busy.value = true
    try {
      await current.start(returnTo, 'connect', 'select_account')
    } catch {
      error.value = 'sync.error.signin'
      busy.value = false
    }
  }

  /** A vault is looked for in the place just connected: its password, or a new one in it. */
  async function setupIn(kind: ProviderKind, label: string, target: SyncTargetPort) {
    pendingKind.value = kind
    pendingFolder.value = label
    step.value = (await target.get('info.json')) ? 'unlock' : 'create'
  }

  /** A repository or a server a person typed in: checked, kept sealed, then set up like any other place. */
  async function connectRemote(next: RemoteConnection): Promise<boolean> {
    error.value = null
    busy.value = true
    try {
      const current = ensureRemote()
      if (!current) {
        error.value = 'sync.error.target'
        return false
      }
      await current.connect(next)
      await setupIn(next.kind, remoteLabel(next), current.target)
      return true
    } catch (e) {
      const failure = e as { code?: string; cause?: unknown }
      // A refused preflight and an unreachable server look the same to a browser: the message names both.
      error.value =
        failure.cause === 'public'
          ? 'sync.error.public'
          : failure.code === 'auth-expired' || failure.code === 'forbidden'
            ? 'sync.error.signin'
            : 'sync.error.server'
      return false
    } finally {
      busy.value = false
    }
  }

  /** "Sign in with Dropbox" or "with Google": the window leaves and comes back to `/storage/callback`. */
  async function signInRemote(provider: OauthProvider, returnTo: string) {
    error.value = null
    busy.value = true
    try {
      await ensureRemote()!.startSignIn(provider, returnTo)
    } catch {
      error.value = 'sync.error.signin'
      busy.value = false
    }
  }

  async function completeRemoteSignIn(search: string, hash: string): Promise<SignInOutcome> {
    await init()
    const current = ensureRemote()
    const outcome: RemoteSignIn = current
      ? await current.complete(search, hash)
      : { kind: 'failed', returnTo: '/boards' }
    if (outcome.kind === 'failed') {
      error.value = outcome.lost ? 'sync.error.signin.lost' : 'sync.error.signin'
      return outcome
    }
    busy.value = true
    try {
      if (connection.value?.kind === outcome.connection.kind) {
        // The same service signed in again: the vault asks for its password, then sync goes on.
        step.value = unlocked.value ? 'ready' : 'unlock'
        status.value = unlocked.value ? 'syncing' : 'locked'
        scheduler?.resume()
        if (unlocked.value) void scheduler?.trigger('manual')
      } else await setupIn(outcome.connection.kind, remoteLabel(outcome.connection), current!.target)
    } catch {
      error.value = 'sync.error.target'
      step.value = 'idle'
      pendingKind.value = null
    } finally {
      busy.value = false
    }
    return { kind: 'signed-in', returnTo: outcome.returnTo, intent: 'connect' }
  }

  /** The daily renewal: a silent attempt first, and the person's own sign-in when Microsoft has no session to reuse. */
  async function signInAgain(returnTo: string) {
    error.value = null
    const current = await ensureSession()
    if (!current) return
    busy.value = true
    try {
      await current.start(returnTo, 'renew', 'none')
    } catch {
      error.value = 'sync.error.signin'
      busy.value = false
    }
  }

  /** The page of `/storage/callback` hands over what Microsoft brought back; the setup or the renewal goes on from here. */
  async function completeSignIn(search: string, hash = ''): Promise<SignInOutcome> {
    // The state says which flow the redirect ends: ours for Dropbox and Google, in the query or in the fragment.
    const state = new URLSearchParams(search).get('state') ?? new URLSearchParams(hash.replace(/^#/, '')).get('state')
    if (state?.startsWith(REMOTE_STATE)) return completeRemoteSignIn(search, hash)
    await init()
    const current = await ensureSession()
    if (!current) return { kind: 'failed', returnTo: '/boards' }
    const outcome = await current.complete(search)
    if (outcome.kind === 'failed') error.value = outcome.lost ? 'sync.error.signin.lost' : 'sync.error.signin'
    if (outcome.kind !== 'signed-in') return outcome
    busy.value = true
    try {
      if (outcome.intent === 'renew' && connection.value?.kind === 'onedrive') {
        // A page reload ended the unlocked session: the vault asks for its password again, then sync goes on.
        step.value = unlocked.value ? 'ready' : 'unlock'
        status.value = unlocked.value ? 'syncing' : 'locked'
        scheduler?.resume()
        if (unlocked.value) void scheduler?.trigger('manual')
      } else {
        pendingKind.value = 'onedrive'
        pendingFolder.value = ONEDRIVE_FOLDER
        step.value = (await current.target.get('info.json')) ? 'unlock' : 'create'
      }
    } catch {
      error.value = 'sync.error.target'
      step.value = 'idle'
      pendingKind.value = null
    } finally {
      busy.value = false
    }
    return outcome
  }

  return {
    init,
    chooseFolder,
    useFolderVault,
    createVaultHere,
    copyVaultHere,
    cancelChoice,
    requestAccess,
    create,
    unlock,
    acknowledge,
    reissueRecoveryKey,
    upgradeVault,
    syncNow,
    fetchBoard,
    forgetBoardStream,
    disconnect,
    forgetConnection,
    cancelSetup,
    connectOnedrive,
    signInAgain,
    completeSignIn,
    connectRemote,
    signInRemote,
    exportFile,
    chooseFile,
    openFile,
    cancelFile,
    pairingHost,
    adoptPaired,
    setStayUnlocked,
  }
}

export type VaultRuntime = ReturnType<typeof createVaultRuntime>
