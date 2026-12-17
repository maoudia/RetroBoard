/**
 * `SyncTargetPort` over an S3-compatible bucket (change user-drive-storage, group 8): requests signed here with AWS Signature
 * Version 4 over WebCrypto (no SDK), path-style addressing, `ListObjectsV2` with its pages, `If-None-Match` and `If-Match` for
 * the writes that need them. Whether a store honours those is probed when it is connected and recorded in the settings.
 */
import { type ObjectInfo, type ObjectPath, type SyncTargetPort, TargetError } from '@retroboard/application'
import {
  type RemoteDeps,
  bytesOf,
  checkPath,
  checkPrefix,
  createSender,
  refusal,
  serverUrl,
  xmlBlocks,
  xmlText,
} from './shared'
import { signV4 } from './sigv4'

export interface S3Settings {
  readonly endpoint: string
  readonly region: string
  readonly bucket: string
  readonly accessKeyId: string
  readonly secretAccessKey: string
  /** What the probe found: false for a store that ignores preconditions. */
  readonly conditional?: boolean
}

const BUCKET = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/

export type ProbedTarget = SyncTargetPort & {
  check(): Promise<void>
  /** Writes a probe object twice, create-only: a store that accepts the second ignores preconditions. */
  probe(): Promise<boolean>
}

export function createS3Target(settings: S3Settings, deps: RemoteDeps): ProbedTarget {
  const endpoint = serverUrl(settings.endpoint)
  if (!endpoint || !BUCKET.test(settings.bucket)) throw new TargetError('unsupported')
  const send = createSender(deps)
  const now = deps.now ?? Date.now
  const bucket = `${endpoint}/${settings.bucket}`
  const keyUrl = (path: string): string => `${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`

  async function call(
    method: string,
    url: string,
    headers: Record<string, string> = {},
    body?: Uint8Array,
  ): Promise<Response> {
    const signed = await signV4({
      method,
      url: new URL(url),
      headers,
      body: body ?? new Uint8Array(0),
      region: settings.region,
      service: 's3',
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
      now: now(),
    })
    return send(url, { method, headers: signed, body: (body ?? null) as BodyInit | null })
  }

  const infoOf = (path: string, res: Response): ObjectInfo => ({
    path,
    size: Number(res.headers.get('Content-Length') ?? 0),
    etag: res.headers.get('ETag') ?? '',
  })

  async function stat(path: ObjectPath): Promise<ObjectInfo | null> {
    checkPath(path)
    const res = await call('HEAD', keyUrl(path))
    if (res.status === 404) return null
    if (!res.ok) throw refusal(res.status)
    return infoOf(path, res)
  }

  async function write(path: string, bytes: Uint8Array, headers: Record<string, string>): Promise<{ etag: string }> {
    const res = await call('PUT', keyUrl(path), { 'content-type': 'application/octet-stream', ...headers }, bytes)
    // A missing object under `If-Match` is a failed precondition; a missing bucket is not.
    if (res.status === 404 && headers['if-match'] !== undefined) throw new TargetError('precondition-failed')
    if (!res.ok) throw refusal(res.status)
    return { etag: res.headers.get('ETag') ?? (await stat(path))?.etag ?? '' }
  }

  return {
    kind: 's3',
    capabilities: {
      conditionalPut: settings.conditional === false ? 'none' : 'etag',
      atomicPut: true,
      listsModifiedTime: true,
      maxObjectBytes: 64 * 1024 * 1024,
    },
    async *list(prefix) {
      checkPrefix(prefix)
      let token: string | null = null
      do {
        const query = new URLSearchParams({
          'list-type': '2',
          prefix,
          ...(token === null ? {} : { 'continuation-token': token }),
        })
        const res = await call('GET', `${bucket}?${query.toString()}`)
        if (!res.ok) throw refusal(res.status)
        const xml = await res.text()
        for (const block of xmlBlocks(xml, 'Contents')) {
          const path = xmlText(block, 'Key') ?? ''
          const modified = Date.parse(xmlText(block, 'LastModified') ?? '')
          yield {
            path,
            size: Number(xmlText(block, 'Size') ?? 0),
            etag: xmlText(block, 'ETag') ?? '',
            ...(Number.isNaN(modified) ? {} : { modifiedAt: modified }),
          }
        }
        token = xmlText(xml, 'IsTruncated') === 'true' ? xmlText(xml, 'NextContinuationToken') : null
      } while (token !== null)
    },
    async get(path) {
      checkPath(path)
      const res = await call('GET', keyUrl(path))
      if (res.status === 404) return null
      if (!res.ok) throw refusal(res.status)
      return { bytes: await bytesOf(res), etag: res.headers.get('ETag') ?? '' }
    },
    async put(path, bytes, opts) {
      checkPath(path)
      const match = opts?.ifMatch
      return write(
        path,
        bytes,
        match === undefined ? {} : match === 'absent' ? { 'if-none-match': '*' } : { 'if-match': match },
      )
    },
    async delete(path) {
      checkPath(path)
      const res = await call('DELETE', keyUrl(path))
      if (!res.ok && res.status !== 404) throw refusal(res.status)
    },
    stat,
    async probe() {
      const path = 'probe.bin'
      await call('DELETE', keyUrl(path))
      await write(path, new Uint8Array([1]), { 'if-none-match': '*' })
      const second = await call(
        'PUT',
        keyUrl(path),
        { 'content-type': 'application/octet-stream', 'if-none-match': '*' },
        new Uint8Array([2]),
      )
      await call('DELETE', keyUrl(path))
      // 412 or 409 is the precondition honoured; 501 is a store that says it does not implement it.
      return second.status === 412 || second.status === 409
    },
    async check() {
      const res = await call('GET', `${bucket}?list-type=2&max-keys=1`)
      if (!res.ok) throw refusal(res.status)
    },
  }
}
