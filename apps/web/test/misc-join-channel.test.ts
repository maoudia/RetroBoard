import { afterEach, describe, expect, it, vi } from 'vitest'
import { openJoinChannel } from '../app/adapters/join-channel'
import { joinRoomId, type JoinMsg, sealJoinMsg } from '../app/utils/join-code'

/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made WebSocket double */
class FakeWS {
  static all: FakeWS[] = []
  static throwOnClose = false
  readyState = 1
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(public url: string) {
    FakeWS.all.push(this)
  }
  send(d: string) {
    this.sent.push(d)
  }
  close() {
    if (FakeWS.throwOnClose) throw new Error('closed')
    this.readyState = 3
  }
}

const code = 'RB-ABCDEF'
const knock: JoinMsg = { t: 'knock2', n: 'nonce', c: 'commit', name: 'Ada' }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn: () => boolean) => {
  // Bounded by the test timeout, not by a count of polls: a slow runner must not fail it.
  for (let i = 0; i < 20_000 && !fn(); i++) await sleep(2)
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  FakeWS.all = []
  FakeWS.throwOnClose = false
})

async function open(extra: Record<string, unknown> = {}) {
  vi.stubGlobal('window', { location: { protocol: 'https:', host: 'retro.test' } })
  const onMessage = vi.fn()
  const onOpen = vi.fn()
  const onClose = vi.fn()
  const channel = await openJoinChannel(code, '', { onMessage, onOpen, onClose, WS: FakeWS as any, ...extra })
  return { channel, ws: FakeWS.all[0]!, onMessage, onOpen, onClose }
}

describe('join channel', () => {
  it('connects to the side room of the code', async () => {
    const { ws } = await open()
    expect(ws.url).toBe(`wss://retro.test/ws2?room=${encodeURIComponent(await joinRoomId(code))}`)
  })

  it('falls back to the global WebSocket', async () => {
    vi.stubGlobal('WebSocket', FakeWS)
    vi.stubGlobal('window', { location: { protocol: 'http:', host: 'localhost' } })
    await openJoinChannel(code, 'ws://relay', { onMessage: vi.fn() })
    expect(FakeWS.all[0]!.url.startsWith('ws://relay/ws2?room=')).toBe(true)
  })

  it('opens, hears sealed messages, ignores pongs and frames that are not for it', async () => {
    const { ws, onMessage, onOpen } = await open()
    const room = await joinRoomId(code)
    const env = await sealJoinMsg(code, room, knock)
    ws.onmessage!({ data: JSON.stringify({ t: 'welcome', conn: 'AAAAAAAA', peers: [] }) })
    ws.onmessage!({ data: 'pong' })
    ws.onmessage!({ data: 'not json' })
    ws.onmessage!({ data: JSON.stringify({ t: 'nope' }) })
    ws.onmessage!({ data: JSON.stringify({ t: 'peers', peers: [] }) })
    ws.onmessage!({ data: JSON.stringify({ t: 'eph', env: { ...env, ct: 'AAAAAAAAAAAAAAAAAAAAAAAA' } }) })
    ws.onmessage!({ data: JSON.stringify({ t: 'eph', env }) })
    await waitFor(() => onMessage.mock.calls.length > 0)
    await sleep(30)
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onMessage.mock.calls).toEqual([[knock]])
    ws.onerror!()
  })

  it('works without an onOpen callback', async () => {
    const { ws } = await open({ onOpen: undefined, onClose: undefined })
    ws.onmessage!({ data: JSON.stringify({ t: 'welcome', conn: 'AAAAAAAA', peers: [] }) })
    ws.onclose!()
  })

  it('keeps the connection alive and stops when it closes', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { ws, onClose } = await open()
    ws.onopen!()
    vi.advanceTimersByTime(25_000)
    expect(ws.sent).toEqual(['ping'])
    ws.readyState = 0
    vi.advanceTimersByTime(25_000)
    expect(ws.sent).toEqual(['ping'])
    ws.onclose!()
    expect(onClose).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(50_000)
    expect(ws.sent).toEqual(['ping'])
  })

  it('sends sealed messages on an open socket only', async () => {
    const { channel, ws } = await open()
    channel.send(knock)
    await waitFor(() => ws.sent.length > 0)
    expect(JSON.parse(ws.sent[0]!).t).toBe('eph')
    ws.readyState = 0
    channel.send(knock)
    await sleep(30)
    expect(ws.sent).toHaveLength(1)
  })

  it('stays silent once closed, even when the socket cannot close', async () => {
    FakeWS.throwOnClose = true
    const { channel, ws, onMessage, onClose } = await open()
    const env = await sealJoinMsg(code, await joinRoomId(code), knock)
    ws.onmessage!({ data: JSON.stringify({ t: 'eph', env }) })
    channel.close()
    await sleep(30)
    expect(onMessage).not.toHaveBeenCalled()
    ws.onclose!()
    expect(onClose).not.toHaveBeenCalled()
    FakeWS.throwOnClose = false
    channel.close()
    expect(ws.readyState).toBe(3)
  })
})
