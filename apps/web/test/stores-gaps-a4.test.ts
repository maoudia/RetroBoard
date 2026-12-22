import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { cursorsEnabled: true } }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

const snap = (over: Loose = {}): Loose => ({
  now: Date.now(),
  settings: {},
  notes: [{ id: 'n1', color: 0, text: 'x', columnId: 'c1', author: 'me', mine: true }],
  groups: [],
  columns: [{ id: 'c1', title: 'Good' }],
  peers: [],
  actions: [],
  timer: null,
  votesLeft: 3,
  agenda: null,
  ...over,
})
const connected = async (send = vi.fn(() => true)) => {
  const { useBoardStore } = await import('../app/stores/board')
  const board = useBoardStore()
  let handlers: Loose
  board.connect(
    'room-1',
    {} as never,
    ((_room: string, h: Loose) => {
      handlers = h
      return { connect: vi.fn(), close: vi.fn(), updateIdentity: vi.fn(), send }
    }) as never,
  )
  return { board, handlers: handlers as Record<string, (...a: Loose[]) => void> }
}

describe('board store, undo depth', () => {
  it('follows how many of my actions can be undone and redone', async () => {
    const { board, handlers } = await connected()
    handlers.onSnapshot!(snap())
    expect(board.commands.recolorNote('n1', 3).ok).toBe(true)
    expect([board.undoDepth, board.redoDepth]).toEqual([1, 0])
    board.commands.undo()
    expect([board.undoDepth, board.redoDepth]).toEqual([0, 1])
  })
})

describe('board store, what the phase allows', () => {
  const access = (over: Loose) => ({
    role: 'participant',
    canSteer: false,
    bypassesPhase: false,
    canManageRoles: false,
    isLead: false,
    ...over,
  })
  it('lets steering commands through for those who steer, and follows the agenda for the rest', async () => {
    const { board, handlers } = await connected()
    expect([board.countsHidden, board.unpublishKnown]).toEqual([false, true])
    const agenda = {
      current: 1,
      pausedAt: null,
      startedAt: 0,
      rules: true,
      autoPublish: false,
      phases: [
        { id: 'p0', kind: 'write', plannedMs: 1 },
        { id: 'p1', kind: 'vote', plannedMs: 1 },
      ],
    }
    handlers.onSnapshot!(snap({ access: access({}), agenda, settings: { secretVoting: true } }))
    expect(board.countsHidden).toBe(true)
    expect(board.allowed('settings.update')).toBe(false)
    expect(board.allowed('note.add')).toBe(false)
    expect(board.allowed('vote.add')).toBe(true)
    handlers.onSnapshot!(snap({ access: access({ canSteer: true }), agenda }))
    expect(board.allowed('settings.update')).toBe(true)
    expect(board.allowed('note.add')).toBe(false)
    handlers.onSnapshot!(snap({ access: access({}), agenda: null }))
    expect(board.allowed('note.add')).toBe(true)
  })
})
