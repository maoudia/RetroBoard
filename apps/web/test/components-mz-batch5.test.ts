// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { TEMPLATES } from '@retroboard/domain'
import RecentBoards from '../app/components/RecentBoards.vue'
import ReviewNudge from '../app/components/ReviewNudge.vue'
import SecurityPage from '../app/components/SecurityPage.vue'
import ServicePage from '../app/components/ServicePage.vue'
import SettingsSearch from '../app/components/SettingsSearch.vue'
import SyncNudge from '../app/components/SyncNudge.vue'
import SyncShield from '../app/components/SyncShield.vue'
import TeamShare from '../app/components/TeamShare.vue'
import TemplateDialog from '../app/components/TemplateDialog.vue'
import WaitingForBoard from '../app/components/WaitingForBoard.vue'

const unsealText = vi.hoisted(() => vi.fn())
const parseTeamFile = vi.hoisted(() => vi.fn())
vi.mock('../app/utils/sealed-file', () => ({ unsealText }))
vi.mock('../app/utils/team-share', () => ({
  teamLink: vi.fn(async () => 'https://x/#team'),
  buildTeamFile: vi.fn(() => '{}'),
  parseTeamFile,
}))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template: '<div v-if="open" class="cd"><button class="ok" @click="$emit(\'confirm\')" /></div>',
}
const NuxtLink = { props: ['to'], template: '<a><slot /></a>' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => $emit(\'t\')" /><slot :close="() => {}" /></div>',
}
const TemplatePicker = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup: () => ({ tpl: () => (globalThis as { __tpl?: string }).__tpl ?? 'x' }),
  template: '<button class="pick" @click="$emit(\'update:modelValue\', modelValue ? null : (tpl()))" />',
}
const stubs = {
  Icon,
  BaseDialog,
  ConfirmDialog,
  NuxtLink,
  Dropdown,
  TemplatePicker,
  IconSyncShield: true,
  LegalLinks: true,
  ExportAction: true,
}

const push = vi.fn()
const dismiss = vi.fn()
const ui = reactive<Record<string, unknown>>({})
const board = reactive<Record<string, unknown>>({})
const vault = reactive<Record<string, unknown>>({})
const team = reactive<Record<string, unknown>>({})
const recents = reactive<Record<string, unknown>>({})
const library = reactive<Record<string, unknown>>({})
const route = { path: '/boards' }
const head = vi.fn()
const copy = vi.fn()

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  Object.assign(ui, { dialog: 'template', close: vi.fn(), open: vi.fn(), presenter: false, reviewDone: false })
  Object.assign(board, {
    columns: [{ id: 'c1', title: 'Old' }],
    settings: { templateId: 'old' },
    snapshot: { notes: [], groups: [], columns: [{ id: 'c1' }], actions: [] },
    noteCount: 0,
    commands: { applyTemplate: vi.fn(), nextPhase: vi.fn() },
    localCopy: 0,
    importBoardFile: vi.fn(),
    startBoard: vi.fn(),
    ready: true,
    roomId: 'room1',
    skew: 0,
    access: { canSteer: true },
  })
  Object.assign(vault, {
    status: 'synced',
    connected: true,
    lastSyncAt: 1000,
    syncNow: vi.fn(async () => {}),
    requestAccess: vi.fn(),
    chooseFolder: vi.fn(),
    signInAgain: vi.fn(),
  })
  Object.assign(team, {
    teams: [
      { id: 'a', name: 'A', emoji: 'x' },
      { id: 'b', name: 'B', emoji: 'y' },
    ],
    current: { id: 'a' },
    view: '',
    ws: { boards: { r1: { teamId: 'a' }, r2: { teamId: 'zz' } } },
    update: vi.fn((f: (w: unknown) => unknown) => f({ teams: [], boards: {} })),
  })
  Object.assign(recents, {
    items: [
      { id: 'r1', title: 'One', at: Date.now(), hash: '#1', themeId: 'studio' },
      { id: 'r2', title: 'Two', at: Date.now(), hash: '#2', themeId: 'studio' },
    ],
    remove: vi.fn(),
  })
  Object.assign(library, { entries: [] })
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale: ref('en') }),
    useUiStore: () => ui,
    useBoardStore: () => board,
    useThemeStore: () => ({ themeId: 'studio' }),
    useVaultStore: () => vault,
    useTeamStore: () => team,
    useRecentsStore: () => recents,
    useLibraryStore: () => library,
    useRoute: () => route,
    useToasts: () => ({ push, dismiss }),
    useHead: head,
    useExportAction: () => ({ copy }),
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => {
  vi.useRealTimers()
  delete (globalThis as { __client?: boolean }).__client
})

it('ServicePage focuses the heading and sets the head title', async () => {
  const w = mount(ServicePage, {
    props: { icon: 'lucide:x', title: 'Gone', lead: 'L', code: 404 },
    slots: { default: '<i class="d" />', actions: '<b class="a" />' },
    global: { stubs },
    attachTo: document.body,
  })
  expect(w.get('h1').text()).toBe('Gone')
  expect(w.find('.d').exists() && w.find('.a').exists()).toBe(true)
  expect(w.get('.code').text()).toBe('404')
  expect(document.activeElement).toBe(w.get('h1').element)
  const title = (head.mock.calls[0]![0] as { title: { value: string } }).title.value
  expect(title).toBe('404 - Gone - RetroBoard')
  const plain = mount(ServicePage, { props: { icon: 'i', title: 'T', lead: 'L', testid: 'tt' }, global: { stubs } })
  expect(plain.find('.code').exists()).toBe(false)
  expect(plain.attributes('data-testid')).toBe('tt')
  expect((head.mock.calls[1]![0] as { title: { value: string } }).title.value).toBe('T - RetroBoard')
})

it('SettingsSearch filters rows, counts, clears and cleans up', async () => {
  document.body.innerHTML = `<div class="dlg-body"><section class="grp"><h3>First</h3><p>Alpha row</p><details><summary>x</summary><p>Beta thing</p></details></section><section class="grp"><h3>Second</h3><p>Gamma</p></section><div id="m"></div></div>`
  const w = mount(SettingsSearch, { attachTo: document.getElementById('m')!, global: { stubs } })
  const input = w.get('[data-testid=settings-search-input]')
  await input.setValue('alpha')
  const rows = [...document.querySelectorAll<HTMLElement>('.grp > p')]
  expect(rows[0]!.hasAttribute('data-search-hidden')).toBe(false)
  expect(rows[1]!.hasAttribute('data-search-hidden')).toBe(true)
  expect(document.querySelectorAll('.grp')[1]!.hasAttribute('data-search-hidden')).toBe(true)
  expect(w.get('[data-testid=settings-search-count]').text()).toContain('search.count')
  await input.setValue('beta')
  expect((document.querySelector('details') as HTMLDetailsElement).open).toBe(true)
  await input.setValue('zzzz')
  expect(w.get('[data-testid=settings-search-none]').exists()).toBe(true)
  await w.get('[data-testid=settings-search-clear]').trigger('click')
  expect((input.element as HTMLInputElement).value).toBe('')
  await input.setValue('gamma')
  await w.get('[data-testid=settings-search]').trigger('keydown', { key: 'Escape' })
  expect((input.element as HTMLInputElement).value).toBe('')
  await w.get('[data-testid=settings-search]').trigger('keydown', { key: 'Escape' })
  await input.setValue('gamma')
  document.querySelector('.grp')!.append(document.createElement('p'))
  await flushPromises()
  w.unmount()
  const alone = mount(SettingsSearch, { global: { stubs } })
  await alone.get('input').setValue('q')
  alone.unmount()
})

it('RecentBoards lists, filters by team view, lanes and removes', async () => {
  const w = mount(RecentBoards, { props: { removable: true }, global: { stubs } })
  expect(w.find('[data-testid=lane-a]').exists()).toBe(true)
  expect(w.find('[data-testid=lane-__other]').exists()).toBe(true)
  await w.get('[data-testid=recent-remove-r1]').trigger('click')
  expect(recents.remove).toHaveBeenCalledWith('r1')
  await w.get('a').trigger('click')
  expect(w.emitted('open')).toHaveLength(1)
  team.view = 'a'
  await nextTick()
  expect(w.find('[data-testid=recent-r2]').exists()).toBe(false)
  team.view = ''
  team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
  const single = mount(RecentBoards, { props: { exclude: 'r1', limit: 5, testid: 'rl' }, global: { stubs } })
  expect(single.find('.lane').exists()).toBe(false)
  expect(single.find('[data-testid=recent-r1]').exists()).toBe(false)
  expect(single.find('[data-testid=recent-remove-r2]').exists()).toBe(false)
  recents.items = []
  expect(mount(RecentBoards, { global: { stubs } }).find('ul').exists()).toBe(false)
})

it('TemplateDialog applies directly on an empty board, or asks when notes exist', async () => {
  const id = TEMPLATES[0]!.id
  ;(globalThis as { __tpl?: string }).__tpl = TEMPLATES[1]!.id
  const w = mount(TemplateDialog, { global: { stubs } })
  const apply = () => w.get('[data-testid=template-apply]')
  expect(apply().attributes('disabled')).toBeDefined()
  await w.get('.pick').trigger('click')
  expect(apply().attributes('disabled')).toBeUndefined()
  await apply().trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).applyTemplate).toHaveBeenCalledWith(
    TEMPLATES[1]!.id,
    'en',
    'wipe',
  )
  expect(ui.close).toHaveBeenCalled()

  board.noteCount = 2
  board.settings = { templateId: id }
  const d = mount(TemplateDialog, { global: { stubs } })
  await nextTick()
  await d.get('.pick').trigger('click')
  await d.get('.pick').trigger('click')
  expect(d.get('[data-testid=template-apply]').attributes('disabled')).toBeDefined()
  ui.dialog = 'x'
  await nextTick()
  ui.dialog = 'template'
  await nextTick()
  await d.get('.pick').trigger('click')
  await d.get('.pick').trigger('click')
  await d.get('[data-testid=template-apply]').trigger('click')
  expect(d.find('[data-testid=template-mapping]').exists()).toBe(true)
  expect(d.find('[data-testid=template-votes-set-aside]').exists()).toBe(false)
  await d.get('[data-testid=template-migrate]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).applyTemplate).toHaveBeenLastCalledWith(
    TEMPLATES[1]!.id,
    'en',
    'migrate',
  )
  await d.get('.btn-ghost').trigger('click')
  expect(ui.close).toHaveBeenCalled()
  board.snapshot = null
  await d.vm.$nextTick()
})

it('WaitingForBoard retries on a timer and restores a file', async () => {
  vi.useFakeTimers()
  board.localCopy = null
  const w = mount(WaitingForBoard, { props: { canStart: true }, global: { stubs } })
  expect(w.get('[data-testid=waiting-local]').text()).toBe('board.waiting.local.error')
  await vi.advanceTimersByTimeAsync(20_000)
  expect(w.emitted('retry')).toHaveLength(1)
  await w.get('[data-testid=waiting-retry]').trigger('click')
  await w.get('[data-testid=waiting-profile]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('profile')
  await w.get('[data-testid=waiting-restore]').trigger('click')
  const input = w.get('[data-testid=waiting-restore-input]')
  const send = async (files: unknown[]) => {
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await vi.advanceTimersByTimeAsync(0)
  }
  await send([])
  expect(push).not.toHaveBeenCalled()
  ;(board.importBoardFile as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null).mockResolvedValueOnce(4)
  await send([{ text: async () => 'x' }])
  expect(push).toHaveBeenLastCalledWith('boardFile.invalid', 'warn')
  await send([{ text: async () => 'x' }])
  expect(push).toHaveBeenLastCalledWith('boardFile.restored:{"n":4}', 'ok')
  await w.get('[data-testid=waiting-start]').trigger('click')
  await w.get('.ok').trigger('click')
  expect(board.startBoard).toHaveBeenCalled()
  board.localCopy = 3
  expect(
    mount(WaitingForBoard, { props: { canStart: false }, global: { stubs } })
      .get('[data-testid=waiting-local]')
      .text(),
  ).toContain('some')
  board.localCopy = 0
  const none = mount(WaitingForBoard, { props: { canStart: false }, global: { stubs } })
  expect(none.get('[data-testid=waiting-local]').text()).toContain('none')
  expect(none.find('[data-testid=waiting-start]').exists()).toBe(false)
})

const reviewAgenda = () => ({
  current: 0,
  phases: [{ id: 'p1', kind: 'review', plannedMs: 600_000, actualMs: null }],
  startedAt: Date.now(),
  pausedAt: null,
  rules: true,
})
it('ReviewNudge proposes the next phase, toasts once and can be dismissed', async () => {
  vi.useFakeTimers()
  board.snapshot = { actions: [], agenda: reviewAgenda() }
  const w = mount(ReviewNudge, { global: { stubs } })
  expect(w.find('[data-testid=review-nudge-saved]').exists()).toBe(true)
  await vi.advanceTimersByTimeAsync(6000)
  expect(push).toHaveBeenCalledTimes(1)
  const action = push.mock.calls[0]![3] as { run: () => void }
  push.mockReturnValue(7)
  action.run()
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).nextPhase).toHaveBeenCalled()
  await w.get('[data-testid=review-nudge-start]').trigger('click')
  await w.get('[data-testid=review-nudge-dismiss]').trigger('click')
  expect(sessionStorage.getItem('retroboard:review-nudge:room1:p1')).toBe('1')
  expect(w.find('[data-testid=review-nudge]').exists()).toBe(false)
  const again = mount(ReviewNudge, { global: { stubs } })
  expect(again.find('[data-testid=review-nudge]').exists()).toBe(false)
})

it('ReviewNudge: waiting text, Escape and states that hide it', async () => {
  vi.useFakeTimers()
  board.access = { canSteer: false }
  board.snapshot = { actions: [], agenda: reviewAgenda() }
  const w = mount(ReviewNudge, { attachTo: document.body, global: { stubs } })
  expect(w.find('[data-testid=review-nudge-wait]').exists()).toBe(true)
  expect(w.find('[data-testid=review-nudge-start]').exists()).toBe(false)
  await vi.advanceTimersByTimeAsync(7000)
  expect(push).not.toHaveBeenCalled()
  const press = (target: EventTarget, key = 'Escape') =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  ui.dialog = 'x'
  press(document.body)
  await nextTick()
  expect(w.find('[data-testid=review-nudge]').exists()).toBe(true)
  ui.dialog = null
  press(document.body, 'a')
  const field = document.createElement('input')
  document.body.append(field)
  press(field)
  await nextTick()
  expect(w.find('[data-testid=review-nudge]').exists()).toBe(true)
  const area = document.createElement('div')
  area.setAttribute('data-writing-area', '')
  const ta = document.createElement('textarea')
  area.append(ta)
  document.body.append(area)
  press(ta)
  await nextTick()
  expect(w.find('[data-testid=review-nudge]').exists()).toBe(false)
  ui.reviewDone = true
  board.snapshot = { actions: [], agenda: { ...reviewAgenda(), current: 5 } }
  await nextTick()
  board.snapshot = null
  await nextTick()
  board.snapshot = {
    actions: [],
    agenda: { ...reviewAgenda(), phases: [{ id: 'p', kind: 'write', plannedMs: 1, actualMs: null }] },
  }
  await nextTick()
  expect(mount(ReviewNudge, { global: { stubs } }).find('[data-testid=review-nudge]').exists()).toBe(false)
})

it('ReviewNudge: Escape pressed on the document itself dismisses the card', async () => {
  ui.dialog = null
  board.snapshot = { actions: [], agenda: reviewAgenda() }
  const w = mount(ReviewNudge, { attachTo: document.body, global: { stubs } })
  expect(w.find('[data-testid=review-nudge]').exists()).toBe(true)
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await nextTick()
  expect(w.find('[data-testid=review-nudge]').exists()).toBe(false)
})

it('SyncShield runs the one useful action per state and opens the menu on long press', async () => {
  const w = mount(SyncShield, { global: { stubs } })
  await w.get('[data-testid=sync-shield]').trigger('click')
  expect(vault.syncNow).toHaveBeenCalled()
  await flushPromises()
  expect(push).toHaveBeenCalledTimes(1)
  ;(push.mock.calls[0]![3] as { run: () => void }).run()
  expect(ui.open).toHaveBeenCalledWith('sync')
  for (const [status, fn] of [
    ['allow-folder', 'requestAccess'],
    ['folder-not-found', 'chooseFolder'],
    ['sign-in-again', 'signInAgain'],
  ] as const) {
    vault.status = status
    await nextTick()
    await w.get('[data-testid=sync-shield]').trigger('click')
    expect(vault[fn]).toHaveBeenCalled()
  }
  vault.status = 'locked'
  await nextTick()
  await w.get('[data-testid=sync-shield]').trigger('click')
  vault.connected = false
  await nextTick()
  expect(w.get('[data-testid=sync-shield-state]').text()).toBe('sync.shield.off')
  await w.get('[data-testid=sync-shield]').trigger('click')
  await w.get('[data-testid=sync-menu-settings]').trigger('click')
  vault.connected = true
  vault.status = 'syncing'
  await nextTick()
  expect(w.get('[data-testid=sync-menu-now]').attributes('disabled')).toBeDefined()
  await w.get('[data-testid=sync-shield]').trigger('click')
  vault.status = 'offline'
  vault.lastSyncAt = null
  await nextTick()
  await w.get('[data-testid=sync-menu-now]').trigger('click')
  await w.get('[data-testid=sync-shield]').trigger('contextmenu')

  vi.useFakeTimers()
  const b = w.get('[data-testid=sync-shield]')
  vault.status = 'synced'
  await nextTick()
  await b.trigger('pointerdown', { pointerType: 'mouse' })
  await b.trigger('pointerdown', { pointerType: 'touch' })
  await vi.advanceTimersByTimeAsync(600)
  const calls = (vault.syncNow as ReturnType<typeof vi.fn>).mock.calls.length
  await b.trigger('click')
  expect((vault.syncNow as ReturnType<typeof vi.fn>).mock.calls.length).toBe(calls)
  await b.trigger('pointerdown', { pointerType: 'touch' })
  await b.trigger('pointerup')
  await vi.advanceTimersByTimeAsync(600)
  vault.syncNow = vi.fn(async () => {
    vault.status = 'offline'
  })
  vault.status = 'synced'
  await nextTick()
  await b.trigger('click')
  await b.trigger('click')
  await vi.advanceTimersByTimeAsync(0)
})

it('SyncNudge appears for the creator of a first board, and "Not now" is remembered', async () => {
  ;(globalThis as { __client?: boolean }).__client = true
  vi.useFakeTimers()
  vault.connected = false
  ui.dialog = null
  sessionStorage.setItem('retroboard:sync-nudge:room1', '1')
  board.snapshot = { agenda: null }
  const w = mount(SyncNudge, { global: { stubs } })
  expect(w.find('[data-testid=sync-nudge]').exists()).toBe(false)
  await vi.advanceTimersByTimeAsync(20_000)
  expect(w.find('[data-testid=sync-nudge]').exists()).toBe(true)
  await w.get('[data-testid=sync-nudge-go]').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('sync')
  expect(w.find('[data-testid=sync-nudge]').exists()).toBe(false)
  const dismissed = mount(SyncNudge, { props: { room: 'room1' }, global: { stubs } })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(dismissed.find('[data-testid=sync-nudge]').exists()).toBe(false)
  localStorage.clear()
  library.entries = [{ boardId: 'other' }]
  const later = mount(SyncNudge, { props: { room: 'room1' }, global: { stubs } })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(later.find('[data-testid=sync-nudge]').exists()).toBe(false)
  library.entries = []
  board.roomId = ''
  const none = mount(SyncNudge, { global: { stubs } })
  await vi.advanceTimersByTimeAsync(20_000)
  expect(none.find('[data-testid=sync-nudge]').exists()).toBe(false)
  board.roomId = 'room1'
  const again = mount(SyncNudge, { global: { stubs } })
  await vi.advanceTimersByTimeAsync(20_000)
  await again.get('[data-testid=sync-nudge-later]').trigger('click')
  expect(again.find('[data-testid=sync-nudge]').exists()).toBe(false)
})

it.each(['fr', 'en'] as const)('SecurityPage renders its table and sets the head (%s)', (lang) => {
  const w = mount(SecurityPage, { props: { lang }, global: { stubs } })
  expect(w.findAll('[data-testid^=security-row-]')).toHaveLength(7)
  expect(w.get('[data-testid=security-lang]').attributes('hreflang')).toBe(lang === 'fr' ? 'en' : 'fr')
  expect(head).toHaveBeenCalled()
})

it('TeamShare makes a link, copies it and imports a file', async () => {
  vi.stubGlobal('document', document)
  const w = mount(TeamShare, { props: { passphrase: 'pw' }, global: { stubs } })
  expect(w.findAll('[data-testid=team-names] li')).toHaveLength(2)
  await w.get('[data-testid=team-link-make]').trigger('click')
  await flushPromises()
  expect((w.get('[data-testid=team-link]').element as HTMLInputElement).value).toBe('https://x/#team')
  await w.get('[data-testid=team-link]').trigger('focus')
  await w.get('[data-testid=team-link-copy]').trigger('click')
  expect(copy).toHaveBeenCalled()
  await w.get('[data-testid=team-share-select]').setValue('b')
  expect(w.find('[data-testid=team-link]').exists()).toBe(false)
  await w.get('[data-testid=team-file-import]').trigger('click')
  const input = w.get('[data-testid=team-file-input]')
  const send = async (files: unknown[]) => {
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  await send([])
  expect(push).not.toHaveBeenCalled()
  unsealText.mockResolvedValueOnce(null).mockResolvedValue('{}')
  parseTeamFile.mockReturnValueOnce(null).mockReturnValue({ id: 'c', name: 'C' })
  await send([{ text: async () => 't' }])
  expect(push).toHaveBeenLastCalledWith('myData.protected.wrong', 'warn')
  await send([{ text: async () => 't' }])
  expect(push).toHaveBeenLastCalledWith('team.share.invalid', 'warn')
  await send([{ text: async () => 't' }])
  expect(push).toHaveBeenLastCalledWith('team.share.joined:{"name":"C"}', 'ok')

  team.teams = [{ id: 'a', name: 'A', emoji: 'x' }]
  const one = mount(TeamShare, { global: { stubs } })
  expect(one.find('[data-testid=team-share-select]').exists()).toBe(false)
  team.teams = []
  team.current = null
  const none = mount(TeamShare, { global: { stubs } })
  expect(none.find('[data-testid=team-names]').exists()).toBe(false)
})
