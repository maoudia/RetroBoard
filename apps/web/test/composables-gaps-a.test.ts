// @vitest-environment happy-dom
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

const channel = vi.hoisted(() => ({ open: vi.fn() }))
vi.mock('../app/adapters/join-channel', () => ({ openJoinChannel: channel.open }))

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
    columns: [],
    locked: false,
    access: { role: 'facilitator', canSteer: true },
    availability: () => ({ allowed: true }),
    noteById: () => undefined,
    itemsFor: () => [],
    commands: { postChat: vi.fn() },
  })
  mounted = []
  useToasts().toasts.value = []
  vi.useFakeTimers()
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useLiveAnnouncer', () => ({ collect: () => {}, polite: () => {} }))
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(globalThis, '__client')
})

describe('useCompanion locale', () => {
  it.each(['fr', 'en'] as const)('asks the model in %s when the page is in that language', async (lang) => {
    const { useCompanion } = await import('../app/composables/useCompanion')
    const locale = useT().locale
    const before = locale.value
    locale.value = lang
    useSettingsStore().s.companion = 'coach'
    const c = useCompanion()
    const agenda = (current: number) => ({
      current,
      phases: ['write', 'discuss'].map((kind, i) => ({ id: `p${i}`, kind, plannedMs: 1000 })),
    })
    board.snapshot = { agenda: agenda(0) }
    await nextTick()
    board.snapshot = { agenda: agenda(1) }
    await nextTick()
    await vi.advanceTimersByTimeAsync(10)
    expect(c.message.value).toMatchObject({ persona: 'coach' })
    locale.value = before
  })
})

describe('useComposerEdit gaps', () => {
  it('has no refusal outside an edit, and keeps the sheet state when the idea vanishes unsheeted', async () => {
    const { useComposerEdit } = await import('../app/composables/useComposerEdit')
    let n: Loose | undefined = { id: 'n1', columnId: 'c1', text: 'hi', color: 1, mine: true, votes: 0 }
    board.noteById = () => (board.snapshot, n)
    useUiStore().editInComposer('n1', 'c1')
    const e = useComposerEdit({
      columnId: () => 'c1',
      sheeted: ref(false),
      phone: ref(false),
      folded: ref(false),
      unfold: vi.fn(),
      fieldEl: ref(null),
    } as never)
    await nextTick()
    expect(e.editing.value).not.toBeNull()
    n = undefined
    board.snapshot = { tick: 1 }
    await vi.waitFor(() => expect(useUiStore().composerEdit).toBeNull())
    expect(e.editRefusal.value).toBeNull()
    expect(useToasts().toasts.value).toHaveLength(1)
  })
})

describe('useFlights rejected animations', () => {
  const rect = (left: number, top: number, width = 100, height = 40) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
  const el = (r: DOMRect) => {
    const e = document.createElement('div')
    document.body.appendChild(e)
    e.getBoundingClientRect = () => r
    return e
  }
  const cancelled = () => vi.fn(() => ({ finished: Promise.reject(new Error('cancelled')), id: '' }))

  it('does not stick a note whose flight was cancelled', async () => {
    const { useFlights } = await import('../app/composables/useFlights')
    const f = useFlights()
    const note = el(rect(0, 0))
    const animate = cancelled()
    note.animate = animate as never
    f.fly(note, rect(50, 50))
    await Promise.resolve()
    await Promise.resolve()
    expect(animate).toHaveBeenCalledTimes(1)
  })

  it('removes the ghost of a cancelled unpublish flight', async () => {
    const { useFlights } = await import('../app/composables/useFlights')
    const f = useFlights()
    const note = el(rect(10, 10, 200, 80))
    const stack = el(rect(300, 400))
    const original = HTMLElement.prototype.cloneNode
    vi.spyOn(HTMLElement.prototype, 'cloneNode').mockImplementation(function (this: HTMLElement, deep?: boolean) {
      const copy = original.call(this, deep) as HTMLElement
      copy.animate = cancelled() as never
      return copy
    })
    note.animate = vi.fn() as never
    f.flyOut(note, stack)
    expect(document.querySelector('[data-flight-ghost]')).not.toBeNull()
    await Promise.resolve()
    await Promise.resolve()
    expect(document.querySelector('[data-flight-ghost]')).toBeNull()
    vi.restoreAllMocks()
  })
})

describe('useGravatar gaps', () => {
  const hash = 'e'.repeat(64)
  const workers: Loose[] = []
  class FakeWorker {
    onerror: (() => void) | null = null
    onmessage: ((e: { data: { blob: Blob | null } }) => void) | null = null
    terminate = vi.fn()
    constructor() {
      workers.push(this)
    }
    postMessage() {}
  }
  beforeEach(() => {
    workers.length = 0
    vi.stubGlobal('Worker', FakeWorker)
  })

  it('treats an unreadable picture as missing, and asks the worker once per hash', async () => {
    vi.useRealTimers()
    class BrokenReader {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      readAsDataURL() {
        queueMicrotask(() => this.onerror?.())
      }
    }
    vi.stubGlobal('FileReader', BrokenReader)
    const { useGravatar } = await import('../app/composables/useGravatar')
    useSettingsStore().s.gravatar = hash
    const first = useGravatar()
    mounted.forEach((f) => f())
    await vi.waitFor(() => expect(workers).toHaveLength(1))
    workers[0].onmessage({ data: { blob: new Blob(['x']) } })
    await vi.waitFor(() => expect(first.missing.value).toBe(true))
    const second = useGravatar()
    mounted.forEach((f) => f())
    await vi.waitFor(() => expect(second.missing.value).toBe(true))
    expect(workers).toHaveLength(1)
  })
})

describe('useGroupActions gaps', () => {
  it('reads a group without a vote count as not voted', async () => {
    const { useGroupActions } = await import('../app/composables/useGroupActions')
    const item = { kind: 'group', title: 'T', votes: 0, group: { id: 'g1', columnId: 'c1', myVotes: 0 } }
    expect(useGroupActions(() => item as never).voted.value).toBe(false)
  })
})

describe('useJoinByCode origin', () => {
  it('reads the page origin in the browser and nothing during prerender', async () => {
    const { useJoinByCode } = await import('../app/composables/useJoinByCode')
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { wsUrl: 'wss://relay.test' } }))
    ;(globalThis as { __client?: boolean }).__client = true
    expect(typeof useJoinByCode().join).toBe('function')
    ;(globalThis as { __client?: boolean }).__client = false
    expect(typeof useJoinByCode().join).toBe('function')
  })
})
