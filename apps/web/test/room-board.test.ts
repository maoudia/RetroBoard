import { shallowRef } from 'vue'
import { describe, expect, it, vi } from 'vitest'

/** The source the shared chat reads (change poker-in-retroboard, S4): the board's session, or the room that registered itself. */
vi.stubGlobal('shallowRef', shallowRef)
const board = {
  ready: false,
  snapshot: { chat: [{ id: 'b' }] },
  peers: [],
  links: null,
  status: 'live',
  access: { canSteer: false },
  settings: { openFacilitation: true },
  commands: { tag: 'board' },
}
vi.stubGlobal('useBoardStore', () => board)

describe('useChatSource', () => {
  it('reads the board session when no room is open, and the room once it registers', async () => {
    const { roomChat, useChatSource } = await import('../app/composables/useChatSource')
    const sent: unknown[] = []
    const s = useChatSource()
    expect([s.ready, s.canSteer, s.openFacilitation, s.messages]).toEqual([false, false, true, [{ id: 'b' }]])
    expect(s.commands).toBe(board.commands)
    roomChat.value = {
      messages: [{ id: 'r', name: null, mine: false, at: 1, text: 'hi' }],
      peers: [],
      links: { p2p: false, direct: [] },
      status: 'live',
      canSteer: true,
      openFacilitation: false,
      marks: { played: 0, estimates: 0 },
      send: (c) => (sent.push(c), true),
    }
    expect([s.ready, s.canSteer, s.openFacilitation, s.messages.length, s.status]).toEqual([
      true,
      true,
      false,
      1,
      'live',
    ])
    // The board's own use cases, over the room's send.
    expect(s.commands.postChat('hi').ok).toBe(true)
    expect(s.commands.clearChat().ok).toBe(true)
    expect(sent).toEqual([{ t: 'chat.post', text: 'hi' }, { t: 'chat.clear' }])
    roomChat.value = null
  })
})
