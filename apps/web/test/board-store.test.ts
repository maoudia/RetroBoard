import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
let cursors = true
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  cursors = true
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { cursorsEnabled: cursors } }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

type Handlers = Record<string, (...a: Loose[]) => void>
const harness = async () => {
  const { useBoardStore } = await import('../app/stores/board')
  const board = useBoardStore()
  const seen: { handlers?: Handlers; transport: Loose } = { transport: null }
  const close = vi.fn()
  const connect = vi.fn()
  const factory = (_room: string, handlers: Handlers) => {
    seen.handlers = handlers
    seen.transport = { connect, close, updateIdentity: vi.fn() }
    Object.assign(seen.transport, { close })
    return seen.transport
  }
  return { board, seen, close, connect, factory: factory as never }
}
const snap = (over: Loose = {}): Loose => ({
  now: Date.now() + 5000,
  settings: {},
  notes: [],
  groups: [],
  columns: [],
  peers: [],
  actions: [],
  timer: null,
  votesLeft: 3,
  agenda: null,
  ...over,
})

describe('board store', () => {
  it('is empty and open to everybody before a board connects', async () => {
    const { board } = await harness()
    expect([board.ready, board.status, board.noteCount, board.votesLeft, board.locked, board.countsHidden]).toEqual([
      false,
      'closed',
      0,
      0,
      false,
      false,
    ])
    expect(board.access).toMatchObject({ role: 'facilitator', canSteer: true })
    expect([board.settings, board.timer, board.roomCode, board.myKey, board.actorKey()]).toEqual([
      null,
      null,
      null,
      null,
      null,
    ])
    expect([
      board.columns,
      board.peers,
      board.actions,
      board.hiddenColumns,
      board.itemsFor('c', 'time' as never),
    ]).toEqual([[], [], [], [], []])
    expect([board.votingEnabled, board.votingClosed, board.secretVoting, board.noteLimit]).toEqual([
      true,
      false,
      false,
      expect.any(Number),
    ])
    expect([board.noteById('x'), board.groupById('x'), board.canUseBoardFile(), board.recovered()]).toEqual([
      undefined,
      undefined,
      false,
      [],
    ])
    expect([
      board.sendRole('role.claim', 'k'),
      board.sendBody({} as never),
      board.sendKind('agent'),
      board.changeAgent('k', { t: 'stop' }),
      board.sendRename('k', 'n'),
    ]).toEqual([false, false, false, false, false])
    expect(
      [
        board.beginMove(null),
        board.beginUpgrade(),
        board.moveToFreshLink(null, {} as never),
        board.inviteAgent({} as never),
      ].map((x) => (x instanceof Promise ? 'p' : x)),
    ).toEqual([0, 'p', 'p', 'p'])
    expect(await board.exportBoardFile()).toBeNull()
    expect(await board.importBoardFile('x')).toBeNull()
    await board.flush()
    board.startBoard()
    board.updateIdentity({} as never)
    board.sendCursor({} as never)
    board.sendFocus({} as never)
    expect(board.allowed('note.add' as never)).toBeDefined()
    expect(board.availability('note.add' as never)).toBeDefined()
  })

  it('connects, takes the snapshot and every notice the transport reports', async () => {
    const { board, seen, connect, factory } = await harness()
    board.connect('room-1', { cid: 'c' } as never, factory)
    expect([board.roomId, connect.mock.calls.length]).toEqual(['room-1', 1])
    const h = seen.handlers!
    const heard: unknown[] = []
    const off = board.onSnapshot((prev, next) => heard.push([prev, next]))
    const first = snap({
      peers: [{ me: true, key: 'k1' }],
      notes: [{ id: 'n1' }],
      groups: [{ id: 'g1' }],
      columns: [{ id: 'c1', hidden: true }, { id: 'c2' }],
      actions: [
        { id: 'a', done: false, sourceNote: 'n1' },
        { id: 'b', done: true },
      ],
    })
    h.onSnapshot!(first)
    expect(board.skew).toBeGreaterThan(4000)
    expect([board.ready, board.noteCount, board.myKey, board.hiddenColumns.length, board.openActions]).toEqual([
      true,
      1,
      'k1',
      1,
      1,
    ])
    expect(board.actionsBySource.get('n1')).toHaveLength(1)
    expect([board.noteById('n1')?.id, board.groupById('g1')?.id]).toEqual(['n1', 'g1'])
    expect(board.roomCode).toBeTruthy()
    h.onSnapshot!(snap())
    expect(heard).toHaveLength(2)
    off()
    h.onSnapshot!(snap())
    expect(heard).toHaveLength(2)
    h.onLedger!({ id: 'ledger' })
    expect(board.ledger).toEqual({ id: 'ledger' })
    h.onError!('locked')
    expect(board.lastError?.code).toBe('locked')
    h.onStatus!('live')
    expect(board.status).toBe('live')
    h.onAccessDenied!()
    h.onMoved!({ hash: '#h' })
    h.onRoomFull!(true)
    h.onLinks!({ p2p: true, peers: 2 })
    h.onReplica!('failing')
    h.onLocalCopy!(7)
    expect([
      board.accessDenied,
      board.moved,
      board.roomFull,
      board.links?.peers,
      board.replicaFailing,
      board.localCopy,
    ]).toEqual([true, { hash: '#h' }, true, 2, true, 7])
    h.onReplica!('ok')
    expect(board.replicaFailing).toBe(false)
    h.onNotice!({ kind: 'newer-version' })
    h.onNotice!({ kind: 'poker-room' })
    h.onNotice!({ kind: 'reset' })
    expect([board.newerVersion, board.pokerRoom, board.lastNotice?.kind]).toEqual([true, true, 'reset'])
  })

  it('feeds the live presence and forgets it on disconnect', async () => {
    const { board, seen, close, factory } = await harness()
    board.connect('room-1', {} as never, factory)
    const live = useLiveStore()
    seen.handlers!.onCursor!({ conn: 'a', x: 0, y: 0 }, 'Ada')
    seen.handlers!.onFocus!({ conn: 'a', column: 'c', note: null, typing: false, editing: false }, 'Ada')
    expect([live.cursors.size, live.focus.size]).toEqual([1, 1])
    seen.handlers!.onPeerLeft!('a')
    cursors = false
    seen.handlers!.onCursor!({ conn: 'b', x: 0, y: 0 }, null)
    expect(live.cursors.size).toBe(0)
    expect([live.cursors.size, live.focus.size]).toEqual([0, 0])
    seen.handlers!.onSnapshot!(snap())
    board.connect('room-2', {} as never, factory) // reconnecting closes the previous transport
    expect(close).toHaveBeenCalledOnce()
    board.disconnect()
    expect([board.snapshot, board.ledger, board.roomId, board.status]).toEqual([null, null, null, 'closed'])
  })

  it('delegates to the transport once connected', async () => {
    const { board, seen, factory } = await harness()
    board.connect('room-1', {} as never, factory)
    const t = seen.transport
    Object.assign(t, {
      flush: vi.fn(async () => {}),
      startBoard: vi.fn(),
      recovered: () => [{ eventId: 'e' }],
      sendRole: vi.fn(() => true),
      sendBody: vi.fn(() => true),
      actorKey: 'actor',
      sendKind: vi.fn(() => true),
      inviteAgent: vi.fn(async () => 'invited'),
      changeAgent: vi.fn(() => true),
      sendRename: vi.fn(() => true),
      beginMove: vi.fn(() => 4),
      beginUpgrade: vi.fn(async () => 2),
      moveToFreshLink: vi.fn(async () => 'moved'),
      sendCursor: vi.fn(),
      sendFocus: vi.fn(),
      exportBoardFile: vi.fn(async () => 'file'),
      importBoardFile: vi.fn(async () => 'ok'),
    })
    await board.flush()
    board.startBoard()
    board.updateIdentity({ cid: 'c' } as never)
    board.sendCursor({ x: 1 } as never)
    board.sendFocus({} as never)
    expect([
      board.recovered(),
      board.sendRole('role.claim', 'k'),
      board.sendBody({} as never),
      board.actorKey(),
      board.sendKind('human'),
    ]).toEqual([[{ eventId: 'e' }], true, true, 'actor', true])
    expect([
      board.changeAgent('k', { t: 'stop' }),
      board.sendRename('k', 'n'),
      board.beginMove(null),
      board.canUseBoardFile(),
    ]).toEqual([true, true, 4, true])
    expect([
      await board.inviteAgent({} as never),
      await board.beginUpgrade(),
      await board.moveToFreshLink(null, {} as never),
      await board.exportBoardFile(),
      await board.importBoardFile('x'),
    ]).toEqual(['invited', 2, 'moved', 'file', 'ok'])
    expect(t.sendCursor).toHaveBeenCalledOnce()
    cursors = false
    board.sendCursor({ x: 2 } as never)
    expect(t.sendCursor).toHaveBeenCalledOnce()
  })

  it('reads phase rules, counts and the voting state from the snapshot', async () => {
    const { board, seen, factory } = await harness()
    board.connect('room-1', {} as never, factory)
    seen.handlers!.onSnapshot!(
      snap({
        settings: {
          locked: true,
          votingEnabled: false,
          votingClosed: true,
          secretVoting: true,
          noteMaxLength: 99,
          locale: 'en',
        },
        access: { role: 'participant', canSteer: false, bypassesPhase: false },
        peers: [{ me: true, key: 'k', caps: [] }],
        agenda: {
          current: 0,
          phases: [{ id: 'p', kind: 'write', plannedMs: 1 }],
          startedAt: 0,
          pausedAt: null,
          rules: true,
          autoPublish: false,
        },
      }),
    )
    expect([board.locked, board.votingEnabled, board.votingClosed, board.secretVoting, board.noteLimit]).toEqual([
      true,
      false,
      true,
      true,
      99,
    ])
    expect(board.access.role).toBe('participant')
    expect(board.allowed('vote.add' as never)).toBeDefined()
    expect(board.availability('note.add' as never)).toBeDefined()
    expect(typeof board.unpublishKnown).toBe('boolean')
    expect(board.itemsFor('c1', 'time' as never)).toEqual([])
  })
})
