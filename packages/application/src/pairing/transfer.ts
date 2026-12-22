/**
 * The data path of a device pairing (change sync-ux, group 5): the sealed objects of a vault, from one device to the other,
 * over the paired channel. The sender says what it has, the receiver asks for what it lacks, and each chunk is acknowledged
 * before the next, so a channel that drops resumes where it stopped (`resend`) and nothing arrives twice. The objects are
 * already sealed with the vault's keys: this layer reads none of them and adds no merge rule.
 */
import { type ObjectInfo, type SyncTargetPort, isObjectPath } from '../ports/sync-target'

export type TransferMessage =
  | { readonly k: 'have'; readonly last: boolean; readonly objects: readonly (readonly [string, number])[] }
  | { readonly k: 'want'; readonly last: boolean; readonly paths: readonly string[] }
  | { readonly k: 'chunk'; readonly path: string; readonly i: number; readonly n: number; readonly data: string }
  | { readonly k: 'ack'; readonly path: string; readonly i: number }
  /** Everything that was asked for has been sent. */
  | { readonly k: 'sent' }

/** A chunk fits in one sealed relay envelope with its framing. */
export const TRANSFER_CHUNK_BYTES = 7_500
const PAGE = 60
const MAX_OBJECTS = 20_000
const MAX_BYTES = 64 * 1024 * 1024

const isPath = (v: unknown): v is string => typeof v === 'string' && isObjectPath(v)
const isCount = (v: unknown, max: number): v is number =>
  Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= max

// Web platform globals, named here because this layer has no DOM types.
const { atob, btoa } = globalThis as unknown as { atob: (text: string) => string; btoa: (text: string) => string }
const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string): Uint8Array | null => {
  // Stryker disable BlockStatement: undefined is refused by the same check as null (next-line misses a block that spans lines)
  try {
    return Uint8Array.from(atob(text), (c: string) => c.charCodeAt(0))
  } catch {
    return null
  }
}

// Stryker restore BlockStatement
/** Untrusted input to a transfer message, or null. */
export function parseTransferMessage(v: unknown): TransferMessage | null {
  const m = v as Record<string, unknown> | null
  if (!m) return null
  if (m.k === 'sent') return { k: 'sent' }
  if (m.k === 'have') {
    const ok =
      typeof m.last === 'boolean' &&
      Array.isArray(m.objects) &&
      m.objects.length <= PAGE &&
      m.objects.every((o) => Array.isArray(o) && isPath(o[0]) && isCount(o[1], MAX_BYTES))
    return ok ? { k: 'have', last: m.last as boolean, objects: m.objects as [string, number][] } : null
  }
  if (m.k === 'want') {
    const ok = typeof m.last === 'boolean' && Array.isArray(m.paths) && m.paths.length <= PAGE && m.paths.every(isPath)
    return ok ? { k: 'want', last: m.last as boolean, paths: m.paths as string[] } : null
  }
  if (!isPath(m.path) || !isCount(m.i, MAX_BYTES / TRANSFER_CHUNK_BYTES)) return null
  if (m.k === 'ack') return { k: 'ack', path: m.path, i: m.i }
  if (m.k !== 'chunk' || !isCount(m.n, Math.ceil(MAX_BYTES / TRANSFER_CHUNK_BYTES)) || m.i >= m.n) return null
  // Stryker disable next-line ConditionalExpression: a number has no length and fails the second test anyway
  return typeof m.data === 'string' && m.data.length <= Math.ceil(TRANSFER_CHUNK_BYTES / 3) * 4
    ? { k: 'chunk', path: m.path, i: m.i, n: m.n, data: m.data }
    : null
}

export interface TransferOptions {
  readonly send: (message: TransferMessage) => void
  /** Where the objects this side sends are read. */
  readonly source: () => SyncTargetPort
  /** Where the objects of the peer are written. */
  readonly sink: SyncTargetPort
  /** The peer has sent everything this side asked for. Called once per offer of the peer. */
  readonly onReceived: () => void
  /** This side's offer is complete: the peer has acknowledged every chunk it asked for. */
  readonly onSent?: () => void
  readonly onProgress?: (done: number, total: number) => void
  /** Ask only for paths the sink does not have: what is already there is never overwritten (a live target). */
  readonly onlyMissing?: boolean
}

export interface Transfer {
  /** Tells the peer what this side holds; it asks for what it lacks. */
  offer(): Promise<void>
  receive(message: TransferMessage): Promise<void>
  /** Sends the last message that has no answer yet: after a reconnection or a silence. */
  resend(): void
}

export function createTransfer(options: TransferOptions): Transfer {
  const { send, source, sink, onReceived, onSent, onProgress, onlyMissing = false } = options
  // The sender's side.
  let offered: [string, number][] | null = null
  let queue: string[] | null = null
  let total = 0
  let current: { path: string; bytes: Uint8Array; i: number; n: number } | null = null
  /** "sent" went out: an empty queue alone does not say it, the last object may still be being read. */
  let finished = false
  // The receiver's side.
  const seen = new Map<string, number>()
  const parts = new Map<string, Uint8Array[]>()
  let received = false
  let chain: Promise<void> = Promise.resolve()

  function pages<T>(items: readonly T[], message: (slice: T[], last: boolean) => TransferMessage) {
    for (let at = 0; at === 0 || at < items.length; at += PAGE)
      send(message(items.slice(at, at + PAGE), at + PAGE >= items.length))
  }
  const sendOffer = () => pages(offered!, (objects, last) => ({ k: 'have', last, objects }))
  const sendChunk = () => {
    const c = current!
    send({
      k: 'chunk',
      path: c.path,
      i: c.i,
      n: c.n,
      data: toBase64(c.bytes.subarray(c.i * TRANSFER_CHUNK_BYTES, (c.i + 1) * TRANSFER_CHUNK_BYTES)),
    })
  }

  async function next() {
    for (;;) {
      const path = queue!.shift()
      onProgress?.(total - queue!.length - (path === undefined ? 0 : 1), total)
      if (path === undefined) {
        current = null
        finished = true
        send({ k: 'sent' })
        onSent?.()
        return
      }
      const got = await source().get(path)
      // An object compacted away since the offer is skipped: its content is in a newer one.
      if (!got) continue
      current = { path, bytes: got.bytes, i: 0, n: Math.max(1, Math.ceil(got.bytes.length / TRANSFER_CHUNK_BYTES)) }
      sendChunk()
      return
    }
  }

  async function store(m: TransferMessage & { k: 'chunk' }) {
    const data = fromBase64(m.data)
    if (!data) return
    const chunks = parts.get(m.path) ?? []
    // Chunks come one at a time: an older one is a resend (acknowledged again), a later one cannot happen.
    if (m.i > chunks.length) return
    if (m.i === chunks.length) chunks.push(data)
    parts.set(m.path, chunks)
    if (chunks.length === m.n) {
      const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
      let at = 0
      for (const c of chunks) {
        bytes.set(c, at)
        at += c.length
      }
      await sink.put(m.path, bytes)
      parts.delete(m.path)
      done.set(m.path, m.n)
    }
    send({ k: 'ack', path: m.path, i: m.i })
  }
  /** Objects already written, so a resent last chunk is acknowledged and not started again. */
  const done = new Map<string, number>()

  async function askFor() {
    const paths: string[] = []
    for (const [path, size] of seen) {
      const have = await sink.stat(path)
      if (!have || (!onlyMissing && have.size !== size)) {
        paths.push(path)
        done.delete(path)
      }
    }
    pages(paths, (slice, last) => ({ k: 'want', last, paths: slice }))
  }

  // Stryker disable next-line ArrayDeclaration: only paths of the offer are taken from it
  const incoming: string[] = []

  async function handle(m: TransferMessage) {
    if (m.k === 'have') {
      received = false
      // Stryker disable next-line EqualityOperator,ConditionalExpression: a bound against a hostile peer, one more or less changes nothing
      for (const [path, size] of m.objects) if (seen.size < MAX_OBJECTS) seen.set(path, size)
      if (m.last) await askFor()
      return
    }
    if (m.k === 'want') {
      if (!offered) return
      // Stryker disable next-line EqualityOperator,ConditionalExpression: the same bound
      for (const p of m.paths) if (incoming.length < MAX_OBJECTS) incoming.push(p)
      if (!m.last) return
      const mine = new Set(offered.map(([p]) => p))
      // A second answer to a resent offer while objects are on their way changes nothing.
      if (!current) {
        queue = incoming.filter((p) => mine.has(p))
        total = queue.length
        incoming.length = 0
        await next()
      } else incoming.length = 0
      return
    }
    if (m.k === 'chunk') {
      const stored = done.get(m.path)
      if (stored !== undefined) return send({ k: 'ack', path: m.path, i: m.i })
      return store(m)
    }
    if (m.k === 'ack') {
      if (!current || current.path !== m.path || current.i !== m.i) return
      current.i++
      if (current.i < current.n) sendChunk()
      else await next()
      return
    }
    if (!received) {
      received = true
      onReceived()
    }
  }

  return {
    async offer() {
      const objects: ObjectInfo[] = []
      for await (const o of source().list('')) objects.push(o)
      offered = objects.map((o) => [o.path, o.size])
      queue = null
      current = null
      finished = false
      sendOffer()
    },
    receive(message) {
      chain = chain.then(() => handle(message))
      return chain
    },
    resend() {
      if (current) sendChunk()
      else if (offered && !queue) sendOffer()
      else if (finished) send({ k: 'sent' })
    },
  }
}
