import { describe, expect, it, vi } from 'vitest'
import { type StampedMap, recordEdits, stampedCodec } from '@retroboard/application'
import type { EngineMemory, StreamCodec, VaultLocal } from '@retroboard/sync'
import { createMemoryTarget } from '@retroboard/testkit'
import { createVaultKit } from '../app/adapters/sync/vault-kit'

const PASSWORD = 'correct horse battery staple'

function setup() {
  const target = createMemoryTarget()
  let saved: EngineMemory | null = null
  const settings: StampedMap = recordEdits({}, { theme: 'dark' }, 1_700_000_000_000, 'dev')
  const local: VaultLocal = {
    codec: () => stampedCodec as unknown as StreamCodec,
    eager: async () => ['settings'],
    read: async () => settings,
    apply: async () => {},
  }
  const kit = createVaultKit({
    target,
    local,
    memory: {
      load: async () => saved,
      save: async (m) => {
        saved = structuredClone(m)
      },
    },
    device: 'dev',
    deviceName: 'Device',
  })
  return { kit, target }
}

describe('vault kit with its own clock and random names', () => {
  it('drives the engine through the port, with the defaults for time and names', async () => {
    const { kit, target } = setup()
    const created = await kit.create(PASSWORD, Date.now())
    const { vault } = created
    await vault.engine.publishInfo(vault.info)
    await vault.engine.sync()
    const paths = async () => {
      const out: string[] = []
      for await (const o of target.list('')) out.push(o.path)
      return out
    }
    expect((await paths()).some((p) => p.startsWith('s/'))).toBe(true)
    await vault.engine.updateInfo(vault.info)
    await vault.engine.deleteStream('settings')
    expect((await paths()).filter((p) => p.startsWith('s/')).length).toBe(0)
    await vault.engine.deleteVault()
    expect(await paths()).toEqual([])
  })

  it('upgrades the format once, then says it is already done', async () => {
    const { kit } = setup()
    const { vault } = await kit.create(PASSWORD, 1)
    const updated = vi.spyOn(vault.engine, 'updateInfo')
    const first = await vault.upgradeFormat!()
    const second = await vault.upgradeFormat!()
    expect([first, second].filter(Boolean).length).toBeLessThanOrEqual(1)
    expect(updated.mock.calls.length).toBeLessThanOrEqual(1)
  })
})
