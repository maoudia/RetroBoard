// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { VaultFileError } from '@retroboard/sync'
import { d, h, mount, openFolder, reconnect, useHarness } from './vault-runtime-harness'

useHarness()

describe('vault-runtime export a file', () => {
  it('saves nothing without a connection', async () => {
    const t = mount()
    expect(await t.rt.exportFile()).toBeNull()
  })

  it('saves the sealed vault as a file and remembers the backup', async () => {
    const t = mount()
    await reconnect(t)
    h.saveVaultFile.mockResolvedValueOnce('saved')
    expect(await t.rt.exportFile()).toBe('saved')
    expect(h.rememberBackup).toHaveBeenCalled()
    expect(t.s.lastBackup.value).toBe(42)
    expect(t.s.fileDone.value).toBe('saved')
    expect(t.s.busy.value).toBe(false)
  })

  it('says nothing when the person cancels the save', async () => {
    const t = mount()
    await reconnect(t)
    h.saveVaultFile.mockResolvedValueOnce('cancelled')
    expect(await t.rt.exportFile()).toBe('cancelled')
    expect(h.rememberBackup).not.toHaveBeenCalled()
    expect(t.s.fileDone.value).toBeNull()
  })

  it('tells a file error by its code and any other failure as the target', async () => {
    const t = mount()
    await reconnect(t)
    h.buildVaultFile.mockRejectedValueOnce(new VaultFileError('too-large'))
    expect(await t.rt.exportFile()).toBeNull()
    expect(t.s.error.value).toBe('sync.error.file.large')
    h.buildVaultFile.mockRejectedValueOnce(new Error('x'))
    await t.rt.exportFile()
    expect(t.s.error.value).toBe('sync.error.target')
  })
})

describe('vault-runtime choose and merge a file', () => {
  it('checks a chosen file, against the connected vault when there is one', () => {
    const t = mount()
    const bytes = new Uint8Array([1])
    expect(t.rt.chooseFile(bytes)).toBe(true)
    expect(h.readVaultFile).toHaveBeenCalledWith(bytes, {})
    expect(t.s.fileReady.value).toBe(true)
  })

  it('passes the vault id of the connection', async () => {
    const t = mount()
    await reconnect(t)
    t.rt.chooseFile(new Uint8Array([1]))
    expect(h.readVaultFile.mock.calls[0]![1]).toEqual({ expectVaultId: 'v1' })
  })

  it('refuses a damaged or foreign file', () => {
    const t = mount()
    h.readVaultFile.mockImplementationOnce(() => {
      throw new VaultFileError('wrong-vault')
    })
    expect(t.rt.chooseFile(new Uint8Array())).toBe(false)
    expect(t.s.error.value).toBe('sync.error.file.foreign')
    h.readVaultFile.mockImplementationOnce(() => {
      throw new Error('x')
    })
    expect(t.rt.chooseFile(new Uint8Array())).toBe(false)
    expect(t.s.error.value).toBe('sync.error.file.damaged')
    expect(t.s.fileReady.value).toBe(false)
  })

  it('forgets a chosen file', async () => {
    const t = mount()
    t.rt.chooseFile(new Uint8Array())
    t.rt.cancelFile()
    expect(t.s.fileReady.value).toBe(false)
    expect(await t.rt.openFile({ password: 'pw' })).toBe(false)
  })

  const choose = (t: ReturnType<typeof mount>) => {
    h.openVaultFile.mockResolvedValue({ target: d.target })
    t.rt.chooseFile(new Uint8Array([1]))
  }

  it('merges the file into the local data, with the boards of the library', async () => {
    const t = mount()
    t.stores.library.read.mockResolvedValue({ b1: {} })
    await openFolder(t)
    choose(t)
    d.sched.trigger.mockClear()
    expect(await t.rt.openFile({ password: 'pw' })).toBe(true)
    expect(t.s.fileDone.value).toBe('opened')
    expect(t.s.fileReady.value).toBe(false)
    expect(h.syncVault).toHaveBeenCalledTimes(2)
    expect(h.syncVault.mock.calls[1]![2]).toEqual({ open: ['board:b1'] })
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
    expect(h.openVaultFile).toHaveBeenCalledWith(expect.anything(), 'v1')
  })

  it('merges into a device that is not connected, with the memory of its own', async () => {
    const t = mount()
    choose(t)
    h.syncVault.mockResolvedValue({ status: 'waiting-for-file' })
    expect(await t.rt.openFile({ recoveryKey: 'k' })).toBe(true)
    expect(h.syncVault).toHaveBeenCalledTimes(1)
    const { memory } = d.kitOpts
    expect(await memory.load()).toBeNull()
    await memory.save({ seen: 2 })
    expect(await memory.load()).toEqual({ seen: 2 })
    expect(h.openVaultFile).toHaveBeenCalledWith(expect.anything(), undefined)
  })

  it('tells why the file did not open', async () => {
    const t = mount()
    choose(t)
    h.unlockVault.mockResolvedValueOnce({ ok: false, error: 'wrong-secret' })
    expect(await t.rt.openFile({ recoveryKey: 'k' })).toBe(false)
    expect(t.s.error.value).toBe('sync.error.wrongKey')
    h.unlockVault.mockResolvedValueOnce({ ok: false, error: 'wrong-secret' })
    await t.rt.openFile({ password: 'pw' })
    expect(t.s.error.value).toBe('sync.error.wrong')
    h.unlockVault.mockResolvedValueOnce({ ok: false, error: 'unreadable' })
    await t.rt.openFile({ password: 'pw' })
    expect(t.s.error.value).toBe('sync.error.unreadable')
    expect(t.s.fileReady.value).toBe(true)
  })

  it('refuses a file whose first pass failed', async () => {
    const t = mount()
    choose(t)
    h.syncVault.mockResolvedValueOnce({ status: 'locked' })
    expect(await t.rt.openFile({ password: 'pw' })).toBe(false)
    expect(t.s.error.value).toBe('sync.error.file.damaged')
  })

  it('reports a file that cannot be opened', async () => {
    const t = mount()
    choose(t)
    h.openVaultFile.mockRejectedValueOnce(new VaultFileError('newer-version'))
    await t.rt.openFile({ password: 'pw' })
    expect(t.s.error.value).toBe('sync.error.file.newer')
    h.openVaultFile.mockRejectedValueOnce(new Error('x'))
    await t.rt.openFile({ password: 'pw' })
    expect(t.s.error.value).toBe('sync.error.target')
    expect(t.s.busy.value).toBe(false)
  })
})
