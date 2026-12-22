import { nextTick, reactive } from 'vue'
import { IDBFactory } from 'fake-indexeddb'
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

const seatJoin = async (name: string) => {
  fresh()
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const sendBody = vi.fn(() => true)
  const board = reactive({
    ledger: null as Loose,
    snapshot: { agenda: { current: 0, phases: [{ kind: 'estimate' }] } },
    actorKey: () => 'me',
    sendBody,
    commands: { nextPhase: vi.fn() },
  }) as Loose
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useIdentityStore', () => reactive({ identity: { name } }))
  const { useEstimationStore } = await import('../app/stores/estimation')
  const store = useEstimationStore()
  await store.bind({ roomId: 'r', roomKey: 'k' } as never)
  board.ledger = {
    facilitators: [],
    selfNames: {},
    names: {},
    estimation: { poker: { seats: [], rounds: [], deck: ['1'] }, queue: [], estimates: {}, items: {}, current: null },
  }
  await nextTick()
  await vi.waitFor(() => expect(sendBody).toHaveBeenCalled())
  return (sendBody.mock.calls[0] as Loose)[0].cmd
}

describe('estimation store, seat name', () => {
  it('sits with the name of the person, or a question mark while they have none', async () => {
    expect(await seatJoin('Ada')).toEqual({ t: 'seat.join', name: 'Ada' })
    expect(await seatJoin('')).toEqual({ t: 'seat.join', name: '?' })
  })
})
