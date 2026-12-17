/**
 * The handshake of a device pairing (change sync-ux, group 5) as a message-driven state machine, whatever carries the
 * messages. The joiner (who typed or scanned the code) speaks first:
 *
 *   joiner  hello {sid, share}            issuer  share {share, tag}
 *   joiner  confirm {tag}                 both sides then exchange `sealed` messages
 *
 * One code, one run: the issuer answers the first `hello` only, and any failure burns the code. The issuer also refuses a
 * `hello` that arrives after the code expired.
 */
import type { PairingCryptoPort, PairingKeys, PairingRole, PairingRun } from '../ports/pairing'
import type { PairingCode } from './code'

export type PairingMessage =
  | { readonly t: 'hello'; readonly sid: string; readonly share: string }
  | { readonly t: 'share'; readonly share: string; readonly tag: string }
  | { readonly t: 'confirm'; readonly tag: string }
  | { readonly t: 'sealed'; readonly seq: number; readonly box: string }
  | { readonly t: 'fail' }

export type PairingFailure = 'wrong-code' | 'expired' | 'refused'
export type PairingState = 'waiting' | 'confirming' | 'paired' | 'failed'

export interface PairingSessionOptions {
  readonly role: PairingRole
  readonly code: PairingCode
  readonly crypto: PairingCryptoPort
  readonly send: (message: PairingMessage) => void
  readonly onPaired: () => void
  readonly onFail: (reason: PairingFailure) => void
  /** A sealed message of the paired peer, already opened and parsed. */
  readonly onData: (data: unknown) => void
  /** Issuer only: the code stops working at this time. */
  readonly expiresAt?: number
  readonly now?: () => number
}

const isStr = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
/** The cap of one sealed box (a relay envelope carries at most 16 KiB). */
export const PAIRING_BOX_CHARS = 15_000

/** Untrusted input to a message, or null. */
export function parsePairingMessage(v: unknown): PairingMessage | null {
  const m = v as Record<string, unknown> | null
  if (!m) return null
  if (m.t === 'hello') return isStr(m.sid) && isStr(m.share) ? { t: 'hello', sid: m.sid, share: m.share } : null
  if (m.t === 'share') return isStr(m.share) && isStr(m.tag) ? { t: 'share', share: m.share, tag: m.tag } : null
  if (m.t === 'confirm') return isStr(m.tag) ? { t: 'confirm', tag: m.tag } : null
  if (m.t === 'sealed')
    return Number.isSafeInteger(m.seq) && (m.seq as number) >= 0 && isStr(m.box, PAIRING_BOX_CHARS)
      ? { t: 'sealed', seq: m.seq as number, box: m.box }
      : null
  return m.t === 'fail' ? { t: 'fail' } : null
}

export interface PairingSession {
  readonly state: () => PairingState
  /** Joiner: sends the first message. The issuer only waits. */
  start(): Promise<void>
  receive(message: PairingMessage): Promise<void>
  /** Seals and sends; only once paired. */
  send(data: unknown): Promise<void>
}

export function createPairingSession(options: PairingSessionOptions): PairingSession {
  const { role, code, crypto, send, onPaired, onFail, onData } = options
  const now = options.now ?? Date.now
  const secret = code.words.join(' ')
  let state: PairingState = 'waiting'
  let run: PairingRun | null = null
  let keys: PairingKeys | null = null
  let sendSeq = 0
  let received = -1
  /** Messages are handled one at a time, in the order they came. */
  let queue: Promise<void> = Promise.resolve()

  function fail(reason: PairingFailure, tell: boolean) {
    if (state === 'failed') return
    state = 'failed'
    keys = null
    if (tell) send({ t: 'fail' })
    onFail(reason)
  }

  async function onHello(message: PairingMessage & { t: 'hello' }) {
    // A second hello is another attempt: it is not answered.
    if (role !== 'issuer' || state !== 'waiting') return
    if (now() > (options.expiresAt ?? Infinity)) return fail('expired', true)
    state = 'confirming'
    run = await crypto.start({ secret, channel: code.channel, sid: message.sid, role })
    keys = await run.finish(message.share)
    // Stryker disable next-line ConditionalExpression: without keys the next line fails the same way, this one says why
    if (!keys) return fail('refused', true)
    send({ t: 'share', share: run.share, tag: await keys.tag() })
  }

  async function handle(message: PairingMessage) {
    if (message.t === 'hello') return onHello(message)
    if (message.t === 'fail') return fail('refused', false)
    if (message.t === 'share') {
      if (role !== 'joiner' || state !== 'confirming' || !run) return
      const finished = await run.finish(message.share)
      if (!finished || !(await finished.check(message.tag))) return fail('wrong-code', true)
      keys = finished
      send({ t: 'confirm', tag: await keys.tag() })
      state = 'paired'
      return onPaired()
    }
    if (message.t === 'confirm') {
      if (role !== 'issuer' || state !== 'confirming') return
      // Messages are handled in order: the hello before this one made the keys.
      if (!(await keys!.check(message.tag))) return fail('wrong-code', true)
      state = 'paired'
      return onPaired()
    }
    // Only a paired session has anything sealed to read, and it has its keys.
    if (state !== 'paired') return
    // A replayed or reordered message is dropped; the transfer resends what is not acknowledged.
    if (message.seq <= received) return
    const text = await keys!.open(message.seq, message.box)
    if (text === null) return
    received = message.seq
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      return
    }
    onData(data)
  }

  return {
    state: () => state,
    async start() {
      if (role !== 'joiner' || state !== 'waiting') return
      state = 'confirming'
      const sid = crypto.sid()
      run = await crypto.start({ secret, channel: code.channel, sid, role })
      send({ t: 'hello', sid, share: run.share })
    },
    receive(message) {
      queue = queue.then(() => handle(message)).catch(() => fail('refused', true))
      return queue
    },
    async send(data) {
      if (state !== 'paired') return
      const seq = sendSeq++
      const box = await keys!.seal(seq, JSON.stringify(data))
      send({ t: 'sealed', seq, box })
    },
  }
}
