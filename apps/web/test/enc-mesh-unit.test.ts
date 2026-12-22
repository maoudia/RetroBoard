import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOLD_MS, LINK_TIMEOUT_MS, PeerMesh, type MeshOptions } from '../app/transport/mesh'

class Chan {
  readyState = 'connecting'
  bufferedAmount = 0
  throwOnSend = false
  sent: string[] = []
  closed = false
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((e: { data: unknown }) => void) | null = null
  constructor(readonly label: string) {}
  send(t: string) {
    if (this.throwOnSend) throw new Error('closing')
    this.sent.push(t)
  }
  close() {
    this.closed = true
  }
  open() {
    this.readyState = 'open'
    this.onopen?.()
  }
}

const pcs: Pc[] = []
let behaviour: {
  gathering: 'complete' | 'gathering'
  failOffer: boolean | 'late'
  failRemote: boolean
  noLocal: boolean
}

class Pc {
  iceGatheringState: string = behaviour.gathering
  signalingState = 'stable'
  connectionState = 'new'
  localDescription: { type: string; sdp: string } | null = null
  channels: Chan[] = []
  listeners = new Map<string, () => void>()
  onconnectionstatechange: (() => void) | null = null
  ondatachannel: ((e: { channel: Chan }) => void) | null = null
  closeThrows = false
  remote: unknown = null
  constructor() {
    pcs.push(this)
  }
  addEventListener(t: string, l: () => void) {
    this.listeners.set(t, l)
  }
  removeEventListener(t: string) {
    this.listeners.delete(t)
  }
  createDataChannel(label: string) {
    const c = new Chan(label)
    this.channels.push(c)
    return c
  }
  async createOffer() {
    if (behaviour.failOffer === 'late') await new Promise((r) => setTimeout(r, 100))
    if (behaviour.failOffer) throw new Error('offer')
    return { type: 'offer', sdp: 'o' }
  }
  async createAnswer() {
    return { type: 'answer', sdp: 'a' }
  }
  async setLocalDescription(d: { type: string; sdp: string }) {
    if (!behaviour.noLocal) this.localDescription = d
    if (d.type === 'offer') this.signalingState = 'have-local-offer'
  }
  async setRemoteDescription(d: unknown) {
    if (behaviour.failRemote) throw new Error('remote')
    this.remote = d
  }
  close() {
    if (this.closeThrows) throw new Error('already closed')
  }
}

let signals: [string, string, string][]
let opened: string[]
let closedConns: string[]
let reliable: [string, string][]
let live: [string, string][]
let holdEnds: string[]

function make(over: Partial<MeshOptions> = {}, me = 'a') {
  return new PeerMesh({
    me,
    iceServers: [],
    signal: (to, kind, sdp) => signals.push([to, kind, sdp]),
    onOpen: (c) => opened.push(c),
    onClose: (c) => closedConns.push(c),
    onReliable: (c, d) => reliable.push([c, d]),
    onLive: (c, d) => live.push([c, d]),
    onHoldEnd: (c) => holdEnds.push(c),
    RTC: Pc as unknown as typeof RTCPeerConnection,
    ...over,
  })
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

const openAll = (pc: Pc) => {
  for (const c of pc.channels) c.open()
}

beforeEach(() => {
  vi.useFakeTimers()
  pcs.length = 0
  behaviour = { gathering: 'complete', failOffer: false, failRemote: false, noLocal: false }
  signals = []
  opened = []
  closedConns = []
  reliable = []
  live = []
  holdEnds = []
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('PeerMesh', () => {
  it('uses the global RTCPeerConnection when none is given', () => {
    vi.stubGlobal('RTCPeerConnection', Pc)
    const m = make({ RTC: undefined })
    m.update(['a', 'b'])
    expect(pcs).toHaveLength(1)
  })

  it('offers to the ones it initiates and does nothing in update once closed', async () => {
    const m = make()
    m.update(['a', 'b', '0'])
    await flush()
    expect(signals.map((s) => s[0])).toEqual(['b'])
    expect(m.missing).toBe(2)
    m.close()
    m.update(['a', 'z'])
    expect(pcs).toHaveLength(1)
  })

  it('waits for ICE gathering to complete, then signals', async () => {
    behaviour.gathering = 'gathering'
    const m = make()
    m.update(['a', 'b'])
    await flush()
    expect(signals).toHaveLength(0)
    pcs[0]!.listeners.get('icegatheringstatechange')!()
    await flush()
    expect(signals).toHaveLength(0)
    pcs[0]!.iceGatheringState = 'complete'
    pcs[0]!.listeners.get('icegatheringstatechange')!()
    await flush()
    expect(signals).toHaveLength(1)
    expect(pcs[0]!.listeners.size).toBe(0)
  })

  it('stops waiting for ICE after the timeout', async () => {
    behaviour.gathering = 'gathering'
    const m = make()
    m.update(['a', 'b'])
    await flush()
    await vi.advanceTimersByTimeAsync(1_600)
    expect(signals).toHaveLength(1)
  })

  it('does not signal an offer with no local description', async () => {
    behaviour.noLocal = true
    const m = make()
    m.update(['a', 'b'])
    await flush()
    expect(signals).toHaveLength(0)
  })

  it('fails and retries when the offer cannot be made, giving up after the attempts', async () => {
    behaviour.failOffer = true
    const m = make()
    m.update(['a', 'b'])
    await flush()
    expect(pcs).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(pcs).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(pcs).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(pcs).toHaveLength(3)
  })

  it('does not retry a failure of a link it does not initiate', async () => {
    const m = make({}, 'z')
    m.update(['a', 'z'])
    expect(pcs).toHaveLength(0)
    behaviour.failRemote = true
    await m.onSignal('a', 'offer', 'x')
    await vi.advanceTimersByTimeAsync(5_000)
    expect(pcs).toHaveLength(1)
  })

  it('does not retry when the retry timer finds the link back or the mesh closed', async () => {
    behaviour.failOffer = true
    const m = make()
    m.update(['a', 'b'])
    await flush()
    behaviour.failOffer = false
    m.update(['a', 'b'])
    await flush()
    expect(pcs).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(pcs).toHaveLength(2)
    const m2 = make()
    behaviour.failOffer = true
    m2.update(['a', 'b'])
    await flush()
    m2.close()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(pcs).toHaveLength(3)
  })

  it('handles an offer failing after its link was dropped', async () => {
    behaviour.failOffer = 'late'
    const m = make()
    m.update(['a', 'b'])
    m.update(['a'])
    await vi.advanceTimersByTimeAsync(200)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(pcs).toHaveLength(1)
  })

  it('does not call a connection it is told to defer', () => {
    const m = make({ deferCall: () => true })
    m.update(['a', 'b'])
    expect(pcs).toHaveLength(0)
  })

  it('answers an offer and replaces a stale link', async () => {
    const m = make({}, 'z')
    await m.onSignal('a', 'offer', 'x')
    expect(signals).toEqual([['a', 'answer', 'a']])
    await m.onSignal('a', 'offer', 'x')
    expect(pcs).toHaveLength(2)
    expect(signals).toHaveLength(2)
  })

  it('drops an answer when the link was closed while gathering', async () => {
    behaviour.gathering = 'gathering'
    const m = make({}, 'z')
    const p = m.onSignal('a', 'offer', 'x')
    await flush()
    m.close()
    await vi.advanceTimersByTimeAsync(2_000)
    await p
    expect(signals).toHaveLength(0)
  })

  it('ignores answers without a link or in a wrong state, and signals once closed', async () => {
    const m = make()
    await m.onSignal('b', 'answer', 'x')
    m.update(['a', 'b'])
    await flush()
    pcs[0]!.signalingState = 'stable'
    await m.onSignal('b', 'answer', 'x')
    expect(pcs[0]!.remote).toBeNull()
    pcs[0]!.signalingState = 'have-local-offer'
    await m.onSignal('b', 'answer', 'x')
    expect(pcs[0]!.remote).toEqual({ type: 'answer', sdp: 'x' })
    m.close()
    await m.onSignal('b', 'offer', 'x')
    expect(pcs).toHaveLength(1)
  })

  it('opens when both channels are open, relays data and reports closes', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    const [rb, lv] = pcs[0]!.channels as [Chan, Chan]
    rb.open()
    expect(opened).toEqual([])
    lv.open()
    expect(opened).toEqual(['b'])
    rb.onopen!()
    expect(opened).toEqual(['b'])
    expect(m.linked).toEqual(['b'])
    expect(m.missing).toBe(0)
    rb.onmessage!({ data: 'r' })
    lv.onmessage!({ data: 'l' })
    rb.onmessage!({ data: new ArrayBuffer(1) })
    expect(reliable).toEqual([['b', 'r']])
    expect(live).toEqual([['b', 'l']])
    expect(m.sendReliable('b', 'x')).toBe(true)
    expect(m.sendReliable('zz', 'x')).toBe(false)
    expect(m.broadcastReliable('y', 'b')).toBe(0)
    expect(m.broadcastReliable('y')).toBe(1)
    rb.throwOnSend = true
    expect(m.sendReliable('b', 'x')).toBe(false)
    m.broadcastLive('p', 'b')
    expect(lv.sent).toEqual([])
    m.broadcastLive('p')
    expect(lv.sent).toEqual(['p'])
    lv.bufferedAmount = 70_000
    m.broadcastLive('q')
    expect(lv.sent).toEqual(['p'])
    lv.bufferedAmount = 0
    lv.throwOnSend = true
    m.broadcastLive('q')
    lv.readyState = 'closed'
    m.broadcastLive('q')
    rb.onclose!()
    expect(closedConns).toEqual(['b'])
  })

  it('ignores channels of another label', async () => {
    const m = make({}, 'z')
    await m.onSignal('a', 'offer', 'x')
    const pc = pcs[0]!
    const other = new Chan('other')
    pc.ondatachannel!({ channel: other })
    expect(other.onopen).toBeNull()
    const rb = new Chan('rb')
    const lv = new Chan('live')
    pc.ondatachannel!({ channel: rb })
    pc.ondatachannel!({ channel: lv })
    rb.open()
    lv.open()
    expect(opened).toEqual(['a'])
  })

  it('does not fail a replaced link when its channel closes late', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    const old = pcs[0]!.channels[0]!
    m.close()
    old.onclose!()
    expect(pcs).toHaveLength(1)
  })

  it('fails a link on a failed connection state, and ignores it for a replaced link', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    const pc = pcs[0]!
    pc.connectionState = 'connected'
    pc.onconnectionstatechange!()
    expect(pcs).toHaveLength(1)
    pc.connectionState = 'failed'
    pc.onconnectionstatechange!()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(pcs).toHaveLength(2)
    pc.onconnectionstatechange!()
    expect(pcs).toHaveLength(2)
  })

  it('times out a link that never opens, but not one that opened', async () => {
    const m = make()
    m.update(['a', 'b', 'c'])
    await flush()
    openAll(pcs[1]!)
    await vi.advanceTimersByTimeAsync(LINK_TIMEOUT_MS + 1_100)
    expect(opened).toEqual(['c'])
    expect(pcs.length).toBeGreaterThan(2)
  })

  it('does not time out a link that was replaced', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    m.update(['a'])
    await vi.advanceTimersByTimeAsync(LINK_TIMEOUT_MS + 1)
    expect(pcs).toHaveLength(1)
  })

  it('survives a peer connection that throws on close', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    pcs[0]!.closeThrows = true
    m.update(['a'])
    m.close()
    expect(pcs).toHaveLength(1)
  })

  it('holds an open link, rekeys it, and expires it', async () => {
    const m = make()
    m.update(['a', 'b', 'c'])
    await flush()
    expect(m.hold('b')).toBe(false)
    for (const pc of pcs) openAll(pc)
    expect(m.hold('b')).toBe(true)
    expect(m.hold('b')).toBe(false)
    m.update(['a', 'c'])
    expect(m.linked).toContain('b')
    expect(m.rekey('c', 'd')).toBe(false)
    expect(m.rekey('b', 'b')).toBe(false)
    expect(m.rekey('b', 'c')).toBe(true)
    expect(closedConns).toContain('c')
    expect(m.linked).toEqual(['c'])
    expect(m.hold('c')).toBe(true)
    await vi.advanceTimersByTimeAsync(HOLD_MS + 1)
    expect(holdEnds).toEqual(['c'])
    m.close()
    expect(m.hold('c')).toBe(false)
    expect(m.rekey('c', 'e')).toBe(false)
  })

  it('does not end a hold that was re-keyed', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    for (const pc of pcs) openAll(pc)
    m.hold('b')
    m.rekey('b', 'q')
    await vi.advanceTimersByTimeAsync(HOLD_MS + 1)
    expect(holdEnds).toEqual([])
  })

  it('ignores a hold timer whose link was replaced', async () => {
    const m = make()
    m.update(['a', 'b'])
    await flush()
    for (const pc of pcs) openAll(pc)
    m.hold('b')
    await m.onSignal('b', 'offer', 'x')
    await vi.advanceTimersByTimeAsync(HOLD_MS + 1)
    expect(holdEnds).toEqual([])
  })
})
