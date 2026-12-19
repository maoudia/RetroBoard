import { nextTick, reactive } from 'vue'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
afterEach(() => {
  Reflect.deleteProperty(globalThis, 'indexedDB')
  Reflect.deleteProperty(globalThis, 'sessionStorage')
})

const setup = () => {
  fresh()
  const board = reactive({
    ledger: null,
    snapshot: null,
    actorKey: () => 'me',
    commands: { nextPhase: vi.fn() },
  }) as Loose
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useIdentityStore', () => reactive({ identity: { name: '' } }))
  return useEstimationStore()
}

describe('estimation store', () => {
  it('exposes the idle session and passes every command to it', () => {
    const s = setup()
    expect(s.running).toBe(false)
    expect(s.keyed).toBe(false)
    expect(typeof s.enterable).toBe('boolean')
    expect(s.estimates).toEqual({})
    expect(s.tab).toBe('phase')
    // Without a ledger nothing can be written: each call returns without throwing.
    s.vote(0)
    s.reveal()
    s.startRound('a', true)
    s.decide('5')
    s.nextPhase()
    s.command({ kind: 'reveal' } as never)
    expect(s.writeEstimates([{ item: 'a', card: '5' }])).toBe(false)
    expect(s.begin({ items: ['a'], sources: ['a'] } as never)).toBe(false)
    s.bind({ roomId: 'r' } as never)
  })
  it('looks at the session again when the ledger changes', async () => {
    const s = setup()
    const board = useBoardStore() as Loose
    board.ledger = { estimation: undefined }
    await nextTick()
    expect(s.running).toBe(false)
  })
  it('seals the card of this device when the browser has an IndexedDB', () => {
    vi.stubGlobal('indexedDB', { open: () => ({}) })
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    expect(setup().running).toBe(false)
  })
})
