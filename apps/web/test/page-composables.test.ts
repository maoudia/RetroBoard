// @vitest-environment happy-dom
import { nextTick, reactive, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
let mounted: (() => void)[] = []
let unmounted: (() => void)[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  const cmd = Object.fromEntries(['moveGroup', 'moveNote', 'ungroupNote'].map((k) => [k, vi.fn()]))
  Object.assign(board, {
    roomId: 'r1',
    snapshot: null,
    commands: cmd,
    groupById: () => undefined,
    noteById: () => undefined,
  })
  mounted = []
  unmounted = []
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('onMounted', (fn: () => void) => mounted.push(fn))
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => unmounted.push(fn))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})
afterEach(() => vi.useRealTimers())

describe('useWriteGrow', () => {
  const make = async () => {
    const { useWriteGrow } = await import('../app/composables/useWriteGrow')
    const field = ref({ getBoundingClientRect: () => ({ height: 100 }) } as unknown as HTMLTextAreaElement)
    useUiStore().loadColumnSizes('r1') // the room whose sizes are kept
    return useWriteGrow(() => 'c1', field)
  }
  const grip = () => {
    const el = document.createElement('div')
    el.setPointerCapture = vi.fn()
    return el
  }
  const ptr = (type: string, clientY: number) => Object.assign(new MouseEvent(type, { clientY }), { pointerId: 1 })

  it('drags the grip to size the writing field and remembers it', async () => {
    const w = await make()
    const g = grip()
    w.startGrow({ currentTarget: g, clientY: 200, pointerId: 1 } as never)
    g.dispatchEvent(ptr('pointermove', 260))
    expect(w.fieldH.value).toBe(160)
    g.dispatchEvent(ptr('pointermove', 1_000_000)) // clamped
    expect(w.fieldH.value).toBeLessThan(1_000_000)
    g.dispatchEvent(ptr('pointermove', -1_000_000))
    const min = w.fieldH.value!
    g.dispatchEvent(ptr('pointermove', 240))
    g.dispatchEvent(ptr('pointerup', 240))
    expect(w.fieldH.value).toBe(140)
    expect(min).toBeGreaterThan(0)
    w.startGrow({ currentTarget: g, clientY: 0, pointerId: 1 } as never)
    g.dispatchEvent(ptr('pointercancel', 0)) // no move: nothing stored
    expect(w.fieldH.value).toBe(140)
  })

  it('sizes from the default height when the field is not on the page', async () => {
    const { useWriteGrow } = await import('../app/composables/useWriteGrow')
    useUiStore().loadColumnSizes('r1')
    const w = useWriteGrow(() => 'c1', ref(null))
    useWriteGrow(() => 'c2', ref(null)).growKey({ key: 'ArrowDown', preventDefault: vi.fn() } as never)
    const g = grip()
    w.startGrow({ currentTarget: g, clientY: 100, pointerId: 1 } as never)
    g.dispatchEvent(ptr('pointermove', 130))
    expect(w.fieldH.value).toBe(82)
    g.dispatchEvent(ptr('pointerup', 130))
    w.growKey({ key: 'ArrowUp', preventDefault: vi.fn() } as never)
    expect(w.fieldH.value).toBeDefined()
  })

  it('resizes with the arrow keys, resets and sets a size for one column or all', async () => {
    const w = await make()
    const settings = useSettingsStore()
    const key = (k: string) => {
      const e = { key: k, preventDefault: vi.fn() }
      w.growKey(e as never)
      return e
    }
    expect(key('a').preventDefault).not.toHaveBeenCalled()
    key('ArrowDown')
    expect(w.fieldH.value).toBe(124)
    key('ArrowUp')
    expect(w.fieldH.value).toBe(100)
    w.resetSize()
    expect(w.fieldH.value).toBeNull()
    settings.s.linkColumns = true
    w.setSize('large')
    expect(useUiStore().writeSize).toBe('large')
    settings.s.linkColumns = false
    w.setSize('small')
    expect(useUiStore().writeSizeOf('c1')).toBe('small')
  })
})

describe('useColumnDrop', () => {
  const ev = (over: Loose = {}) =>
    ({ preventDefault: vi.fn(), currentTarget: document.body, relatedTarget: null, ...over }) as never
  it('moves a dragged note or cluster into the column', async () => {
    const { useColumnDrop } = await import('../app/composables/useColumnDrop')
    const ui = useUiStore()
    const d = useColumnDrop(() => 'c2')
    d.bind.onDragover(ev())
    expect(d.over.value).toBe(false)
    ui.dragNoteId = 'n1'
    d.bind.onDragover(ev())
    expect(d.over.value).toBe(true)
    d.bind.onDragleave(ev({ relatedTarget: document.body }))
    expect(d.over.value).toBe(true)
    d.bind.onDragleave(ev({ currentTarget: document.createElement('div') }))
    expect(d.over.value).toBe(false)
    board.noteById = () => ({ id: 'n1', columnId: 'c1', groupId: null })
    d.bind.onDrop(ev())
    expect(board.commands.moveNote).toHaveBeenCalledWith('n1', 'c2')
    ui.dragNoteId = 'n1'
    board.noteById = () => ({ id: 'n1', columnId: 'c2', groupId: 'g' })
    d.bind.onDrop(ev())
    expect(board.commands.ungroupNote).toHaveBeenCalledWith('n1')
    ui.dragNoteId = 'n1'
    board.noteById = () => ({ id: 'n1', columnId: 'c2', groupId: null })
    d.bind.onDrop(ev())
    expect(board.commands.ungroupNote).toHaveBeenCalledTimes(1)
    d.bind.onDrop(ev()) // nothing dragged
    ui.dragGroupId = 'g1'
    board.groupById = () => ({ id: 'g1', columnId: 'c1' })
    d.bind.onDrop(ev())
    expect(board.commands.moveGroup).toHaveBeenCalledWith('g1', 'c2')
    ui.dragGroupId = 'g1'
    board.groupById = () => ({ id: 'g1', columnId: 'c2' })
    d.bind.onDrop(ev())
    expect(board.commands.moveGroup).toHaveBeenCalledTimes(1)
    ui.dragGroupId = 'g2'
    board.groupById = () => undefined
    useColumnDrop(ref('c3')).bind.onDrop(ev())
    expect(ui.dragGroupId).toBeNull()
  })
})

describe('useJumpToSource', () => {
  it('reads the text of a note, a titled group, an untitled group, or nothing', async () => {
    const { useJumpToSource } = await import('../app/composables/useJumpToSource')
    const { sourceText } = useJumpToSource()
    expect(sourceText('x')).toBeNull()
    board.snapshot = {
      notes: [
        { id: 'n1', text: 'idea', groupId: null, columnId: 'c1' },
        { id: 'n2', text: 'first', groupId: 'g2', columnId: 'c1' },
      ],
      groups: [
        { id: 'g1', title: 'Theme', columnId: 'c1' },
        { id: 'g2', title: null, columnId: 'c1' },
        { id: 'g3', title: null, columnId: 'c1' },
      ],
    }
    expect([sourceText('n1'), sourceText('g1'), sourceText('g2'), sourceText('g3'), sourceText('nope')]).toEqual([
      'idea',
      'Theme',
      'first',
      '',
      null,
    ])
  })

  it('opens the cluster, scrolls to the source and flashes it unless motion is reduced', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('CSS', { escape: (s: string) => s })
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const { useJumpToSource } = await import('../app/composables/useJumpToSource')
    const ui = useUiStore()
    ui.open('actions')
    document.body.innerHTML = '<div data-source-id="n1" tabindex="0"></div>'
    const el = document.querySelector<HTMLElement>('[data-source-id="n1"]')!
    el.scrollIntoView = vi.fn()
    el.animate = vi.fn() as never
    board.snapshot = {
      notes: [
        { id: 'n1', groupId: 'g1', columnId: 'c1' },
        { id: 'n2', groupId: 'g9', columnId: 'c2' },
      ],
      groups: [{ id: 'g1', columnId: 'c3' }],
    }
    const { jump } = useJumpToSource()
    const done = jump('n1')
    await vi.advanceTimersByTimeAsync(100)
    await done
    expect(ui.dialog).toBeNull()
    expect(ui.openGroupIds).toEqual({ c3: 'g1' })
    expect(el.scrollIntoView).toHaveBeenCalled()
    expect(el.animate).toHaveBeenCalled()
    const second = jump('n2') // the group is gone: the note's own column
    await vi.advanceTimersByTimeAsync(100)
    await second
    expect(ui.openGroupIds.c2).toBe('g9')
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const calm = jump('n1')
    await vi.advanceTimersByTimeAsync(100)
    await calm
    expect(el.animate).toHaveBeenCalledTimes(1)
    const missing = jump('zzz')
    await vi.advanceTimersByTimeAsync(100)
    await missing
  })
})

describe('useFreshLinkMove', () => {
  const setup = async (hash: string, ports: Loose, library: Loose = { get: () => undefined }) => {
    vi.stubGlobal('useRoute', () => ({ hash }))
    vi.stubGlobal('useNuxtApp', () => ({ $ports: ports }))
    vi.stubGlobal(
      'navigateTo',
      vi.fn(async () => {}),
    )
    vi.stubGlobal('useLibraryStore', () => library)
    const { useFreshLinkMove } = await import('../app/composables/useFreshLinkMove')
    return useFreshLinkMove()
  }
  const hashOf = async () => {
    const { newKeyRing, boardHash } = await import('../app/utils/invite')
    const ring = newKeyRing()
    return { ring, hash: boardHash({ kind: 'encrypted', ring } as never, 'facilitator') }
  }

  it('moves the drafts, the remembered passcode and the library entry to the new link', async () => {
    const { hash, ring } = await hashOf()
    const set = vi.fn(async () => {})
    const library = {
      get: () => ({ boardId: ring.roomId, title: 'T' }),
      save: vi.fn(async () => {}),
      forget: vi.fn(async () => {}),
    }
    const { move } = await setup(hash, { vault: { get: async () => 'secret', set } }, library)
    board.moveToFreshLink = vi.fn(async () => ({ hash: 'new-hash' }))
    const next = { ...ring, roomId: 'new-room' }
    const ui = useUiStore()
    expect(await move(() => next, 'removed')).toBe(true)
    expect(set).toHaveBeenCalledWith('new-room', 'secret')
    expect(library.save).toHaveBeenCalledWith(expect.objectContaining({ boardId: 'new-room', fragment: 'new-hash' }))
    expect(library.forget).toHaveBeenCalledWith(ring.roomId)
    expect(navigateTo).toHaveBeenCalledWith('/boards#new-hash')
    expect(ui.moving).toBe(false)
  })

  it('moves a board the library does not list', async () => {
    const { hash, ring } = await hashOf()
    const m = await setup(hash, { vault: { get: async () => null, set: vi.fn() } })
    board.moveToFreshLink = async () => ({ hash: 'h' })
    expect(await m.move(() => ring, null)).toBe(true)
  })

  it('stops when it is not an encrypted board, when the removal fails or the relay refuses, and survives errors', async () => {
    expect(await (await setup('#nonsense', {})).move((r) => r, null)).toBe(false)
    const { hash, ring } = await hashOf()
    const ports = { vault: { get: async () => null, set: vi.fn() } }
    const m = await setup(hash, ports)
    expect(
      await m.move(
        () => ring,
        null,
        () => false,
      ),
    ).toBe(false)
    expect(ports.vault.set).not.toHaveBeenCalled()
    board.moveToFreshLink = async () => null
    expect(await m.move(() => ring, null)).toBe(false)
    board.moveToFreshLink = async () => {
      throw new Error('boom')
    }
    expect(await m.move(() => ring, null)).toBe(false)
    expect(useUiStore().moving).toBe(false)
    const failing = {
      get: () => ({ boardId: ring.roomId }),
      save: async () => {
        throw new Error('full')
      },
      forget: vi.fn(),
    }
    const m2 = await setup(hash, ports, failing)
    board.moveToFreshLink = async () => ({ hash: 'h' })
    expect(await m2.move(() => ring, null)).toBe(true)
  })
})

describe('useNoteFit', () => {
  let observers: { cb: (e: Loose[]) => void; observed: Element[] }[] = []
  let frames: (() => void)[] = []
  beforeEach(() => {
    observers = []
    frames = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observed: Element[] = []
        constructor(public cb: (e: Loose[]) => void) {
          observers.push(this)
        }
        observe(el: Element) {
          this.observed.push(el)
        }
        unobserve() {}
      },
    )
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn))
  })
  const textEl = (scroll: number, client: number) => {
    const el = document.createElement('p')
    el.style.fontSize = '14px'
    document.body.appendChild(el)
    Object.defineProperty(el, 'scrollHeight', { get: () => scroll })
    Object.defineProperty(el, 'clientHeight', { get: () => client })
    return el
  }
  const run = () => {
    const pending = frames.splice(0)
    for (const f of pending) f()
  }

  it('steps a long text down a size, clips it when it still does not fit, and leaves a short one alone', async () => {
    const { useNoteFit } = await import('../app/composables/useNoteFit')
    const el = ref<HTMLElement | null>(null)
    const text = ref('hello')
    const fit = useNoteFit(el, () => text.value)
    const p = textEl(100, 50)
    el.value = p
    await nextTick()
    mounted.forEach((f) => f())
    run()
    expect(p.dataset.fit).toBe('min')
    expect(fit.clipped.value).toBe(true)
    const short = textEl(40, 50)
    el.value = short
    await nextTick()
    observers[0]!.cb([{ target: short, contentRect: { width: 200 } }])
    observers[0]!.cb([{ target: short, contentRect: { width: 200 } }]) // same width: not measured again
    observers[0]!.cb([{ target: document.createElement('i'), contentRect: { width: 1 } }])
    run()
    expect([short.dataset.fit, fit.clipped.value]).toEqual(['base', false])
  })

  it('does not take the glyphs that stand out of a line for a hidden line (Firefox)', async () => {
    const { useNoteFit } = await import('../app/composables/useNoteFit')
    const line = textEl(20, 18)
    const fit = useNoteFit(ref<HTMLElement | null>(line), () => 'Short')
    await nextTick()
    mounted.forEach((f) => f())
    run()
    expect([line.dataset.fit, fit.clipped.value]).toEqual(['base', false])
  })

  it('leaves an opened note alone, measures again on a new text, and cleans up', async () => {
    const { useNoteFit } = await import('../app/composables/useNoteFit')
    const el = ref<HTMLElement | null>(textEl(100, 50))
    const text = ref('a')
    const fit = useNoteFit(el, () => text.value)
    await nextTick()
    fit.open.value = true
    mounted.forEach((f) => f())
    run()
    expect(fit.clipped.value).toBe(false) // open: skipped
    text.value = 'b'
    await nextTick()
    await nextTick()
    run()
    expect(fit.open.value).toBe(false)
    expect(fit.clipped.value).toBe(true)
    fit.open.value = true
    fit.open.value = false
    await nextTick()
    useLayoutStore().setZoom(120)
    await nextTick()
    run()
    unmounted.forEach((f) => f())
    el.value = null
    await nextTick()
  })
})
