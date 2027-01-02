import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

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
})

const entry = (id: string, over: Loose = {}) => ({
  boardId: id,
  title: `Board ${id}`,
  themeId: 'paper',
  fragment: `#frag-${id}`,
  role: 'facilitator',
  origin: 'created',
  hasPasscode: false,
  solo: false,
  lastActivityAt: 1000,
  ...over,
})

describe('library store (a session without IndexedDB)', () => {
  it('never replaces the link that gives a role by the participant link of the same room', async () => {
    const { useLibraryStore } = await import('../app/stores/library')
    const { boardHash, newKeyRing } = await import('../app/utils/invite')
    const lib = useLibraryStore()
    const ring = newKeyRing()
    const [full, shared] = (['facilitator', 'participant'] as const).map((r) =>
      boardHash({ kind: 'encrypted', ring }, r),
    )
    await lib.save(entry('a', { fragment: full }) as never)
    await lib.save(entry('a', { fragment: shared, role: 'participant', title: 'Renamed' }) as never)
    expect(lib.get('a')).toMatchObject({ fragment: full, role: 'facilitator', title: 'Renamed' })
    // The other way round the role is gained.
    await lib.save(entry('b', { fragment: shared, role: 'participant' }) as never)
    await lib.save(entry('b', { fragment: full }) as never)
    expect(lib.get('b')).toMatchObject({ fragment: full, role: 'facilitator' })
  })

  it('lists, finds, archives, touches and forgets boards', async () => {
    const { useLibraryStore } = await import('../app/stores/library')
    const lib = useLibraryStore()
    expect(lib.entries).toEqual([])
    await lib.save(entry('a') as never)
    await lib.save(entry('b') as never)
    expect(lib.entries.map((e) => e.boardId).sort()).toEqual(['a', 'b'])
    expect(lib.get('a')?.title).toBe('Board a')
    await lib.touch('a', 5000)
    expect(lib.get('a')?.lastActivityAt).toBe(5000)
    await lib.archive('a')
    expect(lib.archived.map((e) => e.boardId)).toEqual(['a'])
    expect(lib.get('a')).toBeDefined()
    await lib.archive('a', false)
    expect(lib.archived).toEqual([])
    await lib.setSolo('b', true)
    expect(lib.get('b')?.solo).toBe(true)
    expect(await lib.setSolo('nope', true)).toBeUndefined()
    expect(Object.keys(await lib.read())).toEqual(expect.arrayContaining(['a', 'b']))
    await lib.mergeRemote({ c: { ...entry('c'), keepOffline: false, stamp: { at: 1, device: 'x' } } } as never)
    await lib.refresh()
    await lib.forget('a')
    expect(lib.get('a')).toBeUndefined()
  })

  it('opens a board, fetching it from the connected target when nothing is held locally', async () => {
    const { useLibraryStore } = await import('../app/stores/library')
    const fetchBoard = vi.fn(async () => {})
    const forgetBoardStream = vi.fn(async () => {})
    vi.stubGlobal('useVaultStore', () => ({ fetchBoard, forgetBoardStream }))
    const lib = useLibraryStore()
    await lib.save(entry('a') as never)
    const opened = await lib.open('a')
    expect(opened.ok).toBe(true)
    expect(opened).toMatchObject({ ok: true, hasLocalCopy: false })
    expect(fetchBoard).toHaveBeenCalledWith('a')
    expect((await lib.open('missing')).ok).toBe(false)
    await lib.forget('a', { deleteLocalCopy: true })
    expect(forgetBoardStream).toHaveBeenCalledWith('a')
  })
})

describe('recents store', () => {
  const hash = async (secret: boolean, pass = false) => {
    const { newKeyRing, boardHash } = await import('../app/utils/invite')
    const ring = { ...newKeyRing(), ...(pass ? { passcode: true } : {}) }
    return boardHash({ kind: 'encrypted', ring } as never, secret ? 'facilitator' : 'participant')
  }

  it('lists the boards I created, and the ones I joined only when asked', async () => {
    const { useRecentsStore } = await import('../app/stores/recents')
    const recents = useRecentsStore()
    expect(recents.items).toEqual([])
    await recents.touch('mine', 'My retro', 'paper', await hash(true))
    expect(recents.items.map((i) => i.id)).toEqual(['mine'])
    expect(recents.items[0]).toMatchObject({ title: 'My retro', themeId: 'paper' })
    await recents.touch('theirs', 'Theirs', 'paper', await hash(false))
    expect(recents.items.map((i) => i.id)).toEqual(['mine'])
    useSettingsStore().s.saveJoinedBoards = true
    await recents.touch('theirs', 'Theirs', 'paper', await hash(false))
    expect(recents.items.map((i) => i.id).sort()).toEqual(['mine', 'theirs'])
    await recents.touch('theirs', 'Renamed', 'paper', await hash(false))
    expect(useLibraryStore().get('theirs')?.title).toBe('Renamed')
  })

  it('keeps the team and the passcode mark, and forgets one or all', async () => {
    const { useRecentsStore } = await import('../app/stores/recents')
    const recents = useRecentsStore()
    const team = useTeamStore()
    const t = team.ensureTeam()
    team.assign('a', t.id, null)
    await recents.save('a', 'A', 'paper', await hash(false, true))
    expect(useLibraryStore().get('a')).toMatchObject({
      teamId: t.id,
      hasPasscode: true,
      origin: 'joined',
      role: 'participant',
    })
    team.clear()
    await recents.save('a', 'A2', 'paper', await hash(false, true)) // the known team survives
    expect(useLibraryStore().get('a')?.teamId).toBe(t.id)
    await recents.save('legacy', 'L', 'paper', 'bare-room-id')
    await recents.remove('a')
    expect(recents.items.map((i) => i.id)).not.toContain('a')
    await recents.clear()
    expect(recents.items).toEqual([])
  })
})

describe('persistence store', () => {
  it('asks the browser once, and proposes a board file once per board', async () => {
    const { usePersistenceStore } = await import('../app/stores/persistence')
    const p = usePersistenceStore()
    vi.stubGlobal('navigator', {})
    await p.request()
    expect(p.persisted).toBeNull()
    vi.stubGlobal('navigator', { storage: { persist: async () => true } })
    await p.request()
    expect(p.persisted).toBe(true)
    expect([p.propose('r1'), p.propose('r1'), p.propose('r2')]).toEqual([true, false, true])
  })
})
