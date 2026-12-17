/**
 * What a provider worker does with a message (change user-drive-storage, groups 4 to 9): make the target of the connection and
 * run one operation of it. A plain function over a `fetch`, so a test drives it in the page; each worker script gives it the
 * kinds it serves and connects it to `postMessage`.
 */
import { type ObjectInfo, TargetError, type SyncTargetPort } from '@retroboard/application'
import type { RemoteConnection, RemoteKind, RemoteReply, RemoteRequestMessage, RemoteValue } from './protocol'
import type { RemoteDeps } from './shared'

export interface BuiltTarget {
  readonly target: SyncTargetPort
  /** Throws when the place cannot be used; answers the settings to keep. */
  check(): Promise<RemoteConnection['settings']>
}
export type TargetBuilder<K extends RemoteKind> = (
  settings: Extract<RemoteConnection, { kind: K }>['settings'],
  deps: RemoteDeps,
  emit: (reply: RemoteReply) => void,
) => BuiltTarget
export type Builders = { [K in RemoteKind]?: TargetBuilder<K> }

const plain = (o: ObjectInfo) => ({
  path: o.path,
  size: o.size,
  etag: o.etag,
  ...(o.modifiedAt === undefined ? {} : { modifiedAt: o.modifiedAt }),
})

export function createRemoteWorkerCore(
  builders: Builders,
  deps: RemoteDeps,
  emit: (reply: RemoteReply) => void,
): (request: RemoteRequestMessage) => Promise<RemoteReply> {
  let built: BuiltTarget | null = null
  const ready = (): BuiltTarget => {
    if (!built) throw new TargetError('unsupported')
    return built
  }

  const handlers: {
    [K in RemoteRequestMessage['op']]: (
      request: Extract<RemoteRequestMessage, { op: K }>,
    ) => Promise<RemoteValue> | RemoteValue
  } = {
    config(r) {
      const build = Object.hasOwn(builders, r.connection.kind)
        ? (builders[r.connection.kind] as TargetBuilder<RemoteKind>)
        : null
      if (!build) throw new TargetError('unsupported')
      built = build(r.connection.settings as never, deps, emit)
      return {}
    },
    async check() {
      return { settings: await ready().check() }
    },
    async list(r) {
      const objects: ObjectInfo[] = []
      for await (const o of ready().target.list(r.prefix)) objects.push(o)
      return { objects: objects.map(plain) }
    },
    async get(r) {
      return { found: await ready().target.get(r.path) }
    },
    async put(r) {
      return {
        etag: (await ready().target.put(r.path, r.bytes, r.ifMatch === undefined ? undefined : { ifMatch: r.ifMatch }))
          .etag,
      }
    },
    async delete(r) {
      await ready().target.delete(r.path)
      return {}
    },
    async stat(r) {
      const info = await ready().target.stat(r.path)
      return { info: info ? plain(info) : null }
    },
    async flush() {
      await ready().target.flush?.()
      return {}
    },
  }

  return async (request) => {
    try {
      const handler = Object.hasOwn(handlers, request.op)
        ? (handlers[request.op] as (r: RemoteRequestMessage) => Promise<RemoteValue> | RemoteValue)
        : null
      if (!handler) throw new TargetError('unsupported')
      return { id: request.id, ok: true, value: await handler(request) }
    } catch (e) {
      // Only the code leaves the worker, and the one reason the person needs: never a message or a response body.
      const known = e instanceof TargetError ? e : new TargetError('unreachable')
      return {
        id: request.id,
        ok: false,
        code: known.code,
        ...(known.retryAfterMs === undefined ? {} : { retryAfterMs: known.retryAfterMs }),
        ...((known as { cause?: unknown }).cause === 'public' ? { reason: 'public' as const } : {}),
      }
    }
  }
}

/** Connects the core to a worker's messages. */
export function serveRemoteWorker(
  builders: Builders,
  scope: {
    postMessage(message: unknown, transfer?: Transferable[]): void
    onmessage: ((event: MessageEvent<RemoteRequestMessage>) => void) | null
  },
): void {
  const emit = (reply: RemoteReply) => scope.postMessage(reply)
  const handle = createRemoteWorkerCore(builders, { fetch: (input, init) => fetch(input, init) }, emit)
  scope.onmessage = (event) => {
    // A dedicated worker only hears its own page, whose messages carry no origin.
    if (event.origin !== '') return
    void handle(event.data).then((reply) => {
      const found = 'ok' in reply && reply.ok ? reply.value.found : null
      scope.postMessage(reply, found ? [found.bytes.buffer as ArrayBuffer] : [])
    })
  }
}
