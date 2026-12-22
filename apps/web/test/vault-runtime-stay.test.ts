// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { d, h, makeVault, mount, openFolder, reconnect, useHarness } from './vault-runtime-harness'

useHarness()

describe('vault-runtime stay unlocked', () => {
  it('keeps the key sealed on this device, and forgets it', async () => {
    const t = mount()
    await openFolder(t)
    await t.rt.setStayUnlocked(true)
    expect(d.mem.get('stay-unlocked')).toEqual({ vaultId: 'v1', sealed: 'sealed:AQID' })
    expect(t.s.stayUnlocked.value).toBe(true)
    await t.rt.setStayUnlocked(false)
    expect(d.mem.has('stay-unlocked')).toBe(false)
    expect(t.s.stayUnlocked.value).toBe(false)
  })

  it('keeps nothing without a state or a vault key', async () => {
    const none = mount()
    h.createSyncStateStore.mockImplementation(() => {
      throw new Error('x')
    })
    await none.rt.setStayUnlocked(true)
    h.createSyncStateStore.mockImplementation(() => d.store)
    const t = mount()
    await t.rt.setStayUnlocked(true)
    d.vault = makeVault({ exportKey: undefined })
    await openFolder(t)
    await t.rt.setStayUnlocked(true)
    expect(d.mem.has('stay-unlocked')).toBe(false)
  })

  const stored = (over: Record<string, unknown> = {}) =>
    d.mem.set('stay-unlocked', { vaultId: 'v1', sealed: 'sealed:AQID', ...over })

  it('opens the vault again after a reload', async () => {
    stored()
    const t = mount()
    d.kit.parseInfo.mockReturnValue({ vaultId: 'v1' })
    d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    await reconnect(t)
    expect(t.s.unlocked.value).toBe(true)
    expect(t.s.stayUnlocked.value).toBe(true)
    expect(t.s.step.value).toBe('ready')
    expect(d.kit.adopt).toHaveBeenCalled()
  })

  it('waits for the acknowledgement of the recovery key', async () => {
    stored()
    const t = mount()
    d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    await reconnect(t, { acknowledged: false })
    expect(t.s.unlocked.value).toBe(true)
    expect(t.s.step.value).toBe('unlock')
  })

  it('stays locked when what was kept does not fit', async () => {
    d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    const cases: Array<() => void> = [
      () => stored({ vaultId: 'other' }),
      () => stored({ sealed: 'plain' }),
      () => stored({ sealed: 'sealed:***' }),
      () => {
        stored()
        d.target.get.mockResolvedValue(null)
      },
      () => {
        stored()
        d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
        d.kit.parseInfo.mockReturnValue({ vaultId: 'other' })
      },
      () => {
        stored()
        d.kit.parseInfo.mockReturnValue({ vaultId: 'v1' })
        d.kit.tooNew.mockReturnValue(true)
      },
      () => {
        stored()
        d.kit.tooNew.mockReturnValue(false)
        d.kit.adopt.mockRejectedValue(new Error('x'))
      },
    ]
    for (const prepare of cases) {
      prepare()
      const t = mount()
      await reconnect(t)
      expect(t.s.unlocked.value).toBe(false)
      d.mem.delete('stay-unlocked')
      d.kit.parseInfo.mockReturnValue({ vaultId: 'v1' })
      d.kit.tooNew.mockReturnValue(false)
      d.kit.adopt.mockImplementation(async () => d.vault)
      d.target.get.mockResolvedValue({ bytes: new Uint8Array() })
    }
  })
})
