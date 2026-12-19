import { shallowRef } from 'vue'
import { describe, expect, it, vi } from 'vitest'

vi.stubGlobal('shallowRef', shallowRef)
const board = {
  ready: true,
  snapshot: null,
  skew: 3,
  settings: { openFacilitation: false },
  timer: null,
  myKey: 'bm',
  peers: [{ key: 'p' }],
  links: undefined,
  status: 'idle',
  access: { canSteer: false },
  roomId: 'board-room',
  roomCode: 'RB-1',
  columns: [{ id: 'c' }],
  sendRole: 'board-role',
  sendRename: 'board-rename',
  commands: { tag: 'board' },
}
vi.stubGlobal('useBoardStore', () => board)

const KEYS = [
  'ready',
  'snapshot',
  'skew',
  'settings',
  'timer',
  'myKey',
  'peers',
  'links',
  'status',
  'access',
  'roomId',
  'roomCode',
  'columns',
  'sendRole',
  'sendRename',
  'openFacilitation',
  'commands',
] as const

describe('useRoomBoard facade', () => {
  it('reads every field from the board, then from a room, then from a room with little in it', async () => {
    const { roomTools, useRoomBoard } = await import('../app/composables/useRoomBoard')
    const b = useRoomBoard() as Record<string, unknown>
    const fromBoard = Object.fromEntries(KEYS.map((k) => [k, b[k]]))
    expect(fromBoard.links).toBeNull()
    expect(fromBoard.roomCode).toBe('RB-1')
    expect(fromBoard.columns).toEqual([{ id: 'c' }])
    expect(fromBoard.sendRole).toBe('board-role')
    expect(fromBoard.roomId).toBe('board-room')
    expect(fromBoard.openFacilitation).toBe(false)

    const room = (over: object = {}) =>
      ({
        snapshot: { peers: [{ me: true, key: 'k' }], settings: { s: 1 }, timer: { t: 1 } },
        links: { l: 1 },
        status: 'live',
        canSteer: true,
        canManageRoles: true,
        roomId: 'room-id',
        sendRole: 'room-role',
        sendRename: 'room-rename',
        send: () => true,
        ...over,
      }) as never
    roomTools.value = room()
    const fromRoom = Object.fromEntries(KEYS.map((k) => [k, b[k]]))
    expect(fromRoom).toMatchObject({
      links: { l: 1 },
      access: { canSteer: true, canManageRoles: true },
      roomId: 'room-id',
      roomCode: null,
      columns: [],
      sendRole: 'room-role',
      sendRename: 'room-rename',
      myKey: 'k',
    })
    roomTools.value = room({
      roomId: undefined,
      status: undefined,
      snapshot: { peers: [{ key: 'x' }], settings: {}, timer: null },
    })
    expect(b.myKey).toBeNull()
    expect(b.roomId).toBe('board-room')
    expect(b.status).toBe('idle')
    roomTools.value = room()
    const commands = b.commands as { postChat: (t: string) => { ok: boolean } }
    roomTools.value = null
    // A command kept past the room's end finds no channel and no view.
    expect(commands.postChat('late').ok).toBe(false)
  })
})
