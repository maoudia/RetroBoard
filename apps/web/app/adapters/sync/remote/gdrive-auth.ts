/**
 * Google Drive sign-in (change user-drive-storage, group 5). A page with no server and no client secret can only use the
 * implicit redirect: an access token that lasts an hour and no refresh token, so the person signs in again after that.
 */
export interface GdriveSettings {
  readonly accessToken: string
  readonly expiresAt: number
  readonly api?: string
}

export const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const GOOGLE_AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth'

export function gdriveAuthorizeUrl(p: {
  authorize: string
  clientId: string
  redirectUri: string
  state: string
}): string {
  const url = new URL(p.authorize)
  const q = url.searchParams
  q.set('client_id', p.clientId)
  q.set('response_type', 'token')
  q.set('redirect_uri', p.redirectUri)
  q.set('scope', GDRIVE_SCOPE)
  q.set('state', p.state)
  q.set('include_granted_scopes', 'false')
  return url.toString()
}

/** The fragment the redirect came back with: the token and when it ends, or null (an error, or not ours). */
export function parseImplicit(hash: string, now: number): { state: string; token: GdriveSettings | null } | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const state = q.get('state')
  if (!state) return null
  const accessToken = q.get('access_token')
  // The scope Google granted must be the one asked for and nothing broader.
  const scope = q.get('scope')
  if (!accessToken || (scope !== null && scope !== GDRIVE_SCOPE)) return { state, token: null }
  return { state, token: { accessToken, expiresAt: now + Number(q.get('expires_in') ?? 3600) * 1000 } }
}
