/**
 * What this deployment offers of the providers that sign in (change user-drive-storage, groups 4 to 6): the public client ids of
 * `/providers.json` and, in the e2e harness only, where their endpoints are. GitHub needs no registration and is always offered.
 */
import type { OauthProvider } from './session'
import { GOOGLE_AUTHORIZE } from './gdrive-auth'
import { CALLBACK_PATH } from '~/adapters/sync/onedrive-config'

export const DROPBOX_AUTHORIZE = 'https://www.dropbox.com/oauth2/authorize'

export interface RemoteProviders {
  readonly dropbox: OauthProvider | null
  readonly gdrive: OauthProvider | null
  readonly githubApi: string | null
}

interface Served {
  clientId?: unknown
  authorize?: unknown
  api?: unknown
  content?: unknown
}

const web = (v: unknown): string | undefined =>
  typeof v === 'string' && /^https?:\/\//.test(v) ? v.replace(/\/+$/, '') : undefined

export function remoteProviders(json: unknown, origin: string): RemoteProviders {
  const served = json as { dropbox?: Served; gdrive?: Served; github?: Served } | null
  const oauth = (kind: 'dropbox' | 'gdrive', s: Served | undefined, authorize: string): OauthProvider | null => {
    if (typeof s?.clientId !== 'string' || s.clientId === '') return null
    const api = web(s.api)
    const content = web(s.content)
    return {
      kind,
      clientId: s.clientId,
      authorize: web(s.authorize) ?? authorize,
      redirectUri: `${origin}${CALLBACK_PATH}`,
      ...(api ? { api } : {}),
      ...(content ? { content } : {}),
    }
  }
  return {
    dropbox: oauth('dropbox', served?.dropbox, DROPBOX_AUTHORIZE),
    gdrive: oauth('gdrive', served?.gdrive, GOOGLE_AUTHORIZE),
    githubApi: web(served?.github?.api) ?? null,
  }
}

/** What a connection is called where its folder name is shown: never a credential. */
export function remoteLabel(connection: { kind: string; settings: object }): string {
  const s = connection.settings as { repository?: string; url?: string; endpoint?: string; bucket?: string }
  const host = (url: string) => {
    try {
      return new URL(url).host
    } catch {
      return url
    }
  }
  if (connection.kind === 'github') return `GitHub ${s.repository}`
  if (connection.kind === 'dropbox') return 'Dropbox'
  if (connection.kind === 'gdrive') return 'Google Drive'
  if (connection.kind === 's3') return `${s.bucket} (${host(s.endpoint ?? '')})`
  return host(s.url ?? '')
}
