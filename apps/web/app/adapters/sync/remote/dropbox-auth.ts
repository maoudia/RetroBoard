/**
 * Dropbox tokens inside its worker (change user-drive-storage, group 6): the code of the redirect is traded with the PKCE
 * verifier (no secret) for a refresh token, which the page seals and keeps; access tokens stay in this memory and are renewed
 * a minute before they end.
 */
import { TargetError } from '@retroboard/application'

export interface DropboxSettings {
  readonly clientId: string
  /** Kept from an earlier session. Empty at connect, where `code` and `verifier` come instead. */
  readonly refreshToken?: string
  readonly code?: string
  readonly verifier?: string
  readonly redirectUri?: string
  readonly api?: string
  readonly content?: string
}

export interface DropboxAuthDeps {
  readonly fetch: typeof fetch
  readonly api: string
  readonly settings: DropboxSettings
  readonly now?: () => number
  readonly onRefreshToken: (token: string) => void
}

const EARLY_MS = 60_000

export function createDropboxAuth(deps: DropboxAuthDeps) {
  const now = deps.now ?? Date.now
  let refresh = deps.settings.refreshToken ?? ''
  let access: { token: string; until: number } | null = null

  async function grant(fields: Record<string, string>): Promise<void> {
    let res: Response
    try {
      res = await deps.fetch(`${deps.api}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ ...fields, client_id: deps.settings.clientId }).toString(),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
    } catch (e) {
      throw new TargetError('unreachable', { cause: e })
    }
    if (res.status === 400 || res.status === 401) throw new TargetError('auth-expired')
    if (!res.ok) throw new TargetError('unreachable')
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string
      expires_in?: number
      refresh_token?: string
    }
    if (!body.access_token) throw new TargetError('unreachable')
    access = { token: body.access_token, until: now() + (body.expires_in ?? 3600) * 1000 }
    if (body.refresh_token) {
      refresh = body.refresh_token
      deps.onRefreshToken(refresh)
    }
  }

  return {
    /** Trades the code of the redirect, once. */
    async exchange(): Promise<void> {
      const { code, verifier, redirectUri } = deps.settings
      if (!code || !verifier || !redirectUri) throw new TargetError('auth-expired')
      await grant({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri })
    },
    async token(): Promise<string> {
      if (access && access.until - EARLY_MS > now()) return access.token
      if (!refresh) throw new TargetError('auth-expired')
      await grant({ grant_type: 'refresh_token', refresh_token: refresh })
      return access!.token
    },
    invalidate(): void {
      access = null
    },
  }
}
