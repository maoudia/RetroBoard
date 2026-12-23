/**
 * Relay budgets (change solo-board-parity): what a relay accepts from one socket. The Durable Object and the
 * in-tab relay of a solo board both call checkFrame, so a frame is refused the same way in both.
 */
import { LIMITS } from '@retroboard/domain'
import { type ClientFrame, MAX_FRAME_BYTES, parseClientFrame } from './envelope'

/** Sliding window rate limit, stored in the socket attachment. */
export interface RateWindow {
  windowStart: number
  count: number
}
export function allow(w: RateWindow, now: number, max: number, windowMs: number): boolean {
  if (now - w.windowStart > windowMs) {
    w.windowStart = now
    w.count = 0
  }
  return ++w.count <= max
}

/** Per-socket budgets: board frames, and live frames (presence, cursors, focus) on their own. */
export interface Budgets extends RateWindow {
  eph?: RateWindow
  sig?: RateWindow
}
/** v2 frames are batched, so the budget is in frames, not commands. */
export const FRAME_MAX = LIMITS.rateMax * 2
/** Cursors at 4 Hz plus focus and presence fit; excess live frames are dropped, never fatal. */
export const EPH_MAX = 60
/** WebRTC set-up: one offer or answer per link, a joiner on a full board sends up to 29 at once. */
export const SIG_MAX = 120

export type FrameKind = 'board' | 'live' | 'sig'

/**
 * Whether a frame goes through. Board frames over budget close the socket (abuse);
 * live frames over budget are dropped silently so cursors can never cost a connection.
 */
export function admit(b: Budgets, kind: FrameKind, now: number, windowMs: number): 'ok' | 'drop' | 'close' {
  if (kind === 'live') {
    b.eph ??= { windowStart: now, count: 0 }
    return allow(b.eph, now, EPH_MAX, windowMs) ? 'ok' : 'drop'
  }
  if (kind === 'sig') {
    b.sig ??= { windowStart: now, count: 0 }
    return allow(b.sig, now, SIG_MAX, windowMs) ? 'ok' : 'drop'
  }
  return allow(b, now, FRAME_MAX, windowMs) ? 'ok' : 'close'
}

/** WebSocket close codes and reasons the relay answers with. */
export const CLOSE_TOO_LARGE = { code: 1009, reason: 'Message too large' } as const
export const CLOSE_RATE_LIMIT = { code: 1008, reason: 'Rate limit' } as const
/** A close the relay sent because of what the client sent (size, rate), as opposed to a restart or a network drop. */
export const isRefusalCode = (code: number): boolean => code === CLOSE_TOO_LARGE.code || code === CLOSE_RATE_LIMIT.code

/**
 * What a client sends: at most this many `pub` frames per window, half of FRAME_MAX, so an upload paced by the
 * client never costs the socket even when the network bunches frames at the relay (change deploy-safe-sessions).
 */
export const PUB_PACE_MAX = LIMITS.rateMax

/** Client side of the frame budget: a sliding window of the moments the last frames went out. */
export class FramePacer {
  private readonly sent: number[] = []
  constructor(
    private readonly max: number = PUB_PACE_MAX,
    private readonly windowMs: number = LIMITS.rateWindowMs,
  ) {}

  /** Milliseconds to wait before the next frame may go (0: now). Mirrors `allow`: a window is `windowMs` long inclusive. */
  wait(now: number): number {
    while (this.sent.length && now - this.sent[0]! > this.windowMs) this.sent.shift()
    return this.sent.length < this.max ? 0 : this.sent[0]! + this.windowMs + 1 - now
  }

  /** Records a frame sent at `now`. */
  record(now: number): void {
    this.sent.push(now)
  }
}

export type FrameCheck =
  | { verdict: 'ok'; frame: ClientFrame | null }
  | { verdict: 'drop' }
  | { verdict: 'close'; code: number; reason: string }

/** Size, parse and rate check of one raw message. `frame` is null when the message is not a client frame. */
/** UTF-8 length of a string (a lone surrogate counts 3, as the encoder's replacement character does). */
function utf8Bytes(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c < 0xdc00 && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      n += 4
      i++
    } else n += 3
  }
  return n
}

export function checkFrame(b: Budgets, data: unknown, now: number, windowMs: number): FrameCheck {
  // Length first (cheap, and bytes are never fewer than characters), then the real byte count of multi-byte text.
  if (typeof data !== 'string' || data.length > MAX_FRAME_BYTES || utf8Bytes(data) > MAX_FRAME_BYTES)
    return { verdict: 'close', ...CLOSE_TOO_LARGE }
  let raw: unknown
  try {
    raw = JSON.parse(data)
  } catch {
    /* not JSON: parses as no frame */
  }
  const frame = parseClientFrame(raw)
  // Stryker disable next-line StringLiteral: admit treats every kind other than live and sig as a board frame
  const verdict = admit(b, frame?.t === 'eph' ? 'live' : frame?.t === 'sig' ? 'sig' : 'board', now, windowMs)
  if (verdict === 'drop') return { verdict }
  if (verdict === 'close') return { verdict, ...CLOSE_RATE_LIMIT }
  return { verdict, frame }
}
