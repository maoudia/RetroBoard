import { shallowRef } from 'vue'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

const handlers: { current?: Record<string, (...a: unknown[]) => void> } = {}
const ports = {
  vault: { get: async () => null },
  encryptedChannelFactory: () => (_room: string, h: Record<string, (...a: unknown[]) => void>) => {
    handlers.current = h
    return { connect: () => {}, close: vi.fn() }
  },
}

beforeAll(async () => {
  await nuxtEnv()
  vi.stubGlobal('shallowRef', shallowRef)
  vi.stubGlobal('useNuxtApp', () => ({ $ports: ports }))
})

const keyUrl = async () => {
  const { newKeyRing, boardHash } = await import('../app/utils/invite')
  return `https://x.test/boards${boardHash({ kind: 'encrypted', ring: newKeyRing() } as never, 'participant')}`
}

describe('useLiveCarryOver gaps', () => {
  it('refuses a bare text with no hash and a legacy (unencrypted) link', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    const c = useLiveCarryOver()
    expect(await c.loadFromLiveBoard('just-some-text')).toBeNull()
    expect(await c.loadFromLiveBoard(`https://x.test/boards#${'a'.repeat(22)}`)).toBeNull()
  })

  it('gives null for a synchronised board that has no actions field, and wires every channel callback', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    handlers.current = undefined
    const pending = useLiveCarryOver().loadFromLiveBoard(await keyUrl(), 50)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    const h = handlers.current!
    for (const name of [
      'onStatus',
      'onNotice',
      'onCursor',
      'onFocus',
      'onPeerLeft',
      'onLinks',
      'onReplica',
      'onLocalCopy',
    ])
      expect(h[name]!()).toBeUndefined()
    h.onSnapshot!({})
    expect(await pending).toBeNull()
  })

  it('answers null when the room-full callback fires', async () => {
    const { useLiveCarryOver } = await import('../app/composables/useLiveCarryOver')
    handlers.current = undefined
    const pending = useLiveCarryOver().loadBoardSnapshot(await keyUrl(), () => true, 1000)
    await vi.waitFor(() => expect(handlers.current).toBeDefined())
    handlers.current!.onRoomFull!()
    expect(await pending).toBeNull()
  })
})

describe('useRoomBoard commands inside a room', () => {
  it('builds the command view from the open room', async () => {
    const { roomTools, useRoomBoard } = await import('../app/composables/useRoomBoard')
    const send = vi.fn(() => true)
    roomTools.value = {
      snapshot: { peers: [], settings: {}, timer: null, chat: [] },
      canSteer: true,
      canManageRoles: false,
      send,
    } as never
    vi.stubGlobal('useBoardStore', () => ({}))
    const commands = useRoomBoard().commands as { giveFloor: (s: string, l: string | null) => unknown }
    commands.giveFloor('p1', null)
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ t: 'talk.assign', speaker: 'p1' }))
    roomTools.value = null
    expect(() => commands.giveFloor('p1', null)).not.toThrow() // room closed: no view, no channel
  })
})
