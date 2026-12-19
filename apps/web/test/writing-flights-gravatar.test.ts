// @vitest-environment happy-dom
import { nextTick, reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
let mounted: (() => void)[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, {
    snapshot: null,
    access: { role: 'facilitator' },
    locked: false,
    votingClosed: false,
    unpublishKnown: true,
    availability: () => ({ allowed: true }),
    noteById: () => undefined,
    commands: { unpublishNote: vi.fn(() => ({ ok: true })), nextUndo: () => null, undo: () => null },
  })
  mounted = []
  useToasts().toasts.value = []
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useFlights', () => ({ record: vi.fn(), flyOut: vi.fn() }))
  vi.stubGlobal('useLiveAnnouncer', () => ({ collect: () => {}, polite: () => {} }))
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => vi.useRealTimers())

const dragEvent = (over: Loose = {}) =>
  ({
    stopPropagation: vi.fn(),
    preventDefault: vi.fn(),
    currentTarget: document.body,
    relatedTarget: null,
    ...over,
  }) as never
const note = (over: Loose = {}) => ({ id: 'n1', columnId: 'c1', mine: true, votes: 0, ...over })

describe('useWritingDrop', () => {
  it('ignores an idea that is no longer there when its edit is asked for', async () => {
    const { useWritingDrop } = await import('../app/composables/useWritingDrop')
    board.noteById = () => undefined
    useWritingDrop(() => 'c1').openEdit('gone')
    expect(useUiStore().composerEdit).toBeNull()
  })

  it('opens an idea dropped on the zone in the composer, and refuses with the reason', async () => {
    const { useWritingDrop } = await import('../app/composables/useWritingDrop')
    const ui = useUiStore()
    const w = useWritingDrop(() => 'c1')
    const noop = dragEvent()
    w.zone.onDragover(noop) // nothing dragged
    expect(noop.stopPropagation).not.toHaveBeenCalled()
    w.zone.onDrop(noop)
    expect(w.dragged.value).toBeUndefined()
    ui.dragNoteId = 'n1'
    board.noteById = () => note()
    board.snapshot = { notes: [note()], groups: [] }
    expect([w.canEdit.value, w.canUnpublish.value]).toEqual([true, true])
    const over = dragEvent()
    w.zone.onDragover(over)
    expect([over.preventDefault.mock?.calls.length, w.overZone.value]).toEqual([1, true])
    w.zone.onDragleave(dragEvent({ relatedTarget: document.body }))
    expect(w.overZone.value).toBe(true)
    w.zone.onDragleave(dragEvent({ currentTarget: document.createElement('div') }))
    expect(w.overZone.value).toBe(false)
    w.zone.onDrop(dragEvent())
    expect([ui.composerEdit, ui.dragNoteId]).toEqual([{ noteId: 'n1', columnId: 'c1' }, null])
  })

  it('does nothing for an idea the person may not edit', async () => {
    const { useWritingDrop } = await import('../app/composables/useWritingDrop')
    const ui = useUiStore()
    const w = useWritingDrop(() => 'c1')
    board.access = { role: 'participant' }
    board.noteById = () => note({ mine: false })
    ui.dragNoteId = 'n1'
    const e = dragEvent()
    w.zone.onDragover(e)
    expect(e.preventDefault).not.toHaveBeenCalled()
    expect(w.overZone.value).toBe(false)
    w.zone.onDrop(dragEvent())
    expect(ui.composerEdit).toBeNull()
    expect(ui.dragNoteId).toBeNull()
    w.openEdit('missing')
    board.noteById = () => note({ mine: false })
    w.openEdit('n1')
    expect(ui.composerEdit).toBeNull()
  })

  it('explains a closed phase when opening the editor, and sends an idea dropped on the stack back', async () => {
    const { useWritingDrop } = await import('../app/composables/useWritingDrop')
    const ui = useUiStore()
    const w = useWritingDrop(() => 'c1')
    board.noteById = () => note()
    board.snapshot = { notes: [note()], groups: [] }
    board.availability = () => ({ allowed: false })
    w.openEdit('n1')
    expect(useToasts().toasts.value.map((t) => t.tone)).toEqual(['warn'])
    board.availability = () => ({ allowed: true })
    ui.dragNoteId = 'n1'
    w.stack.onDragover(dragEvent())
    expect(w.overStack.value).toBe(true)
    w.stack.onDrop(dragEvent())
    expect(board.commands.unpublishNote).toHaveBeenCalledWith('n1')
    expect(w.overStack.value).toBe(false)
  })
})

describe('useFlights', () => {
  const rect = (left: number, top: number, width = 100, height = 40) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
  const el = (r: DOMRect) => {
    const e = document.createElement('div')
    document.body.appendChild(e)
    e.getBoundingClientRect = () => r
    return e
  }
  const animate = () => {
    const finished = Promise.resolve()
    return vi.fn(() => ({ finished, id: '' }))
  }

  it('records a draft, hands its place to the published note once, and forgets a stale one', async () => {
    vi.useFakeTimers()
    const { useFlights } = await import('../app/composables/useFlights')
    const f = useFlights()
    f.record('c1', ' hi ', null)
    f.record('c1', ' hi ', el(rect(5, 6)))
    expect(f.consume('c1', 'other')).toBeNull()
    expect(f.consume('c1', 'hi')).toMatchObject({ left: 5, top: 6 })
    expect(f.consume('c1', 'hi')).toBeNull()
    f.record('c2', 'stale', el(rect(1, 1)))
    f.record('c2', 'other', el(rect(1, 1)))
    vi.advanceTimersByTime(4000)
    expect(f.consume('c2', 'stale')).toBeNull()
  })

  it('flies a published note into place and presses it flat, unless motion is reduced', async () => {
    const { useFlights } = await import('../app/composables/useFlights')
    const f = useFlights()
    const note = el(rect(0, 0))
    note.animate = animate() as never
    f.fly(note, rect(50, 80, 50, 20))
    await Promise.resolve()
    await Promise.resolve()
    expect(note.animate).toHaveBeenCalledTimes(2) // the flight, then the stick
    document.documentElement.dataset.motion = 'reduced'
    const calm = el(rect(0, 0))
    calm.animate = animate() as never
    f.fly(calm, rect(1, 1))
    expect(calm.animate).not.toHaveBeenCalled()
    delete document.documentElement.dataset.motion
    const noAnimate = el(rect(0, 0))
    ;(noAnimate as Loose).animate = undefined
    f.fly(noAnimate, rect(1, 1))
  })

  it('does not press down a note that is being edited, nor one that left the page', async () => {
    const { useFlights } = await import('../app/composables/useFlights')
    const f = useFlights()
    const editing = el(rect(0, 0))
    editing.innerHTML = '<textarea></textarea>'
    editing.animate = animate() as never
    f.fly(editing, rect(1, 1))
    await Promise.resolve()
    await Promise.resolve()
    expect(editing.animate).toHaveBeenCalledTimes(1)
    const gone = el(rect(0, 0))
    gone.animate = animate() as never
    f.fly(gone, rect(1, 1))
    gone.remove()
    await Promise.resolve()
    await Promise.resolve()
    expect(gone.animate).toHaveBeenCalledTimes(1)
  })

  it('flies a copy of an unpublished note into the draft stack and removes it afterwards', async () => {
    const { useFlights } = await import('../app/composables/useFlights')
    const f = useFlights()
    const note = el(rect(10, 10, 200, 80))
    note.id = 'secret-id'
    note.innerHTML = '<span data-testid="x" id="inner">hi</span>'
    const stack = el(rect(300, 400, 100, 40))
    const ghostAnimate = animate()
    const original = HTMLElement.prototype.cloneNode
    vi.spyOn(HTMLElement.prototype, 'cloneNode').mockImplementation(function (this: HTMLElement, deep?: boolean) {
      const copy = original.call(this, deep) as HTMLElement
      copy.animate = ghostAnimate as never
      return copy
    })
    note.animate = animate() as never
    f.flyOut(note, stack)
    const ghost = document.querySelector<HTMLElement>('[data-flight-ghost]')!
    expect(ghost.hasAttribute('inert')).toBe(true)
    expect(ghost.id).toBe('')
    expect(ghost.querySelector('[data-testid], #inner')).toBeNull()
    await Promise.resolve()
    await Promise.resolve()
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
    f.flyOut(null, stack)
    f.flyOut(note, null)
    vi.restoreAllMocks()
  })
})

describe('useGravatar', () => {
  const hash = 'a'.repeat(64)
  class FakeWorker {
    static last: FakeWorker | null = null
    onerror: (() => void) | null = null
    onmessage: ((e: { data: { blob: Blob | null } }) => void) | null = null
    terminate = vi.fn()
    posted: Loose[] = []
    constructor(public url: string) {
      FakeWorker.last = this
    }
    postMessage(m: Loose) {
      this.posted.push(m)
    }
  }
  beforeEach(() => {
    FakeWorker.last = null
    vi.stubGlobal('Worker', FakeWorker)
  })

  it('stays empty while Gravatar is off, and loads the picture as a data url once on', async () => {
    const { useGravatar } = await import('../app/composables/useGravatar')
    const settings = useSettingsStore()
    const g = useGravatar()
    mounted.forEach((f) => f())
    await nextTick()
    expect([g.src.value, g.missing.value, FakeWorker.last]).toEqual([undefined, false, null])
    settings.s.gravatar = hash
    await vi.waitFor(() => expect(FakeWorker.last).not.toBeNull())
    expect(FakeWorker.last!.posted[0].url).toContain(hash)
    FakeWorker.last!.onmessage!({ data: { blob: new Blob(['x'], { type: 'image/png' }) } })
    await vi.waitFor(() => expect(g.src.value).toMatch(/^data:/))
    expect(FakeWorker.last!.terminate).toHaveBeenCalled()
  })

  it('says it is missing when there is no picture or the worker fails, and ignores a stale answer', async () => {
    const { useGravatar } = await import('../app/composables/useGravatar')
    const settings = useSettingsStore()
    settings.s.gravatar = 'b'.repeat(64)
    const g = useGravatar()
    mounted.forEach((f) => f())
    await vi.waitFor(() => expect(FakeWorker.last).not.toBeNull())
    FakeWorker.last!.onmessage!({ data: { blob: null } })
    await vi.waitFor(() => expect(g.missing.value).toBe(true))
    settings.s.gravatar = 'c'.repeat(64)
    await vi.waitFor(() => expect(FakeWorker.last!.url).toBeDefined())
    const first = FakeWorker.last!
    settings.s.gravatar = 'd'.repeat(64)
    await nextTick()
    await vi.waitFor(() => expect(FakeWorker.last).not.toBe(first))
    first.onerror!()
    FakeWorker.last!.onerror!()
    await vi.waitFor(() => expect(g.missing.value).toBe(true))
    expect(g.src.value).toBeUndefined()
    settings.s.gravatar = ''
    await nextTick()
    await vi.waitFor(() => expect(g.missing.value).toBe(false))
  })
})
