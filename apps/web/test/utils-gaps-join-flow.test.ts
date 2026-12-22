import { toBase64Url } from '@retroboard/crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { JoinMsg } from '../app/utils/join-code'
import {
  type ChannelHandlers,
  createJoiner,
  createJoinHost,
  type HostState,
  type JoinerState,
} from '../app/utils/join-flow'

const gate = vi.hoisted(() => ({
  number: null as string | null,
  commit: null as Promise<void> | null,
  noHybrid: false,
}))

vi.mock('../app/utils/join-code', async (importActual) => {
  const actual = await importActual<typeof import('../app/utils/join-code')>()
  return {
    ...actual,
    commitKey: async (_pub: Uint8Array, n: string) => {
      await gate.commit
      return `c-${n}`
    },
    committedNumber: async (...a: Parameters<typeof actual.committedNumber>) =>
      gate.number ?? actual.committedNumber(...a),
  }
})
vi.mock('@retroboard/crypto', async (importActual) => {
  const actual = await importActual<typeof import('@retroboard/crypto')>()
  return {
    ...actual,
    hybridKeyPair: (...a: Parameters<typeof actual.hybridKeyPair>) =>
      gate.noHybrid ? Promise.reject(new Error('no pq')) : actual.hybridKeyPair(...a),
  }
})

beforeEach(() => {
  gate.number = null
  gate.commit = null
  gate.noHybrid = false
})

function relay() {
  const sent: JoinMsg[] = []
  let handlers: ChannelHandlers | undefined
  const openChannel = async (_code: string, h: ChannelHandlers) => {
    handlers = h
    return { send: (m: JoinMsg) => void sent.push(m), close: () => {} }
  }
  return { sent, openChannel, handlers: () => handlers! }
}

describe('join host, imitation', () => {
  it('drops every knock whose safety number was seen twice, then the next one with it', async () => {
    gate.number = '111 111'
    const r = relay()
    const state: HostState = { code: null, expiresAt: 0, knocks: [], connected: false, imitation: false }
    const host = createJoinHost({ openChannel: r.openChannel, newCode: () => 'RB-AAAAAA' }, state)
    await host.start(() => 'https://x.test/boards#c=link')
    const pub = toBase64Url(new Uint8Array(32).fill(7))
    const knock = async (n: string) => {
      r.handlers().onMessage({ t: 'knock2', n, c: `c-${n}`, name: 'Bob' })
      r.handlers().onMessage({ t: 'reveal', n, pub })
      await vi.waitFor(() => expect(r.sent.filter((m) => m.t === 'challenge')).toHaveLength(Number(n.slice(1))))
    }
    await knock('k1')
    await vi.waitFor(() => expect(state.knocks).toHaveLength(1))
    expect(state.imitation).toBe(false)
    await knock('k2')
    await vi.waitFor(() => expect(state.imitation).toBe(true))
    expect(state.knocks).toEqual([])
    await knock('k3')
    await vi.waitFor(() => expect(state.knocks).toEqual([]))
    expect(state.imitation).toBe(true)
  })
})

describe('joiner, without a hybrid key', () => {
  const origin = 'https://retroboard.test'
  const setup = () => {
    const r = relay()
    const ui: JoinerState = { state: 'idle', number: '' }
    return { r, ui, joiner: createJoiner({ openChannel: r.openChannel, origin }, ui) }
  }

  it('knocks and reveals the classical key only, even when the holder says post-quantum', async () => {
    gate.noHybrid = true
    const { r, ui, joiner } = setup()
    const result = joiner.join('RB-7KQ2M9', 'Bob')
    await vi.waitFor(() => expect(r.handlers()).toBeDefined())
    r.handlers().onOpen!()
    await vi.waitFor(() => expect(r.sent.some((m) => m.t === 'knock2')).toBe(true))
    const knock = r.sent.find((m) => m.t === 'knock2') as Extract<JoinMsg, { t: 'knock2' }>
    expect(knock.cq).toBeUndefined()
    r.handlers().onMessage({ t: 'challenge', n: knock.n, h: toBase64Url(new Uint8Array(16).fill(1)), pq: true })
    await vi.waitFor(() => expect(ui.number).not.toBe(''))
    const reveal = r.sent.find((m) => m.t === 'reveal') as Extract<JoinMsg, { t: 'reveal' }>
    expect(reveal.bundle).toBeUndefined()
    joiner.cancel()
    expect(await result).toBeNull()
  })

  it('sends no knock when the join was cancelled before the commitment was ready', async () => {
    let release: () => void = () => {}
    gate.commit = new Promise<void>((resolve) => (release = resolve))
    // No hybrid key: the commitment is then only the gated one, not a real async digest that could outlast the test.
    gate.noHybrid = true
    const { r, joiner } = setup()
    const result = joiner.join('RB-7KQ2M9', 'Bob')
    await vi.waitFor(() => expect(r.handlers()).toBeDefined())
    r.handlers().onOpen!()
    joiner.cancel()
    release()
    expect(await result).toBeNull()
    for (let i = 0; i < 50; i++) await Promise.resolve()
    expect(r.sent.some((m) => m.t === 'knock2')).toBe(false)
  })
})
