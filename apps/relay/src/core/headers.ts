import { type Indexing, isPrivatePath, parseIndexing } from '@retroboard/protocol'

/** The static files of the site, whatever serves them (the Cloudflare asset layer, a file reader on Node). */
export interface AssetsPort {
  fetch(request: Request | string): Promise<Response>
}

export interface CspHashes {
  scripts: string[]
  styles: string[]
}

const EMPTY: CspHashes = { scripts: [], styles: [] }

/** Hashes of the inline scripts and styles Nuxt emits, written by scripts/csp-hashes.mjs at build time. */
let cache: Promise<CspHashes> | null = null
export function loadCspHashes(assets: AssetsPort): Promise<CspHashes> {
  cache ??= assets
    .fetch('https://assets.invalid/_csp.json')
    .then((r) => (r.ok ? (r.json() as Promise<CspHashes>) : EMPTY))
    .catch(() => EMPTY)
  return cache
}

/** The one third-party origin the page may call: a Slack incoming webhook, posted to only when the user asks (export-hub, ADR-0033). */
const SLACK_WEBHOOK_ORIGIN = 'https://hooks.slack.com'

/** Local AI providers (Ollama, LM Studio) answer on this machine: http only, any port, nothing else (change local-ai-companion, ADR-0052). */
const LOCAL_AI_ORIGINS = 'http://localhost:* http://127.0.0.1:*'

export function buildCsp(hashes: CspHashes, extraConnect: string[] = []): string {
  const src = (list: string[]) => list.map((h) => `'${h}'`).join(' ')
  return [
    "default-src 'none'",
    `script-src 'self' ${src(hashes.scripts)}`.trim(),
    `style-src 'self' ${src(hashes.styles)}`.trim(),
    "font-src 'self'",
    "img-src 'self' data:",
    "media-src 'self'",
    `connect-src 'self' ${SLACK_WEBHOOK_ORIGIN} ${LOCAL_AI_ORIGINS} ${extraConnect.join(' ')}`.trim(),
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

/**
 * Provider worker scripts (change user-drive-storage, ADR-0039): a fixed, un-hashed path per provider, each served with a policy of
 * its own that names only that provider's origins. A dedicated worker takes the policy of its own script response, not the page's,
 * so these origins exist inside the worker only and the page policy above never changes. `default-src 'none'` also closes
 * `eval`, `importScripts`, nested workers and every same-origin request inside the worker.
 */
export const SYNC_WORKER_ORIGINS: Readonly<Record<string, readonly string[]>> = {
  '/sync/onedrive.js': [
    'https://login.microsoftonline.com',
    'https://graph.microsoft.com',
    // The pre-authenticated upload and download hosts of OneDrive personal accounts (to confirm live, docs/owner-checks.md).
    'https://*.up.1drv.com',
    'https://*.files.1drv.com',
  ],
  '/sync/github.js': ['https://api.github.com'],
  '/sync/gdrive.js': ['https://www.googleapis.com'],
  '/sync/dropbox.js': ['https://api.dropboxapi.com', 'https://content.dropboxapi.com'],
  // The servers a person types in (WebDAV, S3, generic HTTP): any HTTPS origin, and nothing of this site or of a key (ADR-0039).
  '/sync/net.js': ['https:'],
  // Not a sync provider: the opt-in avatar picture (change profile-avatars-and-team-space, ADR for Gravatar).
  '/sync/gravatar.js': ['https://gravatar.com', 'https://*.gravatar.com'],
}

/** The policy of a provider worker script, or null for any other path. `extraConnect` is the fake provider origin of the e2e harness. */
export function workerCsp(pathname: string, extraConnect: string[] = []): string | null {
  const origins = SYNC_WORKER_ORIGINS[pathname]
  if (!origins) return null
  return ["default-src 'none'", `connect-src ${[...origins, ...extraConnect].join(' ')}`].join('; ')
}

/**
 * Origin trial tokens are bound to one origin, so each host gets its own token
 * (a token for another origin would be ignored by Chrome).
 */
export function originTrialToken(host: string, tokens: Record<string, string> | undefined): string | null {
  return tokens?.[host.toLowerCase()] ?? null
}

/** 6 months, the minimum required by the platform-security spec (browsers ignore HSTS over plain HTTP). */
export const HSTS = 'max-age=15552000'

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/

/**
 * Plain HTTP on a public host is redirected to HTTPS; local development hosts are left alone.
 * A self-hosted container sits behind a TLS-terminating proxy and sees plain HTTP: it sets SELF_HOSTED to skip the redirect.
 */
export function httpsRedirect(url: URL, selfHosted = false): Response | null {
  if (selfHosted || url.protocol !== 'http:' || LOCAL_HOST.test(url.hostname)) return null
  const target = new URL(url)
  target.protocol = 'https:'
  target.port = ''
  return new Response(null, { status: 308, headers: { Location: target.toString(), 'Cache-Control': 'no-store' } })
}

/** The indexing switch of the deployed site, written next to the hashes by apps/web/scripts/robots.mjs; "none" when the file is missing. */
const indexingCache = new WeakMap<AssetsPort, Promise<Indexing>>()
export function loadIndexing(assets: AssetsPort): Promise<Indexing> {
  let hit = indexingCache.get(assets)
  if (!hit) {
    hit = assets
      .fetch('https://assets.invalid/_site.json')
      .then(async (r) => (r.ok ? parseIndexing(((await r.json()) as { indexing?: unknown }).indexing) : 'none'))
      .catch(() => 'none' as const)
    indexingCache.set(assets, hit)
  }
  return hit
}

/** A page a crawler may index: the switch is on and the route is not private. Everything else keeps `X-Robots-Tag: noindex, nofollow`. */
export function isIndexable(indexing: Indexing, pathname: string): boolean {
  return indexing === 'public' && !isPrivatePath(pathname)
}

export function withSecurityHeaders(
  res: Response,
  csp: string,
  originTrial: string | null = null,
  workerPolicy: string | null = null,
  indexable = false,
): Response {
  const out = new Response(res.body, res)
  const type = out.headers.get('content-type') ?? ''
  if (type.includes('text/html')) {
    out.headers.set('Content-Security-Policy', csp)
    out.headers.set('Cache-Control', 'no-cache')
    if (originTrial) out.headers.set('Origin-Trial', originTrial)
  } else if (workerPolicy && out.ok && /javascript/.test(type)) {
    // An un-hashed provider worker: its own policy, revalidated on every load because its URL never changes.
    out.headers.set('Content-Security-Policy', workerPolicy)
    out.headers.set('Cache-Control', 'no-cache')
  }
  out.headers.set('Strict-Transport-Security', HSTS)
  out.headers.set('X-Frame-Options', 'DENY')
  out.headers.set('X-Content-Type-Options', 'nosniff')
  out.headers.set('Referrer-Policy', 'no-referrer')
  out.headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  out.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), interest-cohort=()')
  if (!indexable) out.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return out
}
