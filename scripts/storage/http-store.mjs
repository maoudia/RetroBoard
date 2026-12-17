#!/usr/bin/env node
// A reference server of the generic HTTP profile (docs/storage-http.md, change user-drive-storage 9.1): files in a folder, a token
// in one header, preconditions on writes, a JSON listing, and the CORS headers a browser needs. It is a starting point for a
// person's own server, not a service of ours. Put it behind HTTPS.
//   STORE_DIR=./vault STORE_TOKEN='Bearer long-random-text' STORE_ORIGIN=https://retroboard.example node scripts/storage/http-store.mjs
import { createHash, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const NAME = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*){0,2}$/
const etagOf = (bytes) => `"${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}"`
const equal = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** The server as a function of a `Request`, so a test drives it without a port. `root` is the URL path the store lives under. */
export function createStore({ dir, token, header = 'authorization', origin = '*', root = '/' }) {
  const cors = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': `${header}, content-type, if-match, if-none-match`,
    'Access-Control-Expose-Headers': 'ETag',
  }
  const reply = (status, body = null, headers = {}) => new Response(body, { status, headers: { ...cors, ...headers } })
  const read = async (path) => {
    try {
      return await readFile(join(dir, path))
    } catch {
      return null
    }
  }

  async function listing(prefix) {
    let entries = []
    try {
      entries = await readdir(dir, { recursive: true, withFileTypes: true })
    } catch {
      /* no folder yet: nothing stored */
    }
    const rows = []
    for (const e of entries) {
      if (!e.isFile()) continue
      const path = relative(dir, join(e.parentPath, e.name)).split(sep).join('/')
      if (!NAME.test(path) || !path.startsWith(prefix)) continue
      const bytes = await readFile(join(dir, path))
      rows.push({ path, size: bytes.length, etag: etagOf(bytes) })
    }
    return rows.sort((a, b) => (a.path < b.path ? -1 : 1))
  }

  return async function handle(request) {
    if (request.method === 'OPTIONS') return reply(204)
    if (!equal(request.headers.get(header) ?? '', token)) return reply(401)
    const url = new URL(request.url)
    if (!url.pathname.startsWith(root)) return reply(404)
    const path = decodeURIComponent(url.pathname.slice(root.length).replace(/^\/+/, ''))
    if (path === '')
      return request.method === 'GET'
        ? reply(200, JSON.stringify(await listing(url.searchParams.get('prefix') ?? '')), {
            'Content-Type': 'application/json',
          })
        : reply(405)
    // Names are checked before they touch the file system: no `..`, no absolute path, no hidden file.
    if (!NAME.test(path)) return reply(400)
    const current = await read(path)
    if (request.method === 'GET')
      return current
        ? reply(200, current, { ETag: etagOf(current), 'Content-Type': 'application/octet-stream' })
        : reply(404)
    if (request.method === 'DELETE') {
      await rm(join(dir, path), { force: true })
      return reply(204)
    }
    if (request.method !== 'PUT') return reply(405)
    const match = request.headers.get('if-match')
    if (match !== null && (!current || etagOf(current) !== match)) return reply(412)
    const bytes = new Uint8Array(await request.arrayBuffer())
    await mkdir(dirname(join(dir, path)), { recursive: true })
    try {
      await writeFile(join(dir, path), bytes, { flag: request.headers.get('if-none-match') === '*' ? 'wx' : 'w' })
    } catch (e) {
      if (e.code === 'EEXIST') return reply(412)
      return reply(e.code === 'ENOSPC' ? 507 : 500)
    }
    return reply(current ? 200 : 201, null, { ETag: etagOf(bytes) })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { STORE_DIR, STORE_TOKEN, STORE_HEADER, STORE_ORIGIN, PORT } = process.env
  if (!STORE_DIR || !STORE_TOKEN) {
    console.error('Set STORE_DIR and STORE_TOKEN (see docs/storage-http.md).')
    process.exit(1)
  }
  const handle = createStore({
    dir: STORE_DIR,
    token: STORE_TOKEN,
    ...(STORE_HEADER ? { header: STORE_HEADER.toLowerCase() } : {}),
    ...(STORE_ORIGIN ? { origin: STORE_ORIGIN } : {}),
  })
  createServer((req, res) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > 64 * 1024 * 1024) req.destroy()
      else chunks.push(c)
    })
    req.on('end', () => {
      const body = req.method === 'PUT' ? Buffer.concat(chunks) : undefined
      handle(new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body }))
        .then(async (answer) => {
          res.writeHead(answer.status, Object.fromEntries(answer.headers))
          res.end(Buffer.from(await answer.arrayBuffer()))
        })
        .catch(() => {
          res.writeHead(500)
          res.end()
        })
    })
  }).listen(Number(PORT ?? 8800), '127.0.0.1', () => console.log(`store on http://127.0.0.1:${PORT ?? 8800}`))
}
