/**
 * The fake Microsoft identity platform and Graph of the e2e harness (change user-drive-storage, group 3), on a real port so the
 * OneDrive worker of the page under test talks to it as it would to Microsoft. The Worker serves its origin in the policy of
 * `/sync/onedrive.js` only (`FAKE_PROVIDER_ORIGINS`), and `/providers.json` points the endpoints at it. Each test signs in as an
 * account of its own (a cookie on the authorize navigation), so tests that run in parallel never meet in the same app folder.
 * `/__fake/*` is the test's remote control; a browser under test never calls it.
 */
import { createServer } from 'node:http'
import {
  createFakeDropbox,
  createFakeGdrive,
  createFakeGithub,
  createFakeGraph,
  createFakeHttpStore,
  createFakeS3,
  createFakeWebdav,
  type FakeRemote,
} from '@retroboard/testkit'

const port = Number(process.env.E2E_GRAPH_PORT ?? 8789)
const site = `http://127.0.0.1:${process.env.E2E_PORT ?? 8787}`
export const E2E_CLIENT_ID = '11111111-2222-4333-8444-555555555555'

const fake = createFakeGraph({
  origin: `http://127.0.0.1:${port}`,
  clientId: E2E_CLIENT_ID,
  redirectUris: [`${site}/storage/callback`],
})

// The other places a vault can live (change user-drive-storage, groups 4 to 9), on the same port. Each test names a space of its
// own, so parallel tests never share a repository, a folder or a bucket; the two services that sign in have one account each.
const origin = `http://127.0.0.1:${port}`
const spaces = new Map<string, FakeRemote>()
const space = (key: string, make: () => FakeRemote): FakeRemote =>
  spaces.get(key) ?? (spaces.set(key, make()), spaces.get(key)!)
const dropbox = createFakeDropbox({ origin })
const gdrive = createFakeGdrive({ origin })
let publicRepositories = new Set<string>()

/** The fake that answers a request, or null for the Microsoft one. */
function remoteFor(url: URL): FakeRemote | null {
  const [first, second, third] = url.pathname.split('/').slice(1)
  if (first === 'repos') {
    const repository = `${second}/${third}`
    const github = space(`github:${repository}`, () =>
      createFakeGithub({ origin, repository, empty: true }),
    ) as ReturnType<typeof createFakeGithub>
    github.setPrivate(!publicRepositories.has(repository))
    return github
  }
  if (first === '2' || url.pathname === '/oauth2/token') return dropbox
  if (first === 'drive' || first === 'upload') return gdrive
  if (first === 't' && second) {
    if (third === 'dav')
      return space(`dav:${second}`, () => createFakeWebdav({ origin, root: `/t/${second}/dav/vault` }))
    if (third === 'store')
      return space(`store:${second}`, () => createFakeHttpStore({ origin, root: `/t/${second}/store` }))
  }
  // S3 is path-style: the bucket is the first segment, one per test.
  if (first?.startsWith('bucket-')) return space(`s3:${first}`, () => createFakeS3({ origin, bucket: first }))
  return null
}

/** The sign-in pages of Dropbox and Google: no page is shown, the window comes straight back. */
function authorize(url: URL): string | null {
  const redirect = url.searchParams.get('redirect_uri')
  const state = url.searchParams.get('state')
  if (!redirect || !state || !redirect.startsWith(`${site}/`)) return null
  if (url.pathname === '/dropbox/authorize')
    return `${redirect}?${new URLSearchParams({ code: 'dropbox-code', state }).toString()}`
  if (url.pathname === '/google/authorize')
    return `${redirect}#${new URLSearchParams({ access_token: 'drive-access', token_type: 'Bearer', expires_in: '3600', scope: url.searchParams.get('scope') ?? '', state }).toString()}`
  return null
}

interface Control {
  action: string
  account?: string
  alive?: boolean
  times?: number
  seconds?: number
  error?: string
  canaries?: string[]
  status?: number
}

function control(c: Control): unknown {
  switch (c.action) {
    case 'expire':
      fake.expireAccessTokens(c.account)
      return {}
    case 'revoke':
      fake.revokeRefreshTokens(c.account)
      return {}
    case 'session':
      fake.setSession(c.alive ?? true, c.account)
      return {}
    case 'deny':
      fake.denyNextAuthorize(c.error ?? 'access_denied')
      return {}
    case 'throttle':
      fake.fail({
        status: 429,
        headers: { 'Retry-After': String(c.seconds ?? 1) },
        times: c.times ?? 1,
        when: (r) => r.account === c.account,
      })
      return {}
    case 'fail':
      fake.fail({ status: c.status ?? 500, times: c.times ?? 1, when: (r) => r.account === c.account })
      return {}
    case 'objects':
      return { paths: [...fake.objects(c.account).keys()] }
    case 'stats':
      return { ...fake.stats }
    case 'public':
      publicRepositories = new Set([...publicRepositories, c.account!])
      return {}
    // Everything a place holds, for the plaintext check of a test.
    case 'space': {
      const held = c.account === 'dropbox' ? dropbox : c.account === 'gdrive' ? gdrive : spaces.get(c.account!)
      return {
        objects: [...(held?.objects() ?? new Map<string, Uint8Array>())].map(([path, bytes]) => ({
          path,
          text: Buffer.from(bytes).toString('latin1'),
        })),
      }
    }
    case 'plaintext':
      try {
        fake.assertNoPlaintext(c.canaries ?? [])
        return { ok: true }
      } catch (e) {
        return { ok: false, message: (e as Error).message }
      }
    default:
      return { error: 'unknown action' }
  }
}

const server = createServer((req, res) => {
  const chunks: Buffer[] = []
  req.on('data', (c: Buffer) => chunks.push(c))
  req.on('end', () => {
    void (async () => {
      const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`)
      const body = Buffer.concat(chunks)
      if (url.pathname === '/healthz') {
        res.writeHead(200).end('ok')
        return
      }
      if (url.pathname === '/__fake/control' && req.method === 'POST') {
        res
          .writeHead(200, { 'Content-Type': 'application/json' })
          .end(JSON.stringify(control(JSON.parse(body.toString('utf8')) as Control)))
        return
      }
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers))
        if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
      // A server that answers but allows no other origin: what a WebDAV folder without CORS looks like to a browser.
      if (url.pathname.startsWith('/nocors/')) {
        res.writeHead(207, { 'Content-Type': 'application/xml' }).end('<d:multistatus xmlns:d="DAV:"/>')
        return
      }
      const back = req.method === 'GET' ? authorize(url) : null
      if (back) {
        res.writeHead(302, { Location: back }).end()
        return
      }
      // `/oauth2/token` of Dropbox: any code or refresh token of this fake is good.
      if (url.pathname === '/oauth2/token') {
        const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type' }
        if (req.method === 'OPTIONS') {
          res.writeHead(204, cors).end()
          return
        }
        res
          .writeHead(200, { ...cors, 'Content-Type': 'application/json' })
          .end(
            JSON.stringify({ access_token: dropbox.accessToken, expires_in: 14400, refresh_token: 'dropbox-refresh' }),
          )
        return
      }
      const other = remoteFor(url)
      const answer = await (other ? other.fetch.bind(other) : fake.fetch)(url, {
        method: req.method ?? 'GET',
        headers,
        ...(req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? {} : { body }),
        redirect: 'manual',
      })
      const out: Record<string, string> = {}
      answer.headers.forEach((v, k) => {
        out[k] = v
      })
      res.writeHead(answer.status, out).end(Buffer.from(await answer.arrayBuffer()))
    })().catch(() => {
      res.writeHead(500).end('fake graph failed')
    })
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`fake graph on http://127.0.0.1:${port}`)
})
