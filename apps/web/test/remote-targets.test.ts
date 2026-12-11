import { describe, expect, it } from 'vitest'
import type { SyncTargetPort } from '@retroboard/application'
import { type ContractHarness, type FakeRemote, createFakeHttpStore, createFakeS3, createFakeWebdav, runSyncTargetContract } from '@retroboard/testkit'
import { createHttpTarget } from '../app/adapters/sync/remote/http-store'
import { createS3Target } from '../app/adapters/sync/remote/s3'
import { serverUrl } from '../app/adapters/sync/remote/shared'
import { signV4 } from '../app/adapters/sync/remote/sigv4'
import { createWebdavTarget } from '../app/adapters/sync/remote/webdav'

const fast = { sleep: async () => {}, random: () => 0.5 }
const fetchOf = (fake: FakeRemote) => ((input: RequestInfo | URL, init?: RequestInit) => fake.fetch(String(input), init)) as typeof fetch

const harness = (fake: FakeRemote, target: SyncTargetPort): ContractHarness => ({
  target,
  faults: ['token-expired', 'quota-full', 'offline'],
  inject: (fault) => { if (fault === 'offline') fake.offline(); else fake.fail(fault === 'quota-full' ? 507 : 401) },
})

const webdav = () => {
  const fake = createFakeWebdav()
  return { fake, target: createWebdavTarget({ url: fake.url, username: 'ann', password: 'app-password' }, { fetch: fetchOf(fake), ...fast }) }
}
const s3 = (options: Parameters<typeof createFakeS3>[0] = {}, conditional?: boolean) => {
  const fake = createFakeS3(options)
  const settings = { endpoint: fake.endpoint, region: 'eu-west-3', bucket: fake.bucket, accessKeyId: 'AKIAFAKE', secretAccessKey: 'secret', ...(conditional === undefined ? {} : { conditional }) }
  return { fake, target: createS3Target(settings, { fetch: fetchOf(fake), ...fast }) }
}
const http = () => {
  const fake = createFakeHttpStore()
  return { fake, target: createHttpTarget({ url: fake.url, header: 'Authorization', token: 'Bearer secret-token' }, { fetch: fetchOf(fake), ...fast }) }
}

runSyncTargetContract('WebDAV', async () => { const x = webdav(); await x.target.check(); return harness(x.fake, x.target) })
runSyncTargetContract('S3-compatible, paged', () => { const x = s3({ pageSize: 500 }); return harness(x.fake, x.target) })
runSyncTargetContract('generic HTTP', () => { const x = http(); return harness(x.fake, x.target) })

describe('WebDAV', () => {
  it('makes its folder at connect and moves a finished file into place', async () => {
    const { fake, target } = webdav()
    await target.check()
    await target.check()
    expect(fake.folders.has('')).toBe(true)
    await target.put('s/a/one.rbs', new Uint8Array([1]), { ifMatch: 'absent' })
    expect(fake.requests.filter((r) => r.method === 'MOVE').at(-1)!.headers.get('Overwrite')).toBe('F')
    expect([...fake.objects().keys()]).toEqual(['s/a/one.rbs'])
  })

  it('probes whether the server honours preconditions, and leaves no probe behind', async () => {
    for (const conditional of [true, false]) {
      const fake = createFakeWebdav({ conditional })
      const target = createWebdavTarget({ url: fake.url, username: 'ann', password: 'app-password' }, { fetch: fetchOf(fake), ...fast })
      await target.check()
      expect(await target.probe()).toBe(conditional)
      expect([...fake.objects().keys()]).toEqual([])
    }
    expect(createWebdavTarget({ url: 'https://dav.test/v', username: 'a', password: 'b', conditional: false }, { fetch, ...fast }).capabilities.conditionalPut).toBe('none')
  })

  it('leaves no temporary file when the move is refused, and sends the password only to its folder', async () => {
    const { fake, target } = webdav()
    await target.check()
    await target.put('s/a.rbs', new Uint8Array([1]))
    await expect(target.put('s/a.rbs', new Uint8Array([2]), { ifMatch: 'absent' })).rejects.toMatchObject({ code: 'precondition-failed' })
    expect([...fake.objects().keys()]).toEqual(['s/a.rbs'])
    expect(fake.requests.every((r) => r.url.href.startsWith(fake.url))).toBe(true)
  })

  it('says what a missing preflight answer looks like: unreachable', async () => {
    const { fake, target } = webdav()
    fake.offline()
    await expect(target.check()).rejects.toMatchObject({ code: 'unreachable' })
  })

  it('reads a listing with any namespace prefix and absolute addresses', async () => {
    const xml = '<?xml version="1.0"?><D:multistatus xmlns:D="DAV:"><D:response><D:href>https://dav.test/dav/vault/a%26b.rbs</D:href><D:propstat><D:prop><D:resourcetype/><D:getcontentlength>3</D:getcontentlength><D:getetag>&quot;x&amp;y&quot;</D:getetag></D:prop></D:propstat></D:response><D:response><D:href>/elsewhere/c.rbs</D:href></D:response></D:multistatus>'
    const target = createWebdavTarget({ url: 'https://dav.test/dav/vault', username: 'ann', password: 'p' }, { fetch: (async () => new Response(xml, { status: 207 })) as typeof fetch, ...fast })
    const seen = []
    for await (const o of target.list('')) seen.push(o)
    expect(seen).toEqual([{ path: 'a&b.rbs', size: 3, etag: '"x&y"' }])
  })
})

describe('S3', () => {
  it('signs as AWS Signature Version 4 does (the GET example of its documentation)', async () => {
    const headers = await signV4({
      method: 'GET', url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'), headers: { Range: 'bytes=0-9' }, body: new Uint8Array(0), region: 'us-east-1', service: 's3',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', now: Date.UTC(2013, 4, 24),
    })
    expect(headers.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41')
  })

  it('probes whether the store honours preconditions, and leaves no probe behind', async () => {
    const honest = s3()
    expect(await honest.target.probe()).toBe(true)
    const careless = s3({ conditional: false })
    expect(await careless.target.probe()).toBe(false)
    expect([...honest.fake.objects().keys(), ...careless.fake.objects().keys()]).toEqual([])
    expect(s3({}, false).target.capabilities.conditionalPut).toBe('none')
  })

  it('refuses a bucket name or an address it will not sign for', () => {
    const deps = { fetch, ...fast }
    const base = { region: 'r', accessKeyId: 'a', secretAccessKey: 's' }
    expect(() => createS3Target({ ...base, endpoint: 'http://s3.example.com', bucket: 'retro-vault' }, deps)).toThrow()
    expect(() => createS3Target({ ...base, endpoint: 'https://s3.example.com', bucket: 'Bad_Bucket' }, deps)).toThrow()
  })
})

describe('generic HTTP', () => {
  it('refuses a store with no listing', async () => {
    for (const answer of [new Response(null, { status: 404 }), new Response('<html>'), Response.json({})]) {
      const target = createHttpTarget({ url: 'https://store.test/v', header: 'X-Api-Key', token: 'k' }, { fetch: (async () => answer.clone()) as typeof fetch, ...fast })
      await expect(target.check()).rejects.toMatchObject({ code: 'unsupported' })
    }
  })
})

describe('the address of a server a person typed', () => {
  it('is HTTPS, or this machine, and carries nothing but a path', () => {
    expect(serverUrl(' https://cloud.example/dav/ ')).toBe('https://cloud.example/dav')
    expect(serverUrl('http://localhost:8080/x')).toBe('http://localhost:8080/x')
    expect(serverUrl('http://127.0.0.1:9000')).toBe('http://127.0.0.1:9000')
    for (const bad of ['http://cloud.example', 'ftp://x', 'https://u:p@cloud.example', 'https://cloud.example/?a=1', 'https://cloud.example/#x', 'not a url']) expect(serverUrl(bad)).toBeNull()
  })
})
