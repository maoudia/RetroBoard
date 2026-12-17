/**
 * The two ends of a device pairing (change sync-ux, group 5), over whatever carries the messages. The host (the device that
 * has the vault) sends the grant (vault id, key and where the vault is kept, never a provider credential) and its sealed
 * objects; the joiner merges them into its own data and sends back what the host lacks, so both end with the same library.
 */
import {
  type PairingCode,
  type PairingFailure,
  type PairingMessage,
  type PairingSession,
  type SyncTargetPort,
  type Transfer,
  PAIRING_TTL_MS,
  createPairingSession,
  createTransfer,
  parseTransferMessage,
} from '@retroboard/application'
import { pairingCrypto } from './pairing-crypto'
import { isRemoteKind } from '~/adapters/sync/remote/protocol'
import type { ProviderKind } from '~/adapters/sync/sync-state'

export type PairingStage = 'waiting' | 'connecting' | 'transfer' | 'done' | 'failed'
export type PairingProblem = PairingFailure | 'no-answer' | 'lost' | 'merge'

export interface PairingProgress {
  readonly stage: PairingStage
  readonly problem?: PairingProblem
  readonly done?: number
  readonly total?: number
}

export interface PairingChannel {
  send(message: PairingMessage): void
  /** The path the next sealed messages may take instead, once the two devices can talk directly. */
  direct?(data: unknown, send: (data: unknown) => void): Promise<boolean>
  close(): void
}
export type OpenPairingChannel = (
  code: PairingCode,
  handlers: { onMessage: (m: PairingMessage) => void; onOpen: () => void },
) => Promise<PairingChannel>

/** Where the vault of the host is kept, shown to the joiner so that it can connect there too. */
export interface PairingGrant {
  readonly vaultId: string
  readonly key: string
  readonly kind: ProviderKind
  readonly name: string
}

/** A silence of this long means a message was lost: the last one goes again. */
export const RESEND_MS = 3_000
/** Silences in a row before the pairing is given up. */
const GIVE_UP = 20

interface Common {
  readonly code: PairingCode
  readonly open: OpenPairingChannel
  readonly onProgress: (progress: PairingProgress) => void
}

export interface PairingHandle {
  close(): void
}

function parseGrant(v: Record<string, unknown>): PairingGrant | null {
  const text = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max
  const kind = v.kind === 'folder' || v.kind === 'onedrive' || isRemoteKind(v.kind) ? v.kind : null
  return text(v.vaultId, 64) && text(v.key, 64) && kind && text(v.name, 255)
    ? { vaultId: v.vaultId, key: v.key, kind, name: v.name }
    : null
}

/** The shared plumbing: the session on the channel, the transfer inside it, and the resend of whatever went unanswered. */
function plumbing(
  role: 'issuer' | 'joiner',
  options: Common & { expiresAt?: number },
  hooks: {
    paired: () => void
    data: (data: Record<string, unknown>) => void
    resend: () => void
  },
) {
  let stage: PairingStage = role === 'issuer' ? 'waiting' : 'connecting'
  let channel: PairingChannel | null = null
  let session: PairingSession | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  let heard = false
  let silences = 0
  let closed = false

  const report = (progress: PairingProgress) => {
    stage = progress.stage
    options.onProgress(progress)
  }
  const stop = () => {
    clearInterval(timer)
    timer = undefined
  }
  function close() {
    if (closed) return
    closed = true
    stop()
    channel?.close()
  }
  function fail(problem: PairingProblem) {
    if (stage === 'failed' || stage === 'done') return
    report({ stage: 'failed', problem })
    close()
  }
  function tick() {
    if (heard) {
      heard = false
      silences = 0
      return
    }
    if (++silences > GIVE_UP) return fail('lost')
    if (session?.state() === 'paired') hooks.resend()
    // The joiner's first message had no answer: nobody is waiting with this code.
    else if (role === 'joiner' && silences * RESEND_MS >= 15_000) fail('no-answer')
    // The issuer waits for someone to type the code until it expires.
    else if (role === 'issuer' && session?.state() === 'waiting') {
      silences = 0
      if (options.expiresAt !== undefined && Date.now() > options.expiresAt) fail('expired')
    }
  }

  async function start() {
    channel = await options.open(options.code, {
      onMessage: (m) => {
        heard = true
        void session?.receive(m)
      },
      onOpen: () => {
        void session?.start()
      },
    })
    if (closed) {
      channel.close()
      return
    }
  }
  session = createPairingSession({
    role,
    code: options.code,
    crypto: pairingCrypto,
    send: (m) => channel?.send(m),
    onPaired: () => {
      report({ stage: 'transfer' })
      hooks.paired()
    },
    onFail: (reason) => fail(reason),
    onData: (d) => {
      if (typeof d === 'object' && d !== null) hooks.data(d as Record<string, unknown>)
    },
    ...(options.expiresAt !== undefined ? { expiresAt: options.expiresAt } : {}),
  })
  report({ stage })
  timer = setInterval(tick, RESEND_MS)
  void start().catch(() => fail('lost'))

  return {
    report,
    fail,
    stop,
    close,
    send: (data: unknown) => void session!.send(data),
    channel: () => channel,
    stage: () => stage,
  }
}

export interface HostOptions extends Common {
  readonly target: SyncTargetPort
  readonly grant: PairingGrant
  /** The joiner's objects are in the target. */
  readonly merged: () => void
  readonly expiresAt?: number
}

export function hostPairing(options: HostOptions): PairingHandle {
  let transfer: Transfer | null = null
  /** The joiner asked for objects: it has the grant. */
  let granted = false
  const grant = () => net.send({ k: 'grant', ...options.grant })
  const net = plumbing(
    'issuer',
    { ...options, expiresAt: options.expiresAt ?? Date.now() + PAIRING_TTL_MS },
    {
      paired: () => {
        transfer = createTransfer({
          send: (m) => net.send(m),
          source: () => options.target,
          sink: options.target,
          onlyMissing: true,
          onProgress: (done, total) => net.report({ stage: 'transfer', done, total }),
          onReceived: () => {
            options.merged()
            net.send({ k: 'bye' })
            net.report({ stage: 'done' })
            net.stop()
          },
        })
        grant()
        void transfer.offer().catch(() => net.fail('lost'))
      },
      data: (d) => {
        if (d.k === 'rtc') {
          void net.channel()?.direct?.(d, (reply) => net.send(reply))
          return
        }
        const message = parseTransferMessage(d)
        if (!message || !transfer) return
        if (message.k === 'want') granted = true
        // The joiner's last message again: it missed the goodbye.
        if (net.stage() === 'done') {
          if (message.k === 'sent') net.send({ k: 'bye' })
          return
        }
        void transfer.receive(message).catch(() => net.fail('lost'))
      },
      resend: () => {
        if (!granted) grant()
        transfer?.resend()
      },
    },
  )
  return { close: net.close }
}

export interface JoinOptions extends Common {
  /** An empty target that receives the host's copy. */
  readonly staging: SyncTargetPort
  /** Merges the received copy into this device's data and writes this device's own data into it. False when it cannot be opened. */
  readonly adopt: (grant: PairingGrant, copy: SyncTargetPort) => Promise<boolean>
  /** The grant once known, so the screen can say where the vault is kept. */
  readonly onGrant?: (grant: PairingGrant) => void
}

export function joinPairing(options: JoinOptions): PairingHandle {
  let grant: PairingGrant | null = null
  let transfer: Transfer | null = null
  let offering = false
  const net = plumbing('joiner', options, {
    paired: () => {
      transfer = createTransfer({
        send: (m) => net.send(m),
        source: () => options.staging,
        sink: options.staging,
        onProgress: (done, total) => net.report({ stage: 'transfer', done, total }),
        onReceived: () =>
          void options
            .adopt(grant!, options.staging)
            .then(async (ok) => {
              if (!ok) return net.fail('merge')
              offering = true
              await transfer!.offer()
            })
            .catch(() => net.fail('merge')),
      })
      // Ask for a direct path between the two devices; the relay carries on until it opens, or always when it does not.
      void net.channel()?.direct?.(null, (data) => net.send(data))
    },
    data: (d) => {
      if (d.k === 'rtc') {
        void net.channel()?.direct?.(d, (reply) => net.send(reply))
        return
      }
      if (d.k === 'grant') {
        const next = parseGrant(d)
        if (next && !grant) {
          grant = next
          options.onGrant?.(next)
        }
        return
      }
      if (d.k === 'bye') {
        if (offering) {
          net.report({ stage: 'done' })
          net.stop()
        }
        return
      }
      const message = parseTransferMessage(d)
      // Nothing is taken before the grant: it says which vault this is.
      if (message && transfer && grant) void transfer.receive(message).catch(() => net.fail('lost'))
    },
    resend: () => {
      transfer?.resend()
    },
  })
  return { close: net.close }
}
