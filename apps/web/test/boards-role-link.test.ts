// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Page from '../app/pages/boards.vue'
import { type Env, hashOf, makeEnv, mountOptions, ring } from './pages-boards-env'

const tab = vi.hoisted(() => new Map<string, unknown>())
vi.mock('../app/adapters/tab-storage', () => ({
  sealedTabStorage: () => ({
    read: async (k: string, fallback: unknown) => tab.get(k) ?? fallback,
    write: async (k: string, v: unknown) => void tab.set(k, v),
    remove: (k: string) => void tab.delete(k),
  }),
}))

enableAutoUnmount(afterEach)
let env: Env
beforeEach(() => {
  tab.clear()
  localStorage.clear()
  sessionStorage.clear()
  env = makeEnv()
  env.navigateTo.mockImplementation(async (to: { hash: string }) => void (env.route.hash = to.hash))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const open = async (hash: string) => {
  env.route.hash = hash
  mount(Page, mountOptions(env))
  await flushPromises()
}

describe('the facilitator key leaves the address of a board (change facilitator-key-out-of-the-address)', () => {
  it('connects once, leaves the participant link, and opening the same board by its full link again does not reconnect', async () => {
    const r = ring()
    await open(hashOf(r))
    expect(env.route.hash).toBe(hashOf(r, 'participant'))
    expect(env.board.connect).toHaveBeenCalledTimes(1)
    env.route.hash = hashOf(r)
    await flushPromises()
    expect(env.route.hash).toBe(hashOf(r, 'participant'))
    expect(env.board.connect).toHaveBeenCalledTimes(1)
  })

  it('finds the role in the library of this browser, and carries on when the library cannot be read', async () => {
    const r = ring()
    env.library.get.mockReturnValue({ fragment: hashOf(r) })
    env.library.refresh.mockRejectedValue(new Error('denied'))
    await open(hashOf(r, 'participant'))
    expect(env.board.connect).toHaveBeenCalledTimes(1)
    expect(env.library.get).toHaveBeenCalledWith(r.roomId)
  })

  it('opens the last board asked for when two links follow each other', async () => {
    const [a, b] = [ring(), ring()]
    env.route.hash = hashOf(a)
    mount(Page, mountOptions(env))
    env.route.hash = hashOf(b)
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(1)
    expect(env.board.connect).toHaveBeenCalledWith(b.roomId, expect.anything(), 'channel')
  })
})
