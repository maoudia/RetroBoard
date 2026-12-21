import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

const ports = {
  file: { save: vi.fn() },
  clipboard: { writeText: vi.fn(async () => {}), writeRich: vi.fn(async () => {}) as unknown },
}
const created: unknown[] = []
vi.mock('../app/utils/export-action', () => ({
  createExportActions: (...args: unknown[]) => {
    created.push(args)
    return { args }
  },
}))
const join = vi.hoisted(() => ({ open: vi.fn(), create: vi.fn() }))
vi.mock('../app/adapters/join-channel', () => ({ openJoinChannel: join.open }))
vi.mock('../app/utils/join-flow', () => ({ createJoiner: join.create }))

beforeAll(async () => {
  await nuxtEnv()
})
beforeEach(() => {
  created.length = 0
  vi.stubGlobal('useNuxtApp', () => ({ $ports: ports }))
  vi.stubGlobal('useT', () => ({ t: (k: string, p?: unknown) => `${k}${p ? JSON.stringify(p) : ''}` }))
  vi.stubGlobal('useToasts', () => ({ push: vi.fn() }))
})

describe('useShareText', () => {
  it('sets the title, and the description only when there is one', async () => {
    const useHead = vi.fn()
    vi.stubGlobal('useHead', useHead)
    const { useShareText } = await import('../app/composables/useShareText')
    useShareText('T')
    useShareText('T', 'D')
    expect(useHead.mock.calls[0][0].meta).toEqual([{ property: 'og:title', content: 'T' }])
    expect(useHead.mock.calls[1][0].meta).toEqual([
      { property: 'og:title', content: 'T' },
      { property: 'og:description', content: 'D' },
    ])
  })
})

describe('useAttentionDigest', () => {
  it('shows the lines and clears them on dismiss', async () => {
    const { useAttentionDigest } = await import('../app/composables/useAttentionDigest')
    const d = useAttentionDigest()
    d.show([{ category: 'note' as never, count: 2 }])
    expect(useAttentionDigest().lines.value).toHaveLength(1)
    d.dismiss()
    expect(d.lines.value).toEqual([])
  })
})

describe('useExportAction', () => {
  it('wires the file and clipboard ports and the words', async () => {
    const { useExportAction } = await import('../app/composables/useExportAction')
    useExportAction()
    const [p, , w] = created[0] as [Record<string, (...a: unknown[]) => unknown>, unknown, Record<string, unknown>]
    p.save('a.txt', 'x', 'text/plain')
    p.writeText('hi')
    p.writeRich('<b>', 'b')
    expect(ports.file.save).toHaveBeenCalledWith('a.txt', 'x', 'text/plain')
    expect(ports.clipboard.writeText).toHaveBeenCalledWith('hi')
    expect(ports.clipboard.writeRich).toHaveBeenCalledWith('<b>', 'b')
    expect((w.saved as (n: string) => string)('f')).toContain('exportAction.saved')
    expect([w.saveFailed, w.copied, w.copyFailed, w.weakPassphrase].every((s) => typeof s === 'string')).toBe(true)
  })

  it('leaves out the rich clipboard when the port has none', async () => {
    const rich = ports.clipboard.writeRich
    ports.clipboard.writeRich = undefined
    const { useExportAction } = await import('../app/composables/useExportAction')
    useExportAction()
    ports.clipboard.writeRich = rich
    expect((created[0] as [Record<string, unknown>])[0].writeRich).toBeUndefined()
  })
})

describe('useJoinByCode', () => {
  it('opens the channel on the relay url, or an empty one, and exposes the joiner', async () => {
    const joiner = { join: vi.fn(), cancel: vi.fn() }
    join.create.mockReturnValue(joiner)
    const { useJoinByCode } = await import('../app/composables/useJoinByCode')
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { wsUrl: 'wss://r' } }))
    const a = useJoinByCode()
    expect(a.state.value).toBe('idle')
    expect(a.join).toBe(joiner.join)
    const deps = join.create.mock.calls[0][0]
    expect(deps.origin).toBe(import.meta.client ? window.location.origin : '')
    deps.openChannel('code', {})
    expect(join.open).toHaveBeenLastCalledWith('code', 'wss://r', {})
    vi.stubGlobal('useRuntimeConfig', () => ({ public: {} }))
    useJoinByCode()
    join.create.mock.calls[1][0].openChannel('c2', {})
    expect(join.open).toHaveBeenLastCalledWith('c2', '', {})
  })
})
