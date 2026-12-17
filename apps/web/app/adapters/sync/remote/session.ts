/**
 * A network connection as the page lives it (change user-drive-storage, groups 4 to 9): connect checks the place and keeps its
 * settings (credentials included) sealed with the device key in the connection's database; restore brings them back after a
 * reload; forget removes them. It also runs the redirects of the two providers that sign in (Dropbox and Google Drive).
 */
import { type SyncTargetPort, TargetError } from '@retroboard/application'
import { type RemoteClient, type RemoteWorkerLike, createRemoteClient } from './client'
import { type GdriveSettings, gdriveAuthorizeUrl, parseImplicit } from './gdrive-auth'
import type { RemoteConnection } from './protocol'
import { challengeOf, newVerifier, safeReturn } from '~/adapters/sync/oauth-pkce'
import { randomBytes, toBase64Url } from '@retroboard/crypto'

/** The `state` of a redirect of ours starts with this, so the callback page knows which flow it ends. */
export const REMOTE_STATE = 'rm.'
const SAVED = 'remote'
const PENDING = 'remote-oauth'
const PENDING_MS = 15 * 60_000

export interface RemoteSessionDeps {
  readonly state: {
    get<T>(key: string): Promise<T | undefined>
    set(key: string, value: unknown): Promise<void>
    delete(key: string): Promise<void>
  }
  readonly sealer: { seal(text: string): Promise<string>; open(sealed: string): Promise<string | null> }
  readonly navigate: (url: string) => void
  readonly now?: () => number
  readonly makeWorker?: (url: string) => RemoteWorkerLike
}

export interface OauthProvider {
  readonly kind: 'dropbox' | 'gdrive'
  readonly clientId: string
  readonly authorize: string
  readonly redirectUri: string
  readonly api?: string
  readonly content?: string
}

interface Pending {
  state: string
  provider: OauthProvider
  verifier: string
  returnTo: string
  startedAt: number
}

export type RemoteSignIn =
  | { readonly kind: 'signed-in'; readonly returnTo: string; readonly connection: RemoteConnection }
  | { readonly kind: 'failed'; readonly returnTo: string; readonly lost?: boolean }

export function createRemoteSession(deps: RemoteSessionDeps) {
  const now = deps.now ?? Date.now
  let client: RemoteClient | null = null

  const keep = async (key: string, value: unknown) => deps.state.set(key, await deps.sealer.seal(JSON.stringify(value)))
  async function kept<T>(key: string): Promise<T | null> {
    const sealed = await deps.state.get<string>(key)
    const text = typeof sealed === 'string' ? await deps.sealer.open(sealed) : null
    if (text === null) return null
    try {
      return JSON.parse(text) as T
    } catch {
      return null
    }
  }

  function use(connection: RemoteConnection): RemoteClient {
    client?.close()
    const next = createRemoteClient(connection, deps.makeWorker)
    next.onRefreshToken((refreshToken) => {
      if (connection.kind === 'dropbox')
        void keep(SAVED, {
          kind: 'dropbox',
          settings: {
            clientId: connection.settings.clientId,
            refreshToken,
            api: connection.settings.api,
            content: connection.settings.content,
          },
        }).catch(() => undefined)
    })
    return (client = next)
  }

  /** Checks the place and keeps the settings; the client is the one that goes on. */
  async function connect(connection: RemoteConnection): Promise<void> {
    const probe = use(connection)
    const settings = await probe.check()
    const saved = { kind: connection.kind, settings } as RemoteConnection
    // A server's capabilities may have changed with the probe: the client is made again from what is kept.
    use(saved)
    await keep(SAVED, saved)
  }

  return {
    /** The target of the connection; `unreachable` before `connect` or `restore`. */
    get target(): SyncTargetPort {
      if (!client) throw new TargetError('unreachable')
      return client.target
    },
    connect,
    /** After a reload. `sign-in-again` for a Google token that ended. */
    async restore(): Promise<'ready' | 'sign-in-again' | 'missing'> {
      const saved = await kept<RemoteConnection>(SAVED)
      if (!saved) return 'missing'
      use(saved)
      return saved.kind === 'gdrive' && now() >= saved.settings.expiresAt - 60_000 ? 'sign-in-again' : 'ready'
    },
    async startSignIn(provider: OauthProvider, returnTo: string): Promise<void> {
      const state = `${REMOTE_STATE}${toBase64Url(randomBytes(16))}`
      const verifier = newVerifier()
      await keep(PENDING, { state, provider, verifier, returnTo, startedAt: now() } satisfies Pending)
      if (provider.kind === 'gdrive') return deps.navigate(gdriveAuthorizeUrl({ ...provider, state }))
      const url = new URL(provider.authorize)
      url.search = new URLSearchParams({
        client_id: provider.clientId,
        response_type: 'code',
        redirect_uri: provider.redirectUri,
        state,
        code_challenge: await challengeOf(verifier),
        code_challenge_method: 'S256',
        token_access_type: 'offline',
      }).toString()
      deps.navigate(url.toString())
    },
    /** The redirect back: the query of the code flow, or the fragment of the implicit one. Answered once. */
    async complete(search: string, hash: string): Promise<RemoteSignIn> {
      const pending = await kept<Pending>(PENDING)
      await deps.state.delete(PENDING)
      const implicit = parseImplicit(hash, now())
      const query = new URLSearchParams(search)
      const state = implicit?.state ?? query.get('state')
      if (!pending || pending.state !== state || now() - pending.startedAt > PENDING_MS)
        return { kind: 'failed', returnTo: '/boards', lost: true }
      const returnTo = safeReturn(pending.returnTo)
      const { provider } = pending
      let connection: RemoteConnection
      if (provider.kind === 'gdrive') {
        if (!implicit?.token) return { kind: 'failed', returnTo }
        connection = {
          kind: 'gdrive',
          settings: { ...implicit.token, ...(provider.api ? { api: provider.api } : {}) } satisfies GdriveSettings,
        }
      } else {
        const code = query.get('code')
        if (!code) return { kind: 'failed', returnTo }
        connection = {
          kind: 'dropbox',
          settings: {
            clientId: provider.clientId,
            code,
            verifier: pending.verifier,
            redirectUri: provider.redirectUri,
            ...(provider.api ? { api: provider.api, content: provider.content } : {}),
          },
        }
      }
      try {
        await connect(connection)
      } catch {
        return { kind: 'failed', returnTo }
      }
      return { kind: 'signed-in', returnTo, connection }
    },
    async forget(): Promise<void> {
      client?.close()
      client = null
      await deps.state.delete(SAVED)
      await deps.state.delete(PENDING)
    },
  }
}

export type RemoteSession = ReturnType<typeof createRemoteSession>
