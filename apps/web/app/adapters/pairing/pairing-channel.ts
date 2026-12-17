/**
 * What carries a device pairing (change sync-ux, group 5): the side room of the code's channel on the relay (live frames, which
 * are neither buffered nor stored), and a direct WebRTC data channel for the sealed messages when the two devices can open one.
 * The relay path is paced to stay inside the live budget and the free plan; the direct path is not.
 */
import { type PairingCode, type PairingMessage, parsePairingMessage } from '@retroboard/application'
import { fromBase64Url, fromUtf8, hkdf, open, seal, toBase64Url, utf8 } from '@retroboard/crypto'
import { type Envelope, envelopeAad, parseRelayFrame, PROTOCOL_VERSION } from '@retroboard/protocol'
import { buildWs2Url } from '~/transport/encrypted'
import { ulid } from '@retroboard/sync'
import type { OpenPairingChannel, PairingChannel } from './pairing-flow'

/** Between two frames on the relay: four a second, under the live budget of 60 per 10 seconds. */
export const RELAY_PACE_MS = 250
/** A relay socket that drops is opened again after this long; the exchange carries on where it was. */
const RECONNECT_MS = 1_000
/** Non-trickle ICE: gathering is waited for, never longer than this. */
const ICE_WAIT_MS = 1_500

export async function pairingRoomId(channel: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(`rb-pair-room|${channel}`)))).slice(
    0,
    22,
  )
}
// The channel is public: this seal only gives the frames the shape of every other envelope. The secrets are inside, sealed
// with the keys of the exchange.
const frameKey = (channel: string) => hkdf(utf8(channel), utf8('rb-pair'), utf8('frame-key'))

export interface PairingChannelOptions {
  readonly wsUrl: string
  readonly location: Pick<Location, 'protocol' | 'host'>
  readonly iceServers?: RTCIceServer[]
  readonly WS?: typeof WebSocket
  readonly RTC?: typeof RTCPeerConnection
  readonly paceMs?: number
}

function iceDone(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ICE_WAIT_MS)
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer)
        resolve()
      }
    })
  })
}

export function pairingChannelOpener(options: PairingChannelOptions): OpenPairingChannel {
  return async (code: PairingCode, handlers) => {
    const room = await pairingRoomId(code.channel)
    const key = await frameKey(code.channel)
    const WS = options.WS ?? WebSocket
    const RTC = options.RTC ?? (typeof RTCPeerConnection === 'undefined' ? undefined : RTCPeerConnection)
    let ws: WebSocket
    let retry: ReturnType<typeof setTimeout> | undefined
    const waiting: PairingMessage[] = []
    let pacing: ReturnType<typeof setInterval> | undefined
    let closed = false
    let pc: RTCPeerConnection | null = null
    let direct: RTCDataChannel | null = null

    const receive = (m: PairingMessage | null) => {
      if (m && !closed) handlers.onMessage(m)
    }

    async function post(message: PairingMessage) {
      const head = { v: PROTOCOL_VERSION, room, id: ulid(), hlc: Date.now() } as const
      const ct = toBase64Url(await seal(key, utf8(JSON.stringify(message)), utf8(envelopeAad(head))))
      if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'eph', env: { ...head, ct } satisfies Envelope }))
    }
    function drain() {
      const next = waiting.shift()
      if (next) void post(next)
      else {
        clearInterval(pacing)
        pacing = undefined
      }
    }

    function bind(channel: RTCDataChannel) {
      channel.onopen = () => {
        direct = channel
      }
      channel.onclose = () => {
        if (direct === channel) direct = null
      }
      channel.onmessage = (ev: MessageEvent) => {
        try {
          receive(parsePairingMessage(JSON.parse(String(ev.data))))
        } catch {
          /* not ours */
        }
      }
    }

    /** Offer (data null), then answer: each side sends its whole description once. */
    async function negotiate(data: unknown, send: (data: unknown) => void): Promise<boolean> {
      if (!RTC) return false
      const m = data as { type?: unknown; sdp?: unknown } | null
      try {
        if (m === null) {
          pc = new RTC({ iceServers: options.iceServers ?? [] })
          bind(pc.createDataChannel('pair', { ordered: true }))
          await pc.setLocalDescription(await pc.createOffer())
        } else if (m.type === 'offer' && typeof m.sdp === 'string' && !pc) {
          pc = new RTC({ iceServers: options.iceServers ?? [] })
          pc.ondatachannel = (ev) => bind(ev.channel)
          await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp })
          await pc.setLocalDescription(await pc.createAnswer())
        } else {
          if (m.type === 'answer' && typeof m.sdp === 'string')
            await pc?.setRemoteDescription({ type: 'answer', sdp: m.sdp })
          return true
        }
        await iceDone(pc)
        send({ k: 'rtc', type: pc.localDescription!.type, sdp: pc.localDescription!.sdp })
        return true
      } catch {
        return false
      }
    }

    function connect() {
      ws = new WS(buildWs2Url(options.wsUrl, room, options.location))
      ws.onmessage = onFrame
      ws.onclose = () => {
        if (!closed) retry = setTimeout(connect, RECONNECT_MS)
      }
      ws.onerror = () => {
        /* onclose follows */
      }
    }
    const onFrame = (ev: MessageEvent) => {
      let raw: unknown
      try {
        raw = JSON.parse(String(ev.data))
      } catch {
        return
      }
      const frame = parseRelayFrame(raw)
      if (!frame) return
      if (frame.t === 'welcome') handlers.onOpen()
      if (frame.t !== 'eph') return
      const sealed = fromBase64Url(frame.env.ct)
      void (sealed ? open(key, sealed, utf8(envelopeAad(frame.env))) : Promise.resolve(null)).then((plain) => {
        if (plain)
          try {
            receive(parsePairingMessage(JSON.parse(fromUtf8(plain))))
          } catch {
            /* not ours */
          }
      })
    }

    connect()

    const channel: PairingChannel = {
      send(message) {
        if (closed) return
        // The direct path carries the data; the handshake stays on the relay.
        if (message.t === 'sealed' && direct?.readyState === 'open') return direct.send(JSON.stringify(message))
        waiting.push(message)
        if (!pacing) {
          drain()
          pacing = setInterval(drain, options.paceMs ?? RELAY_PACE_MS)
        }
      },
      direct: negotiate,
      close() {
        // A goodbye still waiting is sent before the socket goes.
        for (const message of waiting.splice(0)) void post(message)
        closed = true
        clearInterval(pacing)
        clearTimeout(retry)
        setTimeout(() => {
          try {
            ws.close()
          } catch {
            /* already closed */
          }
          pc?.close()
        }, 500)
      },
    }
    return channel
  }
}
