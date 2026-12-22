// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import {
  d,
  dir,
  h,
  makeVault,
  mount,
  openFolder,
  reconnect,
  SYNC_FLAG,
  useHarness,
  type Mounted,
} from './vault-runtime-harness'

useHarness()

/** A folder picked for a new vault: the setup waits for a password. */
async function pickNew(t: Mounted, kind: 'empty' | 'vault' = 'empty') {
  h.pickFolder.mockResolvedValue({ kind: 'picked', handle: dir('New') })
  h.inspectFolder.mockResolvedValue({ kind })
  await t.rt.chooseFolder()
}

describe('vault-runtime create', () => {
  it('does nothing without a place to create in', async () => {
    const t = mount()
    await t.rt.create('pw')
    t.s.pendingKind.value = 'folder'
    await t.rt.create('pw')
    expect(h.createVault).not.toHaveBeenCalled()
  })

  it('creates a vault in the picked folder and shows its recovery key', async () => {
    const t = mount()
    await pickNew(t)
    await t.rt.create('pw')
    expect(t.s.step.value).toBe('recovery')
    expect(t.s.unlocked.value).toBe(true)
    expect(t.s.recoveryMode.value).toBe('first')
    expect(t.s.connection.value).toMatchObject({ kind: 'folder', folderName: 'New', acknowledged: false })
    expect(d.mem.get('handle')).toBeTruthy()
    expect(t.s.oldFormat.value).toBe(false)
  })

  it('names the place of a OneDrive or a remote vault', async () => {
    const a = mount()
    a.s.onedrive.value = { clientId: 'c' }
    a.s.pendingKind.value = 'onedrive'
    await a.rt.create('pw')
    expect(a.s.connection.value.folderName).toBe('Apps/RetroBoard')
    const b = mount()
    b.s.pendingKind.value = 'github'
    b.s.pendingFolder.value = 'org/repo'
    await b.rt.create('pw')
    expect(b.s.connection.value).toMatchObject({ kind: 'github', folderName: 'org/repo' })
    expect(d.mem.has('handle')).toBe(false)
  })

  it('reports a vault that exists, a target that refuses, and a crash', async () => {
    const t = mount()
    await pickNew(t)
    h.createVault.mockResolvedValueOnce({ ok: false, error: 'vault-exists' })
    await t.rt.create('pw')
    expect(t.s.error.value).toBe('sync.error.exists')
    h.createVault.mockResolvedValueOnce({ ok: false, error: 'other' })
    await t.rt.create('pw')
    expect(t.s.error.value).toBe('sync.error.target')
    h.createVault.mockRejectedValueOnce(new Error('x'))
    await t.rt.create('pw')
    expect(t.s.error.value).toBe('sync.error.target')
    expect(t.s.busy.value).toBe(false)
  })

  it('works with an empty device name outside the browser, and without a state for a remote', async () => {
    ;(globalThis as { __client?: boolean }).__client = false
    const t = mount()
    ;(globalThis as { __client?: boolean }).__client = true
    t.s.pendingKind.value = 'github'
    await t.rt.create('pw')
    expect(d.kitOpts.device).toBe('')
    h.createSyncStateStore.mockImplementation(() => {
      throw new Error('x')
    })
    const u = mount()
    u.s.pendingKind.value = 'github'
    await u.rt.create('pw')
    expect(u.s.error.value).toBe('sync.error.target')
  })

  it('reports a provider with no target', async () => {
    const t = mount()
    t.s.pendingKind.value = 'onedrive'
    await t.rt.create('pw')
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('runs the derivation in a worker once, and in the page when the worker cannot start', async () => {
    const t = mount()
    await pickNew(t)
    await t.rt.create('pw')
    await t.rt.create('pw')
    expect(h.installKdfWorker).toHaveBeenCalledTimes(1)
    const u = mount()
    h.installKdfWorker.mockImplementationOnce(() => {
      throw new Error('no worker')
    })
    await pickNew(u)
    await u.rt.create('pw')
    expect(u.s.step.value).toBe('recovery')
    vi.stubGlobal('Worker', undefined)
    const v = mount()
    h.installKdfWorker.mockClear()
    await pickNew(v)
    await v.rt.create('pw')
    expect(h.installKdfWorker).not.toHaveBeenCalled()
  })

  it('names the device after the platform of the browser', async () => {
    const t = mount()
    await pickNew(t)
    await t.rt.create('pw')
    expect(d.kitOpts.deviceName).toBe(navigator.platform.slice(0, 40) || 'Browser')
    vi.stubGlobal('navigator', { userAgentData: { platform: 'Pixel' } })
    await t.rt.create('pw')
    expect(d.kitOpts.deviceName).toBe('Pixel')
    vi.stubGlobal('navigator', {})
    await t.rt.create('pw')
    expect(d.kitOpts.deviceName).toBe('Browser')
    vi.unstubAllGlobals()
  })
})

describe('vault-runtime unlock', () => {
  it('stays closed without a place to open', async () => {
    const t = mount()
    await t.rt.unlock({ password: 'pw' })
    expect(h.unlockVault).not.toHaveBeenCalled()
    expect(t.s.error.value).toBeNull()
  })

  it('tells why a vault did not open', async () => {
    const t = mount()
    await pickNew(t, 'vault')
    const cases: Array<[string, string, object?]> = [
      ['wrong-secret', 'sync.error.wrong'],
      ['wrong-secret', 'sync.error.wrongKey', { recoveryKey: 'k' }],
      ['malformed-key', 'sync.error.key'],
      ['no-vault', 'sync.error.none'],
      ['unreadable', 'sync.error.unreadable'],
      ['newer-reader', 'sync.error.newer'],
      ['else', 'sync.error.target'],
    ]
    for (const [error, want, secret] of cases) {
      h.unlockVault.mockResolvedValueOnce({ ok: false, error })
      await t.rt.unlock((secret ?? { password: 'pw' }) as never)
      expect(t.s.error.value).toBe(want)
    }
    h.unlockVault.mockRejectedValueOnce(new Error('x'))
    await t.rt.unlock({ password: 'pw' })
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('connects a vault found in a new folder, and starts syncing', async () => {
    const t = mount()
    await pickNew(t, 'vault')
    await t.rt.unlock({ password: 'pw' })
    expect(t.s.connection.value).toMatchObject({ kind: 'folder', acknowledged: true, folderName: 'New' })
    expect(t.s.step.value).toBe('ready')
    expect(d.sched.start).toHaveBeenCalled()
  })

  it('connects a vault whose folder was kept without its connection', async () => {
    const t = mount()
    localStorage.setItem(SYNC_FLAG, 'true')
    d.mem.set('handle', dir('Kept'))
    await t.rt.init()
    await t.rt.unlock({ password: 'pw' })
    expect(t.s.connection.value).toMatchObject({ kind: 'folder', folderName: '' })
  })

  it('connects a vault of a remote service', async () => {
    const t = mount()
    t.s.pendingKind.value = 'github'
    t.s.pendingFolder.value = 'org/repo'
    await t.rt.unlock({ password: 'pw' })
    expect(t.s.connection.value).toMatchObject({ kind: 'github', folderName: 'org/repo' })
    expect(d.mem.has('handle')).toBe(false)
  })

  it('refuses the folder of another vault', async () => {
    const t = mount()
    await reconnect(t, { vaultId: 'other' })
    await t.rt.unlock({ password: 'pw' })
    expect(t.s.error.value).toBe('sync.error.otherVault')
    expect(t.s.unlocked.value).toBe(false)
  })

  it('shows a new recovery key when the first one was never confirmed', async () => {
    const t = mount()
    await reconnect(t, { acknowledged: false })
    await t.rt.unlock({ password: 'pw' })
    expect(t.s.step.value).toBe('recovery')
    expect(t.s.recoveryKey.value).toEqual({ words: 'rk' })
    expect(d.sched.start).not.toHaveBeenCalled()
  })

  it('flags a vault of the first object format, and upgrades it on request', async () => {
    d.vault = makeVault({ info: { vaultId: 'v1', version: 1 } })
    const t = mount()
    await openFolder(t)
    expect(t.s.oldFormat.value).toBe(true)
    d.vault.upgradeFormat.mockImplementation(async () => {
      d.vault.info.version = 2
    })
    await t.rt.upgradeVault()
    expect(t.s.oldFormat.value).toBe(false)
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })

  it('reports an upgrade that fails, and ignores a vault that cannot upgrade', async () => {
    d.vault = makeVault({ info: { vaultId: 'v1', version: 1 }, upgradeFormat: undefined })
    const t = mount()
    await t.rt.upgradeVault()
    await openFolder(t)
    await t.rt.upgradeVault()
    expect(t.s.oldFormat.value).toBe(false)
    d.vault.upgradeFormat = vi.fn().mockRejectedValue(new Error('x'))
    await t.rt.upgradeVault()
    expect(t.s.error.value).toBe('sync.error.target')
    expect(t.s.busy.value).toBe(false)
  })

  it('acknowledges the first recovery key, then the replacement one', async () => {
    const t = mount()
    await reconnect(t, { acknowledged: false })
    await t.rt.unlock({ password: 'pw' })
    await t.rt.acknowledge()
    expect(t.s.recoveryKey.value).toBeNull()
    expect(t.s.connection.value.acknowledged).toBe(true)
    expect(t.s.step.value).toBe('ready')
    t.s.recoveryMode.value = 'again'
    await t.rt.acknowledge()
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
    const none = mount()
    await none.rt.acknowledge()
    expect(none.s.step.value).toBe('ready')
  })

  it('issues another recovery key after the password is typed again', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.reissueRecoveryKey('pw')
    expect(t.s.recoveryMode.value).toBe('again')
    expect(t.s.step.value).toBe('recovery')
    h.unlockVault.mockResolvedValueOnce({ ok: false, error: 'wrong-secret' })
    await t.rt.reissueRecoveryKey('bad')
    expect(t.s.error.value).toBe('sync.error.wrong')
    h.unlockVault.mockRejectedValueOnce(new Error('x'))
    await t.rt.reissueRecoveryKey('pw')
    expect(t.s.error.value).toBe('sync.error.target')
  })
})
