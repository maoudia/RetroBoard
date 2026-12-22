// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PokerEstimatesBack from '../app/components/poker/PokerEstimatesBack.vue'
import PokerFromRetro from '../app/components/poker/PokerFromRetro.vue'
import PokerToRetro from '../app/components/poker/PokerToRetro.vue'

enableAutoUnmount(afterEach)

const storiesFromBoard = vi.hoisted(() => vi.fn())
const matchEstimates = vi.hoisted(() => vi.fn())
const leaveEstimates = vi.hoisted(() => vi.fn())
const hasEstimates = vi.hoisted(() => vi.fn())
const takeEstimates = vi.hoisted(() => vi.fn())
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  storiesFromBoard,
  matchEstimates,
}))
vi.mock('../app/adapters/device-key', () => ({ createLocalSealer: vi.fn(() => ({})) }))
vi.mock('../app/adapters/sealed-storage', () => ({ createSealedStorage: vi.fn(() => ({})) }))
vi.mock('../app/poker/to-retro', () => ({
  BACK_CHANNEL: 'chan',
  leaveEstimates,
  hasEstimates,
  takeEstimates,
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /></div>',
}
const components = { Icon, BaseDialog }

const entry = (id: string, over: Record<string, unknown> = {}) => ({
  boardId: id,
  title: `Board ${id}`,
  fragment: `#f-${id}`,
  hasPasscode: false,
  archived: false,
  ...over,
})
const library = reactive({ entries: [] as Record<string, unknown>[] })

beforeEach(() => {
  for (const [k, v] of Object.entries({ ref, computed, reactive, watch, onMounted, onBeforeUnmount }))
    vi.stubGlobal(k, v)
  vi.stubGlobal('useLibraryStore', () => library)
  library.entries = []
  for (const m of [storiesFromBoard, matchEstimates, leaveEstimates, hasEstimates, takeEstimates]) m.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe('PokerFromRetro', () => {
  const vault = { get: vi.fn() }
  const loadBoardSnapshot = vi.fn()
  beforeEach(() => {
    vault.get.mockReset()
    loadBoardSnapshot.mockReset()
    vi.stubGlobal('useLiveCarryOver', () => ({ loadBoardSnapshot }))
    vi.stubGlobal('useNuxtApp', () => ({ $ports: { vault } }))
  })
  const mountFrom = () => mount(PokerFromRetro, { props: { open: true }, global: { components } })
  const pick = async (w: ReturnType<typeof mountFrom>, id: string) => {
    const sel = w.get('[data-testid="poker-retro-board"]')
    ;(sel.element as HTMLSelectElement).value = id
    await sel.trigger('change')
  }
  const groups = [
    {
      id: 'g1',
      title: 'Went well',
      items: [
        { id: 'n1', title: 'One' },
        { id: 'n2', title: 'Two' },
      ],
    },
    { id: 'g2', title: null, items: [{ id: 'a1', title: 'Act' }] },
  ]

  it('says there is no board and relays closing', () => {
    const w = mountFrom()
    expect(w.find('[data-testid="poker-retro-none"]').exists()).toBe(true)
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('lists the open boards only and ignores an unknown pick', async () => {
    library.entries = [entry('a'), entry('k', { kind: 'poker' }), entry('z', { archived: true })]
    const w = mountFrom()
    expect(w.findAll('[data-testid="poker-retro-board"] option')).toHaveLength(2)
    await pick(w, 'ghost')
    expect(loadBoardSnapshot).not.toHaveBeenCalled()
    expect(w.find('[data-testid="poker-retro-loading"]').exists()).toBe(false)
  })
  it('reads a board, picks its items and adds the chosen titles', async () => {
    library.entries = [entry('a', { hasPasscode: true })]
    vault.get.mockResolvedValue('pass')
    loadBoardSnapshot.mockResolvedValue({ notes: [], actions: [] })
    storiesFromBoard.mockReturnValue(groups)
    const w = mountFrom()
    await pick(w, 'a')
    await flushPromises()
    expect(loadBoardSnapshot).toHaveBeenCalledWith('#f-a', expect.any(Function))
    const keep = loadBoardSnapshot.mock.calls[0]![1] as (s: { notes: unknown[]; actions: unknown[] }) => boolean
    expect(keep({ notes: [], actions: [] })).toBe(false)
    expect(keep({ notes: [1], actions: [] })).toBe(true)
    expect(w.find('[data-testid="poker-retro-group-g2"] legend').text()).not.toBe('')
    const items = w.findAll('[data-testid="poker-retro-item"]')
    expect(items).toHaveLength(3)
    await items[0]!.setValue(false)
    await items[0]!.setValue(true)
    await items[1]!.setValue(false)
    await w.get('[data-testid="poker-retro-add"]').trigger('click')
    expect(w.emitted('add')).toEqual([[['One', 'Act']]])
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('disables add when nothing is picked', async () => {
    library.entries = [entry('a')]
    loadBoardSnapshot.mockResolvedValue({})
    storiesFromBoard.mockReturnValue([groups[1]])
    const w = mountFrom()
    await pick(w, 'a')
    await flushPromises()
    await w.get('[data-testid="poker-retro-item"]').setValue(false)
    expect(w.get('[data-testid="poker-retro-add"]').attributes('disabled')).toBeDefined()
  })
  it('says a board is locked when its passcode is not remembered', async () => {
    library.entries = [entry('a', { hasPasscode: true })]
    vault.get.mockResolvedValue(null)
    const w = mountFrom()
    await pick(w, 'a')
    await flushPromises()
    expect(w.find('[data-testid="poker-retro-locked"]').exists()).toBe(true)
    expect(loadBoardSnapshot).not.toHaveBeenCalled()
  })
  it('says a board has nothing when no copy can be read', async () => {
    library.entries = [entry('a')]
    let release!: (v: null) => void
    loadBoardSnapshot.mockReturnValue(new Promise((r) => (release = r)))
    const w = mountFrom()
    await pick(w, 'a')
    expect(w.find('[data-testid="poker-retro-loading"]').exists()).toBe(true)
    release(null)
    await flushPromises()
    expect(w.find('[data-testid="poker-retro-empty"]').exists()).toBe(true)
    expect(storiesFromBoard).not.toHaveBeenCalled()
  })
  it('lets a newer pick supersede a read that is still waiting', async () => {
    library.entries = [entry('a'), entry('b')]
    let release!: (v: unknown) => void
    loadBoardSnapshot.mockReturnValueOnce(new Promise((r) => (release = r)))
    loadBoardSnapshot.mockResolvedValueOnce({})
    storiesFromBoard.mockReturnValue([groups[1]])
    const w = mountFrom()
    await pick(w, 'a')
    await pick(w, 'b')
    await flushPromises()
    release({})
    await flushPromises()
    expect(storiesFromBoard).toHaveBeenCalledTimes(1)
    expect((w.get('[data-testid="poker-retro-board"]').element as HTMLSelectElement).value).toBe('b')
  })
})

describe('PokerToRetro', () => {
  const estimates = [{ title: 'S', card: '5' }]
  const mountTo = (open = true) =>
    mount(PokerToRetro, {
      props: { open, estimates, 'onUpdate:open': (v: boolean) => void w.setProps({ open: v }) },
      global: { components },
    })
  let w: ReturnType<typeof mountTo>
  const post = vi.fn()
  const close = vi.fn()
  class FakeChannel {
    constructor(public name: string) {}
    postMessage = post
    close = close
  }
  beforeEach(() => {
    post.mockReset()
    close.mockReset()
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    vi.stubGlobal('indexedDB', {})
  })
  const choose = async (id: string) => {
    const sel = w.get('[data-testid="poker-back-board"]')
    await sel.setValue(id)
  }

  it('says there is no board', () => {
    w = mountTo()
    expect(w.find('[data-testid="poker-back-none"]').exists()).toBe(true)
    w.findComponent(BaseDialog).vm.$emit('update:open', false)
    expect(w.emitted('update:open')).toEqual([[false]])
  })
  it('does nothing without a chosen board', async () => {
    library.entries = [entry('a')]
    w = mountTo()
    expect(w.get('[data-testid="poker-back-send"]').attributes('disabled')).toBeDefined()
    await (w.vm as unknown as { send: () => Promise<void> }).send()
    ;(w.vm as unknown as { back: () => void }).back()
    expect(leaveEstimates).not.toHaveBeenCalled()
  })
  it('sends the estimates, nudges the open tabs and says it was sent', async () => {
    library.entries = [entry('a'), entry('k', { kind: 'poker' }), entry('z', { archived: true })]
    leaveEstimates.mockImplementation(async (_s, id: string, _e, nudge: (id: string) => void) => nudge(id))
    w = mountTo()
    await choose('a')
    await w.get('[data-testid="poker-back-send"]').trigger('click')
    await flushPromises()
    expect(leaveEstimates).toHaveBeenCalledWith(expect.anything(), 'a', estimates, expect.any(Function))
    expect(post).toHaveBeenCalledWith('a')
    expect(close).toHaveBeenCalled()
    expect(w.find('[data-testid="poker-back-sent"]').exists()).toBe(true)
    await choose('a')
    await w.get('[data-testid="poker-back-board"]').trigger('change')
    expect(w.find('[data-testid="poker-back-sent"]').exists()).toBe(false)
  })
  it('sends without a nudge where there is no BroadcastChannel and without indexedDB', async () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    vi.stubGlobal('indexedDB', undefined)
    library.entries = [entry('a')]
    leaveEstimates.mockImplementation(async (_s, id: string, _e, nudge: (id: string) => void) => nudge(id))
    w = mountTo()
    await choose('a')
    await w.get('[data-testid="poker-back-send"]').trigger('click')
    await flushPromises()
    expect(post).not.toHaveBeenCalled()
    expect(w.find('[data-testid="poker-back-sent"]').exists()).toBe(true)
  })
  it('opens the retro in a new tab and forgets "sent" when reopened', async () => {
    library.entries = [entry('a')]
    leaveEstimates.mockResolvedValue(undefined)
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    w = mountTo()
    await choose('a')
    await w.get('[data-testid="poker-back-open"]').trigger('click')
    expect(open).toHaveBeenCalledWith('/boards#f-a', '_blank', 'noopener')
    await w.get('[data-testid="poker-back-send"]').trigger('click')
    await flushPromises()
    await w.setProps({ open: false })
    expect(w.find('[data-testid="poker-back-sent"]').exists()).toBe(false)
    await w.setProps({ open: true })
    expect(w.find('[data-testid="poker-back-sent"]').exists()).toBe(false)
    open.mockRestore()
  })
})

describe('PokerEstimatesBack', () => {
  const board = reactive({ roomId: 'r1', ready: true, snapshot: { notes: ['n'] } as unknown, ledger: {} as unknown })
  const estimation = reactive({
    keyed: false,
    signer: null as unknown,
    running: true,
    facilitator: true,
    writeEstimates: vi.fn(),
  })
  const ui = { openExport: vi.fn() }
  const push = vi.fn()
  let channels: { onmessage: ((e: { data: string }) => void) | null; close: () => void }[] = []
  class FakeChannel {
    onmessage: ((e: { data: string }) => void) | null = null
    close = vi.fn()
    constructor(public name: string) {
      channels.push(this)
    }
  }
  beforeEach(() => {
    Object.assign(board, { roomId: 'r1', ready: true, snapshot: { notes: ['n'] }, ledger: {} })
    Object.assign(estimation, { keyed: false, signer: null, running: true, facilitator: true })
    estimation.writeEstimates.mockReset()
    ui.openExport.mockReset()
    push.mockReset()
    channels = []
    vi.stubGlobal('useBoardStore', () => board)
    vi.stubGlobal('useEstimationStore', () => estimation)
    vi.stubGlobal('useUiStore', () => ui)
    vi.stubGlobal('useToasts', () => ({ push }))
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    vi.stubGlobal('indexedDB', {})
    hasEstimates.mockResolvedValue(false)
    takeEstimates.mockResolvedValue([])
  })
  const mountBack = async () => {
    const w = mount(PokerEstimatesBack)
    await flushPromises()
    return w
  }

  it('does nothing until the board is ready', async () => {
    board.ready = false
    await mountBack()
    board.ready = true
    board.roomId = ''
    await flushPromises()
    board.roomId = 'r1'
    board.snapshot = null
    await flushPromises()
    board.snapshot = { notes: [] }
    board.ledger = null
    await flushPromises()
    expect(takeEstimates).not.toHaveBeenCalled()
    expect(hasEstimates).not.toHaveBeenCalled()
  })
  it('waits for the signing key of a keyed board', async () => {
    estimation.keyed = true
    await mountBack()
    expect(takeEstimates).not.toHaveBeenCalled()
    estimation.signer = {}
    await flushPromises()
    expect(takeEstimates).toHaveBeenCalledWith(expect.anything(), 'r1')
  })
  it('tells once that estimates wait until the estimation runs', async () => {
    estimation.running = false
    hasEstimates.mockResolvedValue(true)
    await mountBack()
    expect(push).toHaveBeenCalledTimes(1)
    estimation.signer = {}
    await flushPromises()
    estimation.signer = null
    await flushPromises()
    expect(push).toHaveBeenCalledTimes(1)
  })
  it('stays quiet when nothing waits', async () => {
    estimation.running = false
    await mountBack()
    expect(push).not.toHaveBeenCalled()
    estimation.running = true
    await flushPromises()
    expect(estimation.writeEstimates).not.toHaveBeenCalled()
  })
  it('refuses a board it cannot write and offers the file', async () => {
    estimation.facilitator = false
    takeEstimates.mockResolvedValue([{ title: 'S', card: '5' }])
    await mountBack()
    expect(push).toHaveBeenCalledTimes(1)
    const action = push.mock.calls[0]![3] as { run: () => void; testid: string }
    action.run()
    expect(ui.openExport).toHaveBeenCalledWith('files')
    expect(estimation.writeEstimates).not.toHaveBeenCalled()
  })
  it('writes the matched estimates and says how many', async () => {
    const waiting = [
      { title: 'S', card: '5' },
      { title: 'T', card: '8' },
    ]
    takeEstimates.mockResolvedValue(waiting)
    matchEstimates.mockReturnValue([{ id: 'n', card: '5' }])
    await mountBack()
    expect(matchEstimates).toHaveBeenCalledWith(['n'], waiting)
    expect(estimation.writeEstimates).toHaveBeenCalledWith([{ id: 'n', card: '5' }])
    expect(push).toHaveBeenCalledWith(expect.any(String), 'info', 6000)
  })
  it('ignores a second apply while one is running', async () => {
    let release!: (v: unknown[]) => void
    takeEstimates.mockReturnValueOnce(new Promise((r) => (release = r)))
    await mountBack()
    channels[0]!.onmessage!({ data: 'r1' })
    await flushPromises()
    expect(takeEstimates).toHaveBeenCalledTimes(1)
    release([])
    await flushPromises()
  })
  it('applies when a nudge names its board, and closes its channel on unmount', async () => {
    const w = await mountBack()
    takeEstimates.mockClear()
    channels[0]!.onmessage!({ data: 'other' })
    await flushPromises()
    expect(takeEstimates).not.toHaveBeenCalled()
    channels[0]!.onmessage!({ data: 'r1' })
    await flushPromises()
    expect(takeEstimates).toHaveBeenCalledTimes(1)
    w.unmount()
    expect(channels[0]!.close).toHaveBeenCalled()
  })
  it('works without BroadcastChannel or indexedDB', async () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    vi.stubGlobal('indexedDB', undefined)
    const w = await mountBack()
    expect(channels).toHaveLength(0)
    expect(takeEstimates).toHaveBeenCalled()
    w.unmount()
  })
})
