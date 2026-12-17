/** Shared by the poker room tests: the board's transport over the relay stand-in of the board tests. */
import { vi } from 'vitest'
import type { ChannelHandlers, ReplicaStorePort, SignerPort } from '@retroboard/application'
import type { KeyRing } from '@retroboard/domain'
import type { Envelope } from '@retroboard/protocol'
import { ed25519Verifier } from '../app/adapters/signing'
import { EncryptedRelayTransport } from '../app/transport/encrypted'
import { deriveRingContentKey } from '../app/utils/content-key'
import { FakeRelay, FakeSocket } from './sync-harness'

/** The shared transport of a room over the relay stand-in: what the page builds through `$ports.pokerChannel`. */
export const chan =
  (ring: KeyRing, WS: typeof WebSocket, replica?: ReplicaStorePort, passcode?: string) =>
  (signer: SignerPort, handlers: ChannelHandlers) =>
    new EncryptedRelayTransport(
      'ws://relay.test/ws2',
      ring,
      handlers,
      (async () => ({
        contentKey: await deriveRingContentKey(ring, passcode),
        session: signer,
        facilitator: ring.facilitatorSecret ? signer : null,
        verifier: ed25519Verifier,
        WS,
        p2p: false,
        kind: 'poker' as const,
        creator: !!ring.facilitatorSecret,
        ...(replica ? { replica } : {}),
      }))(),
    )

/** The relay stand-in of the board tests (welcome, history, peers, fan-out) with a record of the frames the clients sent. `initial`: envelopes the room already holds. */
export function relay(initial: Envelope[] = []) {
  const room = new FakeRelay()
  const frames: string[] = []
  if (initial.length) {
    const seed = new FakeSocket(room, { online: true })
    seed.readyState = 1
    room.fromClient(seed, JSON.stringify({ t: 'pub', envs: initial }))
  }
  class Socket extends FakeSocket {
    constructor() {
      super(room, { online: true })
    }
    send(text: string): void {
      frames.push(text)
      super.send(text)
    }
  }
  return { WS: Socket as unknown as typeof WebSocket, frames, room, sockets: room.sockets }
}
/** The `pub` frames of a record: what the relay stored (presence and pings are not the room). */
export const pubFrames = (frames: string[]) =>
  frames
    .filter((f) => f !== 'ping')
    .map((f) => JSON.parse(f) as { t: string; envs: Record<string, unknown>[] })
    .filter((f) => f.t === 'pub')

/** `vi.waitFor` with room for a slow runner: the clients talk through real signatures and sealing. */
export const until = (check: () => void) => vi.waitFor(check, { timeout: 8_000 })
