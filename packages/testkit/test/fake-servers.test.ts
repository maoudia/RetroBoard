/** The refusals of the fake servers (change user-drive-storage): an adapter test means little if its fake says yes to everything. */
import { describe, expect, it } from 'vitest'
import {
  type FakeRemote,
  createFakeDropbox,
  createFakeGdrive,
  createFakeGithub,
  createFakeHttpStore,
  createFakeS3,
  createFakeWebdav,
} from '../src'

const status = async (fake: FakeRemote, url: string, init: RequestInit = {}) => (await fake.fetch(url, init)).status
const auth = (value: string, extra: Record<string, string> = {}) => ({ headers: { Authorization: value, ...extra } })

describe('every fake', () => {
  it('answers a preflight with the headers a browser needs, and defaults to GET', async () => {
    const fake = createFakeHttpStore()
    const preflight = await fake.fetch(fake.url, { method: 'OPTIONS' })
    expect([preflight.status, preflight.headers.get('Access-Control-Allow-Origin')]).toEqual([204, '*'])
    expect(await status(fake, `${fake.url}/`, auth('Bearer secret-token'))).toBe(200)
    expect(fake.requests.map((r) => r.method)).toEqual(['GET'])
  })
})

describe('the WebDAV fake', () => {
  it('refuses what a server refuses', async () => {
    const fake = createFakeWebdav()
    const ok = `Basic ${btoa('ann:app-password')}`
    const call = (path: string, method: string, headers: Record<string, string> = {}) =>
      status(fake, `${fake.url}${path}`, { method, headers: { Authorization: ok, ...headers } })
    expect(await status(fake, fake.url, { method: 'PROPFIND' })).toBe(401)
    expect(await status(fake, 'https://dav.test/elsewhere', { method: 'PROPFIND', ...auth(ok) })).toBe(403)
    expect(await call('/a/b', 'MKCOL')).toBe(409)
    expect(await call('', 'MKCOL')).toBe(405)
    fake.fail(500)
    expect(await call('', 'PROPFIND')).toBe(500)
    expect(await call('', 'PROPFIND', { Depth: '0' })).toBe(207)
    expect(await call('/s', 'MKCOL')).toBe(201)
    expect(await call('', 'PROPFIND', { Depth: '1' })).toBe(207)
    expect(await call('/missing', 'MOVE', { Destination: `${fake.url}/x` })).toBe(404)
    expect(await call('/s', 'DELETE')).toBe(204)
    expect(await call('/s', 'DELETE')).toBe(404)
    expect(await call('', 'POST')).toBe(405)
  })
})

describe('the S3 fake', () => {
  it('refuses an unsigned request, another bucket and an unknown method, and lists without a prefix', async () => {
    const fake = createFakeS3()
    const signed = auth('AWS4-HMAC-SHA256 Credential=AKIAFAKE/x')
    expect(await status(fake, `${fake.endpoint}/${fake.bucket}`)).toBe(403)
    expect(await status(fake, `${fake.endpoint}/other`, signed)).toBe(404)
    expect(await status(fake, `${fake.endpoint}/${fake.bucket}`, signed)).toBe(200)
    expect(await status(fake, `${fake.endpoint}/${fake.bucket}/k`, { method: 'POST', ...signed })).toBe(405)
  })
})

describe('the generic HTTP fake', () => {
  it('refuses a wrong token, an address outside the store and an unknown method, and lists in order', async () => {
    const fake = createFakeHttpStore()
    const ok = auth('Bearer secret-token')
    expect(await status(fake, fake.url, auth('Bearer no'))).toBe(401)
    expect(await status(fake, 'https://store.test/other', ok)).toBe(404)
    for (const path of ['b', 'a']) await fake.fetch(`${fake.url}/${path}`, { method: 'PUT', body: 'x', ...ok })
    const listed = (await (await fake.fetch(`${fake.url}/`, ok)).json()) as { path: string }[]
    expect(listed.map((o) => o.path)).toEqual(['a', 'b'])
    expect(await status(fake, `${fake.url}/a`, { method: 'POST', ...ok })).toBe(405)
  })
})

describe('the GitHub fake', () => {
  it('refuses a wrong token, another repository and unknown objects', async () => {
    const fake = createFakeGithub()
    const ok = auth('Bearer github_pat_fake')
    const repo = `${fake.api}/repos/${fake.repository}`
    expect(await status(fake, repo)).toBe(401)
    expect(await status(fake, `${fake.api}/repos/someone/else`, ok)).toBe(404)
    for (const path of ['/git/commits/nope', '/git/trees/nope', '/git/blobs/nope', '/unknown'])
      expect(await status(fake, `${repo}${path}`, ok), path).toBe(404)
    const post = (path: string, body: unknown, method = 'POST') =>
      fake.fetch(`${repo}${path}`, { method, body: JSON.stringify(body), ...ok })
    expect((await post('/git/trees', { base_tree: 'nope', tree: [{ path: 'gone', sha: null }] })).status).toBe(422)
    const orphan = (await (await post('/git/commits', { message: 'm', tree: 't', parents: [] })).json()) as {
      sha: string
    }
    expect((await post('/git/refs/heads/main', { sha: orphan.sha }, 'PATCH')).status).toBe(422)
    expect((await post('/git/refs/heads/main', {}, 'PUT')).status).toBe(404)
    expect([fake.commits(), fake.objects().size]).toEqual([['init'], 0])
  })
})

describe('the Dropbox and Google Drive fakes', () => {
  it('refuse a wrong token and unknown calls', async () => {
    const dropbox = createFakeDropbox()
    expect(await status(dropbox, `${dropbox.api}/2/files/list_folder`, { method: 'POST' })).toBe(401)
    const ok = { method: 'POST', ...auth('Bearer dropbox-access') }
    expect(await status(dropbox, `${dropbox.api}/2/files/unknown`, ok)).toBe(404)
    await dropbox.fetch(`${dropbox.content}/2/files/upload`, {
      method: 'POST',
      body: 'x',
      headers: { ...ok.headers, 'Dropbox-API-Arg': JSON.stringify({ path: '/a', mode: 'add' }) },
    })
    expect([...dropbox.objects().keys()]).toEqual(['a'])
    const drive = createFakeGdrive()
    const bearer = auth('Bearer drive-access')
    expect(await status(drive, `${drive.api}/drive/v3/files`)).toBe(401)
    expect(await status(drive, `${drive.api}/elsewhere`, bearer)).toBe(404)
    expect(await status(drive, `${drive.api}/drive/v3/files/nope`, bearer)).toBe(404)
    expect(await status(drive, `${drive.api}/upload/drive/v3/files/nope`, { method: 'PATCH', ...bearer })).toBe(404)
    expect(await (await drive.fetch(`${drive.api}/drive/v3/files`, bearer)).json()).toEqual({ files: [] })
    const part = (type: string, body: string) => `--b\r\nContent-Type: ${type}\r\n\r\n${body}\r\n`
    await drive.fetch(`${drive.api}/upload/drive/v3/files`, {
      method: 'POST',
      headers: { ...bearer.headers, 'Content-Type': 'multipart/related; boundary=b' },
      body: `${part('application/json', '{"name":"a"}')}${part('application/octet-stream', 'x')}--b--`,
    })
    expect([...drive.objects().keys()]).toEqual(['a'])
  })
})
