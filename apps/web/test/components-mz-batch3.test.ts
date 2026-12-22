// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { THEMES } from '@retroboard/themes'
import PersonaPicker from '../app/components/PersonaPicker.vue'
import ProfileButton from '../app/components/ProfileButton.vue'
import RemoveDialog from '../app/components/RemoveDialog.vue'
import RenameDialog from '../app/components/RenameDialog.vue'
import RevealCountdown from '../app/components/RevealCountdown.vue'
import RotiVote from '../app/components/RotiVote.vue'
import TalkQueue from '../app/components/TalkQueue.vue'
import TeamSwitcher from '../app/components/TeamSwitcher.vue'
import ThemePicker from '../app/components/ThemePicker.vue'
import ToggleSwitch from '../app/components/ToggleSwitch.vue'
import { themeText } from '../app/utils/themeText'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
const stubs = { Icon, BaseDialog, CheckPill: true, Teleport: true }
const push = vi.fn()
const board: Record<string, unknown> = {}
const team: Record<string, unknown> = {}
const ui = { open: vi.fn() }
const identity = { name: '' }
const settings = { s: { avatarHue: 120, persona: '' } }
const gravatar = ref<string | null>(null)
const drafts = { count: 0 }
const publish = vi.fn()
const sendRole = vi.fn()
const move = vi.fn()
const roomTools = ref<unknown>(null)

beforeEach(() => {
  for (const m of [push, ui.open, publish, sendRole, move]) m.mockClear()
  Object.assign(board, {
    snapshot: null,
    settings: null,
    myKey: 'me',
    skew: 0,
    access: { canSteer: true },
    commands: {
      setRoti: vi.fn(() => ({ ok: true })),
      raiseHand: vi.fn(),
      lowerHand: vi.fn(),
      passMic: vi.fn(),
    },
    beginMove: vi.fn(() => 2),
    sendRole: vi.fn(),
  })
  Object.assign(team, { teams: [], view: '', switchTo: vi.fn() })
  roomTools.value = null
  gravatar.value = null
  drafts.count = 0
  identity.name = ''
  const globals: Record<string, unknown> = {
    useT: () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k) }),
    useBoardStore: () => board,
    useTeamStore: () => team,
    useUiStore: () => ui,
    useIdentityStore: () => identity,
    useSettingsStore: () => settings,
    useGravatar: () => ({ src: gravatar }),
    useDraftsStore: () => drafts,
    usePublish: () => ({ publish }),
    useToasts: () => ({ push }),
    useRoomBoard: () => ({ sendRole }),
    useFreshLinkMove: () => ({ move }),
    roomTools,
    themeText,
    faceOf: (n: string) => (n ? { kind: 'initial', text: 'A' } : { kind: 'icon', icon: 'lucide:x' }),
    ref,
    computed,
    watch,
    nextTick,
    onMounted,
    onBeforeUnmount,
  }
  for (const [k, v] of Object.entries(globals)) vi.stubGlobal(k, v)
})
afterEach(() => vi.useRealTimers())

it('ToggleSwitch renders label, icon and forwards the flip', async () => {
  const w = mount(ToggleSwitch, {
    props: { label: 'L', icon: 'lucide:x', modelValue: false },
    global: { stubs: { Icon } },
  })
  expect(w.text()).toContain('L')
  expect(w.find('[data-icon="lucide:x"]').exists()).toBe(true)
  await w.get('button').trigger('click')
  expect(w.emitted('update:modelValue')?.[0]).toEqual([true])
  expect(
    mount(ToggleSwitch, { props: { label: 'N' } })
      .find('[data-icon]')
      .exists(),
  ).toBe(false)
})

it('ThemePicker lists themes and emits the chosen one', async () => {
  const w = mount(ThemePicker, { props: { modelValue: THEMES[0]!.id }, global: { mocks: { themeText } } })
  const first = w.get(`[data-testid="theme-${THEMES[0]!.id}"]`)
  expect(first.attributes('aria-checked')).toBe('true')
  const other = w.get(`[data-testid="theme-${THEMES[1]!.id}"]`)
  await other.trigger('click')
  expect(w.emitted('update:modelValue')?.[0]).toEqual([THEMES[1]!.id])
})

it('TeamSwitcher shows from two teams and switches', async () => {
  expect(mount(TeamSwitcher).find('[data-testid=team-switcher]').exists()).toBe(false)
  team.teams = [
    { id: 'a', name: 'A', emoji: 'x' },
    { id: 'b', name: 'B', emoji: 'y' },
  ]
  team.view = 'a'
  const w = mount(TeamSwitcher)
  expect(w.get('[data-testid=team-switch-a]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-testid=team-switch-b]').trigger('click')
  expect(team.switchTo).toHaveBeenCalledWith('b')
  await w.get('[data-testid=team-switch-all]').trigger('click')
  expect(team.view).toBe('')
})

it('RotiVote rates and warns on failure', async () => {
  board.snapshot = { roti: { mine: 3 } }
  const w = mount(RotiVote)
  expect(w.get('[data-testid=roti-3]').attributes('aria-pressed')).toBe('true')
  expect(w.find('[data-testid=roti-mine]').exists()).toBe(true)
  await w.get('[data-testid=roti-2]').trigger('click')
  expect(board.commands.setRoti).toHaveBeenCalledWith(2)
  expect(push).not.toHaveBeenCalled()
  board.commands.setRoti.mockReturnValue({ ok: false, error: 'offline' })
  await w.get('[data-testid=roti-1]').trigger('click')
  expect(push).toHaveBeenLastCalledWith('board.connecting', 'warn')
  board.commands.setRoti.mockReturnValue({ ok: false, error: 'locked' })
  await w.get('[data-testid=roti-1]').trigger('click')
  expect(push).toHaveBeenCalledTimes(2)
  board.snapshot = null
  expect(mount(RotiVote).find('[data-testid=roti-mine]').exists()).toBe(false)
})

it('RenameDialog fills the name on open, saves trimmed and closes', async () => {
  const w = mount(RenameDialog, { props: { open: false, name: null }, global: { stubs } })
  await w.setProps({ open: true, name: ' Bob ' })
  const input = w.get('[data-testid=rename-input]')
  expect((input.element as HTMLInputElement).value).toBe(' Bob ')
  await w.get('form').trigger('submit')
  expect(w.emitted('save')?.[0]).toEqual(['Bob'])
  expect(w.emitted('update:open')?.[0]).toEqual([false])
  await w.get('.btn-ghost').trigger('click')
  expect(w.emitted('update:open')).toHaveLength(2)
  await w.setProps({ open: false })
  await w.setProps({ open: true, name: null })
  expect((w.get('[data-testid=rename-input]').element as HTMLInputElement).value).toBe('')
})

it('PersonaPicker picks a persona or auto', async () => {
  const w = mount(PersonaPicker, { props: { modelValue: '', hue: 10, name: 'n' }, global: { stubs: { Icon } } })
  await w.get('[data-testid=persona-auto]').trigger('click')
  expect(w.emitted('update:modelValue')?.[0]).toEqual([''])
  const first = w.findAll('button.p:not(.auto)')[0]!
  await first.trigger('click')
  const id = w.emitted('update:modelValue')![1]![0] as string
  expect(id).not.toBe('')
  await w.setProps({ modelValue: id })
  expect(w.get(`[data-testid=persona-${id}]`).attributes('aria-checked')).toBe('true')
})

it('ProfileButton shows face, then the picture, and opens the profile', async () => {
  const w = mount(ProfileButton, { global: { stubs: { Icon } } })
  await nextTick()
  expect(w.find('[data-icon="lucide:x"]').exists()).toBe(true)
  identity.name = 'a'
  const named = mount(ProfileButton, { global: { stubs: { Icon } } })
  await nextTick()
  expect(named.get('span').text()).toBe('A')
  gravatar.value = 'http://x/p.png'
  const pic = mount(ProfileButton, { global: { stubs: { Icon } } })
  await nextTick()
  expect(pic.find('[data-testid=avatar-picture]').exists()).toBe(true)
  await pic.get('button').trigger('click')
  expect(ui.open).toHaveBeenCalledWith('profile')
})

it('TalkQueue raises, lowers and passes the mic', async () => {
  expect(mount(TalkQueue, { global: { stubs } }).find('[data-testid=talk-queue]').exists()).toBe(false)
  board.settings = { talkMode: 'queue' }
  board.snapshot = { talk: { queue: [{ speaker: 'x', label: 'Xa' }, { speaker: 'y' }], active: null } }
  const w = mount(TalkQueue, { global: { stubs } })
  expect(w.findAll('li')).toHaveLength(2)
  await w.get('[data-testid=talk-raise]').trigger('click')
  expect(board.commands.raiseHand).toHaveBeenCalled()
  await w.get('[data-testid=talk-pass]').trigger('click')
  expect(board.commands.passMic).toHaveBeenCalled()
  board.snapshot = { talk: { queue: [{ speaker: 'me' }], active: { speaker: 'z' } } }
  const mine = mount(TalkQueue, { global: { stubs } })
  await mine.get('[data-testid=talk-raise]').trigger('click')
  expect(board.commands.lowerHand).toHaveBeenCalled()
  board.snapshot = { talk: { queue: [], active: { speaker: 'me' } } }
  expect(mount(TalkQueue, { global: { stubs } }).find('[data-testid=talk-queue]').exists()).toBe(false)
  board.access = { canSteer: false }
  board.snapshot = { talk: { queue: [{ speaker: 'x' }], active: null } }
  expect(mount(TalkQueue, { global: { stubs } }).find('[data-testid=talk-pass]').exists()).toBe(false)
})

it('RevealCountdown counts down and publishes drafts at the deadline', async () => {
  vi.useFakeTimers()
  const start = Date.now()
  board.snapshot = { reveal: { endsAt: start + 2000 } }
  drafts.count = 1
  const w = mount(RevealCountdown, { global: { stubs } })
  await nextTick()
  expect(w.find('[data-testid=reveal-countdown]').exists()).toBe(true)
  await vi.advanceTimersByTimeAsync(2500)
  expect(publish).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1000)
  expect(publish).toHaveBeenCalledTimes(1)
  w.unmount()

  // over long ago (reload): nothing
  board.snapshot = { reveal: { endsAt: Date.now() - 60_000 } }
  const old = mount(RevealCountdown, { global: { stubs } })
  await vi.advanceTimersByTimeAsync(500)
  expect(publish).toHaveBeenCalledTimes(1)
  old.unmount()

  // no drafts: nothing to publish
  drafts.count = 0
  board.snapshot = { reveal: { endsAt: Date.now() + 500 } }
  const none = mount(RevealCountdown, { global: { stubs } })
  await vi.advanceTimersByTimeAsync(1500)
  expect(publish).toHaveBeenCalledTimes(1)
  none.unmount()
  board.snapshot = null
  mount(RevealCountdown, { global: { stubs } })
})

it('RemoveDialog removes only, or moves the team', async () => {
  const peer = { key: 'k', name: 'P' }
  const closed = mount(RemoveDialog, { props: { peer: null }, global: { stubs } })
  expect(closed.find('.dlg').exists()).toBe(false)
  sendRole.mockReturnValue(true)
  const w = mount(RemoveDialog, { props: { peer }, global: { stubs } })
  expect(w.get('[data-testid=remove-reach]').text()).toContain('remove.move.count')
  await w.get('[data-testid=remove-only]').trigger('click')
  expect(sendRole).toHaveBeenCalledWith('participant.remove', 'k')
  expect(w.emitted('close')).toHaveLength(1)
  sendRole.mockReturnValue(false)
  await w.get('[data-testid=remove-only]').trigger('click')
  expect(push).toHaveBeenCalledWith('roles.failed', 'warn')

  move.mockImplementation(async (build: (c: unknown) => unknown, _k: string, send: () => void) => {
    build({ roomId: 'r', roomKey: 'k', pq: true })
    send()
    return true
  })
  await w.get('[data-testid=remove-move]').trigger('click')
  await vi.waitFor(() => expect(w.emitted('close')).toHaveLength(3))
  expect(board.sendRole).toHaveBeenCalledWith('participant.remove', 'k')
  move.mockResolvedValue(false)
  await w.get('[data-testid=remove-move]').trigger('click')
  await vi.waitFor(() => expect(push).toHaveBeenCalledWith('remove.failed', 'warn'))

  board.beginMove.mockReturnValue(0)
  const none = mount(RemoveDialog, { props: { peer: { key: 'q' } }, global: { stubs } })
  expect(none.get('[data-testid=remove-reach]').text()).toBe('remove.move.none')
  await none.setProps({ peer: { key: '' } })
  await none.get('[data-testid=remove-move]').trigger('click')
  expect(move).toHaveBeenCalledTimes(2)
  roomTools.value = {}
  const room = mount(RemoveDialog, { props: { peer }, global: { stubs } })
  expect(room.find('[data-testid=remove-move]').exists()).toBe(false)
})
