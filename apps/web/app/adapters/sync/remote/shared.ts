/**
 * What every network target does the same way (change user-drive-storage, groups 4 to 9): one request with waits on throttling,
 * the refusals as `TargetError`s that carry neither a body nor a name, the path rules, and a bound on requests in flight. The
 * adapters run inside a provider worker, so nothing here needs the page, the application package or a key.
 */
import { TargetError, type TargetErrorCode, isObjectPath, isObjectPrefix } from '@retroboard/application'

export interface RemoteDeps {
  readonly fetch: typeof fetch
  readonly sleep?: (ms: number) => Promise<void>
  readonly now?: () => number
  readonly random?: () => number
  readonly attempts?: number
  readonly maxInFlight?: number
}

/** A wait longer than this is not worth holding a pass for: the scheduler backs off for that long instead. */
export const MAX_AUTO_WAIT_MS = 30_000
const BACKOFF_BASE_MS = 1_000
const BACKOFF_MAX_MS = 60_000
const THROTTLED = new Set([429, 503, 509])

/** Seconds or an HTTP date, in milliseconds; null when absent or unreadable. */
export function retryAfterMs(value: string | null, now: number): number | null {
  if (value === null || value.trim() === '') return null
  if (/^\d+$/.test(value.trim())) return Number(value.trim()) * 1000
  const at = Date.parse(value)
  return Number.isNaN(at) ? null : Math.max(0, at - now)
}

const CODES: Readonly<Record<number, TargetErrorCode>> = {
  401: 'auth-expired',
  403: 'forbidden',
  404: 'not-found',
  409: 'precondition-failed',
  412: 'precondition-failed',
  413: 'too-large',
  507: 'target-full',
  400: 'unsupported',
  405: 'unsupported',
  501: 'unsupported',
  429: 'throttled',
}
/** What a refused request means to the engine. */
export const refusal = (status: number): TargetError => new TargetError(CODES[status] ?? 'unreachable')

export interface RemoteRequest {
  readonly method?: string
  readonly headers?: Record<string, string>
  readonly body?: BodyInit | null
}

export type Send = (url: string, init?: RemoteRequest) => Promise<Response>

/**
 * `fetch` with the policy of a target: no cookie, no referrer, a bounded number at a time, waits on throttling, and a network
 * (or CORS) failure as `unreachable`. The response is returned whatever its status, throttling aside.
 */
export function createSender(deps: RemoteDeps): Send {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const now = deps.now ?? Date.now
  const random = deps.random ?? Math.random
  const attempts = deps.attempts ?? 5
  let free = deps.maxInFlight ?? 3
  const queue: (() => void)[] = []
  const acquire = (): Promise<void> =>
    free > 0 ? ((free -= 1), Promise.resolve()) : new Promise<void>((r) => queue.push(r))
  const release = () => {
    const next = queue.shift()
    if (next) next()
    else free += 1
  }
  return async (url, init = {}) => {
    for (let attempt = 1; ; attempt++) {
      await acquire()
      let res: Response
      try {
        res = await deps.fetch(url, {
          method: init.method ?? 'GET',
          headers: init.headers ?? {},
          body: init.body ?? null,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        })
      } catch (e) {
        throw e instanceof TargetError ? e : new TargetError('unreachable', { cause: e })
      } finally {
        release()
      }
      if (!THROTTLED.has(res.status)) return res
      const wait =
        retryAfterMs(res.headers.get('Retry-After'), now()) ??
        Math.min(BACKOFF_BASE_MS * 2 ** (attempt - 1), BACKOFF_MAX_MS) * (0.5 + random() / 2)
      if (attempt >= attempts || wait > MAX_AUTO_WAIT_MS)
        throw new TargetError('throttled', { retryAfterMs: Math.ceil(wait) })
      await sleep(Math.ceil(wait))
    }
  }
}

export function checkPath(path: string): void {
  if (!isObjectPath(path)) throw new TargetError('unsupported')
}
export function checkPrefix(prefix: string): void {
  if (!isObjectPrefix(prefix)) throw new TargetError('unsupported')
}

export const bytesOf = async (res: Response): Promise<Uint8Array> => new Uint8Array(await res.arrayBuffer())

export async function jsonOf<T>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T
  } catch (e) {
    throw new TargetError('unreachable', { cause: e })
  }
}

/**
 * A server address a person typed: HTTPS, or plain HTTP to this machine only (a local server), with no credentials in it.
 * Returns it without a trailing slash, or null.
 */
export function serverUrl(text: string): string | null {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return null
  if (url.username || url.password || url.search || url.hash) return null
  return url.href.replace(/\/+$/, '')
}

/** The text of the first `<name>` element of an XML fragment, whatever its namespace prefix; workers have no XML parser. */
export function xmlText(xml: string, name: string): string | null {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`).exec(xml)
  return m ? unescapeXml(m[1]!.trim()) : null
}
export const xmlBlocks = (xml: string, name: string): string[] =>
  [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'g'))].map(
    (m) => m[1]!,
  )

const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }
export const unescapeXml = (text: string): string =>
  text.replace(/&(lt|gt|quot|apos|amp);/g, (_m, name: string) => ENTITIES[name]!)
