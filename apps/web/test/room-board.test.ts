import { shallowRef } from 'vue'
import { describe, expect, it, vi } from 'vitest'

/** The facade the shared chat, timer and talk widgets read (change poker-in-retroboard, S4): the board's session, or the room that registered itself. */
vi.stubGlobal('shallowRef', shallowRef)
const board = {
  ready: false,
  snapshot: { chat: [{ id: 'b' }] },
  skew: 7,
  settings: { openFacilitation: true },
  timer: { running: false },
  myKey: 'board-me',
  peers: [],
  links: null,
  status: 'live',
  access: { canSteer: false },
  commands: { tag: 'board' },
}
vi.stubGlobal('useBoardStore', () => board)

describe('useRoomBoard', () => {
  it('reads the board session when no room is open, and the room once it registers', async () => {
    const { roomTools, useRoomBoard } = await import('../app/composables/useRoomBoard')
    const sent: unknown[] = []
    const b = useRoomBoard()
    expect([b.ready, b.skew, b.myKey, b.openFacilitation]).toEqual([false, 7, 'board-me', true])
    expect(b.commands).toBe(board.commands)
    roomTools.value = {
      snapshot: { chat: [], peers: [{ me: true, key: 'k1' }], settings: { talkMode: 'off' }, timer: { running: true } },
      links: null,
      status: 'live',
      canSteer: true,
      openFacilitation: false,
      marks: { played: 0, estimates: 0 },
      send: (c: unknown) => (sent.push(c), true),
    } as never
    expect([b.ready, b.skew, b.myKey, b.openFacilitation, b.status]).toEqual([true, 0, 'k1', false, 'live'])
    expect(b.access).toEqual({ canSteer: true })
    expect(b.timer).toEqual({ running: true })
    // The board's own use cases, over the room's send.
    expect(b.commands.postChat('hi').ok).toBe(true)
    expect(b.commands.clearChat().ok).toBe(true)
    expect(sent).toEqual([{ t: 'chat.post', text: 'hi' }, { t: 'chat.clear' }])
    roomTools.value = null
  })
})
