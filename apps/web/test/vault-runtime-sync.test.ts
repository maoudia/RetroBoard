// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { libraryCodec, stampedCodec, workspaceCodec } from '@retroboard/application'
import { boardCodec } from '@retroboard/sync'
import { d, h, makeVault, mount, openFolder, reconnect, SYNC_FLAG, useHarness } from './vault-runtime-harness'

useHarness()

const localOf = () => d.kitOpts.local

describe('vault-runtime local side of the engine', () => {
  it('picks the codec of each stream and lists what is read at once', async () => {
    const t = mount()
    await openFolder(t)
    const local = localOf()
    expect(local.codec('board:b1')).toBe(boardCodec)
    expect(local.codec('library')).toBe(libraryCodec)
    expect(local.codec('workspace')).toBe(workspaceCodec)
    expect(local.codec('settings')).toBe(stampedCodec)
    expect(await local.eager()).toEqual(['library', 'settings', 'identity', 'workspace', 'board:kept'])
  })

  it('reads each stream', async () => {
    const t = mount()
    await openFolder(t)
    const local = localOf()
    t.replica.load.mockResolvedValueOnce(['e'])
    expect(await local.read('board:b1')).toEqual(['e'])
    expect(t.replica.load).toHaveBeenCalledWith('b1')
    expect(await local.read('library')).toEqual({})
    expect(await local.read('settings')).toBe('settings')
    expect(await local.read('identity')).toBe('identity')
    expect(await local.read('workspace')).toBe('workspace')
    const bare = mount({ replica: null })
    await openFolder(bare)
    expect(await localOf().read('board:b1')).toEqual([])
  })

  it('applies what came from another device to each stream', async () => {
    const t = mount()
    await openFolder(t)
    const local = localOf()
    await local.apply('board:b1', [])
    expect(t.replica.append).toHaveBeenCalledWith('b1', [])
    await local.apply('library', { l: 1 })
    expect(t.stores.library.mergeRemote).toHaveBeenCalledWith({ l: 1 })
    await local.apply('settings', { s: 1 })
    expect(d.synced.applySettings).toHaveBeenCalledWith({ s: 1 })
    await local.apply('identity', { i: 1 })
    expect(d.synced.applyIdentity).toHaveBeenCalledWith({ i: 1 })
    await local.apply('workspace', { w: 1 })
    expect(d.synced.applyWorkspace).toHaveBeenCalledWith({ w: 1 })
    const bare = mount({ replica: null })
    await openFolder(bare)
    await localOf().apply('board:b1', [])
  })

  it('keeps the memory of the engine in the connection state', async () => {
    const t = mount()
    await openFolder(t)
    const { memory } = d.kitOpts
    expect(await memory.load()).toBeNull()
    await memory.save({ seen: 1 })
    expect(await memory.load()).toEqual({ seen: 1 })
  })
})

describe('vault-runtime sync', () => {
  it('runs a pass with the boards asked for, and reports the devices', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.fetchBoard('b1')
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
    h.syncVault.mockResolvedValue({ status: 'synced', report: { devices: [{ id: 'd' }] } })
    expect(await d.schedOpts.run()).toMatchObject({ status: 'synced' })
    expect(h.syncVault.mock.calls.at(-1)![2]).toEqual({ open: ['board:b1'] })
    expect(t.s.devices.value).toEqual([{ id: 'd' }])
    h.syncVault.mockResolvedValue({ status: 'synced' })
    await d.schedOpts.run()
    expect(h.syncVault.mock.calls.at(-1)![2]).toBeUndefined()
  })

  it('is locked without a vault, and has nothing to trigger without a scheduler', async () => {
    const t = mount()
    await t.rt.fetchBoard('b1')
    await t.rt.syncNow()
    expect(h.createVaultScheduler).not.toHaveBeenCalled()
    await reconnect(t, { acknowledged: false })
    await t.rt.unlock({ password: 'pw' })
    await t.rt.fetchBoard('b1')
    expect(d.sched.trigger).not.toHaveBeenCalled()
  })

  it('runs a pass by hand when a scheduler is running', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.syncNow()
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })

  it('shows what the scheduler says', async () => {
    const t = mount()
    await openFolder(t)
    const { onState } = d.schedOpts
    onState({ status: 'synced', at: 5, outcome: { reason: 'r' } })
    expect([t.s.status.value, t.s.lastSyncAt.value, t.s.reason.value]).toEqual(['synced', 5, 'r'])
    onState({ status: 'waiting-for-file', at: 6 })
    expect(t.s.lastSyncAt.value).toBe(6)
    onState({ status: 'syncing', at: 7 })
    expect(t.s.lastSyncAt.value).toBe(6)
    onState({ status: 'synced' })
    expect(t.s.lastSyncAt.value).toBe(6)
    h.folderAccess.mockResolvedValue('prompt')
    onState({ status: 'allow-folder' })
    await vi.waitFor(() => expect(t.s.status.value).toBe('allow-folder'))
    h.folderAccess.mockResolvedValue('missing')
    onState({ status: 'folder-not-found' })
    await vi.waitFor(() => expect(t.s.status.value).toBe('folder-not-found'))
  })

  it('gives the scheduler the clock, the lock and the page', async () => {
    const t = mount({ boardOpen: true })
    await openFolder(t)
    const o = d.schedOpts
    expect(o.lockName).toBe('retroboard-vault-v1')
    expect(o.boardOpen()).toBe(true)
    expect(o.visible()).toBe(document.visibilityState === 'visible')
    o.clearTimer(o.setTimer(() => undefined, 10_000))
    expect(o.locks).toBe((navigator as { locks?: unknown }).locks)
  })

  it('has no lock manager without a navigator, and a placeholder lock name without a connection', async () => {
    const t = mount()
    vi.stubGlobal('navigator', undefined)
    await t.rt.acknowledge()
    vi.unstubAllGlobals()
    expect(d.schedOpts.locks).toBeUndefined()
    expect(d.schedOpts.lockName).toBe('retroboard-vault-x')
  })

  it('syncs on focus, online, visibility and local edits, and starts once', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.acknowledge()
    expect(h.createVaultScheduler).toHaveBeenCalledTimes(1)
    d.sched.trigger.mockClear()
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(d.sched.trigger.mock.calls.map((c: unknown[]) => c[0])).toEqual(['focus', 'online', 'visible', 'hidden'])
    t.stores.settings.s.a++
    await nextTick()
    expect(d.sched.trigger).toHaveBeenLastCalledWith('edit')
    vi.restoreAllMocks()
  })

  it('is locked when a pass runs after the vault was forgotten', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.forgetConnection()
    expect(await d.schedOpts.run()).toEqual({ status: 'locked' })
  })

  it('looks at the folder again when the scheduler needs access, and keeps an unlocked vault unlocked', async () => {
    const t = mount()
    await openFolder(t)
    h.folderAccess.mockClear()
    d.schedOpts.onState({ status: 'allow-folder' })
    await vi.waitFor(() => expect(h.folderAccess).toHaveBeenCalled())
    expect(t.s.step.value).toBe('ready')
    await t.rt.forgetConnection()
    d.schedOpts.onState({ status: 'folder-not-found' })
    await vi.waitFor(() => expect(t.s.status.value).toBe('folder-not-found'))
  })

  it('stops listening when everything is forgotten', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.forgetConnection()
    d.sched.trigger.mockClear()
    window.dispatchEvent(new Event('focus'))
    t.stores.settings.s.a++
    await nextTick()
    expect(d.sched.trigger).not.toHaveBeenCalled()
    expect(d.sched.stop).toHaveBeenCalled()
  })
})

describe('vault-runtime disconnect and forget', () => {
  it('forgets the board stream from the target, whatever happens', async () => {
    const t = mount()
    await t.rt.forgetBoardStream('b1')
    await openFolder(t)
    await t.rt.forgetBoardStream('b1')
    expect(d.vault.engine.deleteStream).toHaveBeenCalledWith('board:b1')
    d.vault.engine.deleteStream.mockRejectedValueOnce(new Error('x'))
    await t.rt.forgetBoardStream('b1')
  })

  it('clears the local state, whatever the sessions and the state do', async () => {
    const t = mount()
    await openFolder(t)
    t.s.onedrive.value = { clientId: 'c' }
    await t.rt.connectOnedrive('/back')
    await t.rt.signInRemote({} as never, '/back')
    d.session.forget.mockRejectedValue(new Error('x'))
    d.remote.forget.mockRejectedValue(new Error('x'))
    d.store.clear.mockRejectedValue(new Error('x'))
    await t.rt.forgetConnection()
    expect(t.s.connection.value).toBeNull()
    expect(t.s.step.value).toBe('idle')
    expect(t.s.status.value).toBe('off')
    expect(localStorage.getItem(SYNC_FLAG)).toBeNull()
    expect(d.session.forget).toHaveBeenCalled()
    expect(d.remote.forget).toHaveBeenCalled()
  })

  it('says unsupported when the browser cannot sync', async () => {
    const t = mount({ supported: false })
    await t.rt.forgetConnection()
    expect(t.s.status.value).toBe('unsupported')
  })

  it('disconnects without deleting files', async () => {
    const t = mount()
    await openFolder(t)
    expect(await t.rt.disconnect({ deleteFiles: false })).toBe(true)
    expect(h.disconnectAndForget.mock.calls[0]![1]).toMatchObject({ deleteFiles: false })
    expect(t.s.busy.value).toBe(false)
  })

  it('deletes the files after the password is typed again', async () => {
    const t = mount()
    await openFolder(t)
    d.vault = makeVault()
    h.unlockVault.mockResolvedValueOnce({ ok: false, error: 'wrong-secret' })
    expect(await t.rt.disconnect({ deleteFiles: true, password: 'bad' })).toBe(false)
    expect(t.s.error.value).toBe('sync.error.wrong')
    expect(await t.rt.disconnect({ deleteFiles: true, password: 'pw' })).toBe(true)
  })

  it('needs an open vault to delete the files', async () => {
    const t = mount()
    expect(await t.rt.disconnect({ deleteFiles: true })).toBe(false)
    await openFolder(t)
    expect(await t.rt.disconnect({ deleteFiles: true })).toBe(true)
  })

  it('reports files that could not be deleted', async () => {
    const t = mount()
    h.disconnectAndForget.mockResolvedValueOnce({ ok: false })
    expect(await t.rt.disconnect({ deleteFiles: false })).toBe(false)
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('goes back to the start of the setup, unless connected', async () => {
    const t = mount()
    t.s.pendingKind.value = 'folder'
    t.s.pendingFolder.value = 'F'
    t.s.error.value = 'sync.error.wrong'
    t.s.step.value = 'create'
    t.rt.cancelSetup()
    expect([t.s.pendingKind.value, t.s.pendingFolder.value, t.s.error.value, t.s.step.value]).toEqual([
      null,
      '',
      null,
      'idle',
    ])
    await reconnect(t)
    t.s.step.value = 'unlock'
    t.rt.cancelSetup()
    expect(t.s.step.value).toBe('unlock')
  })
})
