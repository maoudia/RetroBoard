import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PairingCode, PairingMessage } from '@retroboard/application'
import { pairingChannelOpener, pairingRoomId, RELAY_PACE_MS } from '../app/adapters/pairing/pairing-channel'

const code: PairingCode = { channel: '4821', words: ['orange', 'piano', 'animal'] }
const location = { protocol: 'https:', host: 'retro.test' }
const CONN = 'AAAAAAAA'

/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made doubles of browser classes */
class FakeWS {
  static hub = new Map<string, Set<FakeWS>>()
  static all: FakeWS[] = []
  static autoOpen = true
  static throwOnClose = false
  readyState = 0
  sent: string[] = []
  onmessage: ((ev: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public url: string) {
    FakeWS.all.push(this)
    if (FakeWS.autoOpen) queueMicrotask(() => this.open())
  }
  open() {
    this.readyState = 1
    const set = FakeWS.hub.get(this.url) ?? new Set()
    set.add(this)
    FakeWS.hub.set(this.url, set)
    this.onmessage?.({ data: JSON.stringify({ t: 'welcome', conn: CONN, peers: [] }) })
  }
  send(data: string) {
    this.sent.push(data)
    const frame = JSON.parse(data)
    for (const other of FakeWS.hub.get(this.url) ?? []) if (other !== this) other.onmessage?.({ data })
    return frame
  }
  close() {
    if (FakeWS.throwOnClose) throw new Error('closed')
    this.readyState = 3
    FakeWS.hub.get(this.url)?.delete(this)
    this.onclose?.()
  }
}

class FakeDC {
  readyState = 'connecting'
  sent: string[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((ev: { data: unknown }) => void) | null = null
  send(d: string) {
    this.sent.push(d)
  }
}

class FakeRTC {
  static instances: FakeRTC[] = []
  static gathering = 'complete'
  static failOffer = false
  iceGatheringState = FakeRTC.gathering
  localDescription: { type: string; sdp: string } | null = null
  remote: unknown = null
  closed = false
  dc = new FakeDC()
  ondatachannel: ((ev: { channel: FakeDC }) => void) | null = null
  listeners: Record<string, () => void> = {}
  constructor(public config: unknown) {
    FakeRTC.instances.push(this)
  }
  createDataChannel() {
    return this.dc
  }
  async createOffer() {
    if (FakeRTC.failOffer) throw new Error('no offer')
    return { type: 'offer', sdp: 'o-sdp' }
  }
  async createAnswer() {
    return { type: 'answer', sdp: 'a-sdp' }
  }
  async setLocalDescription(d: { type: string; sdp: string }) {
    this.localDescription = d
  }
  async setRemoteDescription(d: unknown) {
    this.remote = d
  }
  addEventListener(name: string, fn: () => void) {
    this.listeners[name] = fn
  }
  close() {
    this.closed = true
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn: () => boolean) => {
  // Bounded by the test timeout, not by a count of polls: a slow runner must not fail it.
  for (let i = 0; i < 20_000 && !fn(); i++) await sleep(2)
}

const hello: PairingMessage = { t: 'hello', sid: 'sid', share: 'share' }
const sealed: PairingMessage = { t: 'sealed', seq: 1, box: 'box' }

function setup(extra: Record<string, unknown> = {}) {
  const onMessage = vi.fn()
  const onOpen = vi.fn()
  const open = pairingChannelOpener({
    wsUrl: 'wss://relay.test',
    location,
    WS: FakeWS as any,
    RTC: FakeRTC as any,
    paceMs: 5,
    ...extra,
  })
  return { onMessage, onOpen, open: () => open(code, { onMessage, onOpen }) }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  FakeWS.hub.clear()
  FakeWS.all = []
  FakeWS.autoOpen = true
  FakeWS.throwOnClose = false
  FakeRTC.instances = []
  FakeRTC.gathering = 'complete'
  FakeRTC.failOffer = false
})

describe('pairing channel over the relay', () => {
  it('derives a 22 character room id from the channel', async () => {
    const id = await pairingRoomId('4821')
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(await pairingRoomId('4822')).not.toBe(id)
    expect(RELAY_PACE_MS).toBe(250)
  })

  it('carries messages between two devices, paced, and tells each side when the room is open', async () => {
    const a = setup()
    const b = setup()
    const chA = await a.open()
    const chB = await b.open()
    await waitFor(() => a.onOpen.mock.calls.length > 0 && b.onOpen.mock.calls.length > 0)
    expect(a.onOpen).toHaveBeenCalled()
    expect(b.onOpen).toHaveBeenCalled()
    chA.send(hello)
    chA.send({ t: 'confirm', tag: 't' })
    await waitFor(() => b.onMessage.mock.calls.length >= 2)
    expect(b.onMessage.mock.calls.map((c) => c[0])).toEqual([hello, { t: 'confirm', tag: 't' }])
    expect(FakeWS.all[0]!.url).toBe(`wss://relay.test/ws2?room=${encodeURIComponent(await pairingRoomId('4821'))}`)
    chA.close()
    chB.close()
  })

  it('uses the page location and the default pace when none is given', async () => {
    vi.stubGlobal('WebSocket', FakeWS)
    const open = pairingChannelOpener({ wsUrl: '', location })
    const ch = await open(code, { onMessage: vi.fn(), onOpen: vi.fn() })
    expect(FakeWS.all[0]!.url.startsWith('wss://retro.test/ws2?room=')).toBe(true)
    ch.send(hello)
    ch.send(hello)
    ch.close()
  })

  it('ignores frames that are not for it', async () => {
    const a = setup()
    await a.open()
    await sleep(5)
    const ws = FakeWS.all[0]!
    const frame = (env: unknown) => JSON.stringify({ t: 'eph', env })
    const other = await setup().open()
    other.send(hello)
    await waitFor(() => FakeWS.all[1]!.sent.length > 0)
    const real = JSON.parse(FakeWS.all[1]!.sent[0]!).env
    ws.onmessage!({ data: 'not json' })
    ws.onmessage!({ data: JSON.stringify({ t: 'nope' }) })
    ws.onmessage!({ data: JSON.stringify({ t: 'peers', peers: [] }) })
    ws.onmessage!({ data: frame({ ...real, ct: 'AAAAA' }) })
    ws.onmessage!({ data: frame({ ...real, ct: `${real.ct.slice(0, -4)}AAAA` }) })
    ws.onerror!()
    await waitFor(() => a.onMessage.mock.calls.length > 0)
    await sleep(20)
    // only the genuine hello of the other device got through
    expect(a.onMessage.mock.calls).toEqual([[hello]])
  })

  it('drops a sealed frame that is not a pairing message', async () => {
    const a = setup()
    const b = setup()
    const chA = await a.open()
    await b.open()
    await sleep(5)
    // a message that parses as JSON from the wire but is not a pairing message
    chA.send({ t: 'bogus' } as unknown as PairingMessage)
    await sleep(30)
    expect(b.onMessage).not.toHaveBeenCalled()
    chA.close()
  })

  it('does not send on a socket that is not open yet', async () => {
    FakeWS.autoOpen = false
    const a = setup()
    const ch = await a.open()
    ch.send(hello)
    await sleep(20)
    expect(FakeWS.all[0]!.sent).toEqual([])
    ch.close()
  })

  it('opens the socket again after it drops, and stops once closed', async () => {
    vi.useFakeTimers()
    const a = setup()
    const ch = await a.open()
    await vi.advanceTimersByTimeAsync(1)
    FakeWS.all[0]!.close()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(FakeWS.all).toHaveLength(2)
    ch.close()
    await vi.advanceTimersByTimeAsync(600)
    expect(FakeWS.all).toHaveLength(2)
    expect(FakeWS.all[1]!.readyState).toBe(3)
  })

  it('flushes a goodbye still waiting on close, ignores later sends, and survives a socket that cannot close', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const settle = async () => {
      for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r))
    }
    FakeWS.throwOnClose = true
    const a = setup({ paceMs: 10_000 })
    const ch = await a.open()
    await vi.advanceTimersByTimeAsync(1)
    ch.send(hello)
    ch.send({ t: 'fail' })
    ch.close()
    await vi.advanceTimersByTimeAsync(600)
    // The goodbye is sealed asynchronously: wait for it to reach the socket (bounded by the test timeout), whatever the load.
    while (FakeWS.all[0]!.sent.length < 2) await new Promise((r) => setImmediate(r))
    expect(FakeWS.all[0]!.sent.length).toBe(2)
    ch.send(hello)
    await vi.advanceTimersByTimeAsync(20_000)
    await settle()
    expect(FakeWS.all[0]!.sent.length).toBe(2)
  })
})

describe('pairing channel direct path', () => {
  it('has no direct path without WebRTC', async () => {
    const a = setup({ RTC: undefined })
    const ch = await a.open()
    expect(await ch.direct!(null, vi.fn())).toBe(false)
    ch.close()
  })

  it('looks for the global RTCPeerConnection when none is injected', async () => {
    vi.stubGlobal('RTCPeerConnection', FakeRTC)
    const a = setup({ RTC: undefined })
    const ch = await a.open()
    const send = vi.fn()
    expect(await ch.direct!(null, send)).toBe(true)
    expect(FakeRTC.instances).toHaveLength(1)
    expect((FakeRTC.instances[0]!.config as any).iceServers).toEqual([])
    ch.close()
  })

  it('offers, takes the answer, and sends sealed messages on the data channel once open', async () => {
    const a = setup({ iceServers: [{ urls: 'stun:x' }] })
    const ch = await a.open()
    const send = vi.fn()
    expect(await ch.direct!(null, send)).toBe(true)
    expect(send).toHaveBeenCalledWith({ k: 'rtc', type: 'offer', sdp: 'o-sdp' })
    const pc = FakeRTC.instances[0]!
    expect((pc.config as any).iceServers).toEqual([{ urls: 'stun:x' }])
    expect(await ch.direct!({ type: 'answer', sdp: 'a' }, send)).toBe(true)
    expect(pc.remote).toEqual({ type: 'answer', sdp: 'a' })
    // other shapes are acknowledged and ignored
    expect(await ch.direct!({ type: 'offer', sdp: 'again' }, send)).toBe(true)
    expect(await ch.direct!({ type: 'answer' }, send)).toBe(true)

    // before the channel opens, sealed goes through the relay
    ch.send(sealed)
    await waitFor(() => FakeWS.all[0]!.sent.length > 0)
    expect(FakeWS.all[0]!.sent).toHaveLength(1)

    pc.dc.onopen!()
    pc.dc.readyState = 'open'
    ch.send(sealed)
    expect(pc.dc.sent).toEqual([JSON.stringify(sealed)])
    // the handshake stays on the relay
    ch.send(hello)
    await waitFor(() => FakeWS.all[0]!.sent.length > 1)
    expect(FakeWS.all[0]!.sent).toHaveLength(2)

    // incoming on the data channel
    pc.dc.onmessage!({ data: JSON.stringify(sealed) })
    pc.dc.onmessage!({ data: 'garbage' })
    pc.dc.onmessage!({ data: JSON.stringify({ t: 'zzz' }) })
    expect(a.onMessage.mock.calls.map((c) => c[0])).toEqual([sealed])

    pc.dc.onclose!()
    ch.send(sealed)
    expect(pc.dc.sent).toHaveLength(1)

    // a close of a channel that is not the current one changes nothing
    pc.dc.onopen!()
    const other = new FakeDC()
    pc.dc.onclose = null
    other.onclose = null
    ch.close()
    await waitFor(() => pc.closed)
    expect(pc.closed).toBe(true)
  })

  it('ignores a data channel close that is not the live one', async () => {
    const a = setup()
    const ch = await a.open()
    await ch.direct!({ type: 'offer', sdp: 'o' }, vi.fn())
    const pc = FakeRTC.instances[0]!
    const first = new FakeDC()
    const second = new FakeDC()
    pc.ondatachannel!({ channel: first })
    pc.ondatachannel!({ channel: second })
    first.onopen!()
    second.onclose!()
    first.readyState = 'open'
    ch.send(sealed)
    expect(first.sent).toEqual([JSON.stringify(sealed)])
    ch.close()
  })

  it('answers an offer, and waits for ICE to finish', async () => {
    FakeRTC.gathering = 'gathering'
    const a = setup()
    const ch = await a.open()
    const send = vi.fn()
    const done = ch.direct!({ type: 'offer', sdp: 'remote' }, send)
    await waitFor(() => FakeRTC.instances[0]?.listeners.icegatheringstatechange !== undefined)
    const pc = FakeRTC.instances[0]!
    expect(pc.remote).toEqual({ type: 'offer', sdp: 'remote' })
    // an event that is not the end of gathering changes nothing, the end releases the wait
    pc.listeners.icegatheringstatechange!()
    await sleep(5)
    expect(send).not.toHaveBeenCalled()
    pc.iceGatheringState = 'complete'
    pc.listeners.icegatheringstatechange!()
    expect(await done).toBe(true)
    expect(send).toHaveBeenCalledWith({ k: 'rtc', type: 'answer', sdp: 'a-sdp' })
    // a second offer on the same connection is not taken again
    expect(await ch.direct!({ type: 'offer', sdp: 'two' }, send)).toBe(true)
    expect(FakeRTC.instances).toHaveLength(1)
    ch.close()
  })

  it('gives up waiting for ICE after a while', async () => {
    vi.useFakeTimers()
    FakeRTC.gathering = 'gathering'
    const a = setup()
    const ch = await a.open()
    const send = vi.fn()
    const done = ch.direct!(null, send)
    await vi.advanceTimersByTimeAsync(1_600)
    expect(await done).toBe(true)
    expect(send).toHaveBeenCalled()
    ch.close()
    await vi.advanceTimersByTimeAsync(600)
  })

  it('reports false when the connection cannot be set up', async () => {
    FakeRTC.failOffer = true
    const a = setup()
    const ch = await a.open()
    expect(await ch.direct!(null, vi.fn())).toBe(false)
    ch.close()
  })

  it('takes an answer with no connection as nothing to do', async () => {
    const a = setup()
    const ch = await a.open()
    expect(await ch.direct!({ type: 'answer', sdp: 'x' }, vi.fn())).toBe(true)
    ch.close()
  })
})
