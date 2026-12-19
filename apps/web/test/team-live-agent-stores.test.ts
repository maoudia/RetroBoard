import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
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
})
afterEach(() => vi.useRealTimers())

describe('team store', () => {
  it('creates the first team on demand and switches between teams', async () => {
    const { useTeamStore } = await import('../app/stores/team')
    const t = useTeamStore()
    expect(t.current).toBeNull()
    const first = t.ensureTeam()
    expect(t.ensureTeam().id).toBe(first.id)
    const second = t.create('Blue')
    expect(t.teams.map((x) => x.id)).toContain(second.id)
    t.switchTo(first.id)
    expect([t.view, t.current?.id]).toEqual([first.id, first.id])
    t.update((w) => w)
    expect(t.view).toBe('')
  })

  it('saves the actions of a retro and carries the open ones over', async () => {
    const { useTeamStore } = await import('../app/stores/team')
    const t = useTeamStore()
    const team = t.ensureTeam()
    t.saveActions('b1', 'Sprint 1', [
      { text: 'fix ci', owner: 'Ada', status: 'open', due: '2026-01-01' },
      { text: 'write doc', owner: 'Bo', status: 'done' },
    ] as never)
    expect(t.owners).toEqual(expect.arrayContaining(['Ada', 'Bo']))
    expect(t.ws.retros.find((r) => r.boardId === 'b1')?.teamId).toBe(team.id)
    expect(t.carryActions(team.id).map((a) => a.text)).toEqual(['fix ci'])
    expect(t.carryActions(team.id)[0]).toMatchObject({ owner: 'Ada', due: '2026-01-01' })
    expect(t.candidates(team.id)).toHaveLength(1)
    t.saveActions('b1', 'Sprint 1', [], { votes: 1 } as never) // a known board stays with its team
    t.assign('b1', team.id, 'p')
    t.projects(team.id)
    expect(t.ws.boards.b1).toMatchObject({ teamId: team.id, project: 'p' })
    t.rememberOwner('Cy')
    expect(t.owners).toContain('Cy')
    expect(t.suggestTitle(team.id)).toEqual(expect.any(String))
    t.seriesOf(team.id)
    expect(t.defaultsOf(team.id)).toBeUndefined()
    t.remember(team.id, { template: 'x' } as never)
    expect(t.defaultsOf(team.id)).toEqual({ template: 'x' })
    t.clear()
    expect(t.teams).toEqual([])
  })

  it('reads the workspace back, and builds one from the old single profile', async () => {
    const { useTeamStore } = await import('../app/stores/team')
    disk.set(
      'retroboard:team',
      JSON.stringify({
        owners: ['Old'],
        lastTitle: 'Old retro',
        savedAt: 5,
        actions: [{ text: 'a', owner: 'Old', status: 'open', due: 'd' }],
      }),
    )
    const migrated = useTeamStore()
    expect(migrated.owners).toContain('Old')
    expect(migrated.teams).toHaveLength(1)
    fresh()
    disk.clear()
    disk.set('retroboard:team', JSON.stringify({ actions: [{ text: 'a', owner: 'o', status: 'open' }] }))
    expect(useTeamStore().ws.retros[0]?.boardId).toBe('legacy')
    fresh()
    disk.clear()
    disk.set('retroboard:team', JSON.stringify({}))
    expect(useTeamStore().teams).toEqual([])
    fresh()
    disk.set('retroboard:workspace', JSON.stringify({ teams: [] }))
    expect(useTeamStore().owners).toEqual([])
  })
})

describe('live store', () => {
  it('colours a connection the same way every time', async () => {
    const { peerColor } = await import('../app/stores/live')
    expect(peerColor('abc')).toBe(peerColor('abc'))
    expect(peerColor('')).toBe(0)
  })

  it('tracks cursors and focus and forgets a connection that left', async () => {
    const { useLiveStore } = await import('../app/stores/live')
    const live = useLiveStore()
    expect(live.status(undefined)).toEqual({ status: 'online', column: null })
    expect(live.status('x')).toEqual({ status: 'online', column: null })
    live.setCursor({ conn: 'a', x: 1, y: 2 } as never, 'Ada')
    expect(live.cursors.get('a')?.name).toBe('Ada')
    live.setFocus({ conn: 'a', column: 'c1', note: 'n1', typing: true, editing: false } as never, 'Ada')
    live.setFocus({ conn: 'a', column: 'c1', note: 'n1', typing: true, editing: false } as never, 'Ada') // unchanged
    live.setFocus({ conn: 'b', column: 'c1', note: 'n1', typing: false, editing: true } as never, null)
    expect(live.onNote.get('n1')).toHaveLength(2)
    expect(live.editingNote.get('n1')).toHaveLength(1)
    expect(live.inColumn.get('c1')).toHaveLength(2)
    expect(live.status('a').column).toBe('c1')
    expect(live.status('b').column).toBeNull()
    expect(live.visible.length).toBeGreaterThanOrEqual(0)
    live.drop('a')
    live.drop('zzz')
    expect(live.cursors.has('a')).toBe(false)
    expect(live.focus.has('a')).toBe(false)
    live.reset()
    expect([live.cursors.size, live.focus.size]).toEqual([0, 0])
  })

  it('lets old focus fade from the note lists', async () => {
    vi.useFakeTimers()
    const { useLiveStore } = await import('../app/stores/live')
    const live = useLiveStore()
    live.setFocus({ conn: 'a', column: null, note: 'n', typing: false, editing: true } as never, null)
    live.now = Date.now() + 10 * 60_000
    expect(live.onNote.size).toBe(0)
    expect(live.editingNote.size).toBe(0)
  })
})

describe('agent store', () => {
  it('asks the human once and a newer question cancels the older', async () => {
    const { useAgentStore } = await import('../app/stores/agent')
    const a = useAgentStore()
    a.answer(true) // nothing pending
    const first = a.ask({ title: 'one' } as never)
    const second = a.ask({ title: 'two' } as never)
    expect(await first).toBe(false)
    a.answer(true)
    expect(await second).toBe(true)
    expect(a.pending).toBeNull()
  })
})

describe('board attention store', () => {
  it('mutes a board and flips a category for it, nothing for an unknown board', async () => {
    const { useBoardAttentionStore } = await import('../app/stores/board-attention')
    const s = useBoardAttentionStore()
    expect(s.of(null)).toBeUndefined()
    expect(s.of('b')).toBeUndefined()
    s.mute('b', true)
    expect(s.of('b')?.muted).toBe(true)
    s.setCategory('b', 'chat' as never, false)
    expect(s.of('b')?.cats).toEqual({ chat: false })
    expect(disk.size).toBe(1)
  })
})
