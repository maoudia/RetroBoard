// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ActivityRings from '../app/components/ActivityRings.vue'
import AiProviderSetting from '../app/components/AiProviderSetting.vue'
import BoardsMenu from '../app/components/BoardsMenu.vue'

const inviteFromHash = vi.hoisted(() => vi.fn())
vi.mock('../app/utils/invite', () => ({ inviteFromHash, boardHash: vi.fn(() => '#hash') }))
vi.mock('@retroboard/application', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  cloneSpec: vi.fn((_s: unknown, kind: string) => ({ kind })),
}))

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="close" /></div>',
  setup: () => ({ close: closeFn }),
}
const closeFn = vi.fn()
const RecentBoards = { emits: ['open'], template: '<button class="rb" @click="$emit(\'open\')" />' }
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const stubs = { Icon, Dropdown, RecentBoards, NuxtLink }

const settings = reactive({ s: { aiProvider: '', aiUrl: '' }, patch: vi.fn() })
const llm = { port: ref<{ available: () => Promise<boolean> } | null>(null) }
const board = reactive<Record<string, unknown>>({})
const recents = reactive<Record<string, unknown>>({})
const library = { get: vi.fn() }
const push = vi.fn()
const router = { push: vi.fn() }
const route = reactive({ hash: '#h' })
vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
vi.stubGlobal('useSettingsStore', () => settings)
vi.stubGlobal('useLlm', () => llm)
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useRecentsStore', () => recents)
vi.stubGlobal('useLibraryStore', () => library)
vi.stubGlobal('useToasts', () => ({ push }))
vi.stubGlobal('useRouter', () => router)
vi.stubGlobal('useRoute', () => route)

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  sessionStorage.clear()
  localStorage.clear()
  settings.s.aiProvider = ''
  settings.s.aiUrl = ''
  llm.port.value = null
  Object.keys(board).forEach((k) => Reflect.deleteProperty(board, k))
  Object.assign(board, {
    roomId: 'r1',
    snapshot: { s: 1 },
    settings: { title: 'T', themeId: 'th' },
    openActions: true,
  })
  Object.assign(recents, { items: [{ id: 'r2' }], save: vi.fn() })
  library.get.mockReturnValue(undefined)
  inviteFromHash.mockReturnValue({ kind: 'x' })
})

const ring = (fill: number, over = 0, complete = false) => ({ fill, over, complete })

it('ActivityRings draws fill and overtime arcs and the step segments', () => {
  const progress = { outer: ring(0.5, 0.2), current: ring(0), next: null } as never
  const w = mount(ActivityRings, { props: { progress, steps: { count: 3, done: 1, current: 1 } } })
  expect(w.find('[data-ring="outer"]').exists()).toBe(true)
  expect(w.find('[data-ring="outer-over"]').exists()).toBe(true)
  expect(w.find('[data-ring="current"]').exists()).toBe(false)
  expect(w.find('[data-ring="next"]').exists()).toBe(false)
  const segs = w.findAll('.seg')
  expect(segs).toHaveLength(3)
  expect(segs[0]!.classes()).toContain('lit')
  expect(segs[1]!.classes()).toContain('now')
})

it('ActivityRings: a single step has no gap, no steps shows the next ring, and no rings is empty', () => {
  const one = mount(ActivityRings, {
    props: { progress: { outer: null, current: null, next: null } as never, steps: { count: 1, done: 0, current: 0 } },
  })
  expect(one.findAll('.seg')).toHaveLength(1)
  const none = mount(ActivityRings, {
    props: {
      progress: { outer: ring(1), current: ring(1), next: ring(0.3) } as never,
      steps: { count: 0, done: 0, current: 0 },
    },
  })
  expect(none.find('[data-testid="ring-steps"]').exists()).toBe(false)
  expect(none.find('[data-ring="next"]').exists()).toBe(true)
  const bare = mount(ActivityRings, { props: { progress: { outer: ring(2), current: ring(-1), next: null } as never } })
  expect(bare.find('[data-ring="outer"]').attributes('stroke-dasharray')).toBeTruthy()
})

it('ActivityRings pulses a ring that closes, then stops', async () => {
  vi.useFakeTimers()
  const w = mount(ActivityRings, {
    props: { progress: { outer: ring(0.9), current: ring(0.2), next: ring(0.1) } as never },
  })
  await w.setProps({ progress: { outer: ring(1, 0, true), current: ring(0.2), next: ring(0.1) } as never })
  expect(w.findAll('g.pulse')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1300)
  expect(w.findAll('g.pulse')).toHaveLength(0)
  await w.setProps({ progress: { outer: ring(1, 0, true), current: ring(0.2), next: ring(0.1) } as never })
  expect(w.findAll('g.pulse')).toHaveLength(0)
})

it('AiProviderSetting picks a provider and checks it', async () => {
  const w = mount(AiProviderSetting)
  expect(w.find('[data-testid="ai-status"]').exists()).toBe(false)
  await w.find('[data-testid="ai-off"]').trigger('click')
  expect(settings.patch).toHaveBeenLastCalledWith({ aiProvider: '' })
  expect(w.find('[data-testid="ai-status"]').exists()).toBe(false)
  await w.find('[data-testid="ai-chrome"]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid="ai-status"]').text()).toBe('profile.ai.status.no')
  llm.port.value = { available: async () => true }
  await w.find('[data-testid="ai-chrome"]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid="ai-status"]').text()).toBe('profile.ai.status.ok')
  llm.port.value = {
    available: () => {
      throw new Error('x')
    },
  }
  llm.port.value = { available: () => Promise.reject(new Error('x')) }
  await w.find('[data-testid="ai-local"]').trigger('click')
  await flushPromises()
  expect(w.find('[data-testid="ai-status"]').text()).toBe('profile.ai.status.no')
})

it('AiProviderSetting edits and validates the local URL', async () => {
  settings.s.aiProvider = 'local'
  const w = mount(AiProviderSetting)
  const input = w.find('[data-testid="ai-url"]')
  await input.setValue(' http://localhost:1234 ')
  await input.trigger('change')
  expect(settings.patch).toHaveBeenCalledWith({ aiUrl: 'http://localhost:1234' })
  expect(w.find('[data-testid="ai-url-error"]').exists()).toBe(false)
  settings.s.aiUrl = 'https://example.com'
  await vue.nextTick()
  expect(w.find('[data-testid="ai-url-error"]').exists()).toBe(true)
  expect(w.find('[data-testid="ai-url"]').attributes('aria-invalid')).toBe('true')
})

it('BoardsMenu (menu button) lists actions, clones and saves to the library', async () => {
  const w = mount(BoardsMenu, { global: { stubs } })
  expect(w.find('.boards-btn').exists()).toBe(true)
  expect(w.find('.boards-none').exists()).toBe(false)
  await w.find('.rb').trigger('click')
  await w.find('[data-testid="boards-new"]').trigger('click')
  await w.find('[data-testid="boards-all"]').trigger('click')
  expect(closeFn).toHaveBeenCalledTimes(3)
  await w.find('[data-testid="boards-clone"]').trigger('click')
  expect(sessionStorage.getItem('retroboard:clone')).toBe('{"kind":"board"}')
  expect(router.push).toHaveBeenLastCalledWith({ path: '/new', query: { clone: 'board' } })
  await w.find('[data-testid="boards-clone-actions"]').trigger('click')
  expect(router.push).toHaveBeenLastCalledWith({ path: '/new', query: { clone: 'actions' } })
  await w.find('[data-testid="boards-save"]').trigger('click')
  await flushPromises()
  expect(recents.save).toHaveBeenCalledWith('r1', 'T', 'th', '#hash')
  expect(push).toHaveBeenCalledWith('library.saved.toast', 'ok')
})

it('BoardsMenu (row) shows the saved note and the empty note; clone survives a failing storage', async () => {
  library.get.mockReturnValue({})
  recents.items = [{ id: 'r1' }]
  const w = mount(BoardsMenu, { props: { row: true }, global: { stubs } })
  expect(w.find('.icon-btn').exists()).toBe(true)
  expect(w.find('[data-testid="boards-saved"]').exists()).toBe(true)
  expect(w.find('[data-testid="boards-save"]').exists()).toBe(false)
  expect(w.text()).toContain('toolbar.boards.none')
  board.openActions = false
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  await vue.nextTick()
  expect(w.find('[data-testid="boards-clone-actions"]').attributes('disabled')).toBeDefined()
  await w.find('[data-testid="boards-clone"]').trigger('click')
  expect(router.push).toHaveBeenCalled()
  spy.mockRestore()
})

it('BoardsMenu does nothing without a snapshot, an invite or a room', async () => {
  board.snapshot = null
  const w = mount(BoardsMenu, { global: { stubs } })
  await w.find('[data-testid="boards-clone"]').trigger('click')
  expect(router.push).not.toHaveBeenCalled()
  inviteFromHash.mockReturnValue(null)
  await w.find('[data-testid="boards-save"]').trigger('click')
  inviteFromHash.mockReturnValue({ kind: 'x' })
  board.settings = null
  await w.find('[data-testid="boards-save"]').trigger('click')
  board.roomId = null
  await vue.nextTick()
  await w.find('[data-testid="boards-save"]').trigger('click')
  await flushPromises()
  expect(recents.save).not.toHaveBeenCalled()
})
