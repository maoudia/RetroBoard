/**
 * The page's side of a provider worker (change user-drive-storage, groups 4 to 9): a `SyncTargetPort` whose calls travel as
 * typed messages. The worker is started on the first use, so a browser that never connects a provider never fetches its script.
 */
import { type ObjectInfo, type SyncTargetPort, type TargetCapabilities, TargetError } from '@retroboard/application'
import {
  REMOTE_WORKER_URL,
  type RemoteConnection,
  type RemoteReply,
  type RemoteRequestMessage,
  type RemoteValue,
} from './protocol'

export interface RemoteWorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void
  onmessage: ((event: { data: RemoteReply }) => void) | null
  onerror: ((event: unknown) => void) | null
  terminate(): void
}

export const createRemoteWorker = (url: string): RemoteWorkerLike => new Worker(url) as unknown as RemoteWorkerLike

export interface RemoteClient {
  readonly target: SyncTargetPort
  /** Whether the place can be used; resolves with the settings to keep. */
  check(): Promise<RemoteConnection['settings']>
  onRefreshToken(listener: (token: string) => void): void
  close(): void
}

export function createRemoteClient(
  connection: RemoteConnection,
  make: (url: string) => RemoteWorkerLike = createRemoteWorker,
): RemoteClient {
  let worker: RemoteWorkerLike | null = null
  let ready: Promise<RemoteValue> | null = null
  let next = 1
  const waiting = new Map<number, { resolve: (v: RemoteValue) => void; reject: (e: Error) => void }>()
  let listener: ((token: string) => void) | null = null

  const lose = () => {
    for (const job of waiting.values()) job.reject(new TargetError('unreachable'))
    waiting.clear()
    worker?.terminate()
    worker = null
    ready = null
  }

  function start(): RemoteWorkerLike {
    if (worker) return worker
    const w = make(REMOTE_WORKER_URL[connection.kind])
    w.onmessage = ({ data }) => {
      if ('event' in data) {
        listener?.(data.refreshToken)
        return
      }
      const job = waiting.get(data.id)
      waiting.delete(data.id)
      if (!job) return
      if (data.ok) job.resolve(data.value)
      else
        job.reject(
          new TargetError(data.code, {
            ...(data.retryAfterMs === undefined ? {} : { retryAfterMs: data.retryAfterMs }),
            ...(data.reason ? { cause: data.reason } : {}),
          }),
        )
    }
    // A worker that fails to load (offline, blocked) is a target that cannot be reached, not an exception.
    w.onerror = lose
    return (worker = w)
  }

  const send = (message: Record<string, unknown>, transfer: Transferable[] = []): Promise<RemoteValue> =>
    new Promise((resolve, reject) => {
      const id = next++
      waiting.set(id, { resolve, reject })
      start().postMessage({ id, ...message }, transfer)
    })
  async function call(
    message: Omit<RemoteRequestMessage, 'id'> | Record<string, unknown>,
    transfer: Transferable[] = [],
  ): Promise<RemoteValue> {
    // A plain copy: the settings may be a reactive object of the page, which a message cannot carry.
    ready ??= send({ op: 'config', connection: JSON.parse(JSON.stringify(connection)) as RemoteConnection })
    await ready
    return send(message as Record<string, unknown>, transfer)
  }

  const capabilities: TargetCapabilities = {
    conditionalPut: (connection.settings as { conditional?: boolean }).conditional === false ? 'none' : 'etag',
    atomicPut: true,
    listsModifiedTime: false,
    maxObjectBytes: 64 * 1024 * 1024,
  }
  const target: SyncTargetPort = {
    kind: connection.kind,
    capabilities,
    async *list(prefix) {
      for (const o of (await call({ op: 'list', prefix })).objects ?? []) yield o as ObjectInfo
    },
    async get(path) {
      return (await call({ op: 'get', path })).found ?? null
    },
    async put(path, bytes, opts) {
      const copy = bytes.slice()
      const out = await call(
        { op: 'put', path, bytes: copy, ...(opts?.ifMatch === undefined ? {} : { ifMatch: opts.ifMatch }) },
        [copy.buffer as ArrayBuffer],
      )
      return { etag: out.etag ?? '' }
    },
    async delete(path) {
      await call({ op: 'delete', path })
    },
    async stat(path) {
      return ((await call({ op: 'stat', path })).info ?? null) as ObjectInfo | null
    },
    // Only a GitHub repository commits a pass as one step.
    ...(connection.kind === 'github'
      ? {
          flush: async () => {
            await call({ op: 'flush' })
          },
        }
      : {}),
  }

  return {
    target,
    check: async () => (await call({ op: 'check' })).settings ?? connection.settings,
    onRefreshToken: (l) => {
      listener = l
    },
    close: lose,
  }
}
