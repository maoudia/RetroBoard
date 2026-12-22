// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import QrCode from '../app/components/QrCode.vue'
import ShortcutsDialog from '../app/components/ShortcutsDialog.vue'
import TalkBanner from '../app/components/TalkBanner.vue'
import TeamJoin from '../app/components/TeamJoin.vue'
import TimerWidget from '../app/components/TimerWidget.vue'
import ToastHost from '../app/components/ToastHost.vue'
import UpgradeDialog from '../app/components/UpgradeDialog.vue'
import VoteControl from '../app/components/VoteControl.vue'
import WrapUpPopup from '../app/components/WrapUpPopup.vue'
import WritingHiddenBanner from '../app/components/WritingHiddenBanner.vue'

const teamFromHash = vi.hoisted(() => vi.fn())
const confetti = vi.hoisted(() => vi.fn())
const chime = vi.hoisted(() => vi.fn())
vi.mock('../app/utils/team-share', () => ({ teamFromHash }))
vi.mock('../app/utils/fx', () => ({ confetti }))
vi.mock('../app/utils/sound', () => ({ chime }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template:
    '<div v-if="open" class="dlg"><slot /><slot name="footer" /><button class="x" @click="$emit(\'update:open\', false)" /></div>',
}
const ConfirmDialog = {
  props: ['open', 'message'],
  emits: ['update:open', 'confirm'],
  template:
    '<div v-if="open" class="cd">{{ message }}<button class="ok" @click="$emit(\'confirm\')" /><button class="no" @click="$emit(\'update:open\', false)" /></div>',
}
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="false" /><slot :close="() => {}" /></div>',
}
const stubs = { Icon, BaseDialog, ConfirmDialog, Dropdown, AvatarBadge: true, GuideLink: true, FeedbackLinks: true }
const push = vi.fn()
const toasts = ref<unknown[]>([])
const dismiss = vi.fn()
const pause = vi.fn()
const resume = vi.fn()
const board: Record<string, unknown> = reactive({})
const ui: Record<string, unknown> = {}
const settings = { s: { shortcuts: true, sound: true } }
const move = vi.fn()
const slot = { take: vi.fn(), release: vi.fn() }
const hidden = ref(false)
const kind = ref<string | null>('retro')
const show = vi.fn()
const polite = vi.fn()
const theme = { theme: { noteColors: ['#fff'] } }

beforeEach(() => {
  vi.clearAllMocks()
  toasts.value = []
  hidden.value = false
  Object.assign(ui, { dialog: 'help', close: vi.fn(), open: vi.fn(), openExport: vi.fn() })
  Object.assign(board, {
    skew: 0,
    myKey: 'me',
    peers: [{ key: 's', hue: 40 }],
    settings: { talkMode: 'popup' },
    snapshot: null,
    access: { canSteer: true },
    locked: false,
    votesLeft: 2,
    timer: null,
    commands: {
      giveBackFloor: vi.fn(),
      endTurn: vi.fn(),
      pauseTimer: vi.fn(),
      startTimer: vi.fn(),
      resetTimer: vi.fn(),
      setChoice: vi.fn(() => ({ ok: true })),
      addVote: vi.fn(() => ({ ok: true })),
      removeVote: vi.fn(() => ({ ok: true })),
      openVotingNow: vi.fn(),
    },
    beginUpgrade: vi.fn(async () => 3),
    availability: vi.fn(() => ({ closedBy: null, canOverride: false })),
    allowed: vi.fn(() => true),
  })
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k) }),
    useRoomBoard: () => board,
    useBoardStore: () => board,
    useUiStore: () => ui,
    useSettingsStore: () => settings,
    useThemeStore: () => theme,
    useToasts: () => ({ push, toasts, dismiss, pause, resume }),
    useFreshLinkMove: () => ({ move }),
    usePopupSlot: () => slot,
    useTeamStore: () => ({ update: (f: (w: unknown) => unknown) => f({ teams: [], view: '' }) }),
    useWritingHidden: () => ({ hidden, kind, show }),
    useLiveAnnouncer: () => ({ polite }),
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
enableAutoUnmount(afterEach)
afterEach(() => {
  vi.useRealTimers()
  delete (globalThis as { __client?: boolean }).__client
})

it('QrCode encodes a link once, empty value shows nothing', async () => {
  const w = mount(QrCode, { props: { value: 'https://x.test/a', label: 'qr', size: 100 } })
  await vi.waitFor(() => expect(w.find('[data-testid=qr]').exists()).toBe(true))
  expect(w.get('svg').attributes('width')).toBe('100')
  const again = mount(QrCode, { props: { value: 'https://x.test/a', label: 'qr' } })
  await flushPromises()
  expect(again.get('svg').attributes('width')).toBe('220')
  await w.setProps({ value: '' })
  expect(w.find('svg').exists()).toBe(false)
})

it('ShortcutsDialog lists groups for a board and for poker, and closes', async () => {
  ;(globalThis as { __client?: boolean }).__client = true
  settings.s.shortcuts = false
  const w = mount(ShortcutsDialog, { global: { stubs } })
  expect(w.find('[data-testid=kbd-off]').exists()).toBe(true)
  expect(w.findAll('.grp').length).toBeGreaterThan(4)
  expect(w.text()).toContain('Enter')
  await w.get('.x').trigger('click')
  expect(ui.close).toHaveBeenCalled()
  ui.dialog = 'other'
  ;(ui.close as ReturnType<typeof vi.fn>).mockClear()
  const closedFromOutside = mount(ShortcutsDialog, { global: { stubs } })
  expect(closedFromOutside.find('.dlg').exists()).toBe(false)
  ui.dialog = 'help'
  settings.s.shortcuts = true
  board.access = { canSteer: false }
  const poker = mount(ShortcutsDialog, { props: { poker: true }, global: { stubs } })
  expect(poker.find('[data-testid=kbd-poker]').exists()).toBe(true)
  expect(poker.find('[data-testid=kbd-off]').exists()).toBe(false)
  ui.dialog = 'help'
  ;(ui.close as ReturnType<typeof vi.fn>).mockClear()
  ui.dialog = 'x'
  await poker.vm.$nextTick()
})

it('TalkBanner shows the speaker, ends turns and announces once', async () => {
  vi.useFakeTimers()
  const now = Date.now()
  const turn = { speaker: 's', label: 'Ann', startedAt: now, budgetMs: 60_000 }
  board.snapshot = { talk: { active: null } }
  const w = mount(TalkBanner, { global: { stubs } })
  board.snapshot = { talk: { active: turn } }
  await nextTick()
  expect(w.get('[data-testid=talk-time]').text()).toBe('1:00')
  expect(push).toHaveBeenCalledTimes(1)
  await w.get('[data-testid=talk-end]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).endTurn).toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(61_000)
  expect(w.get('[data-testid=talk-time]').text().startsWith('+')).toBe(true)
  expect(w.attributes('data-overtime')).toBe('true')
  expect(push).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(2000)
  expect(push).toHaveBeenCalledTimes(2)
  w.unmount()

  board.snapshot = { talk: { active: null } }
  const mine = mount(TalkBanner, { global: { stubs } })
  board.snapshot = { talk: { active: { speaker: 'me', label: null, startedAt: Date.now(), budgetMs: 1000 } } }
  await nextTick()
  await mine.get('[data-testid=talk-end]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).giveBackFloor).toHaveBeenCalled()
  board.access = { canSteer: false }
  board.snapshot = { talk: { active: turn } }
  expect(mount(TalkBanner, { global: { stubs } }).find('[data-testid=talk-end]').exists()).toBe(false)
  board.settings = { talkMode: 'off' }
  expect(mount(TalkBanner, { global: { stubs } }).find('[data-testid=talk-banner]').exists()).toBe(false)
  board.settings = null
  expect(mount(TalkBanner, { global: { stubs } }).find('[data-testid=talk-banner]').exists()).toBe(false)
  board.settings = { talkMode: 'popup' }
  push.mockClear()
  board.snapshot = { talk: { active: null } }
  mount(TalkBanner, { global: { stubs } })
  board.snapshot = { talk: { active: { ...turn, startedAt: Date.now() - 999_999 } } }
  await nextTick()
  expect(push).toHaveBeenCalledWith('talk.timeUp:{"name":"Ann"}', 'warn', 6000)
})

it('TeamJoin asks, joins and clears the hash; an invalid link warns', async () => {
  teamFromHash.mockResolvedValue({ id: 't', name: 'Crew', emoji: 'x', templates: [] })
  const w = mount(TeamJoin, { global: { stubs } })
  await flushPromises()
  expect(w.get('.cd').text()).toContain('Crew')
  await w.get('.ok').trigger('click')
  expect(push).toHaveBeenCalledWith('team.share.joined:{"name":"Crew"}', 'ok')
  await flushPromises()
  teamFromHash.mockResolvedValue(null)
  const bad = mount(TeamJoin, { global: { stubs } })
  await flushPromises()
  expect(push).toHaveBeenCalledWith('team.share.invalid', 'warn')
  expect(bad.find('.cd').exists()).toBe(false)
  teamFromHash.mockResolvedValue({ id: 't', name: 'Crew', emoji: 'x', templates: [] })
  const cancel = mount(TeamJoin, { global: { stubs } })
  await flushPromises()
  await cancel.get('.no').trigger('click')
  expect(cancel.find('.cd').exists()).toBe(false)
  ;(cancel.vm as unknown as { $: { setupState: { join: () => void } } }).$.setupState.join()
})

it('TimerWidget shows the clock, toggles, resets and celebrates the end', async () => {
  vi.useFakeTimers()
  const now = Date.now()
  board.timer = { running: true, endsAt: now + 1000, remaining: 0, length: 5000 }
  const w = mount(TimerWidget, { global: { stubs } })
  expect(w.get('[data-testid=clock]').text()).toBe('0:01')
  await w.get('[data-testid=timer-toggle]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).pauseTimer).toHaveBeenCalled()
  await w.get('.dd-item').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).resetTimer).toHaveBeenCalled()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 10,
    height: 10,
  } as DOMRect)
  await vi.advanceTimersByTimeAsync(1500)
  expect(chime).toHaveBeenCalledTimes(1)
  expect(confetti).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1000)
  expect(chime).toHaveBeenCalledTimes(1)
  w.unmount()

  board.timer = { running: false, endsAt: 0, remaining: 61_000, length: 120_000 }
  board.access = { canSteer: false }
  const paused = mount(TimerWidget, { global: { stubs } })
  expect(paused.get('[data-testid=clock]').text()).toBe('1:01')
  expect(paused.get('[data-testid=timer-toggle]').attributes('disabled')).toBeDefined()
  board.access = { canSteer: true }
  const p2 = mount(TimerWidget, { global: { stubs } })
  await p2.get('[data-testid=timer-toggle]').trigger('click')
  expect((board.commands as Record<string, ReturnType<typeof vi.fn>>).startTimer).toHaveBeenCalled()
  board.timer = null
  expect(mount(TimerWidget, { global: { stubs } }).get('[data-testid=clock]').text()).toBe('0:00')
  settings.s.sound = false
  board.timer = { running: true, endsAt: Date.now() + 100, remaining: 0, length: 1000 }
  const quiet = mount(TimerWidget, { global: { stubs } })
  await vi.advanceTimersByTimeAsync(600)
  expect(chime).toHaveBeenCalledTimes(1)
  quiet.unmount()
  settings.s.sound = true
  vi.restoreAllMocks()
})

it('ToastHost renders toasts, runs actions and dismisses', async () => {
  const run = vi.fn()
  toasts.value = [
    { id: 1, tone: 'warn', text: 'W', ms: 100 },
    { id: 2, tone: 'ok', text: 'O', ms: 100, action: { label: 'Undo', testid: 'undo', run } },
  ]
  const w = mount(ToastHost, { global: { stubs: { Icon, TransitionGroup: false } } })
  expect(w.findAll('.toast')).toHaveLength(2)
  expect(w.findAll('.toast')[0]!.attributes('role')).toBe('alert')
  await w.get('[data-testid=undo]').trigger('click')
  expect(run).toHaveBeenCalled()
  expect(dismiss).toHaveBeenCalledWith(2)
  await w.findAll('.x')[0]!.trigger('click')
  expect(dismiss).toHaveBeenCalledWith(1)
  const first = w.findAll('.toast')[0]!
  await first.trigger('pointerenter')
  await first.trigger('pointerleave')
  await first.trigger('focusin')
  await first.trigger('focusout')
  expect(pause).toHaveBeenCalledTimes(2)
  expect(resume).toHaveBeenCalledTimes(2)
})

it('UpgradeDialog counts who follows and upgrades', async () => {
  const w = mount(UpgradeDialog, {
    props: { open: false, 'onUpdate:open': (v: boolean) => w.setProps({ open: v }) },
    global: { stubs },
  })
  await w.setProps({ open: true })
  await flushPromises()
  expect(w.get('[data-testid=upgrade-reach]').text()).toContain('upgrade.reach')
  move.mockImplementation(async (build: (c: unknown) => unknown) => {
    build({ roomId: 'r', roomKey: 'k' })
    return true
  })
  await w.get('[data-testid=upgrade-confirm]').trigger('click')
  await flushPromises()
  expect(w.emitted('update:open')?.[0]).toEqual([false])
  await w.setProps({ open: true })
  await flushPromises()
  move.mockResolvedValue(false)
  await w.get('[data-testid=upgrade-confirm]').trigger('click')
  await flushPromises()
  expect(push).toHaveBeenCalledWith('upgrade.failed', 'warn')
  await w.get('.btn-ghost').trigger('click')
  await w.setProps({ open: true })
  await w.get('.x').trigger('click')
  board.beginUpgrade = vi.fn(async () => 0)
  await w.setProps({ open: false })
  await w.setProps({ open: true })
  await flushPromises()
  expect(w.get('[data-testid=upgrade-reach]').text()).toBe('upgrade.reach.none')
})

it('WrapUpPopup ticks from the board, opens the report and takes the slot', async () => {
  board.snapshot = { actions: [], roti: null }
  const host = document.createElement('div')
  document.body.append(host)
  const w = mount(WrapUpPopup, { attachTo: host, global: { stubs } })
  await nextTick()
  expect(slot.take).toHaveBeenCalledWith('wrap-up')
  expect(w.findAll('li')).toHaveLength(4)
  await w.get('[data-testid=wrap-up-report]').trigger('click')
  expect(ui.openExport).toHaveBeenCalledWith('report')
  await w.get('[data-testid=wrap-up-later]').trigger('click')
  await w.trigger('keydown', { key: 'Escape' })
  expect(w.emitted('close')?.length).toBeGreaterThanOrEqual(2)
  w.unmount()
  expect(slot.release).toHaveBeenCalled()

  board.snapshot = null
  const input = document.createElement('input')
  host.append(input)
  input.focus()
  const typing = mount(WrapUpPopup, { attachTo: host, global: { stubs } })
  await nextTick()
  expect(typing.findAll('li')).toHaveLength(0)
  expect(document.activeElement).toBe(input)
  typing.unmount()
  host.remove()
})

it('WritingHiddenBanner announces, focuses the button and shows again', async () => {
  vi.useFakeTimers()
  const w = mount(WritingHiddenBanner, { attachTo: document.body, global: { stubs } })
  expect(w.find('[data-testid=writing-hidden]').exists()).toBe(false)
  const area = document.createElement('div')
  area.setAttribute('data-writing-area', '')
  const field = document.createElement('input')
  area.append(field)
  document.body.append(area)
  field.focus()
  hidden.value = true
  await nextTick()
  await nextTick()
  await vi.advanceTimersByTimeAsync(5000)
  expect(polite).toHaveBeenCalledTimes(1)
  await w.get('[data-testid=writing-hidden-show]').trigger('click')
  expect(show).toHaveBeenCalled()
  hidden.value = false
  await nextTick()
  hidden.value = true
  field.blur()
  document.body.focus()
  await nextTick()
  await vi.advanceTimersByTimeAsync(5000)
  kind.value = null
  w.unmount()
  area.remove()
})

const props = { kind: 'note' as const, id: 'n1', votes: 1, myVotes: 0, label: 'Idea' }
const cmds = () => board.commands as Record<string, ReturnType<typeof vi.fn>>
it('VoteControl: single vote toggles, multi votes add and take back', async () => {
  board.snapshot = { settings: {}, agenda: null }
  board.settings = { maxVotesPerItem: 1 }
  const w = mount(VoteControl, { props, global: { stubs } })
  await w.get('[data-testid=vote-n1]').trigger('click')
  expect(cmds().addVote).toHaveBeenCalledWith('note', 'n1')
  await w.setProps({ myVotes: 1, votes: 2 })
  await nextTick()
  await w.get('[data-testid=vote-n1]').trigger('click')
  expect(cmds().removeVote).toHaveBeenCalled()
  await w.get('[data-testid=vote-n1] .thumb').trigger('animationend')
  await w.setProps({ votes: 1 })
  await w.setProps({ votes: null })
  await nextTick()

  board.settings = { maxVotesPerItem: 3 }
  const m = mount(VoteControl, { props: { ...props, myVotes: 2 }, global: { stubs } })
  await m.get('[data-testid=unvote-n1]').trigger('click')
  expect(cmds().removeVote).toHaveBeenCalledTimes(2)
  expect(m.get('[data-testid=my-votes-n1]').findAll('i')).toHaveLength(2)

  cmds().addVote.mockReturnValue({ ok: false, error: 'budget' })
  await m.get('[data-testid=vote-n1]').trigger('click')
  cmds().addVote.mockReturnValue({ ok: false, error: 'offline' })
  await m.get('[data-testid=vote-n1]').trigger('click')
  expect(push).toHaveBeenCalledTimes(1)

  board.settings = { maxVotesPerItem: 1, votingClosed: true }
  const closed = mount(VoteControl, { props, global: { stubs } })
  await closed.get('[data-testid=vote-n1]').trigger('click')
  expect(push).toHaveBeenCalledTimes(2)
  board.allowed = vi.fn(() => false)
  expect(mount(VoteControl, { props, global: { stubs } }).find('[data-testid=votes-n1]').exists()).toBe(false)
})

it('VoteControl: up/down, gated and overridden states', async () => {
  board.snapshot = { settings: {}, agenda: null }
  board.settings = { voteStyle: 'updown' }
  const ud = mount(VoteControl, { props: { ...props, ups: 2, downs: 0, myChoice: 'up', votes: 2 }, global: { stubs } })
  await ud.get('[data-testid=up-n1]').trigger('click')
  expect(cmds().setChoice).toHaveBeenCalledWith('note', 'n1', null)
  await ud.get('[data-testid=down-n1]').trigger('click')
  expect(cmds().setChoice).toHaveBeenLastCalledWith('note', 'n1', 'down')
  expect(ud.get('[data-testid=score-n1]').text()).toBe('+2')
  board.settings = { voteStyle: 'updown', votingClosed: true }
  const udClosed = mount(VoteControl, { props: { ...props, votes: -1 }, global: { stubs } })
  await udClosed.get('[data-testid=up-n1]').trigger('click')
  expect(push).toHaveBeenCalledTimes(1)
  expect(udClosed.get('[data-testid=score-n1]').text()).toBe('-1')

  board.availability = vi.fn(() => ({ closedBy: 'write', canOverride: true }))
  const gated = mount(VoteControl, { props, global: { stubs } })
  expect(gated.find('[data-testid=gated-vote-n1]').exists()).toBe(true)
  await gated.get('[data-testid=open-voting-n1]').trigger('click')
  expect(cmds().openVotingNow).toHaveBeenCalledWith(true)
  board.availability = vi.fn(() => ({ closedBy: 'write', canOverride: false }))
  expect(mount(VoteControl, { props, global: { stubs } }).find('[data-testid=open-voting-n1]').exists()).toBe(false)

  board.availability = vi.fn(() => ({ closedBy: null, canOverride: false }))
  board.settings = {}
  board.snapshot = {
    settings: {},
    agenda: { current: 0, phases: [{ kind: 'write' }], rules: true, voteOpen: true },
  }
  const over = mount(VoteControl, { props, global: { stubs } })
  await over.get('[data-testid=close-voting-n1]').trigger('click')
  expect(cmds().openVotingNow).toHaveBeenLastCalledWith(false)
})
