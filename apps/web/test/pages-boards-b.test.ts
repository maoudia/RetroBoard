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

const open = async (hash = hashOf(ring())) => {
  env.route.hash = hash
  const w = mount(Page, mountOptions(env))
  await flushPromises()
  return w
}

describe('boards page: notices and small watchers', () => {
  it('announces notices as toasts', async () => {
    await open()
    env.board.lastNotice = { kind: 'column.hide', by: 'Bob', column: 'Went well' }
    await flushPromises()
    expect(env.push).toHaveBeenLastCalledWith(
      'notice.column.hide{"name":"Bob","column":"Went well","phase":""}',
      'info',
      5000,
    )
    env.board.lastNotice = { kind: 'phase.next', phase: 'group' }
    await flushPromises()
    expect(env.push).toHaveBeenLastCalledWith(
      'notice.phase.next{"name":"notice.someone","column":"","phase":"agenda.phase.group"}',
      'info',
      5000,
    )
    env.board.lastNotice = null
    await flushPromises()
    expect(env.push).toHaveBeenCalledTimes(2)
  })

  it('keeps phase notices quiet on one-facilitator boards', async () => {
    env.board.settings.openFacilitation = false
    await open()
    env.board.lastNotice = { kind: 'phase.next', phase: 'group', by: 'Bob' }
    await flushPromises()
    expect(env.push).not.toHaveBeenCalled()
  })

  it('broadcasts a new avatar colour only on a ready board', async () => {
    await open()
    env.identity.identity.hue = 9
    await flushPromises()
    expect(env.board.updateIdentity).toHaveBeenCalledWith(env.identity.identity)
    env.board.ready = false
    env.identity.identity.persona = 'z'
    await flushPromises()
    expect(env.board.updateIdentity).toHaveBeenCalledTimes(1)
  })

  it('hands a poker room link over to the poker page', async () => {
    const hash = hashOf(ring())
    await open(hash)
    env.board.pokerRoom = true
    await flushPromises()
    expect(env.navigateTo).toHaveBeenCalledWith({ path: '/poker/room', hash }, { replace: true })
    env.board.pokerRoom = false
    await flushPromises()
    expect(env.navigateTo).toHaveBeenCalledTimes(1)
  })

  it('reports errors with their label', async () => {
    await open()
    env.board.lastError = { code: 'rate-limited' }
    await flushPromises()
    expect(env.push).toHaveBeenCalledWith(expect.any(String), 'warn')
    env.board.lastError = null
    await flushPromises()
    expect(env.push).toHaveBeenCalledTimes(1)
  })

  it('titles the page after the board, or the default', async () => {
    await open()
    expect(env.head.mock.calls[0]![0].value).toBe('Retro - RetroBoard')
    env.board.settings = null
    await flushPromises()
    expect(env.head.mock.calls[0]![0].value).toBe('board.defaultTitle - RetroBoard')
  })

  it('imposes the board theme once and remembers the board on this device', async () => {
    const r = ring()
    env.board.settings.themeId = 'night'
    await open(hashOf(r))
    expect(env.theme.use).toHaveBeenCalledWith('night', false)
    env.board.settings.title = 'Sprint 5'
    await flushPromises()
    expect(env.recents.touch).toHaveBeenCalledWith(r.roomId, 'Sprint 5', 'night', expect.stringContaining('#'))
    env.board.settings.themeId = 'classic'
    env.theme.themeId = 'classic'
    await flushPromises()
    expect(env.theme.use).toHaveBeenCalledTimes(1)
  })

  it('does not remember an untitled or uninitialised board', async () => {
    await open()
    env.board.settings.initialized = false
    env.board.settings.title = ''
    await flushPromises()
    expect(env.recents.touch).not.toHaveBeenCalled()
  })
})

const facilitator = () => {
  const r = ring()
  return { r, hash: hashOf(r, 'facilitator') }
}
/** A board that opens needing its set-up: the facilitator link, not initialised yet, ready only after the mount. */
const needSetup = async () => {
  const f = facilitator()
  env.board.ready = false
  env.board.settings.initialized = false
  const w = await open(f.hash)
  return { ...f, w }
}
const dialog = (w: Awaited<ReturnType<typeof open>>) => w.findComponent({ name: 'BoardSetupDialog' })

describe('boards page: set-up of a new board', () => {
  it('applies the set-up handed over by the creator tab', async () => {
    const { r } = await needSetup()
    sessionStorage.setItem(
      `retroboard:init:${r.roomId}`,
      JSON.stringify({ templateId: 't1', themeId: 'th', title: 'X' }),
    )
    env.board.ready = true
    await flushPromises()
    expect(env.board.commands.initBoard).toHaveBeenCalledWith({
      templateId: 't1',
      themeId: 'th',
      title: 'X',
      locale: 'fr',
      openFacilitation: true,
    })
    expect(sessionStorage.getItem(`retroboard:init:${r.roomId}`)).toBeNull()
  })

  it.each([['not json'], [null]])('opens the set-up dialog when the hand-off is %s', async (stored) => {
    const { r, w } = await needSetup()
    if (stored) sessionStorage.setItem(`retroboard:init:${r.roomId}`, stored)
    env.board.ready = true
    await flushPromises()
    expect(dialog(w).props('open')).toBe(true)
    expect(env.board.commands.initBoard).not.toHaveBeenCalled()
    env.board.settings.initialized = true
    await flushPromises()
    expect(dialog(w).props('open')).toBe(false)
  })

  it('sends every choice of a full set-up and opens the share panel after the review', async () => {
    const { w } = await needSetup()
    env.board.ready = true
    env.board.myKey = 'key'
    await flushPromises()
    const agenda = {
      phases: [{ kind: 'write' }],
      rules: ['r'],
      autoPublish: true,
      chain: true,
      autoStart: true,
      progressBar: false,
    }
    dialog(w).vm.$emit('submit', {
      templateId: 't',
      themeId: 'th',
      title: 'T',
      locale: 'en',
      facilitation: 'one',
      announceArrivals: false,
      announcePublish: true,
      voteStyle: 'updown',
      votable: { x: 1 },
      columns: [{ id: 'c' }],
      voteLimit: 3,
      secretVoting: true,
      votingEnabled: false,
      importActions: [{ text: 'a' }],
      agenda,
    })
    await flushPromises()
    const c = env.board.commands
    expect(c.initBoard).toHaveBeenCalledWith({
      templateId: 't',
      themeId: 'th',
      title: 'T',
      locale: 'en',
      openFacilitation: false,
      announceArrivals: false,
      announcePublish: true,
      voteStyle: 'updown',
      votable: { x: 1 },
      columns: [{ id: 'c' }],
    })
    expect(c.updateSettings).toHaveBeenCalledWith({ votingEnabled: false, voteLimit: 3, secretVoting: true })
    expect(c.updateSettings).toHaveBeenCalledWith({ progressBar: false })
    expect(env.ui.takeoverAsked).toBe(true)
    expect(env.board.sendRole).toHaveBeenCalledWith('role.claim', 'key')
    expect(c.importActions).toHaveBeenCalledWith([{ text: 'a' }])
    expect(c.setAgenda).toHaveBeenCalledWith(agenda.phases, { rules: ['r'], autoPublish: true, chain: true })
    expect(c.startAgenda).toHaveBeenCalled()
    expect(dialog(w).props('open')).toBe(false)
    env.board.settings.initialized = true
    await flushPromises()
    expect(env.ui.open).not.toHaveBeenCalledWith('share')
    env.ui.reviewDone = true
    await flushPromises()
    expect(env.ui.open).toHaveBeenCalledWith('share')
    expect(env.ui.open).toHaveBeenCalledTimes(1)
  })

  it('sends a minimal set-up and invites the team straight away', async () => {
    const { w } = await needSetup()
    env.board.ready = true
    await flushPromises()
    dialog(w).vm.$emit('submit', {
      templateId: 't',
      themeId: 'th',
      title: 'T',
      facilitation: 'one',
      voteLimit: 2,
      agenda: { phases: [{ kind: 'talk' }], progressBar: true },
    })
    await flushPromises()
    const c = env.board.commands
    expect(c.updateSettings).toHaveBeenCalledWith({ voteLimit: 2 })
    expect(c.updateSettings).toHaveBeenCalledTimes(1)
    expect(env.board.sendRole).not.toHaveBeenCalled()
    expect(c.importActions).not.toHaveBeenCalled()
    expect(c.setAgenda).toHaveBeenCalled()
    expect(c.startAgenda).not.toHaveBeenCalled()
    env.board.settings.initialized = true
    await flushPromises()
    expect(env.ui.open).toHaveBeenCalledWith('share')
  })

  it('sends a sealed ballot without a vote limit', async () => {
    const { w } = await needSetup()
    env.board.ready = true
    await flushPromises()
    dialog(w).vm.$emit('submit', { templateId: 't', themeId: 'th', title: 'T', secretVoting: true })
    expect(env.board.commands.updateSettings).toHaveBeenCalledWith({ secretVoting: true })
  })

  it('sends an agenda-less, vote-less set-up without extras', async () => {
    const { w } = await needSetup()
    env.board.ready = true
    await flushPromises()
    dialog(w).vm.$emit('submit', {
      templateId: 't',
      themeId: 'th',
      title: 'T',
      agenda: { phases: [] },
      importActions: [],
    })
    await flushPromises()
    const c = env.board.commands
    expect(c.updateSettings).not.toHaveBeenCalled()
    expect(c.setAgenda).not.toHaveBeenCalled()
    expect(c.startAgenda).not.toHaveBeenCalled()
    expect(c.importActions).not.toHaveBeenCalled()
  })

  it('does not invite anybody on a solo board', async () => {
    const { r, w } = await needSetup()
    markSolo(r.roomId)
    env.board.ready = true
    await flushPromises()
    dialog(w).vm.$emit('submit', { templateId: 't', themeId: 'th', title: 'T' })
    env.board.settings.initialized = true
    await flushPromises()
    expect(env.ui.open).not.toHaveBeenCalledWith('share')
  })

  it('waits for open dialogs before inviting', async () => {
    const { w } = await needSetup()
    env.board.ready = true
    await flushPromises()
    env.ui.dialog = 'options'
    dialog(w).vm.$emit('submit', { templateId: 't', themeId: 'th', title: 'T' })
    env.board.settings.initialized = true
    await flushPromises()
    expect(env.ui.open).not.toHaveBeenCalled()
    env.ui.dialog = null
    await flushPromises()
    expect(env.ui.open).toHaveBeenCalledWith('share')
  })
})

describe('boards page: one facilitator', () => {
  const toggle = async (setup: () => void = () => {}) => {
    const f = facilitator()
    env.board.ready = false
    env.board.settings.openFacilitation = false
    env.board.access.role = 'facilitator'
    setup()
    const w = await open(f.hash)
    env.board.ready = true
    await flushPromises()
    return w
  }
  const confirm = (w: Awaited<ReturnType<typeof open>>) =>
    w.findAllComponents({ name: 'ConfirmDialog' }).find((c) => c.props('title') === 'roles.takeover.title')!

  it('asks before taking over from the lead, and claims on confirmation', async () => {
    env.board.myKey = 'k'
    env.board.peers = [{ me: false, role: 'facilitator', name: 'Zed' }]
    const w = await toggle()
    expect(env.ui.takeoverAsked).toBe(true)
    expect(confirm(w).props('open')).toBe(true)
    expect(confirm(w).props('message')).toContain('Zed')
    confirm(w).vm.$emit('confirm')
    expect(env.board.sendRole).toHaveBeenCalledWith('role.claim', 'k')
  })

  it('names an unknown lead anonymously and claims nothing without a key', async () => {
    const w = await toggle()
    expect(confirm(w).props('message')).toContain('common.anonymous')
    confirm(w).vm.$emit('confirm')
    expect(env.board.sendRole).not.toHaveBeenCalled()
  })

  it.each([
    ['a participant', () => (env.board.access.role = 'participant')],
    ['already asked', () => (env.ui.takeoverAsked = true)],
    ['the lead', () => (env.board.access.isLead = true)],
    ['naming themselves', () => (env.ui.dialog = 'name')],
  ])('does not ask for %s', async (_n, setup) => {
    const w = await toggle(setup)
    expect(confirm(w).props('open')).toBe(false)
  })

  it('does not ask without the facilitator link', async () => {
    env.board.ready = false
    env.board.settings.openFacilitation = false
    env.board.access.role = 'facilitator'
    const w = await open(hashOf(ring({ facilitatorSecret: undefined }), 'participant'))
    env.board.ready = true
    await flushPromises()
    expect(confirm(w).props('open')).toBe(false)
  })

  it('tells the lead who took the role over', async () => {
    env.board.peers = [{ me: false, role: 'facilitator', name: 'Zed' }]
    env.board.settings.openFacilitation = false
    env.board.access.isLead = true
    await open(facilitator().hash)
    env.board.access.isLead = false
    await flushPromises()
    expect(env.push).toHaveBeenCalledWith('roles.takeover.lost{"name":"Zed"}', 'info', 8000)
  })

  it('stays quiet when the role was never held on a one-facilitator board', async () => {
    env.board.access.isLead = true
    await open(facilitator().hash)
    env.board.access.isLead = false
    await flushPromises()
    expect(env.push).not.toHaveBeenCalled()
  })
})
