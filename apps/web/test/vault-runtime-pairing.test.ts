// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { d, h, mount, openFolder, reconnect, useHarness } from './vault-runtime-harness'

useHarness()

describe('vault-runtime pairing', () => {
  it('gives a paired device nothing before the vault is open', async () => {
    const t = mount()
    expect(await t.rt.pairingHost()).toBeNull()
    await reconnect(t)
    expect(await t.rt.pairingHost()).toBeNull()
  })

  it('gives a paired device the target and the key, and takes its objects in', async () => {
    const t = mount()
    await openFolder(t)
    const host = (await t.rt.pairingHost())!
    expect(host.target).toBe(d.target)
    expect(host.grant).toEqual({ vaultId: 'v1', key: 'AQID', kind: 'folder', name: 'Kept' })
    d.sched.trigger.mockClear()
    host.merged()
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })

  it('has no target to give when the provider has none', async () => {
    const t = mount()
    await openFolder(t)
    t.s.connection.value = { ...t.s.connection.value, kind: 'onedrive' }
    expect(await t.rt.pairingHost()).toBeNull()
  })

  it('has no folder to give when none is kept', async () => {
    const t = mount()
    t.s.pendingKind.value = 'github'
    await t.rt.unlock({ password: 'pw' })
    t.s.connection.value = { ...t.s.connection.value, kind: 'folder' }
    expect(await t.rt.pairingHost()).toBeNull()
  })

  it('refuses a copy of another vault', async () => {
    const t = mount()
    await reconnect(t)
    expect(await t.rt.adoptPaired(d.target, 'AQID', 'other')).toBe(false)
    expect(t.s.error.value).toBe('sync.error.otherVault')
  })

  it('refuses a key that is not one', async () => {
    const t = mount()
    expect(await t.rt.adoptPaired(d.target, '***', 'v1')).toBe(false)
    expect(h.unlockVault).not.toHaveBeenCalled()
  })

  it('merges the copy a paired device received', async () => {
    const t = mount()
    d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    expect(await t.rt.adoptPaired(d.target, 'AQID', 'v1')).toBe(true)
    expect(d.kit.adopt).toHaveBeenCalledWith({ vaultId: 'v1' }, new Uint8Array([1, 2, 3]))
    expect(t.s.error.value).toBeNull()
  })

  it('refuses a copy it cannot read, that is of another vault or that is too new', async () => {
    const t = mount()
    d.target.get.mockResolvedValueOnce(null)
    expect(await t.rt.adoptPaired(d.target, 'AQID', 'v1')).toBe(false)
    expect(t.s.error.value).toBe('sync.error.unreadable')
    d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    d.kit.parseInfo.mockReturnValueOnce({ vaultId: 'other' })
    await t.rt.adoptPaired(d.target, 'AQID', 'v1')
    expect(t.s.error.value).toBe('sync.error.unreadable')
    d.kit.tooNew.mockReturnValueOnce(true)
    await t.rt.adoptPaired(d.target, 'AQID', 'v1')
    expect(t.s.error.value).toBe('sync.error.unreadable')
    expect(h.syncVault).not.toHaveBeenCalled()
  })

  it('reports a copy that fails to open', async () => {
    const t = mount()
    d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    d.kit.adopt.mockRejectedValueOnce(new Error('x'))
    expect(await t.rt.adoptPaired(d.target, 'AQID', 'v1')).toBe(false)
    expect(t.s.error.value).toBe('sync.error.target')
  })
})
