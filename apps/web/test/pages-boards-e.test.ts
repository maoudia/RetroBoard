// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { LIMITS } from '@retroboard/domain'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Page from '../app/pages/boards.vue'
import { type Env, hashOf, makeEnv, mountOptions, ring } from './pages-boards-env'

const legacy = vi.hoisted(() => ({ on: false }))
vi.mock('../app/utils/invite', async (orig) => {
  const real = await orig<typeof import('../app/utils/invite')>()
  return {
    ...real,
    inviteFromHash: (h: string) => (legacy.on ? { kind: 'legacy', roomId: 'legacy-room' } : real.inviteFromHash(h)),
  }
})

enableAutoUnmount(afterEach)
let env: Env
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  legacy.on = false
  env = makeEnv()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const open = async (hash = hashOf(ring())) => {
  env.route.hash = hash
  const w = mount(Page, mountOptions(env))
  await flushPromises()
  return w
}
const has = (w: Awaited<ReturnType<typeof open>>, name: string) => w.find(`[data-stub="${name}"]`).exists()
const confirmByTitle = (w: Awaited<ReturnType<typeof open>>, title: string) =>
  w.findAllComponents({ name: 'ConfirmDialog' }).find((c) => c.props('title') === title)!

describe('boards page: status banners', () => {
  it('says the room is full, with the room cap or the default one', async () => {
    env.board.roomFull = true
    const w = await open(hashOf(ring({ maxParticipants: 12 })))
    expect(w.find('[data-testid="room-full"]').text()).toContain('"n":12')
    w.unmount()
    const w2 = await open(hashOf(ring()))
    expect(w2.find('[data-testid="room-full"]').text()).toContain(`"n":${LIMITS.maxConnections}`)
  })

  it('says when the connection is lost, unless the room is full', async () => {
    env.board.status = 'reconnecting'
    const w = await open()
    expect(w.find('[data-testid="offline"]').text()).toContain('board.reconnecting')
    env.board.roomFull = true
    await flushPromises()
    expect(w.find('[data-testid="offline"]').exists()).toBe(false)
    expect(w.find('[data-testid="room-full"]').exists()).toBe(true)
  })

  it('warns about a failing replica and a newer version, and reloads on request', async () => {
    env.board.replicaFailing = true
    env.board.newerVersion = true
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })
    const w = await open()
    expect(w.find('[data-testid="replica-failing"]').exists()).toBe(true)
    await w.find('[data-testid="newer-version-reload"]').trigger('click')
    expect(reload).toHaveBeenCalled()
  })

  it('shows the opening skeleton, with the offline hint when disconnected', async () => {
    env.board.ready = false
    env.board.status = 'connecting'
    const w = await open()
    expect(w.find('[data-testid="board-opening"] small').text()).toBe('board.opening.offline')
    expect(w.find('[data-testid="board-opening"] small').attributes('data-testid')).toBe('offline')
    env.board.status = 'idle'
    await flushPromises()
    expect(w.find('[data-testid="board-opening"] small').text()).toBe('board.opening.hint')
    expect(w.find('[data-testid="board-opening"] small').attributes('data-testid')).toBeUndefined()
    expect(has(w, 'AppToolbar')).toBe(false)
  })

  it('shows no skeleton while the passcode is asked or the board waits', async () => {
    env.board.ready = false
    const w = await open(hashOf(ring({ passcode: true })))
    expect(w.find('[data-testid="board-opening"]').exists()).toBe(false)
    env.board.status = 'waiting'
    w.unmount()
    const w2 = await open()
    expect(has(w2, 'WaitingForBoard')).toBe(true)
    expect(w2.find('[data-testid="board-opening"]').exists()).toBe(false)
  })
})

describe('boards page: board furniture', () => {
  it('shows each helper only when its condition holds', async () => {
    const w = await open()
    for (const n of [
      'PhaseStepper',
      'ReviewNudge',
      'VoteBar',
      'TurnBar',
      'BoardFilter',
      'HiddenColumns',
      'CursorLayer',
    ])
      expect(has(w, n)).toBe(false)
    env.cursors.mockReturnValue(true)
    env.board.votingEnabled = true
    env.board.hiddenColumns = [{ id: 'x' }]
    env.ui.filterOpen = true
    // The new turn scrolls its column 200 ms later: that timer is fake, so it cannot fire after the test environment is gone.
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    env.board.snapshot = { settings: {}, agenda: { phases: [], current: 0 }, turn: 2 }
    await flushPromises()
    for (const n of ['PhaseStepper', 'ReviewNudge', 'VoteBar', 'TurnBar', 'BoardFilter', 'HiddenColumns'])
      expect(has(w, n)).toBe(true)
    w.unmount()
    const w2 = await open()
    expect(has(w2, 'CursorLayer')).toBe(true)
    env.board.snapshot = { settings: { progressBar: false }, agenda: { phases: [], current: 0 } }
    await flushPromises()
    expect(has(w2, 'PhaseStepper')).toBe(false)
    expect(has(w2, 'ReviewNudge')).toBe(true)
  })

  it('offers to add a column until there are eight', async () => {
    env.board.columns = Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, title: 'C', icon: 'pen' }))
    const w = await open()
    await w.find('[data-testid="add-column"]').trigger('click')
    expect(env.ui.editColumn).toHaveBeenCalledWith(null)
    env.board.columns.push({ id: 'c7', title: 'C', icon: 'pen' })
    await flushPromises()
    expect(w.find('[data-testid="add-column"]').exists()).toBe(false)
  })

  it('mounts the lazy dialogs on demand', async () => {
    const w = await open()
    const lazy = ['LazyAgentsDialog', 'LazyEstimationTicketImport', 'LazyEstimationStarter', 'LazyPaletteDialog']
    for (const n of lazy) expect(has(w, n)).toBe(false)
    env.ui.dialog = 'agents'
    env.ui.paletteTarget = 'x'
    await flushPromises()
    expect(has(w, 'LazyAgentsDialog')).toBe(true)
    expect(has(w, 'LazyPaletteDialog')).toBe(true)
    env.ui.dialog = 'tickets'
    await flushPromises()
    expect(has(w, 'LazyEstimationTicketImport')).toBe(true)
    env.ui.dialog = 'estimate'
    await flushPromises()
    expect(has(w, 'LazyEstimationStarter')).toBe(true)
  })

  it('moves on when the facilitator confirms leaving the estimation', async () => {
    env.estimation.running = true
    env.estimation.leaving = true
    const w = await open()
    expect(has(w, 'EstimationTabs')).toBe(true)
    const c = confirmByTitle(w, 'estimate.leave.title')
    expect(c.props('open')).toBe(true)
    c.vm.$emit('confirm')
    expect(env.board.commands.nextPhase).toHaveBeenCalled()
    c.vm.$emit('update:open', false)
    await flushPromises()
    expect(env.estimation.leaving).toBe(false)
  })

  it('closes the board on confirmation and drops the dialog state only for its own dialog', async () => {
    const w = await open()
    const c = confirmByTitle(w, 'agenda.toClose.title')
    expect(c.props('open')).toBe(false)
    c.vm.$emit('confirm')
    expect(env.board.commands.goToClosing).toHaveBeenCalled()
    c.vm.$emit('update:open', false)
    expect(env.ui.close).not.toHaveBeenCalled()
    const takeover = confirmByTitle(w, 'roles.takeover.title')
    takeover.vm.$emit('update:open', true)
    await flushPromises()
    expect(takeover.props('open')).toBe(true)
    env.ui.dialog = 'toClose'
    await flushPromises()
    expect(c.props('open')).toBe(true)
    c.vm.$emit('update:open', true)
    expect(env.ui.close).not.toHaveBeenCalled()
    c.vm.$emit('update:open', false)
    expect(env.ui.close).toHaveBeenCalledTimes(1)
  })

  it('shows the digest, the phase popups and the companion, and dismisses them', async () => {
    const w = await open()
    expect(has(w, 'LazyAttentionDigest')).toBe(false)
    env.digest.lines.value = ['x']
    env.phaseEnd.ended.value = { id: 'e1' }
    env.phaseEnd.wrapUp.value = { id: 'w' }
    env.companion.message.value = { id: 'm1' }
    await flushPromises()
    expect(has(w, 'LazyAttentionDigest')).toBe(true)
    w.findComponent({ name: 'LazyPhaseEndPopup' }).vm.$emit('close')
    expect(env.phaseEnd.dismiss).toHaveBeenCalled()
    w.findComponent({ name: 'LazyWrapUpPopup' }).vm.$emit('close')
    expect(env.phaseEnd.dismissWrapUp).toHaveBeenCalled()
    w.findComponent({ name: 'CompanionBubble' }).vm.$emit('close')
    w.findComponent({ name: 'CompanionBubble' }).vm.$emit('share')
    expect(env.companion.dismiss).toHaveBeenCalled()
    expect(env.companion.share).toHaveBeenCalled()
  })

  it('shows the estimation of a running round instead of the columns', async () => {
    env.estimation.running = true
    env.estimation.tab = 'phase'
    const w = await open()
    expect(has(w, 'LazyEstimationPhase')).toBe(true)
    expect(w.find('[data-testid="board"]').exists()).toBe(false)
    expect(w.find('main.estimation').exists()).toBe(true)
  })

  it('gives the share dialog the passcode and re-enters when it converts the board', async () => {
    env.vault.get.mockResolvedValue('pw')
    const w = await open(hashOf(ring({ passcode: true })))
    const share = w.findComponent({ name: 'ShareDialog' })
    expect(share.props('passcode')).toBe('pw')
    share.vm.$emit('convert')
    await flushPromises()
    expect(env.board.connect).toHaveBeenCalledTimes(2)
  })
})

describe('boards page: without a browser window', () => {
  it('has no phone to follow: scrolling never folds the menus', async () => {
    vi.stubGlobal('__client', false)
    const w = await open()
    const main = w.find('main.board').element
    Object.defineProperty(main, 'scrollHeight', { value: 1000 })
    Object.defineProperty(main, 'scrollTop', { value: 300 })
    main.dispatchEvent(new Event('scroll'))
    expect(env.ui.chromeHidden).toBe(false)
  })
})

describe('boards page: unreadable session storage', () => {
  it('treats it as no set-up hand-off', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('denied')
      },
    })
    await open()
    expect(env.ports.encryptedChannelFactory).toHaveBeenCalledWith(expect.anything(), undefined, {
      creator: false,
      solo: false,
    })
  })
})

describe('boards page: links of boards from before encryption', () => {
  it('opens no channel, steers freely and offers the set-up', async () => {
    legacy.on = true
    env.board.ready = false
    env.board.settings.initialized = false
    const w = await open('#legacy-room')
    expect(env.board.connect).not.toHaveBeenCalled()
    expect(env.drafts.load).toHaveBeenCalledWith('legacy-room')
    env.board.ready = true
    await flushPromises()
    expect(w.findComponent({ name: 'BoardSetupDialog' }).props('open')).toBe(true)
    env.board.settings.initialized = true
    await flushPromises()
    expect(env.recents.touch).toHaveBeenCalledWith('legacy-room', 'Retro', 'classic', '#legacy-room')
  })

  it('has no vault, no takeover question and the default room cap', async () => {
    legacy.on = true
    env.board.roomFull = true
    env.board.settings.openFacilitation = false
    env.board.access.role = 'facilitator'
    env.board.ready = false
    const w = await open('#legacy-room')
    env.board.ready = true
    env.board.accessDenied = true
    await flushPromises()
    expect(env.vault.delete).not.toHaveBeenCalled()
    expect(env.ui.takeoverAsked).toBe(false)
    expect(w.find('[data-testid="room-full"]').text()).toContain(`"n":${LIMITS.maxConnections}`)
    w.findComponent({ name: 'PasscodeDialog' }).vm.$emit('submit', 'x')
    await flushPromises()
    expect(env.vault.set).not.toHaveBeenCalled()
  })
})
