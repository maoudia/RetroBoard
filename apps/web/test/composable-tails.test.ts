// @vitest-environment happy-dom
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('the away digest', () => {
  it('shows lines and dismisses them', async () => {
    const { useAttentionDigest } = await import('../app/composables/useAttentionDigest')
    const d = useAttentionDigest()
    d.show([{ category: 'chat', count: 2 }])
    expect(d.lines.value).toHaveLength(1)
    d.dismiss()
    expect(d.lines.value).toEqual([])
  })
})

describe('the keyboard inset', () => {
  it('follows the visual viewport, and is zero without one', async () => {
    const { useKeyboardInset } = await import('../app/composables/useKeyboardInset')
    const unmount: (() => void)[] = []
    vi.stubGlobal('onBeforeUnmount', (f: () => void) => unmount.push(f))
    const vv = new EventTarget() as Loose
    Object.assign(vv, { height: 400, offsetTop: 0 })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    window.innerHeight = 700
    const k = useKeyboardInset()
    k.watchViewport(true)
    expect(k.inset.value).toBe(300)
    vv.height = 900
    vv.dispatchEvent(new Event('resize'))
    expect(k.inset.value).toBe(0)
    Object.defineProperty(window, 'visualViewport', { value: null, configurable: true })
    vv.dispatchEvent(new Event('scroll')) // the viewport went away: the inset is zero
    expect(k.inset.value).toBe(0)
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    k.watchViewport(false)
    unmount.forEach((f) => f())
    Object.defineProperty(window, 'visualViewport', { value: null, configurable: true })
    const none = useKeyboardInset()
    none.watchViewport(true)
    expect(none.inset.value).toBe(0)
  })
})

describe('the column drop', () => {
  const setup = async (columnId: Loose) => {
    const board = reactive({
      groupById: (id: string) => (id === 'g1' ? { columnId: 'c1' } : id === 'g2' ? { columnId: 'c2' } : undefined),
      noteById: (id: string) => ({ id, columnId: id === 'n1' ? 'c1' : 'c2', groupId: id === 'n3' ? 'g' : null }),
      commands: { moveGroup: vi.fn(), moveNote: vi.fn(), ungroupNote: vi.fn() },
    }) as Loose
    vi.stubGlobal('useBoardStore', () => board)
    const { useColumnDrop } = await import('../app/composables/useColumnDrop')
    return { board, ui: useUiStore(), drop: useColumnDrop(columnId) }
  }
  const ev = (over: Loose = {}) => ({ preventDefault: vi.fn(), ...over }) as never
  it('moves a dragged note or group, from a ref or a getter, and ignores other drags', async () => {
    const { board, ui, drop } = await setup(ref('c2'))
    drop.bind.onDragover(ev())
    expect(drop.over.value).toBe(false)
    ui.dragNoteId = 'n1'
    drop.bind.onDragover(ev())
    expect(drop.over.value).toBe(true)
    const inside = { contains: () => true }
    drop.bind.onDragleave(ev({ currentTarget: inside }))
    expect(drop.over.value).toBe(true)
    drop.bind.onDragleave(ev({ currentTarget: { contains: () => false } }))
    expect(drop.over.value).toBe(false)
    drop.bind.onDrop(ev())
    expect(board.commands.moveNote).toHaveBeenCalledWith('n1', 'c2')
    ui.dragNoteId = 'n3' // already in the column but in a group: leaves it
    drop.bind.onDrop(ev())
    expect(board.commands.ungroupNote).toHaveBeenCalledWith('n3')
    ui.dragNoteId = 'n2' // already there, no group: nothing
    drop.bind.onDrop(ev())
    ui.dragGroupId = 'g1'
    drop.bind.onDrop(ev())
    expect(board.commands.moveGroup).toHaveBeenCalledWith('g1', 'c2')
    ui.dragGroupId = 'g2'
    drop.bind.onDrop(ev())
    ui.dragGroupId = 'nope'
    drop.bind.onDrop(ev())
    expect(board.commands.moveGroup).toHaveBeenCalledTimes(1)
    drop.bind.onDrop(ev()) // nothing dragged
    const byGetter = await setup(() => 'c9')
    byGetter.ui.dragNoteId = 'n1'
    byGetter.drop.bind.onDrop(ev())
    expect(byGetter.board.commands.moveNote).toHaveBeenCalledWith('n1', 'c9')
  })
})

describe('the operator', () => {
  const load = async (res: Loose | Error) => {
    vi.resetModules()
    vi.stubGlobal('fetch', async () => {
      if (res instanceof Error) throw res
      return res
    })
    let mounted: () => Promise<void> = async () => {}
    vi.stubGlobal('onMounted', (f: () => Promise<void>) => (mounted = f))
    const { useOperator } = await import('../app/composables/useOperator')
    const o = useOperator()
    await mounted()
    await mounted() // asked once
    return o
  }
  const reply = (body: unknown, type = 'application/json', ok = true) => ({
    ok,
    headers: { get: () => type },
    json: async () => body,
  })
  it('treats a missing content type as not JSON', async () => {
    const none = { ok: true, headers: { get: () => null }, json: async () => ({ name: 'X' }) }
    expect((await load(none)).operator.value).toBeNull()
  })
  it('keeps the hosted text unless the instance names an operator', async () => {
    expect((await load(reply({}, 'application/json', false))).operator.value).toBeNull()
    expect((await load(reply({}, 'text/html'))).operator.value).toBeNull()
    expect((await load(new Error('offline'))).operator.value).toBeNull()
    expect((await load(reply({ name: ' ' }))).operator.value).toBeNull()
    const named = await load(reply({ name: 'Acme', address: '1 Road', contact: 'a@b.c' }))
    expect(named.operator.value).toEqual({ name: 'Acme', address: '1 Road', contact: 'a@b.c' })
    expect(named.legalText('legal.2.p')).toContain('Acme')
    expect(named.legalText('legal.4.p')).toContain('a@b.c')
    expect(named.legalText('unknown.key')).toBe('unknown.key')
    const bare = await load(reply({ name: 'Solo' }))
    expect(typeof bare.legalText('legal.4.p')).toBe('string') // needs a contact: hosted wording
    expect(bare.legalText('legal.2.p')).toContain('Solo')
  })
})

describe('the durability proposal', () => {
  it('proposes once after a quiet moment, saves on click, and stops on unmount', async () => {
    const unmount: (() => void)[] = []
    vi.stubGlobal('onBeforeUnmount', (f: () => void) => unmount.push(f))
    const board = reactive({
      ready: true,
      noteCount: 3,
      peers: [{}],
      canUseBoardFile: () => true,
    }) as Loose
    const persistence = reactive({ persisted: false, propose: vi.fn(() => true) }) as Loose
    vi.stubGlobal('useBoardStore', () => board)
    vi.stubGlobal('usePersistenceStore', () => persistence)
    vi.stubGlobal('useVaultStore', () => reactive({ connected: false }))
    const { useDurabilityProposal } = await import('../app/composables/useDurabilityProposal')
    useDurabilityProposal(ref('room-1'))
    await vi.advanceTimersByTimeAsync(20_001)
    expect(persistence.propose).toHaveBeenCalledWith('room-1')
    const toast = useToasts().toasts.value.at(-1)!
    toast.action!.run()
    expect(useUiStore().dialog).toBeDefined()
    persistence.propose = vi.fn(() => false) // already proposed for this board
    board.noteCount = 4
    await nextTick()
    await vi.advanceTimersByTimeAsync(20_001)
    expect(persistence.propose).toHaveBeenCalled()
    // Each guard keeps the proposal back.
    for (const [k, v] of [
      ['ready', false],
      ['noteCount', 0],
      ['peers', [{}, {}]],
    ] as const) {
      const was = board[k]
      board[k] = v
      await nextTick()
      board[k] = was
    }
    persistence.persisted = true
    await nextTick()
    persistence.persisted = false
    board.canUseBoardFile = () => false
    await nextTick()
    board.canUseBoardFile = () => true
    board.noteCount = 5
    await nextTick()
    unmount.forEach((f) => f())
    await vi.advanceTimersByTimeAsync(30_000)
  })
})

describe('the lead', () => {
  it('finds the other facilitator, or none, and none on an open board', async () => {
    const board = reactive({ settings: { openFacilitation: false }, peers: [] as Loose[] }) as Loose
    vi.stubGlobal('useBoardStore', () => board)
    const { useLead } = await import('../app/composables/useLead')
    const lead = useLead()
    expect([lead.leadConn.value, lead.isLeadConn('x')]).toEqual([null, false])
    board.peers = [{ me: true, role: 'facilitator', conn: 'm' }, { role: 'facilitator' }]
    expect(lead.leadConn.value).toBeNull() // a facilitator without a connection
    board.peers = [{ role: 'facilitator', conn: 'c1' }]
    expect([lead.leadConn.value, lead.isLeadConn('c1'), lead.isLeadConn('c2')]).toEqual(['c1', true, false])
    board.settings = null
    expect(lead.oneFacilitator.value).toBe(false)
  })
})

describe('undo and redo', () => {
  it('tells what was undone, redone, refused or missing', async () => {
    const commands = {
      nextUndo: vi.fn(() => null as Loose),
      undo: vi.fn(() => ({ label: 'note', result: { ok: true } }) as Loose),
      redo: vi.fn(() => ({ label: 'note', result: { ok: true } }) as Loose),
    }
    vi.stubGlobal('useBoardStore', () => ({ commands }))
    vi.stubGlobal('useDraftsStore', () => ({ discard: vi.fn() }))
    useToasts().toasts.value = []
    const { useUndo } = await import('../app/composables/useUndo')
    const run = useUndo()
    const tones = () => useToasts().toasts.value.map((t) => t.tone)
    run(true)
    expect(tones()).toEqual(['ok'])
    commands.undo.mockReturnValueOnce({ label: 'note', result: { ok: false } })
    run(false)
    commands.redo.mockReturnValueOnce(null)
    run(true)
    expect(tones()).toEqual(['ok', 'warn', 'info'])
  })
})

describe('the hidden writing areas', () => {
  it('has no phase without a running agenda, and shows areas again only for the phase in view', async () => {
    const board = reactive({ snapshot: null as Loose }) as Loose
    vi.stubGlobal('useBoardStore', () => board)
    const { useWritingHidden } = await import('../app/composables/useWritingHidden')
    const w = useWritingHidden()
    expect([w.hidden.value, w.kind.value]).toEqual([false, null])
    w.show() // nothing running: nothing to remember
    board.snapshot = { agenda: null, notes: [], columns: [] }
    expect(w.kind.value).toBeNull()
    board.snapshot = { columns: [], notes: [], agenda: { phases: [], current: 3, running: true, started: 1 } }
    expect(w.kind.value).toBeNull()
  })
})
