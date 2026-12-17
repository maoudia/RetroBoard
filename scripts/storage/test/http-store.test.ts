/** The reference server of the generic HTTP profile passes the adapter contract (change user-drive-storage, 9.1). */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runSyncTargetContract } from '@retroboard/testkit'
import { createHttpTarget } from '../../../apps/web/app/adapters/sync/remote/http-store'
// @ts-expect-error a plain script, typed by its use here
import { createStore } from '../http-store.mjs'

type Handle = (request: Request) => Promise<Response>

async function started() {
  const dir = await mkdtemp(join(tmpdir(), 'rb-store-'))
  const handle = createStore({ dir, token: 'Bearer t', root: '/vault' }) as Handle
  const target = createHttpTarget(
    { url: 'https://store.test/vault', header: 'Authorization', token: 'Bearer t' },
    { fetch: ((input, init) => handle(new Request(input as string, init))) as typeof fetch },
  )
  return { dir, handle, target, dispose: () => rm(dir, { recursive: true, force: true }) }
}

runSyncTargetContract('the reference HTTP server', async () => {
  const { target, dispose } = await started()
  return { target, dispose }
})

describe('the reference HTTP server', () => {
  it('refuses a wrong token and a name that could leave its folder', async () => {
    const s = await started()
    const call = (path: string, token = 'Bearer t', method = 'GET') =>
      s.handle(new Request(`https://store.test/vault/${path}`, { method, headers: { authorization: token } }))
    expect((await call('info.json', 'Bearer x')).status).toBe(401)
    for (const bad of ['..%2Fsecret', '%2Fetc%2Fpasswd', '.hidden', 'A.json'])
      expect((await call(bad, 'Bearer t', 'GET')).status, bad).not.toBe(200)
    expect((await call('..%2F..%2Fx', 'Bearer t', 'PUT')).status).toBe(400)
    expect(
      (await s.handle(new Request('https://store.test/vault/', { method: 'OPTIONS' }))).headers.get(
        'Access-Control-Expose-Headers',
      ),
    ).toBe('ETag')
    await s.dispose()
  })
})
