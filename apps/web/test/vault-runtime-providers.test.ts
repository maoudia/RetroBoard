// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { d, h, mount, openFolder, reconnect, useHarness, type Mounted } from './vault-runtime-harness'

useHarness()

const withOnedrive = () => {
  const t = mount()
  t.s.onedrive.value = { clientId: 'c' }
  return t
}
const failStore = () =>
  h.createSyncStateStore.mockImplementation(() => {
    throw new Error('no idb')
  })
const github = { kind: 'github', settings: { repository: 'org/repo' } } as never
const dropbox = { kind: 'dropbox', settings: {} }

describe('vault-runtime onedrive', () => {
  it('needs the configuration of the deployment', async () => {
    const t = mount()
    await t.rt.connectOnedrive('/back')
    expect(t.s.error.value).toBe('sync.error.target')
    await t.rt.signInAgain('/back')
    expect(d.session.start).not.toHaveBeenCalled()
    failStore()
    const u = withOnedrive()
    await u.rt.connectOnedrive('/back')
    expect(u.s.error.value).toBe('sync.error.target')
  })

  it('leaves for Microsoft, with the account choice, and again silently for a renewal', async () => {
    const t = withOnedrive()
    await t.rt.connectOnedrive('/back')
    await t.rt.signInAgain('/back')
    expect(d.session.start).toHaveBeenNthCalledWith(1, '/back', 'connect', 'select_account')
    expect(d.session.start).toHaveBeenNthCalledWith(2, '/back', 'renew', 'none')
    expect(h.createOnedriveSession).toHaveBeenCalledTimes(1)
  })

  it('reports a sign-in that cannot start', async () => {
    const t = withOnedrive()
    d.session.start.mockRejectedValue(new Error('x'))
    await t.rt.connectOnedrive('/back')
    expect(t.s.error.value).toBe('sync.error.signin')
    expect(t.s.busy.value).toBe(false)
    t.s.error.value = null
    await t.rt.signInAgain('/back')
    expect(t.s.error.value).toBe('sync.error.signin')
    expect(t.s.busy.value).toBe(false)
  })

  it('stops the sign-in of a setup that is cancelled', async () => {
    const t = withOnedrive()
    await t.rt.connectOnedrive('/back')
    t.s.pendingKind.value = 'onedrive'
    d.session.forget.mockRejectedValueOnce(new Error('x'))
    t.rt.cancelSetup()
    expect(d.session.forget).toHaveBeenCalled()
    t.s.pendingKind.value = 'onedrive'
    t.rt.cancelSetup()
    expect(t.s.pendingKind.value).toBeNull()
  })

  async function complete(t: Mounted, outcome: unknown, hash?: string) {
    d.session.complete.mockResolvedValueOnce(outcome)
    return t.rt.completeSignIn('?code=1', hash)
  }

  it('fails without a session or when the redirect is not understood', async () => {
    const t = mount()
    expect(await t.rt.completeSignIn('?code=1')).toEqual({ kind: 'failed', returnTo: '/boards' })
    const u = withOnedrive()
    expect(await complete(u, { kind: 'failed', returnTo: '/x', lost: true })).toMatchObject({ kind: 'failed' })
    expect(u.s.error.value).toBe('sync.error.signin.lost')
    await complete(u, { kind: 'failed', returnTo: '/x' })
    expect(u.s.error.value).toBe('sync.error.signin')
    expect(await complete(u, { kind: 'redirecting' })).toEqual({ kind: 'redirecting' })
  })

  it('sets up a vault of the account just connected', async () => {
    const t = withOnedrive()
    const signed = { kind: 'signed-in', returnTo: '/s', intent: 'connect' }
    expect(await complete(t, signed)).toBe(signed)
    expect(t.s.step.value).toBe('create')
    expect(t.s.pendingKind.value).toBe('onedrive')
    expect(t.s.pendingFolder.value).toBe('Apps/RetroBoard')
    d.target.get.mockResolvedValueOnce({ bytes: new Uint8Array() })
    await complete(t, signed)
    expect(t.s.step.value).toBe('unlock')
  })

  it('goes on after a renewal, asking for the password when the page was reloaded', async () => {
    const t = withOnedrive()
    await reconnect(t, { kind: 'onedrive' })
    const renew = { kind: 'signed-in', returnTo: '/s', intent: 'renew' }
    await complete(t, renew)
    expect(t.s.step.value).toBe('unlock')
    expect(t.s.status.value).toBe('locked')
    expect(d.sched.resume).not.toHaveBeenCalled()
  })

  it('resumes sync after a renewal when the vault is open', async () => {
    const t = withOnedrive()
    await reconnect(t, { kind: 'onedrive' })
    await t.rt.unlock({ password: 'pw' })
    await complete(t, { kind: 'signed-in', returnTo: '/s', intent: 'renew' })
    expect(t.s.step.value).toBe('ready')
    expect(t.s.status.value).toBe('syncing')
    expect(d.sched.resume).toHaveBeenCalled()
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })

  it('reports a setup that cannot look into the account', async () => {
    const t = withOnedrive()
    d.target.get.mockRejectedValueOnce(new Error('x'))
    await complete(t, { kind: 'signed-in', returnTo: '/s', intent: 'connect' })
    expect(t.s.error.value).toBe('sync.error.target')
    expect(t.s.step.value).toBe('idle')
    expect(t.s.pendingKind.value).toBeNull()
    expect(t.s.busy.value).toBe(false)
  })
})

describe('vault-runtime navigation', () => {
  it('leaves the page for the address of a sign-in', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    const t = withOnedrive()
    await t.rt.connectOnedrive('/back')
    h.createOnedriveSession.mock.calls[0]![0].navigate('https://ms/a')
    await t.rt.signInRemote('dropbox' as never, '/back')
    h.createRemoteSession.mock.calls[0]![0].navigate('https://rm/b')
    expect(assign.mock.calls).toEqual([['https://ms/a'], ['https://rm/b']])
    vi.unstubAllGlobals()
  })
})

describe('vault-runtime remote', () => {
  it('connects a repository or a server and looks for a vault in it', async () => {
    const t = mount()
    expect(await t.rt.connectRemote(github)).toBe(true)
    expect(d.remote.connect).toHaveBeenCalledWith(github)
    expect([t.s.step.value, t.s.pendingKind.value, t.s.pendingFolder.value]).toEqual([
      'create',
      'github',
      'GitHub org/repo',
    ])
    d.target.get.mockResolvedValueOnce({ bytes: new Uint8Array() })
    await t.rt.connectRemote(github)
    expect(t.s.step.value).toBe('unlock')
  })

  it('reports a connection that failed, by what went wrong', async () => {
    const t = mount()
    const cases: Array<[object, string]> = [
      [{ cause: 'public' }, 'sync.error.public'],
      [{ code: 'auth-expired' }, 'sync.error.signin'],
      [{ code: 'forbidden' }, 'sync.error.signin'],
      [{ code: 'other' }, 'sync.error.server'],
    ]
    for (const [failure, want] of cases) {
      d.remote.connect.mockRejectedValueOnce(failure)
      expect(await t.rt.connectRemote(github)).toBe(false)
      expect(t.s.error.value).toBe(want)
    }
    expect(t.s.busy.value).toBe(false)
  })

  it('cannot connect without a state', async () => {
    failStore()
    const t = mount()
    expect(await t.rt.connectRemote(github)).toBe(false)
    expect(t.s.error.value).toBe('sync.error.target')
  })

  it('leaves for Dropbox or Google, and reports a sign-in that cannot start', async () => {
    const t = mount()
    await t.rt.signInRemote('dropbox' as never, '/back')
    expect(d.remote.startSignIn).toHaveBeenCalledWith('dropbox', '/back')
    d.remote.startSignIn.mockRejectedValueOnce(new Error('x'))
    await t.rt.signInRemote('gdrive' as never, '/back')
    expect(t.s.error.value).toBe('sync.error.signin')
    expect(t.s.busy.value).toBe(false)
  })

  it('stops the sign-in of a remote setup that is cancelled', async () => {
    const t = mount()
    await t.rt.connectRemote(github)
    d.remote.forget.mockRejectedValueOnce(new Error('x'))
    t.rt.cancelSetup()
    expect(d.remote.forget).toHaveBeenCalled()
    expect(t.s.step.value).toBe('idle')
  })

  async function complete(t: Mounted, outcome: unknown, search = '?state=rm.1', hash = '') {
    d.remote.complete.mockResolvedValueOnce(outcome)
    return t.rt.completeSignIn(search, hash)
  }

  it('is told by the state in the query or in the fragment', async () => {
    const t = mount()
    const signed = { kind: 'signed-in', returnTo: '/s', connection: dropbox }
    await complete(t, signed)
    await complete(t, signed, '', '#state=rm.2')
    expect(d.remote.complete).toHaveBeenCalledWith('', '#state=rm.2')
    expect(h.createOnedriveSession).not.toHaveBeenCalled()
  })

  it('sets up a vault of the service just signed in', async () => {
    const t = mount()
    const out = await complete(t, { kind: 'signed-in', returnTo: '/s', connection: dropbox })
    expect(out).toEqual({ kind: 'signed-in', returnTo: '/s', intent: 'connect' })
    expect(t.s.pendingKind.value).toBe('dropbox')
    expect(t.s.step.value).toBe('create')
  })

  it('fails without a state, or when the redirect failed', async () => {
    failStore()
    const none = mount()
    expect(await none.rt.completeSignIn('?state=rm.1')).toEqual({ kind: 'failed', returnTo: '/boards' })
    expect(none.s.error.value).toBe('sync.error.signin')
    h.createSyncStateStore.mockImplementation(() => d.store)
    const t = mount()
    await complete(t, { kind: 'failed', returnTo: '/x', lost: true })
    expect(t.s.error.value).toBe('sync.error.signin.lost')
    await complete(t, { kind: 'failed', returnTo: '/x' })
    expect(t.s.error.value).toBe('sync.error.signin')
  })

  it('goes on when the same service signs in again', async () => {
    const t = mount()
    await reconnect(t, { kind: 'dropbox' })
    const same = { kind: 'signed-in', returnTo: '/s', connection: dropbox }
    await complete(t, same)
    expect(t.s.status.value).toBe('locked')
    expect(t.s.step.value).toBe('unlock')
    await t.rt.unlock({ password: 'pw' })
    await complete(t, same)
    expect(t.s.status.value).toBe('syncing')
    expect(t.s.step.value).toBe('ready')
    expect(d.sched.trigger).toHaveBeenCalledWith('manual')
  })

  it('reports a setup that cannot look into the service', async () => {
    const t = mount()
    d.target.get.mockRejectedValueOnce(new Error('x'))
    await complete(t, { kind: 'signed-in', returnTo: '/s', connection: dropbox })
    expect(t.s.error.value).toBe('sync.error.target')
    expect(t.s.step.value).toBe('idle')
    expect(t.s.pendingKind.value).toBeNull()
  })

  it('keeps an open folder vault out of it', async () => {
    const t = mount()
    await openFolder(t)
    await complete(t, { kind: 'signed-in', returnTo: '/s', connection: dropbox })
    expect(t.s.pendingKind.value).toBe('dropbox')
  })
})
