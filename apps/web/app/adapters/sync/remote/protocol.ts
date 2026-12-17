/**
 * The typed messages between the page and a provider worker (change user-drive-storage, groups 4 to 9). The page holds the
 * `SyncTargetPort`, the worker holds the network; between them travel the settings of the connection (once), sealed bytes,
 * object paths, error codes, and, for Dropbox, each renewed refresh token.
 */
import type { TargetErrorCode } from '@retroboard/application'
import type { DropboxSettings } from './dropbox-auth'
import type { GdriveSettings } from './gdrive-auth'
import type { GithubSettings } from './github'
import type { HttpSettings } from './http-store'
import type { S3Settings } from './s3'
import type { WebdavSettings } from './webdav'

export interface RemoteSettingsByKind {
  github: GithubSettings
  gdrive: GdriveSettings
  dropbox: DropboxSettings
  webdav: WebdavSettings
  s3: S3Settings
  http: HttpSettings
}
export type RemoteKind = keyof RemoteSettingsByKind
export type RemoteConnection = {
  [K in RemoteKind]: { readonly kind: K; readonly settings: RemoteSettingsByKind[K] }
}[RemoteKind]

export const REMOTE_KINDS: readonly RemoteKind[] = ['github', 'gdrive', 'dropbox', 'webdav', 's3', 'http']
export const isRemoteKind = (v: unknown): v is RemoteKind => REMOTE_KINDS.includes(v as RemoteKind)

/** The fixed script of each provider; the user-typed servers share one (`apps/relay/src/core/headers.ts` gives each its policy). */
export const REMOTE_WORKER_URL: Readonly<Record<RemoteKind, string>> = {
  github: '/sync/github.js',
  gdrive: '/sync/gdrive.js',
  dropbox: '/sync/dropbox.js',
  webdav: '/sync/net.js',
  s3: '/sync/net.js',
  http: '/sync/net.js',
}

export type RemoteRequestMessage =
  | { readonly id: number; readonly op: 'config'; readonly connection: RemoteConnection }
  /** Whether the place can be used, and for a server what it honours: answers the settings to keep. */
  | { readonly id: number; readonly op: 'check' }
  | { readonly id: number; readonly op: 'list'; readonly prefix: string }
  | { readonly id: number; readonly op: 'get'; readonly path: string }
  | {
      readonly id: number
      readonly op: 'put'
      readonly path: string
      readonly bytes: Uint8Array
      readonly ifMatch?: string
    }
  | { readonly id: number; readonly op: 'delete'; readonly path: string }
  | { readonly id: number; readonly op: 'stat'; readonly path: string }
  | { readonly id: number; readonly op: 'flush' }

export interface RemoteValue {
  readonly settings?: RemoteConnection['settings']
  readonly objects?: readonly { path: string; size: number; etag: string; modifiedAt?: number }[]
  readonly found?: { bytes: Uint8Array; etag: string } | null
  readonly etag?: string
  readonly info?: { path: string; size: number; etag: string; modifiedAt?: number } | null
}

export type RemoteReply =
  | { readonly id: number; readonly ok: true; readonly value: RemoteValue }
  /** `reason` is `public` for a GitHub repository anyone can read. */
  | {
      readonly id: number
      readonly ok: false
      readonly code: TargetErrorCode
      readonly retryAfterMs?: number
      readonly reason?: 'public'
    }
  | { readonly event: 'refresh-token'; readonly refreshToken: string }
