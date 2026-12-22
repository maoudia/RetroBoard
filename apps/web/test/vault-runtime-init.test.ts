// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { d, dir, h, mount, openFolder, reconnect, SYNC_FLAG, useHarness } from './vault-runtime-harness'
import { fileErrorOf } from '~/adapters/sync/vault-runtime'

useHarness()

describe('vault-runtime init', () => {
  it('tells a refused vault file by its code', () => {
    expect(fileErrorOf('newer-version')).toBe('sync.error.file.newer')
    expect(fileErrorOf('too-large')).toBe('sync.error.file.large')
    expect(fileErrorOf('wrong-vault')).toBe('sync.error.file.foreign')
    expect(fileErrorOf('not-a-vault' as never)).toBe('sync.error.file.damaged')
  })

  it('does nothing outside the browser, without the flag or with a connection', async () => {
    const t = mount()
    ;(globalThis as { __client?: boolean }).__client = false
    await t.rt.init()
    ;(globalThis as { __client?: boolean }).__client = true
    await t.rt.init()
    expect(h.createSyncStateStore).not.toHaveBeenCalled()
    t.s.connection.value = { kind: 'folder' }
    localStorage.setItem(SYNC_FLAG, 'true')
    await t.rt.init()
    expect(h.createSyncStateStore).not.toHaveBeenCalled()
  })

  it('reads the connection back and asks for the password when the folder is allowed', async () => {
    const t = mount()
    await reconnect(t)
    expect(t.s.connection.value.vaultId).toBe('v1')
    expect(t.s.status.value).toBe('locked')
    expect(t.s.step.value).toBe('unlock')
    expect(t.s.stayUnlocked.value).toBe(false)
  })

  it('stays off or unsupported when nothing was connected, whether the state opens or not', async () => {
    const t = mount()
    h.createSyncStateStore.mockImplementation(() => {
      throw new Error('no idb')
    })
    await reconnect(t, {}, null)
    expect(t.s.status.value).toBe('off')
    const u = mount({ supported: false })
    h.createSyncStateStore.mockImplementation(() => d.store)
    d.mem.delete('connection')
    await u.rt.init()
    expect(u.s.status.value).toBe('unsupported')
  })

  it('stays off with a connection but no folder, and gives up when the state cannot be read', async () => {
    const t = mount()
    await reconnect(t, {}, null)
    expect(t.s.status.value).toBe('off')
    const u = mount()
    d.store.get.mockRejectedValueOnce(new Error('boom'))
    await u.rt.init()
    expect(u.s.status.value).toBe('off')
    expect(u.s.connection.value).toBeNull()
  })

  it('shows the folder access states', async () => {
    h.folderAccess.mockResolvedValueOnce('prompt')
    const a = mount()
    await reconnect(a)
    expect(a.s.status.value).toBe('allow-folder')
    h.folderAccess.mockResolvedValueOnce('missing')
    const b = mount()
    await reconnect(b)
    expect(b.s.status.value).toBe('folder-not-found')
  })

  it('keeps an unlocked vault unlocked when access is granted again', async () => {
    const t = mount()
    await openFolder(t)
    h.folderAccess.mockClear()
    await t.rt.requestAccess()
    expect(h.requestFolderAccess).toHaveBeenCalled()
  })

  it('restores OneDrive: ready, expired, or with no configuration', async () => {
    const t = mount()
    await reconnect(t, { kind: 'onedrive' })
    expect(t.s.status.value).toBe('off')
    t.s.connection.value = null
    t.s.onedrive.value = { clientId: 'c' }
    await t.rt.init()
    expect(t.s.status.value).toBe('locked')
    expect(t.s.step.value).toBe('unlock')
    const u = mount()
    u.s.onedrive.value = { clientId: 'c' }
    d.session.restore.mockRejectedValueOnce(new Error('x'))
    await reconnect(u, { kind: 'onedrive' })
    expect(u.s.status.value).toBe('sign-in-again')
  })

  it('restores a remote connection: ready, expired or missing', async () => {
    const t = mount()
    await reconnect(t, { kind: 'github' })
    expect(t.s.status.value).toBe('locked')
    for (const [back, want] of [
      ['sign-in-again', 'sign-in-again'],
      ['missing', 'off'],
    ] as const) {
      const u = mount()
      d.remote.restore.mockResolvedValueOnce(back)
      await reconnect(u, { kind: 'github' })
      expect(u.s.status.value).toBe(want)
    }
    const v = mount()
    d.remote.restore.mockRejectedValueOnce(new Error('x'))
    await reconnect(v, { kind: 'github' })
    expect(v.s.status.value).toBe('off')
  })

  it('requests the folder access again', async () => {
    const none = mount()
    await none.rt.requestAccess()
    expect(h.requestFolderAccess).not.toHaveBeenCalled()
    const t = mount()
    await reconnect(t)
    h.requestFolderAccess.mockResolvedValueOnce('granted')
    await t.rt.requestAccess()
    expect(t.s.status.value).toBe('locked')
    h.requestFolderAccess.mockResolvedValueOnce('prompt')
    await t.rt.requestAccess()
    expect(t.s.status.value).toBe('allow-folder')
    h.requestFolderAccess.mockResolvedValueOnce('missing')
    await t.rt.requestAccess()
    expect(t.s.status.value).toBe('folder-not-found')
  })

  it('syncs at once when access comes back on an unlocked vault', async () => {
    const t = mount()
    await openFolder(t)
    h.requestFolderAccess.mockResolvedValueOnce('granted')
    await t.rt.requestAccess()
    expect(d.sched.resume).toHaveBeenCalled()
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })
})

describe('vault-runtime folder choice', () => {
  const pick = (name = 'Picked') => h.pickFolder.mockResolvedValue({ kind: 'picked', handle: dir(name) })

  it('ignores an unavailable picker and reports a refused one', async () => {
    const t = mount()
    h.pickFolder.mockResolvedValueOnce({ kind: 'unavailable' })
    await t.rt.chooseFolder()
    expect(t.s.error.value).toBeNull()
    h.pickFolder.mockResolvedValueOnce({ kind: 'refused' })
    await t.rt.chooseFolder()
    expect(t.s.error.value).toBe('sync.error.refused')
  })

  it('points the connected vault at the same vault in another folder', async () => {
    const t = mount()
    await openFolder(t)
    pick('Moved')
    h.classifyFolder.mockReturnValue('same')
    await t.rt.chooseFolder()
    expect(t.s.connection.value.folderName).toBe('Moved')
    expect(t.s.status.value).toBe('syncing')
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })

  it('points a locked vault at the same vault and asks for the password', async () => {
    const t = mount()
    await reconnect(t)
    pick('Moved')
    h.classifyFolder.mockReturnValue('same')
    await t.rt.chooseFolder()
    expect(t.s.status.value).toBe('locked')
    expect(t.s.step.value).toBe('unlock')
  })

  it('asks before using a folder with another vault or nothing in it', async () => {
    const t = mount()
    pick('Other')
    h.classifyFolder.mockReturnValue('other')
    await t.rt.chooseFolder()
    expect(t.s.choice.value).toEqual({ kind: 'other', folder: 'Other' })
    h.classifyFolder.mockReturnValue('empty')
    await t.rt.chooseFolder()
    expect(t.s.choice.value).toEqual({ kind: 'empty', folder: 'Other' })
  })

  it('sets a new folder up: its password when it holds a vault, a new vault otherwise', async () => {
    const t = mount()
    pick('New')
    h.inspectFolder.mockResolvedValue({ kind: 'vault' })
    await t.rt.chooseFolder()
    expect(t.s.step.value).toBe('unlock')
    expect(t.s.pendingKind.value).toBe('folder')
    h.inspectFolder.mockResolvedValue({ kind: 'empty' })
    await t.rt.chooseFolder()
    expect(t.s.step.value).toBe('create')
    expect(t.s.pendingFolder.value).toBe('New')
  })

  it('reads the vault id of a folder from its info file', async () => {
    const t = mount()
    pick('New')
    h.inspectFolder.mockImplementationOnce(async (_d: unknown, idOf: (b: Uint8Array) => string | null) => {
      expect(idOf(new TextEncoder().encode('{"vaultId":"abc"}'))).toBe('abc')
      expect(idOf(new TextEncoder().encode('{}'))).toBeNull()
      return { kind: 'empty' }
    })
    await t.rt.chooseFolder()
    expect(h.inspectFolder).toHaveBeenCalled()
  })

  it('reports a folder that cannot be read', async () => {
    const t = mount()
    pick()
    h.inspectFolder.mockRejectedValueOnce(new Error('x'))
    await t.rt.chooseFolder()
    expect(t.s.error.value).toBe('sync.error.target')
    expect(t.s.busy.value).toBe(false)
  })

  async function other(t: ReturnType<typeof mount>) {
    pick('Other')
    h.classifyFolder.mockReturnValue('other')
    await t.rt.chooseFolder()
  }

  it('uses the vault of the other folder', async () => {
    const t = mount()
    await t.rt.useFolderVault()
    await other(t)
    h.inspectFolder.mockResolvedValueOnce({ kind: 'vault' })
    await t.rt.useFolderVault()
    expect(t.s.choice.value).toBeNull()
    expect(t.s.step.value).toBe('unlock')
  })

  it('reports a failure of using the other vault', async () => {
    const t = mount()
    await other(t)
    h.inspectFolder.mockRejectedValueOnce(new Error('x'))
    await t.rt.useFolderVault()
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('creates a new vault in a subfolder of the picked one', async () => {
    const t = mount()
    await t.rt.createVaultHere()
    await other(t)
    await t.rt.createVaultHere()
    expect(t.s.pendingFolder.value).toBe('Other/RetroBoard-vault')
    expect(t.s.step.value).toBe('create')
  })

  it('reports a subfolder that cannot be made', async () => {
    const t = mount()
    const bad = dir('Bad')
    bad.getDirectoryHandle.mockRejectedValue(new Error('x'))
    h.pickFolder.mockResolvedValue({ kind: 'picked', handle: bad })
    h.classifyFolder.mockReturnValue('other')
    await t.rt.chooseFolder()
    await t.rt.createVaultHere()
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('copies the vault into an empty folder', async () => {
    const t = mount()
    await t.rt.copyVaultHere()
    await openFolder(t)
    pick('Empty')
    h.classifyFolder.mockReturnValue('empty')
    await t.rt.chooseFolder()
    await t.rt.copyVaultHere()
    expect(h.copyVault).toHaveBeenCalled()
    expect(t.s.choice.value).toBeNull()
    expect(t.s.connection.value.folderName).toBe('Empty')
  })

  it('reports a copy that fails', async () => {
    const t = mount()
    await openFolder(t)
    pick('Empty')
    h.classifyFolder.mockReturnValue('empty')
    await t.rt.chooseFolder()
    h.copyVault.mockRejectedValueOnce(new Error('x'))
    await t.rt.copyVaultHere()
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('cancels the choice, keeping the picked folder only when nothing is connected', async () => {
    const t = mount()
    await other(t)
    t.rt.cancelChoice()
    expect(t.s.choice.value).toBeNull()
    const u = mount()
    await openFolder(u)
    pick('Empty')
    h.classifyFolder.mockReturnValue('empty')
    await u.rt.chooseFolder()
    u.rt.cancelChoice()
    await u.rt.copyVaultHere()
    expect(h.copyVault).not.toHaveBeenCalled()
    vi.clearAllMocks()
  })
})
