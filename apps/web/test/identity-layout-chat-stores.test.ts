import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

let fresh: () => void
let disk: Map<string, string>
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  disk = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('navigator', { languages: ['en'] })
})

describe('identity store', () => {
  it('makes a client id once and keeps it, trimming the name', async () => {
    const { useIdentityStore } = await import('../app/stores/identity')
    const id = useIdentityStore()
    id.load()
    const cid = id.cid
    expect(cid.length).toBeGreaterThanOrEqual(16)
    id.set({ name: `  ${'x'.repeat(40)}  `, showName: true })
    expect(id.name).toHaveLength(24)
    expect(id.named).toBe(true)
    expect(id.identity).toMatchObject({ cid, showName: true })
    fresh()
    const again = useIdentityStore()
    again.load()
    expect(again.cid).toBe(cid)
    expect(again.showName).toBe(true)
  })

  it('lets a chosen look decide what leaves the device', async () => {
    const { useIdentityStore } = await import('../app/stores/identity')
    const id = useIdentityStore()
    id.load()
    id.set({ name: 'Ada', showName: true })
    id.setLook({ mode: 'anonymous' } as never)
    expect(id.chosenLook).not.toBeNull()
    expect(id.identity.look).toBeDefined()
    id.set({ name: 'Ada', showName: false })
    expect(id.showName).toBe(false)
    id.stopNudging()
    expect(id.nudgeOff).toBe(true)
  })

  it('takes display choices from another device but never its client id', async () => {
    const { useIdentityStore } = await import('../app/stores/identity')
    const id = useIdentityStore()
    id.load()
    const cid = id.cid
    id.applySynced({ name: 'Bo', showName: true, named: true, nudgeOff: true, look: 'bogus' })
    expect([id.name, id.showName, id.named, id.nudgeOff, id.cid]).toEqual(['Bo', true, true, true, cid])
    id.applySynced({})
    expect(id.name).toBe('Bo')
  })
})

describe('layout store', () => {
  it('remembers each choice for the screen class and persists it', async () => {
    const { useLayoutStore } = await import('../app/stores/layout')
    const l = useLayoutStore()
    expect([l.cls, l.density, l.zoom, l.chatSide, l.writingHidden, l.filterOpen]).toEqual([
      'desktop',
      null,
      100,
      null,
      false,
      false,
    ])
    l.setDensity('compact')
    l.setZoom(120)
    l.setChatSide('left')
    l.setFilterOpen(true)
    l.setFocusStyle('accordion')
    l.setWritingHidden(true)
    l.setColumnWriteHidden('r', 'c1', true)
    expect([l.density, l.zoom, l.chatSide, l.filterOpen, l.writingHidden]).toEqual(['compact', 120, 'left', true, true])
    expect(l.columnWriteHidden('r', 'c1')).toBe(true)
    expect(l.columnWriteHidden('r', 'c2')).toBe(false)
    l.setSizes('r', { c1: 'wide' })
    l.setSize('r', 'c2', 'narrow')
    l.setWidth('r', 'c1', 300)
    l.setWriteHeight('r', 120)
    l.setColumnWrite('r', 'c1', 'big')
    l.setColumnWriteHeight('r', 'c1', 90)
    l.setAllWrite('r', 'big')
    l.setWrite('r', 'small')
    expect(disk.size).toBe(1)
    l.copyFrom('desktop')
    expect(l.copyable).toEqual([])
    l.reset()
    expect(l.density).toBeNull()
  })
})

describe('chat store', () => {
  it('counts what others wrote since I last looked, and closes with the board', async () => {
    const { useRoomBoard, roomTools } = await import('../app/composables/useRoomBoard')
    const board = useBoardStore()
    expect(useRoomBoard().ready).toBe(false)
    const chat = useChatStore()
    expect(chat.unread).toBe(0)
    const set = (ids: [string, boolean][]) => {
      roomTools.value = {
        snapshot: { chat: ids.map(([id, mine]) => ({ id, mine })), peers: [{ me: true, key: 'k' }] },
        links: null,
        status: 'live',
        canSteer: false,
        openFacilitation: false,
        marks: { played: 0, estimates: 0 },
        send: () => true,
      } as never
    }
    set([['a', false]])
    await nextTick()
    expect(chat.unread).toBe(0)
    set([
      ['a', false],
      ['b', false],
      ['c', true],
    ])
    await nextTick()
    expect(chat.unread).toBe(1)
    chat.show()
    await nextTick()
    expect([chat.open, chat.unread]).toEqual([true, 0])
    chat.minimize()
    expect([chat.open, chat.minimized]).toEqual([false, true])
    chat.toggle()
    expect(chat.open).toBe(true)
    chat.toggle()
    expect(chat.open).toBe(false)
    chat.show()
    roomTools.value = null
    await nextTick()
    expect(board).toBeDefined()
    expect([chat.open, chat.minimized]).toEqual([false, false])
  })
})
