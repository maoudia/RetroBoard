// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { nuxtEnv } from './nuxt-env'

const { fresh } = await nuxtEnv()
const navigateTo = vi.fn()
vi.stubGlobal('navigateTo', navigateTo)
const polite = vi.fn()
const vault = { set: vi.fn(async () => undefined) }
const team = reactive({
  ws: { teams: [] as unknown[] },
  current: undefined as { id: string } | undefined,
  defaultsOf: vi.fn((_id: string): { pokerDeck?: string } | undefined => undefined),
  ensureTeam: vi.fn(() => ({ id: 't1' })),
  assign: vi.fn(),
  remember: vi.fn(),
  update: vi.fn((f: (w: { teams: unknown[] }) => unknown) => f({ teams: [] })),
})
const settings = reactive({ s: { uiMode: 'advanced', ambient: false } as Record<string, unknown>, patch: vi.fn() })
const theme = reactive({ themeId: 'paper', use: vi.fn() })
const identity = { load: vi.fn() }
vi.stubGlobal('useTeamStore', () => team)
vi.stubGlobal('useLiveAnnouncer', () => ({ polite }))
vi.stubGlobal('useIdentityStore', () => identity)
vi.stubGlobal('useNuxtApp', () => ({ $ports: { vault } }))
vi.stubGlobal('useThemeStore', () => theme)
vi.stubGlobal('useSettingsStore', () => settings)
vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
const PokerStart = (await import('../app/components/poker/PokerStart.vue')).default

const Gallery = defineComponent({
  name: 'DeckGallery',
  props: ['choices', 'chosenId', 'cards'],
  emits: ['choose', 'make', 'all', 'toggle'],
  setup:
    (_p, { emit }) =>
    () =>
      h('div', { class: 'gallery' }, [
        h('button', { class: 'pick-last', onClick: () => emit('choose', _p.choices.at(-1)) }),
        h('button', { class: 'pick-first', onClick: () => emit('choose', _p.choices[0]) }),
        h('button', { class: 'make', onClick: () => emit('make') }),
        h('button', { class: 'all', onClick: () => emit('all') }),
        h('button', { class: 'toggle', onClick: () => emit('toggle', '☕') }),
      ]),
})
const Builder = defineComponent({
  name: 'DeckBuilder',
  props: ['open', 'initial'],
  emits: ['use', 'update:open'],
  setup:
    (p, { emit }) =>
    () =>
      h('div', [
        h(
          'button',
          { class: 'use-built', onClick: () => emit('use', { cards: ['1', '2'], look: 'plain', name: 'Mine' }) },
          JSON.stringify(p.initial),
        ),
        h('button', { class: 'builder-close', onClick: () => emit('update:open', false) }),
      ]),
})
const Sheet = defineComponent({
  name: 'DeckSheet',
  props: ['open', 'choices'],
  emits: ['use', 'update:open'],
  setup:
    (p, { emit }) =>
    () =>
      h('div', [
        h('button', { class: 'sheet-use', onClick: () => emit('use', p.choices[1]) }),
        h('button', { class: 'sheet-close', onClick: () => emit('update:open', false) }),
      ]),
})
const Step = defineComponent({
  name: 'PokerStep',
  emits: ['submit'],
  setup:
    (_p, { emit, slots }) =>
    () =>
      h('form', { onSubmit: (e: Event) => (e.preventDefault(), emit('submit')) }, [slots.default?.(), slots.foot?.()]),
})
const Confirm = defineComponent({
  name: 'ConfirmDialog',
  props: ['open'],
  emits: ['confirm', 'update:open'],
  setup:
    (p, { emit }) =>
    () =>
      h('div', { class: 'confirm', 'data-open': String(p.open) }, [
        h('button', { class: 'ok', onClick: () => emit('confirm') }),
        h('button', { class: 'dismiss', onClick: () => emit('update:open', false) }),
      ]),
})
const Toggle = defineComponent({
  name: 'ToggleSwitch',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit, attrs }) =>
    () =>
      h('button', {
        class: 'toggle-sw',
        'data-testid': attrs['data-testid'],
        onClick: () => emit('update:modelValue', !p.modelValue),
      }),
})
const Passcode = defineComponent({
  name: 'PasscodeField',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit }) =>
    () =>
      h('input', {
        class: 'pass',
        value: p.modelValue,
        onInput: (e: Event) => emit('update:modelValue', (e.target as HTMLInputElement).value),
      }),
})
const Picker = defineComponent({
  name: 'ThemePicker',
  emits: ['update:modelValue'],
  setup:
    (_p, { emit }) =>
    () =>
      h('button', { class: 'theme-pick', onClick: () => emit('update:modelValue', 'ocean') }),
})
const Velocity = defineComponent({
  name: 'VelocityField',
  emits: ['update:modelValue'],
  setup:
    (_p, { emit }) =>
    () =>
      h('button', {
        class: 'velocity',
        onClick: () => emit('update:modelValue', { pointsPerDay: 1.7, enabled: true }),
      }),
})
const stubs = {
  VelocityField: Velocity,
  DeckGallery: Gallery,
  DeckBuilder: Builder,
  DeckSheet: Sheet,
  PokerStep: Step,
  ConfirmDialog: Confirm,
  ToggleSwitch: Toggle,
  PasscodeField: Passcode,
  ThemePicker: Picker,
  BetaTag: true,
  KindSwitch: true,
  Icon: true,
}
const mnt = () => mount(PokerStart, { global: { stubs } })
const init = (id: string) => JSON.parse(sessionStorage.getItem(`retroboard:init:${id}`)!)
const roomOf = () => {
  const hash = (navigateTo.mock.calls.at(-1)![0] as { hash: string }).hash
  return { hash, id: (team.assign.mock.calls.at(-1) as string[])[0]! }
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  fresh()
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  team.current = undefined
  team.defaultsOf.mockReturnValue(undefined)
  settings.s.uiMode = 'advanced'
})

it('starts a room on the default deck and hands it to the room page', async () => {
  const w = mnt()
  expect(identity.load).toHaveBeenCalled()
  await w.get('form').trigger('submit')
  await flushPromises()
  const { hash, id } = roomOf()
  expect(navigateTo).toHaveBeenCalledWith(expect.objectContaining({ path: '/poker/room' }))
  expect(hash.startsWith('#')).toBe(true)
  const stored = init(id)
  expect(stored.kind).toBe('poker')
  expect(stored.themeId).toBe('paper')
  expect(stored.deckName).toBeUndefined()
  expect(stored.everyone).toBeUndefined()
  expect(sessionStorage.length).toBe(2)
  expect(team.remember).toHaveBeenCalledWith('t1', { pokerDeck: 'fibonacci' })
  expect(vault.set).not.toHaveBeenCalled()
})

it('chooses decks from the gallery and the sheet, toggles a special and builds one', async () => {
  const w = mnt()
  await w.get('.pick-last').trigger('click')
  await w.get('.pick-first').trigger('click')
  expect(polite).toHaveBeenCalledTimes(2)
  await w.get('.sheet-use').trigger('click')
  await w.get('.toggle').trigger('click')
  await w.get('.make').trigger('click')
  await w.get('.all').trigger('click')
  await w.get('.sheet-close').trigger('click')
  await w.get('.builder-close').trigger('click')
  await w.get('.toggle').trigger('click')
  await w.get('.use-built').trigger('click')
  expect(JSON.parse(w.get('.use-built').text()).name).toBe('Mine')
  await w.get('form').trigger('submit')
  await flushPromises()
  const stored = init(roomOf().id)
  expect(stored.deck).toEqual(['1', '2'])
  expect(stored.deckName).toBe('Mine')
  expect(team.remember).not.toHaveBeenCalled()
  await w.get('.toggle').trigger('click')
  expect(w.get('.use-built').text()).toContain('"name":"Mine"')
})

it('names a team deck, starts on the default deck of the team and shows the deck made here', async () => {
  const saved = { id: 'd1', name: 'Team deck', cards: ['1', '3'], look: 'plain' }
  team.current = { id: 't1' }
  team.ws = { teams: [{ id: 't1', decks: [saved] }] }
  team.defaultsOf.mockReturnValue({ pokerDeck: 'unknown-id' })
  const w = mnt()
  expect(polite).not.toHaveBeenCalled()
  team.defaultsOf.mockReturnValue({ pokerDeck: 'fibonacci' })
  mnt()
  expect(polite).toHaveBeenCalledTimes(1)
  await w.get('.pick-last').trigger('click')
  expect(polite).toHaveBeenCalledTimes(2)
  await w.get('.use-built').trigger('click')
  await w.get('.pick-first').trigger('click')
  await w.get('.toggle').trigger('click')
  await w.get('.toggle').trigger('click')
})

it('keeps the passcode in the vault, asks before an open room, and survives broken storage', async () => {
  const w = mnt()
  const protect = w.get('[data-testid="poker-protect"]')
  await protect.trigger('click')
  expect(w.find('.pass').exists()).toBe(true)
  await w.get('form').trigger('submit')
  expect(w.get('.confirm').attributes('data-open')).toBe('true')
  expect(navigateTo).not.toHaveBeenCalled()
  await w.get('.dismiss').trigger('click')
  expect(w.get('.confirm').attributes('data-open')).toBe('false')
  await w.get('form').trigger('submit')
  await w.get('.ok').trigger('click')
  await flushPromises()
  expect(navigateTo).toHaveBeenCalledOnce()
  expect(vault.set).not.toHaveBeenCalled()
  await w.get('.pass').setValue('  ')
  await w.get('.pass').setValue('open sesame')
  vault.set.mockRejectedValueOnce(new Error('sealed'))
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  team.ensureTeam.mockImplementationOnce(() => {
    throw new Error('no workspace')
  })
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(vault.set).toHaveBeenCalledWith(expect.any(String), 'open sesame')
  expect(navigateTo).toHaveBeenCalledTimes(2)
  set.mockRestore()
  await protect.trigger('click')
  expect(w.find('.pass').exists()).toBe(false)
  await protect.trigger('click')
  expect((w.get('.pass').element as HTMLInputElement).value).toBe('')
})

it('offers the advanced switches only in advanced mode and writes the choices into the hand-off', async () => {
  const w = mnt()
  await w.get('[data-testid="poker-start-everyone"]').trigger('click')
  await w.get('[data-testid="poker-plain"]').trigger('click')
  await w.get('[data-testid="setup-ambient"]').trigger('click')
  expect(settings.patch).toHaveBeenCalledWith({ ambient: true })
  await w.get('.theme-pick').trigger('click')
  expect(theme.use).toHaveBeenCalledWith('ocean', false)
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(init(roomOf().id).everyone).toBe(true)
  settings.s.uiMode = 'simple'
  const s = mnt()
  expect(s.find('[data-testid="poker-start-everyone"]').exists()).toBe(false)
  expect(s.find('[data-testid="setup-ambient"]').exists()).toBe(false)
})

it('hands the velocity of the field to the room and remembers it for the team', async () => {
  const w = mnt()
  await w.get('.velocity').trigger('click')
  await w.get('form').trigger('submit')
  await flushPromises()
  expect(init(roomOf().id).velocity).toEqual({ pointsPerDay: 1.7, enabled: true })
  expect(team.update).toHaveBeenCalled()
})

it('is a brand page until a mood is chosen, then previews that mood', async () => {
  const w = mount(PokerStart, { global: { stubs: { ...stubs, BrandSky: { template: '<i class="sky" />' } } } })
  expect(w.find('.sky').exists()).toBe(true)
  await w.find('.theme-pick').trigger('click')
  expect(theme.use).toHaveBeenLastCalledWith('ocean', false)
  expect(w.find('.sky').exists()).toBe(false)
})
