// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Page from '../app/pages/boards.vue'
import { markSolo } from '../app/utils/solo'
import { type Env, hashOf, makeEnv, mountOptions, ring } from './pages-boards-env'

enableAutoUnmount(afterEach)
let env: Env
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  env = makeEnv()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const open = async (hash: string) => {
  env.route.hash = hash
  const w = mount(Page, mountOptions(env))
  await flushPromises()
  return w
}
const has = (w: Awaited<ReturnType<typeof open>>, name: string) => w.find(`[data-stub="${name}"]`).exists()

describe('boards page: routing and entering', () => {
  it('shows the library without a link', async () => {
    const w = await open('')
    expect(has(w, 'LibraryPage')).toBe(true)
    expect(env.board.connect).not.toHaveBeenCalled()
  })

  it('explains an invalid and a retired link', async () => {
    const bad = await open('#nonsense=1')
    expect(bad.find('[data-stub="ServicePage"]').attributes()).toBeDefined()
    expect(bad.findComponent({ name: 'ServicePage' }).props('testid')).toBe('invalid-link')
    expect(bad.findComponent({ name: 'ServicePage' }).props('title')).toBe('board.invalid.h')
    const old = await open('#' + 'a'.repeat(30))
    expect(old.findComponent({ name: 'ServicePage' }).props('testid')).toBe('retired-link')
    expect(old.findComponent({ name: 'ServicePage' }).props('lead')).toBe('board.retired.p')
    expect(env.board.connect).not.toHaveBeenCalled()
  })

  it('opens the board of a valid link, asking for a name when there is none', async () => {
    env.identity.named = false
    const r = ring()
    const w = await open(hashOf(r))
    expect(env.board.disconnect).toHaveBeenCalled()
    expect(env.identity.load).toHaveBeenCalled()
    expect(env.drafts.load).toHaveBeenCalledWith(r.roomId)
    expect(env.ui.open).toHaveBeenCalledWith('name')
    expect(env.estimation.bind).toHaveBeenCalled()
    expect(env.ports.encryptedChannelFactory).toHaveBeenCalledWith(
      expect.objectContaining({ roomId: r.roomId }),
      undefined,
      { creator: false, solo: false },
    )
    expect(env.board.connect).toHaveBeenCalledWith(r.roomId, env.identity.identity, 'channel')
    expect(has(w, 'AppToolbar')).toBe(true)
  })

  it('does not ask for a name when the person has one, and flags the creator and solo boards', async () => {
    const r = ring()
    markSolo(r.roomId)
    sessionStorage.setItem(`retroboard:init:${r.roomId}`, '{}')
    await open(hashOf(r))
    expect(env.ui.open).not.toHaveBeenCalled()
    expect(env.ports.encryptedChannelFactory).toHaveBeenCalledWith(expect.anything(), undefined, {
      creator: true,
      solo: true,
    })
  })

  it('treats an unreadable session storage as no set-up hand-off', async () => {
    const real = Storage.prototype.getItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, k: string) {
      if (k.startsWith('retroboard:init:')) throw new Error('denied')
      return real.call(this, k)
    })
    await open(hashOf(ring()))
    expect(env.ports.encryptedChannelFactory).toHaveBeenCalledWith(expect.anything(), undefined, {
      creator: false,
      solo: false,
    })
  })

  it('shows the removed and closed pages from the remembered flags', async () => {
    const r = ring()
    localStorage.setItem(`retroboard:removed:${r.roomId}`, JSON.stringify(1))
    const w = await open(hashOf(r))
    expect(w.findComponent({ name: 'ServicePage' }).props('testid')).toBe('board-removed')
    expect(env.board.connect).not.toHaveBeenCalled()
    const c = ring()
    localStorage.setItem(`retroboard:closed:${c.roomId}`, JSON.stringify(1))
    const w2 = await open(hashOf(c))
    expect(w2.findComponent({ name: 'ServicePage' }).props('testid')).toBe('board-closed')
    expect(env.board.connect).not.toHaveBeenCalled()
  })

  it('re-enters when the hash changes', async () => {
    const w = await open(hashOf(ring()))
    const r2 = ring()
    env.route.hash = hashOf(r2)
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(2)
    expect(env.board.connect).toHaveBeenLastCalledWith(r2.roomId, expect.anything(), 'channel')
    w.unmount()
    expect(env.board.disconnect).toHaveBeenCalled()
    expect(env.board.flush).toHaveBeenCalled()
  })

  it('retries from the waiting screen', async () => {
    env.board.ready = false
    env.board.status = 'waiting'
    const w = await open(hashOf(ring()))
    expect(w.findComponent({ name: 'WaitingForBoard' }).props('canStart')).toBe(true)
    w.findComponent({ name: 'WaitingForBoard' }).vm.$emit('retry')
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(2)
  })
})

describe('boards page: passcode', () => {
  const protectedHash = () => {
    const r = ring({ passcode: true })
    return { r, hash: hashOf(r) }
  }

  it('uses the remembered passcode from the vault', async () => {
    const { r, hash } = protectedHash()
    env.vault.get.mockResolvedValue('secret')
    const w = await open(hash)
    expect(env.vault.get).toHaveBeenCalledWith(r.roomId)
    expect(env.ports.encryptedChannelFactory).toHaveBeenCalledWith(expect.anything(), 'secret', expect.anything())
    expect(w.findComponent({ name: 'PasscodeDialog' }).props('open')).toBe(false)
  })

  it('asks for the passcode when none is remembered, then unlocks', async () => {
    const { r, hash } = protectedHash()
    const w = await open(hash)
    expect(env.board.connect).not.toHaveBeenCalled()
    const dialog = w.findComponent({ name: 'PasscodeDialog' })
    expect(dialog.props('open')).toBe(true)
    dialog.vm.$emit('submit', 'typed')
    await flushPromises()
    expect(env.vault.set).toHaveBeenCalledWith(r.roomId, 'typed')
    expect(env.vault.get).toHaveBeenCalledTimes(1)
    expect(env.ports.encryptedChannelFactory).toHaveBeenCalledWith(expect.anything(), 'typed', expect.anything())
    expect(dialog.props('open')).toBe(false)
  })

  it('forgets a refused passcode', async () => {
    const { r, hash } = protectedHash()
    env.vault.get.mockResolvedValue('bad')
    const w = await open(hash)
    env.board.accessDenied = true
    await flushPromises()
    expect(env.vault.delete).toHaveBeenCalledWith(r.roomId)
    expect(w.findComponent({ name: 'PasscodeDialog' }).props('wrong')).toBe(true)
    expect(w.findComponent({ name: 'PasscodeDialog' }).props('open')).toBe(true)
  })

  it('leaves the vault alone when the link is not a board or access is granted', async () => {
    await open('#nope=1')
    env.board.accessDenied = true
    await flushPromises()
    env.board.accessDenied = false
    await flushPromises()
    expect(env.vault.delete).not.toHaveBeenCalled()
  })

  it('lets the latest passcode lookup win', async () => {
    const first = protectedHash()
    const second = protectedHash()
    let release!: (v: string) => void
    env.vault.get.mockImplementationOnce(() => new Promise((res) => (release = res)))
    env.vault.get.mockResolvedValueOnce('two')
    await open(first.hash)
    env.route.hash = second.hash
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(1)
    release('one')
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(1)
    expect(env.board.connect).toHaveBeenCalledWith(second.r.roomId, expect.anything(), 'channel')
  })
})

describe('boards page: pairing link', () => {
  it('opens the sync sheet instead of a board', async () => {
    await open('#pair=ABC')
    expect(env.ui.pairCode).toBe('ABC')
    expect(env.ui.open).toHaveBeenCalledWith('sync')
    expect(env.navigateTo).toHaveBeenCalledWith({ path: '/boards' }, { replace: true })
    expect(env.board.connect).not.toHaveBeenCalled()
  })

  it('handles a pairing link arriving after mount, then a board link', async () => {
    await open(hashOf(ring()))
    env.route.hash = '#pair=XYZ'
    await flushPromises()
    expect(env.ui.pairCode).toBe('XYZ')
    expect(env.board.connect).toHaveBeenCalledTimes(1)
    env.route.hash = hashOf(ring())
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(2)
  })
})

describe('boards page: closed, removed, moved', () => {
  it('shows the closed page when the facilitator destroys the board', async () => {
    const r = ring()
    const w = await open(hashOf(r))
    env.board.settings.destroyed = true
    await flushPromises()
    expect(w.findComponent({ name: 'ServicePage' }).props('testid')).toBe('board-closed')
    expect(localStorage.getItem(`retroboard:closed:${r.roomId}`)).not.toBeNull()
    expect(env.drafts.clear).toHaveBeenCalledTimes(1)
    expect(env.recents.remove).toHaveBeenCalledWith(r.roomId)
    env.board.settings.destroyed = false
    await flushPromises()
    env.board.settings.destroyed = true
    await flushPromises()
    expect(env.drafts.clear).toHaveBeenCalledTimes(1)
  })

  it('shows no closed page while the team moves to a new link', async () => {
    const r = ring()
    const w = await open(hashOf(r))
    env.ui.moving = true
    env.board.settings.destroyed = true
    await flushPromises()
    expect(w.findComponent({ name: 'ServicePage' }).exists()).toBe(false)
    expect(localStorage.getItem(`retroboard:closed:${r.roomId}`)).not.toBeNull()
    expect(env.drafts.clear).toHaveBeenCalled()
  })

  it('ignores a destroyed board without a valid room', async () => {
    env.board.settings.destroyed = true
    await open('#nope=1')
    expect(env.drafts.clear).not.toHaveBeenCalled()
  })

  it('leaves the board when the participant is removed', async () => {
    const r = ring()
    const w = await open(hashOf(r))
    env.board.access.removed = true
    await flushPromises()
    expect(w.findComponent({ name: 'ServicePage' }).props('testid')).toBe('board-removed')
    expect(localStorage.getItem(`retroboard:removed:${r.roomId}`)).not.toBeNull()
    expect(env.recents.remove).toHaveBeenCalledWith(r.roomId)
    const calls = env.board.disconnect.mock.calls.length
    env.board.access.removed = false
    await flushPromises()
    env.board.access.removed = true
    await flushPromises()
    expect(env.board.disconnect.mock.calls.length).toBe(calls)
  })

  it('ignores a removal without a valid room', async () => {
    await open('#nope=1')
    env.board.access.removed = true
    await flushPromises()
    expect(env.recents.remove).not.toHaveBeenCalled()
  })

  it('follows the facilitator to the new link, bringing drafts and passcode', async () => {
    const r = ring({ passcode: true })
    env.vault.get.mockResolvedValue('pw')
    await open(hashOf(r))
    env.board.moved = { ring: { roomId: 'new-room', passcode: true }, hash: 'NEWHASH' }
    await flushPromises()
    expect(env.drafts.copyTo).toHaveBeenCalledWith('new-room')
    expect(env.vault.set).toHaveBeenCalledWith('new-room', 'pw')
    expect(env.recents.remove).toHaveBeenCalledWith(r.roomId)
    expect(env.push).toHaveBeenCalledWith('board.moved.toast', 'info', 8000)
    expect(env.navigateTo).toHaveBeenCalledWith('/boards#NEWHASH')
  })

  it('moves without a passcode when the board has none', async () => {
    await open(hashOf(ring()))
    env.board.moved = { ring: { roomId: 'n2', passcode: false }, hash: 'H2' }
    await flushPromises()
    expect(env.vault.set).not.toHaveBeenCalled()
    expect(env.navigateTo).toHaveBeenCalledWith('/boards#H2')
    env.board.moved = null
    await flushPromises()
    expect(env.navigateTo).toHaveBeenCalledTimes(1)
  })
})
