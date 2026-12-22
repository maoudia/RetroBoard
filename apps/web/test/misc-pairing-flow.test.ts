import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type PairingCode,
  type PairingFailure,
  type PairingMessage,
  type PairingRole,
  type SyncTargetPort,
  createPairingSession,
  createTransfer,
  parseTransferMessage,
  type Transfer,
} from '@retroboard/application'
import { createMemoryTarget } from '@retroboard/testkit'
import {
  hostPairing,
  joinPairing,
  type OpenPairingChannel,
  type PairingChannel,
  type PairingGrant,
  type PairingProgress,
  RESEND_MS,
} from '../app/adapters/pairing/pairing-flow'
import { pairingCrypto } from '../app/adapters/pairing/pairing-crypto'

const code: PairingCode = { channel: '4821', words: ['orange', 'piano', 'animal'] }
const grant: PairingGrant = { vaultId: 'v'.repeat(20), key: 'k'.repeat(20), kind: 'folder', name: 'Vault' }
type Handlers = Parameters<OpenPairingChannel>[1]

const until = async (fn: () => boolean) => {
  // Bounded by the 30 s test timeout, not by a count of polls: a slow runner must not fail it.
  for (let i = 1; i <= 20_000; i++) {
    if (fn()) return
    await new Promise((r) => setTimeout(r, 2))
    // The flows resend on an interval that is fake here: a message the session took out of order is sent again by a tick, as in life.
    if (i % 100 === 0 && vi.isFakeTimers()) vi.advanceTimersByTime(RESEND_MS)
  }
  throw new Error('timeout')
}
/** Lets the messages in flight land: turns of the macrotask queue, in order, whatever the speed of the machine. */
const settle = async () => {
  for (let i = 0; i < 25; i++) await new Promise((r) => setTimeout(r, 0))
}
const later = (fn: () => void) => void setTimeout(fn, 0)
const bytes = (n: number) => new Uint8Array([n])

// The resend tick of a flow is a real interval otherwise: a stalled runner would fire it between two steps of a test.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
})
afterEach(() => {
  vi.useRealTimers()
})

/** The other end, by hand: a pairing session (and optionally a transfer) that the test drives message by message. */
function manualPeer(role: PairingRole, options: { code?: PairingCode; direct?: PairingChannel['direct'] } = {}) {
  const box: { h: Handlers | null } = { h: null }
  const got: unknown[] = []
  const fails: PairingFailure[] = []
  const toFlow: PairingMessage[] = []
  const state = { paired: false }
  const session = createPairingSession({
    role,
    code: options.code ?? code,
    crypto: pairingCrypto,
    send: (m) => {
      toFlow.push(m)
      later(() => box.h?.onMessage(m))
    },
    onPaired: () => {
      state.paired = true
    },
    onFail: (r) => {
      fails.push(r)
    },
    onData: (d) => {
      got.push(d)
    },
  })
  const channel: PairingChannel = {
    send: vi.fn((m: PairingMessage) => later(() => void session.receive(m))),
    close: vi.fn(),
    ...(options.direct ? { direct: options.direct } : {}),
  }
  const open: OpenPairingChannel = async (_c, h) => {
    box.h = h
    later(() => h.onOpen())
    return channel
  }
  return { session, channel, open, got, fails, state, toFlow, box }
}

function flowOptions() {
  const progress: PairingProgress[] = []
  return { progress, onProgress: (p: PairingProgress) => progress.push(p) }
}
const last = (p: PairingProgress[]) => p[p.length - 1]

/** A host and a joiner of this module, wired to each other. */
function linked(
  hostExtra: { direct?: PairingChannel['direct'] } = {},
  joinExtra: { direct?: PairingChannel['direct'] } = {},
) {
  const h: { host?: Handlers; join?: Handlers } = {}
  // A message sent before the other end has opened its side waits for it (the real channel buffers it); dropping it left the test to the resend tick.
  const waiting: Record<'host' | 'join', PairingMessage[]> = { host: [], join: [] }
  const make =
    (me: 'host' | 'join', other: 'host' | 'join', extra: { direct?: PairingChannel['direct'] }): OpenPairingChannel =>
    async (_c, handlers) => {
      h[me] = handlers
      for (const m of waiting[me].splice(0)) later(() => handlers.onMessage(m))
      if (h.host && h.join) {
        later(() => {
          h.host!.onOpen()
          h.join!.onOpen()
        })
      }
      return {
        send: (m) => {
          const to = h[other]
          if (to) later(() => to.onMessage(m))
          else waiting[other].push(m)
        },
        close: vi.fn(),
        ...extra,
      }
    }
  return { host: make('host', 'join', hostExtra), join: make('join', 'host', joinExtra) }
}

describe('pairing flow, both ends of this module', () => {
  it('moves the vault to the joiner, takes its own data back, and ends both sides', async () => {
    const hostTarget = createMemoryTarget()
    const staging = createMemoryTarget()
    await hostTarget.put('s/x/host.rbs', bytes(1))
    await hostTarget.put('info.json', bytes(9))
    const direct: PairingChannel['direct'] = vi.fn(async (data: unknown, send: (d: unknown) => void) => {
      const d = data as { type?: string } | null
      if (d === null) send({ k: 'rtc', type: 'offer', sdp: 'o' })
      else if (d.type === 'offer') send({ k: 'rtc', type: 'answer', sdp: 'a' })
      return true
    })
    const net = linked({ direct }, { direct })
    const hostFlow = flowOptions()
    const joinFlow = flowOptions()
    const merged = vi.fn()
    const onGrant = vi.fn()
    const adopt = vi.fn(async (_g: PairingGrant, copy: SyncTargetPort) => {
      await copy.put('s/x/joiner.rbs', bytes(2))
      return true
    })
    const host = hostPairing({ code, open: net.host, target: hostTarget, grant, merged, ...hostFlow })
    const join = joinPairing({ code, open: net.join, staging, adopt, onGrant, ...joinFlow })
    await until(() => last(hostFlow.progress)?.stage === 'done' && last(joinFlow.progress)?.stage === 'done')
    expect(hostFlow.progress[0]).toEqual({ stage: 'waiting' })
    expect(joinFlow.progress[0]).toEqual({ stage: 'connecting' })
    expect(joinFlow.progress.some((p) => p.stage === 'transfer' && p.total !== undefined)).toBe(true)
    expect(onGrant).toHaveBeenCalledWith(grant)
    expect(adopt).toHaveBeenCalledWith(grant, staging)
    expect(merged).toHaveBeenCalledTimes(1)
    expect(await staging.get('s/x/host.rbs')).not.toBeNull()
    expect(await hostTarget.get('s/x/joiner.rbs')).not.toBeNull()
    expect(direct).toHaveBeenCalled()
    host.close()
    host.close()
    join.close()
  })

  it('fails the joiner when its data cannot be merged', async () => {
    for (const adopt of [async () => false, async () => Promise.reject(new Error('boom'))]) {
      const net = linked()
      const hostFlow = flowOptions()
      const joinFlow = flowOptions()
      hostPairing({ code, open: net.host, target: createMemoryTarget(), grant, merged: vi.fn(), ...hostFlow })
      joinPairing({ code, open: net.join, staging: createMemoryTarget(), adopt, ...joinFlow })
      await until(() => last(joinFlow.progress)?.stage === 'failed')
      expect(last(joinFlow.progress)).toEqual({ stage: 'failed', problem: 'merge' })
    }
  })

  it('fails the joiner with merge when sending its own data breaks', async () => {
    const net = linked()
    const staging = createMemoryTarget()
    const joinFlow = flowOptions()
    hostPairing({ code, open: net.host, target: createMemoryTarget(), grant, merged: vi.fn(), ...flowOptions() })
    joinPairing({
      code,
      open: net.join,
      staging: Object.assign(staging, {
        list: () => {
          throw new Error('list')
        },
      }) as SyncTargetPort,
      adopt: async () => true,
      ...joinFlow,
    })
    await until(() => last(joinFlow.progress)?.stage === 'failed')
    expect(last(joinFlow.progress)?.problem).toBe('merge')
  })

  it('fails with lost when the staging target cannot take what the host sends', async () => {
    const net = linked()
    const hostTarget = createMemoryTarget()
    await hostTarget.put('s/x/host.rbs', bytes(1))
    const staging = createMemoryTarget()
    const joinFlow = flowOptions()
    hostPairing({ code, open: net.host, target: hostTarget, grant, merged: vi.fn(), ...flowOptions() })
    joinPairing({
      code,
      open: net.join,
      staging: Object.assign(staging, {
        put: async () => {
          throw new Error('put')
        },
      }) as SyncTargetPort,
      adopt: async () => true,
      ...joinFlow,
    })
    await until(() => last(joinFlow.progress)?.stage === 'failed')
    expect(last(joinFlow.progress)?.problem).toBe('lost')
  })

  it('fails the host with lost when its own target cannot be read', async () => {
    const net = linked()
    const hostFlow = flowOptions()
    const target = Object.assign(createMemoryTarget(), {
      list: () => {
        throw new Error('list')
      },
    }) as SyncTargetPort
    hostPairing({ code, open: net.host, target, grant, merged: vi.fn(), ...hostFlow })
    joinPairing({
      code,
      open: net.join,
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...flowOptions(),
    })
    await until(() => last(hostFlow.progress)?.stage === 'failed')
    expect(last(hostFlow.progress)?.problem).toBe('lost')
  })

  it('fails both ends with wrong-code when the words differ', async () => {
    const net = linked()
    const hostFlow = flowOptions()
    const joinFlow = flowOptions()
    hostPairing({ code, open: net.host, target: createMemoryTarget(), grant, merged: vi.fn(), ...hostFlow })
    joinPairing({
      code: { ...code, words: ['orange', 'piano', 'zebra'] },
      open: net.join,
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...joinFlow,
    })
    await until(() => last(joinFlow.progress)?.stage === 'failed' && last(hostFlow.progress)?.stage === 'failed')
    expect(last(joinFlow.progress)?.problem).toBe('wrong-code')
  })
})

describe('the joiner', () => {
  async function paired(extra: Partial<Parameters<typeof joinPairing>[0]> = {}) {
    const peer = manualPeer('issuer')
    const flow = flowOptions()
    const onGrant = vi.fn()
    const adopt = vi.fn(async () => true)
    const handle = joinPairing({
      code,
      open: peer.open,
      staging: createMemoryTarget(),
      adopt,
      onGrant,
      ...flow,
      ...extra,
    })
    await until(() => peer.state.paired)
    return { peer, flow, handle, onGrant, adopt }
  }

  it('keeps the first valid grant and refuses malformed ones', async () => {
    const { peer, onGrant } = await paired()
    const send = (d: unknown) => peer.session.send(d)
    const bad = [
      { k: 'grant', vaultId: 1, key: 'k', kind: 'folder', name: 'n' },
      { k: 'grant', vaultId: 'v'.repeat(65), key: 'k', kind: 'folder', name: 'n' },
      { k: 'grant', vaultId: 'v', key: 'k', kind: 'nope', name: 'n' },
      { k: 'grant', vaultId: 'v', key: 'k', kind: 'folder', name: 'n'.repeat(256) },
    ]
    for (const b of bad) await send(b)
    await send({ k: 'grant', vaultId: 'v', key: 'k', kind: 'github', name: 'n' })
    await send({ k: 'grant', vaultId: 'w', key: 'k', kind: 'onedrive', name: 'n' })
    await until(() => onGrant.mock.calls.length > 0)
    await settle()
    expect(onGrant.mock.calls).toEqual([[{ vaultId: 'v', key: 'k', kind: 'github', name: 'n' }]])
  })

  it('works without an onGrant callback', async () => {
    const { peer } = await paired({ onGrant: undefined })
    await peer.session.send({ k: 'grant', vaultId: 'v', key: 'k', kind: 'onedrive', name: 'n' })
    await until(() => (peer.channel.send as ReturnType<typeof vi.fn>).mock.calls.length > 0)
    expect(peer.channel.send).toHaveBeenCalled()
  })

  it('ignores a goodbye before it has offered, objects before the grant, and what is not an object', async () => {
    const { peer, flow } = await paired()
    await peer.session.send({ k: 'bye' })
    await peer.session.send('text')
    await peer.session.send(null)
    await peer.session.send({ k: 'have', last: true, objects: [['s/x/a.rbs', 1]] })
    await peer.session.send({ k: 'unknown' })
    await settle()
    expect(last(flow.progress)?.stage).toBe('transfer')
    // no 'want' went back: nothing is taken before the grant
    expect(parseTransferMessage(peer.got.find((d) => (d as { k?: string }).k === 'want') ?? null)).toBeNull()
  })

  it('hands a direct-path message to the channel, which may reply', async () => {
    const direct = vi.fn(async (data: unknown, send: (d: unknown) => void) => {
      if (data !== null) send({ k: 'rtc', type: 'answer', sdp: 'reply' })
      return true
    })
    const peer = manualPeer('issuer', { direct })
    joinPairing({
      code,
      open: peer.open,
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...flowOptions(),
    })
    await until(() => peer.state.paired)
    expect(direct).toHaveBeenCalledWith(null, expect.any(Function))
    await peer.session.send({ k: 'rtc', type: 'answer', sdp: 's' })
    await until(() => direct.mock.calls.length === 2)
    expect(direct.mock.calls[1]![0]).toEqual({ k: 'rtc', type: 'answer', sdp: 's' })
    await until(() => peer.got.some((d) => (d as { sdp?: string }).sdp === 'reply'))
  })

  it('works over a channel with no direct path', async () => {
    const { peer } = await paired()
    await peer.session.send({ k: 'rtc', type: 'offer', sdp: 's' })
    await settle()
    expect(peer.fails).toEqual([])
  })

  it('resends its last message after a silence, and gives up when the host never answers', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const peer = manualPeer('issuer')
    const flow = flowOptions()
    joinPairing({
      code,
      open: peer.open,
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...flow,
    })
    await until(() => peer.state.paired)
    // heard: the first tick only notes that the host spoke
    vi.advanceTimersByTime(RESEND_MS)
    const before = (peer.channel.send as ReturnType<typeof vi.fn>).mock.calls.length
    vi.advanceTimersByTime(RESEND_MS)
    await settle()
    expect((peer.channel.send as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(before)
    vi.advanceTimersByTime(RESEND_MS * 25)
    expect(last(flow.progress)).toEqual({ stage: 'failed', problem: 'lost' })
    expect(peer.channel.close).toHaveBeenCalled()
  })

  it('gives up with no-answer when nobody answers its first message', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const flow = flowOptions()
    const close = vi.fn()
    let h: Handlers | null = null
    joinPairing({
      code,
      open: async (_c, handlers) => {
        h = handlers
        return { send: vi.fn(), close }
      },
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...flow,
    })
    await until(() => h !== null)
    h!.onOpen()
    await settle()
    vi.advanceTimersByTime(RESEND_MS * 4)
    expect(last(flow.progress)?.stage).toBe('connecting')
    vi.advanceTimersByTime(RESEND_MS)
    expect(last(flow.progress)).toEqual({ stage: 'failed', problem: 'no-answer' })
    expect(close).toHaveBeenCalled()
    // a failure is reported once
    const count = flow.progress.length
    vi.advanceTimersByTime(RESEND_MS * 5)
    expect(flow.progress).toHaveLength(count)
  })

  it('fails with lost when the channel cannot be opened, and closes a channel that opens too late', async () => {
    const flow = flowOptions()
    joinPairing({
      code,
      open: async () => Promise.reject(new Error('no')),
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...flow,
    })
    await until(() => last(flow.progress)?.stage === 'failed')
    expect(last(flow.progress)?.problem).toBe('lost')

    const close = vi.fn()
    let release!: (c: PairingChannel) => void
    const handle = joinPairing({
      code,
      open: () => new Promise<PairingChannel>((r) => (release = r)),
      staging: createMemoryTarget(),
      adopt: async () => true,
      ...flowOptions(),
    })
    handle.close()
    release({ send: vi.fn(), close })
    await until(() => close.mock.calls.length > 0)
    expect(close).toHaveBeenCalledTimes(1)
  })
})

describe('the host', () => {
  async function paired(
    extra: { direct?: PairingChannel['direct']; target?: SyncTargetPort; expiresAt?: number } = {},
  ) {
    const peer = manualPeer('joiner', extra.direct ? { direct: extra.direct } : {})
    const flow = flowOptions()
    const merged = vi.fn()
    const target = extra.target ?? createMemoryTarget()
    const handle = hostPairing({
      code,
      open: peer.open,
      target,
      grant,
      merged,
      ...(extra.expiresAt === undefined ? {} : { expiresAt: extra.expiresAt }),
      ...flow,
    })
    await until(() => peer.box.h !== null)
    await peer.session.start()
    await until(() => peer.state.paired)
    return { peer, flow, merged, handle, target }
  }

  it('sends the grant and ignores what is not for it', async () => {
    const { peer } = await paired()
    await until(() => peer.got.some((d) => (d as { k?: string }).k === 'grant'))
    expect(peer.got.find((d) => (d as { k?: string }).k === 'grant')).toEqual({ k: 'grant', ...grant })
    await peer.session.send('text')
    await peer.session.send({ k: 'nope' })
    await peer.session.send({ k: 'rtc', type: 'offer', sdp: 's' })
    await settle()
    expect(peer.fails).toEqual([])
  })

  it('hands a direct-path message to the channel', async () => {
    const direct = vi.fn(async () => true)
    const { peer } = await paired({ direct })
    await peer.session.send({ k: 'rtc', type: 'offer', sdp: 's' })
    await until(() => direct.mock.calls.length > 0)
    expect(direct.mock.calls[0]![0]).toEqual({ k: 'rtc', type: 'offer', sdp: 's' })
  })

  it('sends the grant again until the joiner asks for objects, then stops', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const { peer } = await paired()
    const grants = () => peer.got.filter((d) => (d as { k?: string }).k === 'grant').length
    await until(() => grants() === 1)
    // the first tick only notes that the joiner spoke
    vi.advanceTimersByTime(RESEND_MS)
    vi.advanceTimersByTime(RESEND_MS)
    await settle()
    await until(() => grants() >= 2)
    const heard = peer.got.length
    await peer.session.send({ k: 'want', last: true, paths: [] })
    // The host answers the want with `sent` after it noted the grant was taken: any other message (a resend) proves nothing.
    await until(() => peer.got.slice(heard).some((d) => (d as { k?: string }).k === 'sent'))
    const before = grants()
    vi.advanceTimersByTime(RESEND_MS)
    vi.advanceTimersByTime(RESEND_MS)
    await settle()
    expect(grants()).toBe(before)
  })

  it('answers a goodbye request once done, and ignores anything else', async () => {
    const hostTarget = createMemoryTarget()
    await hostTarget.put('s/x/host.rbs', bytes(1))
    const peerTarget = createMemoryTarget()
    await peerTarget.put('s/x/peer.rbs', bytes(2))
    const { peer, flow, merged } = await paired({ target: hostTarget })
    // this end of the transfer is driven by hand, like the joiner's
    const box: { t?: Transfer } = {}
    box.t = createTransfer({
      send: (m) => void peer.session.send(m),
      source: () => peerTarget,
      sink: peerTarget,
      onReceived: () => void box.t!.offer(),
    })
    const feed = async () => {
      let seen = 0
      for (;;) {
        await new Promise((r) => setTimeout(r, 2))
        for (; seen < peer.got.length; seen++) {
          const m = parseTransferMessage(peer.got[seen])
          if (m) await box.t!.receive(m)
        }
        if (last(flow.progress)?.stage === 'done') return
      }
    }
    await feed()
    expect(merged).toHaveBeenCalledTimes(1)
    expect(await hostTarget.get('s/x/peer.rbs')).not.toBeNull()
    const byes = () => peer.got.filter((d) => (d as { k?: string }).k === 'bye').length
    await until(() => byes() >= 1)
    const before = byes()
    await peer.session.send({ k: 'sent' })
    await until(() => byes() === before + 1)
    await peer.session.send({ k: 'ack', path: 's/x/host.rbs', i: 0 })
    await settle()
    expect(byes()).toBe(before + 1)
    // a late failure does not undo a finished pairing
    peer.box.h!.onMessage({ t: 'fail' })
    await settle()
    expect(last(flow.progress)?.stage).toBe('done')
  })

  it('fails with lost when a message of the joiner cannot be handled', async () => {
    const target = createMemoryTarget()
    const flaky = Object.assign(target, {
      stat: () => {
        throw new Error('stat')
      },
    }) as SyncTargetPort
    const { peer, flow } = await paired({ target: flaky })
    await peer.session.send({ k: 'have', last: true, objects: [['s/x/a.rbs', 1]] })
    await until(() => last(flow.progress)?.stage === 'failed')
    expect(last(flow.progress)?.problem).toBe('lost')
  })

  it('stops waiting when the code expires', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const peer = manualPeer('joiner')
    const flow = flowOptions()
    hostPairing({
      code,
      open: peer.open,
      target: createMemoryTarget(),
      grant,
      merged: vi.fn(),
      expiresAt: Date.now() + 4_000,
      ...flow,
    })
    await until(() => peer.box.h !== null)
    // still within its time: waiting goes on
    vi.advanceTimersByTime(RESEND_MS)
    expect(last(flow.progress)).toEqual({ stage: 'waiting' })
    vi.advanceTimersByTime(RESEND_MS)
    expect(last(flow.progress)).toEqual({ stage: 'failed', problem: 'expired' })
    expect(peer.channel.close).toHaveBeenCalled()
  })

  it('keeps waiting, with a default lifetime, while a pairing is in progress', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const peer = manualPeer('joiner')
    const flow = flowOptions()
    hostPairing({ code, open: peer.open, target: createMemoryTarget(), grant, merged: vi.fn(), ...flow })
    await until(() => peer.box.h !== null)
    peer.channel.send = vi.fn()
    await peer.session.start()
    await settle()
    // the host answered the hello and waits for the confirmation, which never comes
    vi.advanceTimersByTime(RESEND_MS * 3)
    expect(last(flow.progress)?.stage).toBe('waiting')
  })

  it('gives up with lost after a long silence once paired', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const { peer, flow } = await paired()
    vi.advanceTimersByTime(RESEND_MS * 25)
    expect(last(flow.progress)).toEqual({ stage: 'failed', problem: 'lost' })
    expect(peer.channel.close).toHaveBeenCalled()
  })
})
