import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
const flights = { record: vi.fn(), flyOut: vi.fn() }
const announced: string[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, {
    snapshot: null,
    columns: [],
    locked: false,
    access: { role: 'facilitator', canSteer: true },
    votingClosed: false,
    unpublishKnown: true,
    lastError: null,
    availability: () => ({ allowed: true }),
    allowed: () => true,
    noteById: () => undefined,
    itemsFor: () => [],
    commands: {},
  })
  announced.length = 0
  useToasts().toasts.value = []
  flights.record.mockClear()
  flights.flyOut.mockClear()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useFlights', () => flights)
  vi.stubGlobal('useLiveAnnouncer', () => ({ collect: () => {}, polite: (t: string) => announced.push(t) }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('document', { querySelector: () => null })
})
afterEach(() => vi.useRealTimers())

const note = (over: Loose = {}) => ({
  id: 'n1',
  columnId: 'c1',
  text: 'hello',
  color: 1,
  mine: true,
  votes: 0,
  ...over,
})

describe('useComposerEdit', () => {
  const make = async (over: Loose = {}) => {
    const { useComposerEdit } = await import('../app/composables/useComposerEdit')
    const opts = {
      columnId: () => 'c1',
      sheeted: ref(true),
      phone: ref(true),
      folded: ref(true),
      unfold: vi.fn(),
      fieldEl: ref({ focus: vi.fn(), setSelectionRange: vi.fn() }),
      ...over,
    }
    return { e: useComposerEdit(opts as never), opts }
  }

  it('opens an idea in edit mode, loading its text and colour', async () => {
    const n = note({ text: 'x'.repeat(80) })
    board.noteById = () => n
    const ui = useUiStore()
    ui.editInComposer('n1', 'c1')
    const { e, opts } = await make()
    await vi.waitFor(() => expect(opts.unfold).toHaveBeenCalled())
    expect([e.editing.value?.id, e.editText.value, e.editColour.value]).toEqual(['n1', n.text, 1])
    expect(announced[0]).toContain('...')
    expect(opts.fieldEl.value.focus).toHaveBeenCalled()
    expect(e.editUnchanged.value).toBe(true)
    e.editText.value = 'new'
    expect(e.editUnchanged.value).toBe(false)
  })

  it('saves a changed text and colour, a text unchanged, and refuses an empty one', async () => {
    const n = note()
    board.noteById = () => n
    board.commands = { editNote: vi.fn(() => ({ ok: true })), recolorNote: vi.fn() }
    useUiStore().editInComposer('n1', 'c1')
    const { e } = await make()
    e.editText.value = '  '
    e.saveEdit()
    expect(board.commands.editNote).not.toHaveBeenCalled()
    e.editText.value = 'changed'
    e.editColour.value = 3
    e.saveEdit()
    expect(board.commands.editNote).toHaveBeenCalledWith('n1', 'changed')
    expect(board.commands.recolorNote).toHaveBeenCalledWith('n1', 3)
    expect(useUiStore().composerEdit).toBeNull()
    expect(useUiStore().composeColumn).toBeNull()
    useUiStore().editInComposer('n1', 'c1')
    e.editText.value = 'hello'
    e.editColour.value = 1
    e.saveEdit()
    expect(board.commands.editNote).toHaveBeenCalledTimes(1)
  })

  it('keeps the edit open and says why when the board refuses', async () => {
    const n = note()
    board.noteById = () => n
    board.commands = { editNote: vi.fn(() => ({ ok: false, error: 'locked' })), recolorNote: vi.fn() }
    useUiStore().editInComposer('n1', 'c1')
    const { e } = await make()
    e.editText.value = 'changed'
    e.saveEdit()
    board.commands.editNote = () => ({ ok: false, error: 'offline' })
    e.saveEdit()
    expect(useToasts().toasts.value.map((t) => t.tone)).toEqual(['warn', 'warn'])
    expect(useUiStore().composerEdit).not.toBeNull()
    board.locked = true
    board.access = { role: 'participant' }
    await nextTick()
    expect(e.editRefusal.value).not.toBeNull()
    e.saveEdit()
    expect(useToasts().toasts.value.length).toBeGreaterThan(0)
    e.cancelEdit()
    expect(announced.at(-1)).toBeDefined()
  })

  it('gives the edit up when the idea vanishes or the phone sheet closes', async () => {
    let n: Loose | undefined = note()
    board.noteById = () => (board.snapshot, n)
    useUiStore().editInComposer('n1', 'c1')
    const sheeted = ref(true)
    const { opts } = await make({ sheeted })
    n = undefined
    board.snapshot = { tick: 1 }
    await vi.waitFor(() => expect(useUiStore().composerEdit).toBeNull())
    expect(opts.unfold).toBeDefined()
    n = note()
    useUiStore().editInComposer('n1', 'c1')
    await nextTick()
    sheeted.value = false
    await nextTick()
    expect(useUiStore().composerEdit).toBeNull()
  })

  it('leaves an edit of another column alone, and handles a short idea on an open, wide, unsheeted field', async () => {
    const n = note({ text: 'short' })
    board.noteById = () => n
    board.commands = { editNote: vi.fn(() => ({ ok: true })), recolorNote: vi.fn() }
    useUiStore().editInComposer('n1', 'c2')
    const other = await make()
    expect(other.e.editing.value).toBeNull()
    useUiStore().stopComposerEdit()
    useUiStore().editInComposer('n1', 'c1')
    const sheeted = ref(false)
    const { e, opts } = await make({ sheeted, phone: ref(false), folded: ref(false), fieldEl: ref(null) })
    await vi.waitFor(() => expect(announced.at(-1)).toBeDefined())
    expect(opts.unfold).not.toHaveBeenCalled()
    expect(announced.at(-1)).not.toContain('...')
    // Closing a sheet that is not the phone's does not give the edit up, and an idea that vanishes unsheeted just warns.
    sheeted.value = true
    await nextTick()
    sheeted.value = false
    await nextTick()
    expect(useUiStore().composerEdit).not.toBeNull()
    e.cancelEdit()
    expect(useUiStore().composerEdit).toBeNull()
    useUiStore().editInComposer('n1', 'c1')
    board.noteById = () => (board.snapshot, undefined)
    board.snapshot = { tick: 2 }
    await vi.waitFor(() => expect(useUiStore().composerEdit).toBeNull())
  })
})

describe('usePublish', () => {
  it('publishes drafts, merges quick publications into one toast and undoes them together', async () => {
    const { usePublish } = await import('../app/composables/usePublish')
    const drafts = useDraftsStore()
    await drafts.load('r')
    const sent: unknown[] = []
    board.commands = { publish: (items: unknown[]) => (sent.push(items), { ok: true }), deleteNote: vi.fn() }
    expect(usePublish().publish()).toEqual({ ok: true })
    const a = drafts.add('c1', 'one', 1)!
    drafts.add('c1', 'two', 2)
    const { publish } = usePublish()
    expect(publish([a.id])).toEqual({ ok: true })
    expect(drafts.count).toBe(1)
    expect(flights.record).toHaveBeenCalledOnce()
    expect(publish()).toEqual({ ok: true })
    const { toasts } = useToasts()
    expect(toasts.value.filter((t) => t.action?.testid === 'undo-publish')).toHaveLength(1)
    board.snapshot = {
      notes: [{ id: 'x1', columnId: 'c1', text: 'one', color: 1, author: 'me', mine: true, createdAt: Date.now() + 5 }],
    }
    toasts.value.find((t) => t.action?.testid === 'undo-publish')!.action!.run()
    expect(sent).toHaveLength(2)
    expect(board.commands.deleteNote).toHaveBeenCalledWith('x1')
    expect(drafts.drafts.some((d) => d.text === 'one')).toBe(true)
  })

  it('undoes a publication without a board snapshot: nothing to delete, nothing to restore', async () => {
    const { usePublish } = await import('../app/composables/usePublish')
    const drafts = useDraftsStore()
    await drafts.load('r')
    board.commands = { publish: () => ({ ok: true }), deleteNote: vi.fn() }
    const a = drafts.add('c1', 'solo', 1)!
    usePublish().publish([a.id])
    board.snapshot = null
    const { toasts } = useToasts()
    toasts.value
      .filter((t) => t.action?.testid === 'undo-publish')
      .at(-1)!
      .action!.run()
    expect(board.commands.deleteNote).not.toHaveBeenCalled()
  })

  it('refuses outside the write phase and reports an offline or locked board', async () => {
    const { usePublish } = await import('../app/composables/usePublish')
    const drafts = useDraftsStore()
    await drafts.load('r')
    drafts.add('c1', 'one')
    board.allowed = () => false
    expect(usePublish().publish()).toEqual({ ok: false, error: 'phase' })
    board.allowed = () => true
    board.commands = { publish: () => ({ ok: false, error: 'locked' }) }
    expect(usePublish().publish().ok).toBe(false)
    board.commands = { publish: () => ({ ok: false, error: 'offline' }) }
    expect(usePublish().publish().ok).toBe(false)
    expect(drafts.count).toBe(1)
  })

  it('gives drafts back when the board refuses what was already sent', async () => {
    vi.useFakeTimers()
    const { usePublish } = await import('../app/composables/usePublish')
    const drafts = useDraftsStore()
    await drafts.load('r')
    drafts.add('c1', 'one')
    board.commands = { publish: () => ({ ok: true }) }
    usePublish().publish()
    expect(drafts.count).toBe(0)
    board.lastError = { at: Date.now() + 1, code: 'phase' }
    await nextTick()
    expect(drafts.count).toBe(1)
    drafts.add('c2', 'two')
    usePublish().publish()
    board.lastError = { at: 0, code: 'phase' }
    await nextTick()
    board.lastError = { at: Date.now() + 10, code: 'other' }
    await nextTick()
    vi.advanceTimersByTime(3000)
    expect(drafts.count).toBe(0)
  })
})

describe('useUnpublish', () => {
  it('says the idea is gone, refuses with a reason, or sends it back', async () => {
    const { useUnpublish } = await import('../app/composables/useUnpublish')
    const u = useUnpublish()
    const { toasts } = useToasts()
    u.request('n1')
    u.run('n1')
    expect(toasts.value.map((t) => t.tone)).toEqual(['warn', 'warn'])
    const mine = note()
    board.noteById = () => mine
    board.snapshot = { notes: [mine], groups: [] }
    board.commands = { unpublishNote: vi.fn(() => ({ ok: true })), nextUndo: () => null, undo: () => null }
    u.request('n1')
    expect(board.commands.unpublishNote).toHaveBeenCalledWith('n1')
    expect(flights.flyOut).toHaveBeenCalled()
    expect(toasts.value.some((t) => t.action?.testid === 'undo-unpublish')).toBe(true)
    toasts.value.find((t) => t.action?.testid === 'undo-unpublish')!.action!.run()
    u.run('n1') // somebody else's idea: no undo promised
    board.noteById = () => note({ mine: false })
    u.run('n1')
    expect(announced.length).toBeGreaterThanOrEqual(2)
    board.commands.unpublishNote = () => ({ ok: false, error: 'locked' })
    u.run('n1')
    board.commands.unpublishNote = () => ({ ok: false, error: 'other' })
    u.run('n1')
  })

  it('asks first when the idea is pinned or not mine, and stays silent when the menu is not offered', async () => {
    const { useUnpublish } = await import('../app/composables/useUnpublish')
    const u = useUnpublish()
    const unpublishNote = vi.fn(() => ({ ok: true }))
    board.commands = { unpublishNote, nextUndo: () => null, undo: () => null }
    board.noteById = () => note({ pinned: true })
    board.snapshot = { notes: [note({ pinned: true })], groups: [] }
    u.request('n1')
    expect([u.asking.value, unpublishNote.mock.calls.length]).toEqual(['n1', 0])
    u.asking.value = null
    board.noteById = () => note({ mine: false })
    board.access = { role: 'participant' }
    u.request('n1')
    expect([u.asking.value, unpublishNote.mock.calls.length]).toEqual([null, 0])
    board.access = { role: 'facilitator' }
    board.locked = true
    u.request('n1')
    expect(useToasts().toasts.value.some((t) => t.tone === 'warn')).toBe(true)
    expect(unpublishNote).not.toHaveBeenCalled()
  })

  it('finds the draft stack of a column, or the writing field, or the handle', async () => {
    const { useUnpublish } = await import('../app/composables/useUnpublish')
    const marks = ['drafts-tray', 'draft-c1', 'write-handle-c1']
    for (const found of marks) {
      vi.stubGlobal('document', {
        querySelector: (sel: string) =>
          sel.startsWith('[data-testid="column-')
            ? { querySelector: (s: string) => (s.includes(found) ? { found } : null) }
            : null,
      })
      board.noteById = () => note()
      board.commands = { unpublishNote: () => ({ ok: true }), nextUndo: () => null, undo: () => null }
      useUnpublish().run('n1')
      expect(flights.flyOut).toHaveBeenLastCalledWith(null, { found })
    }
  })
})

describe('useGroupActions', () => {
  const group = (over: Loose = {}) => ({
    kind: 'group',
    title: 'Theme',
    votes: 0,
    group: { id: 'g1', columnId: 'c1', frozen: false, pinned: false, votes: 0, myVotes: 0, ...over },
  })
  const other = { kind: 'group', group: { id: 'g2', columnId: 'c3' } }

  it('lists what can be done and does it', async () => {
    const { useGroupActions } = await import('../app/composables/useGroupActions')
    const cmd = {
      recolorGroup: vi.fn(),
      pin: vi.fn(),
      unpin: vi.fn(),
      freeze: vi.fn(),
      unfreeze: vi.fn(),
      moveGroup: vi.fn(),
      mergeGroups: vi.fn(),
      dissolveGroup: vi.fn(),
    }
    board.commands = cmd
    board.columns = [{ id: 'c1' }, { id: 'c2' }]
    board.itemsFor = () => [group(), other, { kind: 'note' }]
    const g = useGroupActions(() => group() as never)
    expect(g.entries.value.length).toBeGreaterThan(0)
    expect(g.has('rename' as never)).toBeDefined()
    expect([g.mergeTargets.value.length, g.otherColumns.value.length, g.actionTitle.value]).toEqual([1, 1, undefined])
    g.open()
    expect(useUiStore().openGroupIds).toEqual({ c1: 'g1' })
    g.rename()
    expect(useUiStore().renameGroupId).toBe('g1')
    g.recolor(4)
    g.morePalette()
    g.togglePin()
    g.toggleFreeze()
    g.moveTo('c2')
    g.mergeInto('g2')
    g.mergeInto('nope')
    g.toAction()
    expect(useUiStore().dialog).toBe('actions')
    expect(cmd.recolorGroup).toHaveBeenCalledWith('g1', 4)
    expect([cmd.pin.mock.calls.length, cmd.freeze.mock.calls.length, cmd.moveGroup.mock.calls.length]).toEqual([
      1, 1, 1,
    ])
    expect(cmd.mergeGroups).toHaveBeenCalledTimes(2)
    g.dissolve()
    expect(cmd.dissolveGroup).toHaveBeenCalledOnce()
    const flipped = useGroupActions(() => group({ pinned: true, frozen: true }) as never)
    flipped.togglePin()
    flipped.toggleFreeze()
    expect([cmd.unpin.mock.calls.length, cmd.unfreeze.mock.calls.length]).toEqual([1, 1])
  })

  it('asks before dissolving a voted group, and explains a closed phase', async () => {
    const { useGroupActions } = await import('../app/composables/useGroupActions')
    board.commands = { dissolveGroup: vi.fn() }
    board.availability = () => ({ allowed: false, closedBy: 'vote' })
    const g = useGroupActions(() => group({ votes: 2 }) as never)
    expect(g.voted.value).toBe(true)
    expect(g.actionTitle.value).toEqual(expect.any(String))
    g.dissolve()
    expect([g.dissolveAsk.value, board.commands.dissolveGroup.mock.calls.length]).toEqual([true, 0])
    board.availability = () => ({ allowed: false })
    expect(useGroupActions(() => group({ myVotes: 1 }) as never).actionTitle.value).toEqual(expect.any(String))
    expect(useGroupActions(() => ({ ...group(), votes: 1 }) as never).voted.value).toBe(true)
  })
})
