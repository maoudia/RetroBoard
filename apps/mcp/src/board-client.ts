/**
 * A headless participant of an encrypted board: it joins with an agent link, keeps a replica of the signed log, and signs its
 * own commands. Everything is encrypted and decrypted here; the relay only sees envelopes. No peer-to-peer links: a missing
 * link makes the others send through the relay.
 */
import {
  EventLog,
  type SignedEvent,
  signEvent,
  type SignerPort,
  type VerifierPort,
  verifyEvent,
} from '@retroboard/application'
import {
  deriveContentKey,
  deriveContentKeyPq,
  fromBase64Url,
  fromUtf8,
  isHybridId,
  open,
  proofBytes,
  seal,
  sign,
  signingKeyPair,
  toBase64Url,
  utf8,
  verify,
  verifyHybrid,
} from '@retroboard/crypto'
import {
  type AgentGrant,
  buildSnapshot,
  type Command,
  parseAgentInvite,
  signingRoom,
  type Snapshot,
} from '@retroboard/domain'
import {
  type Envelope,
  envelopeAad,
  parseEventOrUnknown,
  parseRelayFrame,
  PROTOCOL_VERSION,
} from '@retroboard/protocol'
import { HybridClock, ulid } from '@retroboard/sync'

export interface SocketLike {
  readonly readyState: number
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
}
export type SocketFactory = (url: string, origin: string) => SocketLike

/** Node's WebSocket takes the Origin header the relay asks for. */
const nodeSocket: SocketFactory = (url, origin) =>
  new (WebSocket as unknown as new (u: string, o: { headers: Record<string, string> }) => SocketLike)(url, {
    headers: { Origin: origin },
  })

export interface BoardClientOptions {
  passcode?: string
  socket?: SocketFactory
  now?: () => number
  /** How long `ready` waits for the board and the invitation. */
  timeoutMs?: number
}

const RECONNECT_MS = 2_000

export interface AgentLink {
  readonly origin: string
  readonly ring: NonNullable<ReturnType<typeof parseAgentInvite>>['ring']
  readonly seed: string
}

/** Reads the invitation link the facilitator copied. Throws a message a person can act on. */
export function readAgentLink(link: string): AgentLink {
  const url = URL.parse(link.trim())
  const invite = url && parseAgentInvite(url.hash)
  if (!url || !invite || !['http:', 'https:'].includes(url.protocol))
    throw new Error(
      'This is not an agent invitation link. Ask the facilitator to create one (Invite > Invite an AI agent).',
    )
  return { origin: url.origin, ...invite }
}

export class BoardClient {
  private ws: SocketLike | null = null
  private log: EventLog<SignedEvent>
  private readonly hlc: HybridClock
  private readonly now: () => number
  private queue: Promise<void> = Promise.resolve()
  private contentKey!: Uint8Array
  private signer!: SignerPort
  private conn: string | null = null
  private closed = false
  private histDone = false
  private reconnect: ReturnType<typeof setTimeout> | undefined
  private readonly waiting = new Set<() => void>()

  constructor(
    private readonly link: AgentLink,
    private readonly options: BoardClientOptions = {},
  ) {
    this.now = options.now ?? Date.now
    this.hlc = new HybridClock(this.now)
    this.log = new EventLog<SignedEvent>(link.ring.roomId)
  }

  /** The grant the facilitator signed for my key, once the board holds it. */
  get grant(): AgentGrant | undefined {
    return this.signer ? this.log.ledger.agents?.[this.signer.publicKey] : undefined
  }

  /** Connects and resolves once the board and my invitation are here. */
  async connect(): Promise<AgentGrant> {
    const { ring, seed } = this.link
    if (ring.passcode && !this.options.passcode)
      throw new Error('This board needs its passcode: set RETROBOARD_PASSCODE.')
    const key = fromBase64Url(ring.roomKey)!
    const pass = ring.passcode ? this.options.passcode : undefined
    this.contentKey = await (ring.pq
      ? deriveContentKeyPq(key, ring.roomId, pass)
      : deriveContentKey(key, ring.roomId, pass))
    const pair = await signingKeyPair(fromBase64Url(seed)!)
    this.signer = {
      publicKey: toBase64Url(pair.publicKey),
      sign: async (m) => toBase64Url(await sign(pair.privateKey, utf8(m))),
    }
    this.open()
    await this.until(() => this.histDone && !!this.grant)
    return this.grant!
  }

  private until(done: () => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      if (done()) return resolve()
      const timer = setTimeout(() => {
        this.waiting.delete(check)
        reject(
          new Error(
            'The board did not answer in time. Is the link right (and the passcode), and is someone on the board?',
          ),
        )
      }, this.options.timeoutMs ?? 20_000)
      const check = () => {
        if (!done()) return
        clearTimeout(timer)
        this.waiting.delete(check)
        resolve()
      }
      this.waiting.add(check)
    })
  }

  private open(): void {
    const { ring, origin } = this.link
    const url = `${origin.replace(/^http/, 'ws')}/ws2?room=${encodeURIComponent(ring.roomId)}${ring.maxParticipants === undefined ? '' : `&cap=${ring.maxParticipants}`}`
    const ws = (this.options.socket ?? nodeSocket)(url, origin)
    this.ws = ws
    ws.onmessage = (event) => {
      if (this.ws !== ws || typeof event.data !== 'string' || event.data === 'pong') return
      let raw: unknown
      try {
        raw = JSON.parse(event.data)
      } catch {
        return
      }
      const frame = parseRelayFrame(raw)
      if (frame)
        this.enqueue(async () => {
          if (frame.t === 'welcome') this.conn = frame.conn
          if (frame.t === 'welcome' || frame.t === 'peers') await this.announce()
          if (frame.t === 'hist' || frame.t === 'env') await this.ingest(frame.envs)
          if (frame.t === 'hist' && frame.done) this.histDone = true
          // The relay lost its buffer: what I hold goes back.
          if (frame.t === 'need') await this.publish(this.log.all())
          for (const check of [...this.waiting]) check()
        })
    }
    ws.onclose = () => {
      if (this.closed || this.ws !== ws) return
      this.reconnect = setTimeout(() => this.open(), RECONNECT_MS)
    }
    ws.onerror = () => {
      /* onclose follows */
    }
  }

  private enqueue(job: () => Promise<void>): void {
    this.queue = this.queue.then(job).catch(() => {
      /* a frame that cannot be read is dropped, the next ones go on */
    })
  }

  private async ingest(envs: readonly Envelope[]): Promise<void> {
    const verifier: VerifierPort = {
      verify: async (publicKey, signature, message, proof) => {
        const sig = fromBase64Url(signature)
        // The identity names the scheme: a hybrid one (the facilitator of a post-quantum board) verifies only with both halves.
        if (isHybridId(publicKey)) {
          const bytes = proof ? proofBytes(proof) : null
          return !!sig && !!bytes && verifyHybrid(publicKey, sig, bytes, utf8(message))
        }
        const pub = fromBase64Url(publicKey)
        return !!pub && !!sig && verify(pub, sig, utf8(message))
      },
    }
    for (const env of envs) {
      if (this.log.has(env.id)) continue
      const sealed = fromBase64Url(env.ct)
      const plain = sealed && (await open(this.contentKey, sealed, utf8(envelopeAad(env))).catch(() => null))
      if (!plain) continue
      const parsed = parseEventOrUnknown(JSON.parse(fromUtf8(plain)))
      if (!parsed || parsed.kind !== 'known' || parsed.event.id !== env.id || parsed.event.at !== env.hlc) continue
      const event = parsed.event as SignedEvent
      if (!(await verifyEvent(verifier, signingRoom(this.link.ring), event))) continue
      this.log.insert(event)
      this.hlc.receive(event.at)
    }
  }

  private async sealJson(id: string, hlc: number, value: unknown): Promise<Envelope> {
    const head = { v: PROTOCOL_VERSION, room: this.link.ring.roomId, id, hlc } as const
    return {
      ...head,
      ct: toBase64Url(await seal(this.contentKey, utf8(JSON.stringify(value)), utf8(envelopeAad(head)))),
    }
  }

  private frame(value: unknown): void {
    if (this.ws?.readyState !== 1) throw new Error('Not connected to the board. Try again in a moment.')
    this.ws.send(JSON.stringify(value))
  }

  private async publish(events: readonly SignedEvent[]): Promise<void> {
    for (let i = 0; i < events.length; i += 50) {
      const envs = await Promise.all(events.slice(i, i + 50).map((e) => this.sealJson(e.id, e.at, e)))
      this.frame({ t: 'pub', envs })
    }
  }

  /** Presence, so the room sees the agent among the participants. */
  private async announce(): Promise<void> {
    if (!this.conn || !this.grant) return
    const presence = {
      t: 'presence',
      conn: this.conn,
      name: this.grant.name,
      showName: true,
      key: this.signer.publicKey,
    }
    this.frame({ t: 'eph', env: await this.sealJson(ulid(), this.now(), presence) })
  }

  /** Signs and sends a command. Throws the reason every replica would refuse it with. */
  async send(cmd: Command): Promise<void> {
    await this.queue
    const grant = this.grant
    if (!grant) throw new Error('The board does not hold this invitation.')
    const draft = {
      id: ulid(),
      at: this.hlc.tick(this.log.lastAt),
      body: { t: 'cmd' as const, cmd, name: grant.name, showName: true },
    }
    const verdict = this.log.preview({ ...draft, author: this.signer.publicKey })
    if (!verdict.ok) throw new Error(`The board refused it: ${verdict.reason}.`)
    const event = await signEvent(this.signer, signingRoom(this.link.ring), draft)
    await this.publish([event])
    this.log.insert(event)
  }

  /** The board as this agent sees it: its own pending ideas included. */
  snapshot(): Snapshot {
    const ledger = this.log.ledger
    return buildSnapshot(ledger.board, { cid: this.signer.publicKey }, [], this.now(), {
      ...ledger.selfNames,
      ...ledger.names,
    })
  }

  close(): void {
    this.closed = true
    clearTimeout(this.reconnect)
    this.ws?.close()
  }
}
