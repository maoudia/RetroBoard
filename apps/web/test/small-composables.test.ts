import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
const resetBoard = () => {
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, {
    snapshot: null,
    columns: [],
    peers: [],
    settings: undefined,
    countsHidden: true,
    access: { role: 'participant' },
    locked: false,
    votingClosed: false,
    unpublishKnown: true,
    availability: () => ({ allowed: true }),
    recovered: () => [],
    commands: {},
  })
}
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  resetBoard()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => vi.useRealTimers())

describe('useToasts', () => {
  it('keeps three toasts, pauses and resumes the clock, and dismisses on time', async () => {
    vi.useFakeTimers()
    const { useToasts } = await import('../app/composables/useToasts')
    const { toasts, push, dismiss, pause, resume } = useToasts()
    const a = push('a')
    push('b', 'ok', 1000, { label: 'Undo', run: () => {} })
    push('c')
    push('d')
    expect(toasts.value.map((t) => t.text)).toEqual(['b', 'c', 'd'])
    expect(toasts.value[0]!.action?.label).toBe('Undo')
    dismiss(a)
    vi.advanceTimersByTime(500)
    pause(toasts.value[0]!.id)
    pause(toasts.value[0]!.id) // already paused
    pause(9999)
    vi.advanceTimersByTime(5000)
    expect(toasts.value.map((t) => t.text)).toEqual(['b'])
    resume(toasts.value[0]!.id)
    resume(toasts.value[0]!.id)
    resume(9999)
    vi.advanceTimersByTime(1300)
    expect(toasts.value).toEqual([])
  })
})

describe('usePopupSlot', () => {
  it('gives the screen to one popup at a time, urgent ones taking it', async () => {
    const { usePopupSlot } = await import('../app/composables/usePopupSlot')
    const s = usePopupSlot()
    expect(s.heldByOther('a')).toBe(false)
    expect(s.claim('a')).toBe(true)
    expect(s.claim('a')).toBe(true)
    expect(s.claim('b')).toBe(false)
    expect(s.heldByOther('b')).toBe(true)
    s.release('b')
    expect(s.holder.value).toBe('a')
    s.take('b')
    expect(s.holder.value).toBe('b')
    s.release('b')
    expect(s.holder.value).toBeNull()
  })
})

describe('useTapAction', () => {
  it('runs a touch tap on pointerup and swallows the click that follows once', async () => {
    vi.useFakeTimers()
    const { useTapAction } = await import('../app/composables/useTapAction')
    const { tapUp, tapClick } = useTapAction()
    const fn = vi.fn()
    tapUp({ pointerType: 'mouse', currentTarget: { disabled: false } } as never, fn)
    tapUp({ pointerType: 'touch', currentTarget: { disabled: true } } as never, fn)
    expect(fn).not.toHaveBeenCalled()
    tapUp({ pointerType: 'touch', currentTarget: { disabled: false } } as never, fn)
    tapClick(fn)
    expect(fn).toHaveBeenCalledTimes(1)
    tapClick(fn)
    expect(fn).toHaveBeenCalledTimes(2)
    tapUp({ pointerType: 'pen', currentTarget: { disabled: false } } as never, fn)
    vi.advanceTimersByTime(600)
    tapClick(fn)
    expect(fn).toHaveBeenCalledTimes(4)
  })
})

describe('useLead', () => {
  it('names the lead connection only on a one-facilitator board', async () => {
    const { useLead } = await import('../app/composables/useLead')
    const lead = useLead()
    board.settings = { openFacilitation: true }
    expect([lead.oneFacilitator.value, lead.leadConn.value, lead.isLeadConn('x')]).toEqual([false, null, false])
    board.settings = { openFacilitation: false }
    board.peers = [
      { me: true, role: 'facilitator', conn: 'me' },
      { me: false, role: 'participant', conn: 'p' },
      { me: false, role: 'facilitator', conn: 'lead' },
    ]
    expect([lead.leadConn.value, lead.isLeadConn('lead'), lead.isLeadConn('p')]).toEqual(['lead', true, false])
  })
})

describe('useNoteZoom', () => {
  it('opens only a visible note of the current turn, and not over a dialog', async () => {
    const { useNoteZoom } = await import('../app/composables/useNoteZoom')
    const ui = useUiStore()
    const z = useNoteZoom()
    expect(z.zoomable('n1')).toBe(false)
    board.columns = [
      { id: 'c1', hidden: false },
      { id: 'c2', hidden: true },
    ]
    board.snapshot = {
      notes: [
        { id: 'n1', columnId: 'c1' },
        { id: 'n2', columnId: 'c2' },
        { id: 'n3', columnId: 'c1' },
      ],
      turn: null,
    }
    expect([z.zoomable('n1'), z.zoomable('n2')]).toEqual([true, false])
    board.snapshot.turn = 'c2'
    expect(z.zoomable('n3')).toBe(false)
    board.snapshot.turn = 'c1'
    expect(z.openZoom('n1', 'g')).toBe(true)
    expect([ui.zoomNoteId, ui.zoomGroupId]).toEqual(['n1', 'g'])
    expect(z.openZoom('n3')).toBe(true)
    expect(ui.zoomGroupId).toBeNull()
    ui.open('share')
    expect(z.openZoom('n1')).toBe(false)
  })
})

describe('useNoteRights', () => {
  it('shows edit and unpublish to the author, with the board refusal as a reason', async () => {
    const { useNoteRights } = await import('../app/composables/useNoteRights')
    const r = useNoteRights()
    const mine = { id: 'n', mine: true, columnId: 'c', votes: 0 } as never
    board.snapshot = { notes: [mine], groups: [] }
    expect(r.edit(mine).shown).toBe(true)
    expect(r.reasonText(null)).toBeUndefined()
    for (const reason of ['frozen', 'locked', 'phase', 'voting-closed'] as const)
      expect(typeof r.reasonText(reason as never)).toBe('string')
    board.availability = () => ({ allowed: false })
    expect(r.edit(mine)).toEqual({ shown: true, reason: 'phase' })
    expect(r.unpublish(mine).shown).toBe(true)
    expect(r.votes(mine)).toBeDefined()
    board.snapshot = null
    expect(r.votes(mine)).toBeDefined()
    board.access = { role: 'facilitator' }
    board.locked = true
    expect(r.edit({ id: 'x', mine: false, columnId: 'c' } as never).reason).not.toBeUndefined()
  })
})

describe('useWritingHidden', () => {
  it('follows the rule of the snapshot and lets a person show the writing areas again', async () => {
    const { useWritingHidden } = await import('../app/composables/useWritingHidden')
    const w = useWritingHidden()
    expect([w.hidden.value, w.kind.value]).toEqual([false, null])
    w.show()
    board.snapshot = {
      settings: {},
      agenda: {
        current: 0,
        rules: true,
        phases: [
          { id: 'p0', kind: 'discuss' },
          { id: 'p1', kind: 'write' },
        ],
      },
      notes: [{ id: 'n' }],
    }
    expect([w.kind.value, w.hidden.value]).toEqual(['discuss', true])
    w.show()
    expect(w.hidden.value).toBe(false)
    board.snapshot = { settings: { hideWritingOnReturn: false }, agenda: null, notes: [] }
    expect([w.kind.value, w.hidden.value]).toEqual([null, false])
  })
})

describe('useUndo', () => {
  it('says when there is nothing to undo, and gives back the draft of an undone unpublish', async () => {
    const { useUndo } = await import('../app/composables/useUndo')
    const { useToasts } = await import('../app/composables/useToasts')
    const drafts = useDraftsStore()
    await drafts.load('r')
    drafts.add('c1', 'back')
    const calls: string[] = []
    board.commands = {
      nextUndo: () => ({
        label: 'unpublish',
        commands: [{ t: 'note.add', columnId: 'c1', text: 'back' }, { t: 'other' }],
      }),
      undo: () => ({ label: 'unpublish', result: { ok: true } }),
      redo: () => (calls.push('redo'), null),
    }
    const undo = useUndo()
    undo(false)
    expect(drafts.count).toBe(0)
    board.commands.undo = () => ({ label: 'x', result: { ok: false } })
    undo(false)
    board.commands.undo = () => null
    undo(false)
    undo(true)
    expect(calls).toEqual(['redo'])
    expect(useToasts().toasts.value.length).toBeGreaterThan(0)
  })
})

describe('useBoardAnnouncements', () => {
  it('announces the notes of others and the reveal of the counts', async () => {
    const collected: unknown[] = []
    vi.stubGlobal('useLiveAnnouncer', () => ({ collect: (e: unknown) => collected.push(e), polite: () => {} }))
    const { useBoardAnnouncements } = await import('../app/composables/useBoardAnnouncements')
    board.columns = [{ id: 'c1', title: 'Good' }]
    board.snapshot = { notes: [{ id: 'a', columnId: 'c1', mine: false }] }
    useBoardAnnouncements()
    board.snapshot = {
      notes: [
        { id: 'a', columnId: 'c1', mine: false },
        { id: 'b', columnId: 'c1', mine: false },
        { id: 'c', columnId: 'c1', mine: true },
        { id: 'd', columnId: 'zz', mine: false },
      ],
    }
    await nextTick()
    expect(collected).toEqual([
      { kind: 'note', column: 'Good' },
      { kind: 'note', column: '' },
    ])
    board.snapshot = null
    await nextTick()
    board.countsHidden = false
    await nextTick()
    expect(collected.at(-1)).toEqual({ kind: 'revealed' })
  })
})

describe('useRecoveredDrafts', () => {
  it('tells me when somebody else sent my idea back, once, and chains the passes', async () => {
    const polite: string[] = []
    vi.stubGlobal('useLiveAnnouncer', () => ({ collect: () => {}, polite: (t: string) => polite.push(t) }))
    const { useRecoveredDrafts } = await import('../app/composables/useRecoveredDrafts')
    const drafts = useDraftsStore()
    await drafts.load('r')
    board.recovered = () => [
      { eventId: 'e1', columnId: 'c', text: 'a', color: 0, by: 'Ada', byMe: false },
      { eventId: 'e2', columnId: 'c', text: 'b', color: 0, by: null, byMe: false },
      { eventId: 'e3', columnId: 'c', text: 'c', color: 0, by: null, byMe: true },
    ]
    useRecoveredDrafts()
    board.snapshot = { n: 1 }
    await vi.waitFor(() => expect(polite).toHaveLength(2))
    expect(drafts.count).toBe(3)
  })
})

describe('useDurabilityProposal', () => {
  it('proposes a board file once, after a quiet moment, to a lone person with unsaved work', async () => {
    vi.useFakeTimers()
    const { useDurabilityProposal } = await import('../app/composables/useDurabilityProposal')
    const { useToasts } = await import('../app/composables/useToasts')
    const persistence = usePersistenceStore()
    const vault = { connected: false }
    vi.stubGlobal('useVaultStore', () => vault)
    vi.stubGlobal('onBeforeUnmount', () => {})
    Object.assign(board, { ready: true, noteCount: 2, peers: [{ me: true }], canUseBoardFile: () => true })
    persistence.persisted = false
    const room = ref('room-x')
    useDurabilityProposal(room)
    await nextTick()
    vi.advanceTimersByTime(20_000)
    const { toasts } = useToasts()
    expect(toasts.value.some((t) => t.action?.testid === 'durability-propose-save')).toBe(true)
    toasts.value.find((t) => t.action?.testid === 'durability-propose-save')!.action!.run()
    expect(useUiStore().dialog).toBe('export')
    room.value = ''
    await nextTick()
    board.peers = [{ me: true }, { me: false }]
    await nextTick()
  })
})
