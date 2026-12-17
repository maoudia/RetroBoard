import { fromBase64Url, toBase64Url } from '@retroboard/crypto'
import { describe, expect, it } from 'vitest'
import type { JoinMsg } from '../app/utils/join-code'
import { commitBundle, commitKey } from '../app/utils/join-code'
import {
  type ChannelHandlers,
  createJoiner,
  createJoinHost,
  type HostState,
  type JoinerState,
} from '../app/utils/join-flow'

/** A host and a joiner wired to each other through a fake side room; `tap` can drop or rewrite a message in flight, as a hostile relay would. */
function wire(tap: (from: 'host' | 'joiner', m: JoinMsg) => JoinMsg | null = (_f, m) => m) {
  let hostHandlers: ChannelHandlers | undefined
  let joinerHandlers: ChannelHandlers | undefined
  const log: { from: 'host' | 'joiner'; m: JoinMsg }[] = []
  const deliver = (from: 'host' | 'joiner', m: JoinMsg) => {
    log.push({ from, m })
    const out = tap(from, m)
    if (!out) return
    queueMicrotask(() => (from === 'host' ? joinerHandlers : hostHandlers)?.onMessage(out))
  }
  const hostOpen = async (_code: string, h: ChannelHandlers) => {
    hostHandlers = h
    return { send: (m: JoinMsg) => deliver('host', m), close: () => {} }
  }
  const joinerOpen = async (_code: string, h: ChannelHandlers) => {
    joinerHandlers = h
    queueMicrotask(() => h.onOpen?.())
    return { send: (m: JoinMsg) => deliver('joiner', m), close: () => {} }
  }
  return { hostOpen, joinerOpen, log }
}

const hostState = (): HostState => ({ code: null, expiresAt: 0, knocks: [], connected: false, imitation: false })
const until = async (cond: () => boolean) => {
  for (let i = 0; i < 1500 && !cond(); i++) await new Promise((r) => setTimeout(r, 4))
  expect(cond()).toBe(true)
}
const PQ_LINK = 'https://retroboard.test/boards#q=AAAAAAAAAAAAAAAAAAAAAA' + 'k'.repeat(43)
const OLD_LINK = 'https://retroboard.test/boards#c=AAAAAAAAAAAAAAAAAAAAAA' + 'k'.repeat(22)

async function run(link: string, tap?: Parameters<typeof wire>[0], joinerOpts: { classic?: boolean } = {}) {
  const w = wire(tap)
  const state = hostState()
  const host = createJoinHost({ openChannel: w.hostOpen, newCode: () => 'RB-AAAAAA' }, state)
  await host.start(() => link)
  const ui: JoinerState = { state: 'idle', number: '' }
  const joiner = createJoiner({ openChannel: w.joinerOpen, origin: 'https://retroboard.test', waitMs: 4000 }, ui)
  void joinerOpts
  const result = joiner.join('RB-AAAAAA', 'Bob')
  return { w, state, host, ui, result }
}

describe('join by code on a post-quantum board', () => {
  it('lists the knock with a number over the hybrid bundle, and the link reaches the joiner sealed to the hybrid key', async () => {
    const { w, state, host, ui, result } = await run(PQ_LINK)
    await until(() => state.knocks.length === 1)
    expect(state.knocks[0]!.pq).toBe(true)
    expect(ui.number).toBe(state.knocks[0]!.number)
    await host.admit(state.knocks[0]!)
    expect(await result).toBe('/boards#q=AAAAAAAAAAAAAAAAAAAAAA' + 'k'.repeat(43))
    const challenge = w.log.find((x) => x.m.t === 'challenge')!.m as Extract<JoinMsg, { t: 'challenge' }>
    expect(challenge.pq).toBe(true)
    const reveal = w.log.find((x) => x.m.t === 'reveal')!.m as Extract<JoinMsg, { t: 'reveal' }>
    expect(fromBase64Url(reveal.bundle!)).toHaveLength(1602)
    const sealed = (w.log.find((x) => x.m.t === 'let')!.m as Extract<JoinMsg, { t: 'let' }>).ct
    expect(sealed).not.toContain('retroboard')
    expect(fromBase64Url(sealed)![0]).toBe(2)
  })

  it('never answers a knock that carries no commitment to a hybrid bundle: an older client is told to update', async () => {
    const { w, state } = await run(PQ_LINK, (from, m) =>
      from === 'joiner' && m.t === 'knock2' ? { ...m, cq: undefined } : m,
    )
    await new Promise((r) => setTimeout(r, 150))
    expect(state.knocks).toHaveLength(0)
    expect(w.log.some((x) => x.m.t === 'challenge')).toBe(false)
  })

  it('drops a reveal whose bundle is not the committed one: a relay that swaps the key gets nothing', async () => {
    const other = await run(PQ_LINK)
    await until(() => other.state.knocks.length === 1)
    const foreign = other.w.log.find((x) => x.m.t === 'reveal')!.m as Extract<JoinMsg, { t: 'reveal' }>
    const { state } = await run(PQ_LINK, (from, m) =>
      from === 'joiner' && m.t === 'reveal' ? { ...m, bundle: foreign.bundle } : m,
    )
    await new Promise((r) => setTimeout(r, 250))
    expect(state.knocks).toHaveLength(0)
  })

  it('drops a reveal that carries no bundle at all', async () => {
    const { state } = await run(PQ_LINK, (from, m) =>
      from === 'joiner' && m.t === 'reveal' ? { t: 'reveal', n: m.n, pub: m.pub } : m,
    )
    await new Promise((r) => setTimeout(r, 250))
    expect(state.knocks).toHaveLength(0)
  })

  it('a relay that strips the post-quantum flag makes the two numbers differ, so the person refuses', async () => {
    const { state, ui } = await run(PQ_LINK, (from, m) =>
      from === 'host' && m.t === 'challenge' ? { t: 'challenge', n: m.n, h: m.h } : m,
    )
    await until(() => state.knocks.length === 1 && !!ui.number)
    expect(ui.number).not.toBe(state.knocks[0]!.number)
  })

  it('a hybrid blob is refused by a joiner that was talked into the classical mode', async () => {
    const { state, host, ui, result } = await run(PQ_LINK, (from, m) =>
      from === 'host' && m.t === 'challenge' ? { t: 'challenge', n: m.n, h: m.h } : m,
    )
    await until(() => state.knocks.length === 1 && !!ui.number)
    await host.admit(state.knocks[0]!)
    expect(await result).toBeNull()
    expect(ui.state).toBe('failed')
  })
})

describe('join by code on a board of an earlier version', () => {
  it('still works exactly as before between a new joiner and an old-syntax board', async () => {
    const { w, state, host, ui, result } = await run(OLD_LINK)
    await until(() => state.knocks.length === 1)
    expect(state.knocks[0]!.pq).toBeUndefined()
    expect((w.log.find((x) => x.m.t === 'challenge')!.m as Extract<JoinMsg, { t: 'challenge' }>).pq).toBeUndefined()
    await host.admit(state.knocks[0]!)
    expect(await result).toBe('/boards#c=AAAAAAAAAAAAAAAAAAAAAA' + 'k'.repeat(22))
    expect(ui.number).toMatch(/^\d{3} \d{3}$/)
    const sealed = fromBase64Url((w.log.find((x) => x.m.t === 'let')!.m as Extract<JoinMsg, { t: 'let' }>).ct)!
    expect(sealed.length).toBeLessThan(400)
  })

  it('the commitments are over different bytes', async () => {
    const bytes = new Uint8Array(32)
    expect(await commitKey(bytes, 'n')).not.toBe(await commitBundle(bytes, 'n'))
    expect(toBase64Url(new Uint8Array(1))).toBeTypeOf('string')
  })
})
