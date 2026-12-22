// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive } from 'vue'
import { DEFAULT_VOTE_LIMIT, LIMITS, planCap, TEMPLATES } from '@retroboard/domain'
import { type Loose, nuxtEnv } from './nuxt-env'

await nuxtEnv()
const settings = reactive({
  s: { uiMode: 'advanced', announcePublish: false, ambient: false } as Record<string, unknown>,
  patch: vi.fn(),
})
const recents = reactive({ items: [] as { title: string }[] })
const agent = reactive({ setupDraft: null as null | { templateId: string; title?: string; themeId?: string } })
const locale = { value: 'en' }
vi.stubGlobal('useT', () => ({ t: (k: string, p?: object) => (p ? `${k}${JSON.stringify(p)}` : k), locale }))
vi.stubGlobal('useSettingsStore', () => settings)
vi.stubGlobal('useRecentsStore', () => recents)
vi.stubGlobal('useAgentStore', () => agent)
const BoardSetupForm = (await import('../app/components/BoardSetupForm.vue')).default

const Toggle = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue'],
  setup:
    (p, { emit, attrs }) =>
    () =>
      h('button', {
        type: 'button',
        class: 'tg',
        'data-testid': attrs['data-testid'],
        'data-on': String(p.modelValue),
        onClick: () => emit('update:modelValue', !p.modelValue),
      }),
})
const Passcode = defineComponent({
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
const Theme = defineComponent({
  emits: ['update:modelValue'],
  setup:
    (_p, { emit }) =>
    () =>
      h('button', { type: 'button', class: 'theme', onClick: () => emit('update:modelValue', 'ocean') }),
})
const Template = defineComponent({
  props: ['modelValue'],
  emits: ['update:modelValue', 'update:minutes'],
  setup:
    (_p, { emit }) =>
    () =>
      h('div', [
        h('button', {
          type: 'button',
          class: 'tpl-4ls',
          onClick: () => emit('update:modelValue', TEMPLATES.find((t) => t.id !== 'start-stop-continue')!.id),
        }),
        h('button', { type: 'button', class: 'tpl-min', onClick: () => emit('update:minutes', 45) }),
      ]),
})
const Calendar = defineComponent({
  emits: ['apply'],
  setup:
    (_p, { emit }) =>
    () =>
      h('div', [
        h('button', {
          class: 'cal-title',
          onClick: () => emit('apply', { title: 'Sprint 7', start: 1, durationMs: null }),
        }),
        h('button', {
          class: 'cal-none',
          onClick: () => emit('apply', { title: null, start: null, durationMs: null }),
        }),
      ]),
})
const Confirm = defineComponent({
  props: ['open'],
  emits: ['confirm', 'update:open'],
  setup:
    (p, { emit }) =>
    () =>
      h('div', { class: 'confirm', 'data-open': String(p.open) }, [
        h('button', { type: 'button', class: 'ok', onClick: () => emit('confirm') }),
        h('button', { type: 'button', class: 'close', onClick: () => emit('update:open', false) }),
      ]),
})
const stubs = {
  ToggleSwitch: Toggle,
  PasscodeField: Passcode,
  ThemePicker: Theme,
  TemplatePicker: Template,
  CalendarImport: Calendar,
  ConfirmDialog: Confirm,
  Icon: true,
}
const mnt = (props: Record<string, unknown> = {}) =>
  mount(BoardSetupForm, {
    props: { themeId: 'studio', submitLabel: 'Create', ...props },
    global: { stubs },
    attachTo: document.body,
  })
const last = (w: ReturnType<typeof mnt>) => w.emitted('submit')!.at(-1)![0] as Record<string, Loose>
const submit = (w: ReturnType<typeof mnt>) => w.get('form').trigger('submit')
const other = TEMPLATES.find((t) => t.id !== 'start-stop-continue')!

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  settings.s = { uiMode: 'advanced', announcePublish: false, ambient: false }
  recents.items = []
  agent.setupDraft = null
  locale.value = 'en'
})

it('submits the defaults and says which format it starts on', async () => {
  const w = mnt()
  expect(w.emitted('update:format')![0]).toEqual(['start-stop-continue'])
  await submit(w)
  const r = last(w)
  expect(r).toMatchObject({
    templateId: 'start-stop-continue',
    themeId: 'studio',
    facilitation: 'everyone',
    announceArrivals: true,
    announcePublish: false,
    locale: 'en',
  })
  expect(r.voteLimit).toBeUndefined()
  expect(r.votingEnabled).toBeUndefined()
  expect(r.passcode).toBeUndefined()
  expect(r.maxParticipants).toBeUndefined()
  expect(r.votable).toBeUndefined()
  expect(r.title).toContain('setup.defaultTitle')
})

it('numbers the title after the last retro, unless the person typed or the title is dated', async () => {
  recents.items = [{ title: 'Sprint 41' }]
  const w = mnt()
  expect((w.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Sprint 42')
  await w.get('[data-testid="setup-title"]').setValue('  ')
  await w.get('[data-testid="setup-title"]').trigger('input')
  recents.items = [{ title: 'Sprint 50' }]
  await nextTick()
  expect((w.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('  ')
  await submit(w)
  expect(last(w).title).toBe('setup.fallbackTitle')
  recents.items = [{ title: 'Retro 01/11' }]
  expect((mnt().get('[data-testid="setup-title"]').element as HTMLInputElement).value).toContain('setup.defaultTitle')
  recents.items = []
  expect(mnt().exists()).toBe(true)
})

it('proposes the title of a clone and of a team, and the format of a team', async () => {
  const c = mnt({ cloneTitle: 'Clone of X' })
  expect((c.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Clone of X')
  await c.setProps({ cloneTitle: '' })
  await c.setProps({ prefill: { key: 'k', templateId: other.id, title: 'Ignored' } })
  expect((c.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Clone of X')
  const w = mnt({ prefill: { key: 'k', templateId: other.id, title: 'Team 3' } })
  expect((w.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Team 3')
  await submit(w)
  expect(last(w).templateId).toBe(other.id)
  expect(w.emitted('update:format')!.at(-1)).toEqual([other.id])
  // a format picked by hand survives a team change, unless it comes from a link
  await w.get('.tpl-4ls').trigger('click')
  await w.get('.tpl-4ls').trigger('click')
  await w.setProps({ prefill: { key: 'k2', templateId: 'start-stop-continue' } })
  await submit(w)
  expect(last(w).templateId).toBe(other.id)
  await w.setProps({ prefill: { key: 'k3', templateId: 'start-stop-continue', linked: true } })
  await submit(w)
  expect(last(w).templateId).toBe('start-stop-continue')
  await w.setProps({ prefill: { key: 'k4', templateId: 'no-such-format' } })
  await w.setProps({ prefill: undefined })
  await submit(w)
  expect(last(w).templateId).toBe('start-stop-continue')
  const typed = mnt()
  await typed.get('[data-testid="setup-title"]').setValue('Mine')
  await typed.setProps({ prefill: { key: 'k', title: 'Team 9' } })
  await submit(typed)
  expect(last(typed).title).toBe('Mine')
})

it('takes the title of a calendar invitation and reports the meeting', async () => {
  const w = mnt()
  await w.get('.cal-title').trigger('click')
  expect((w.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Sprint 7')
  expect(w.emitted('meeting')).toHaveLength(1)
  await w.get('.cal-none').trigger('click')
  expect((w.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Sprint 7')
  const s = mnt({ series: { title: 'Sprint 6', at: 0 } })
  await s.get('.cal-title').trigger('click')
  expect(s.emitted('meeting')).toHaveLength(1)
})

it('lets a browser agent prepare the form once', async () => {
  const w = mnt()
  agent.setupDraft = { templateId: other.id, title: 'Agent title', themeId: 'ocean' }
  await nextTick()
  expect((w.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Agent title')
  expect(w.emitted('update:themeId')![0]).toEqual(['ocean'])
  expect(agent.setupDraft).toBeNull()
  agent.setupDraft = { templateId: 'start-stop-continue' }
  await nextTick()
  expect(w.emitted('update:themeId')).toHaveLength(1)
  agent.setupDraft = { templateId: other.id, title: 'Early' }
  const early = mnt()
  expect((early.get('[data-testid="setup-title"]').element as HTMLInputElement).value).toBe('Early')
})

it('writes the voting choices of the advanced mode into the result', async () => {
  const w = mnt()
  await w.get('[data-testid="setup-vote-limit"]').setValue('99')
  await submit(w)
  expect(last(w).voteLimit).toBe(LIMITS.maxVotes)
  await w.get('[data-testid="setup-vote-limit"]').setValue('0')
  await submit(w)
  expect(last(w).voteLimit).toBe(DEFAULT_VOTE_LIMIT)
  await w.get('[data-testid="setup-vote-limit"]').setValue(String(DEFAULT_VOTE_LIMIT))
  await w.get('[data-testid="setup-secret"]').trigger('click')
  await w.get('[data-testid="setup-vote-style-updown"]').trigger('click')
  expect(w.find('[data-testid="setup-vote-limit"]').exists()).toBe(false)
  await submit(w)
  expect(last(w)).toMatchObject({ secretVoting: true, voteStyle: 'updown' })
  await w.get('[data-testid="setup-vote-style-dots"]').trigger('click')
  await w.get('[data-testid="setup-voting-enabled"]').trigger('click')
  await submit(w)
  expect(last(w)).toMatchObject({ votingEnabled: false })
  expect(last(w).secretVoting).toBeUndefined()
  expect(w.find('[data-testid="setup-secret"]').exists()).toBe(false)
})

it('keeps a per-column voting choice, the cap, facilitation and announcements', async () => {
  const w = mnt()
  const first = TEMPLATES.find((t) => t.id === 'start-stop-continue')!
  expect(w.findAll('[data-testid^="setup-votable-"]')).toHaveLength(first.columns.length)
  await w.get('[data-testid="setup-votable-0"]').trigger('click')
  await submit(w)
  expect(last(w).votable).toHaveLength(first.columns.length)
  await w.get('.tpl-4ls').trigger('click')
  await submit(w)
  expect(last(w).votable).toBeUndefined()
  await w.get('[data-testid="setup-max-participants"]').setValue('2')
  await submit(w)
  expect(last(w).maxParticipants).toBeLessThan(planCap())
  await w.get('[data-testid="setup-fac-one"]').setValue(true)
  await w.get('[data-testid="setup-fac-everyone"]').setValue(true)
  await w.get('[data-testid="setup-fac-one"]').setValue(true)
  await w.get('[data-testid="setup-arrivals"]').trigger('click')
  await w.get('[data-testid="setup-publish"]').trigger('click')
  await submit(w)
  expect(last(w)).toMatchObject({ facilitation: 'one', announceArrivals: false, announcePublish: true })
})

it('in simple mode hides the advanced block and keeps the plain result', async () => {
  settings.s.uiMode = 'simple'
  const w = mnt()
  expect(w.find('[data-testid="setup-advanced"]').exists()).toBe(false)
  expect(w.find('[data-testid="setup-ambient"]').exists()).toBe(false)
  await submit(w)
  expect(last(w).votingEnabled).toBeUndefined()
  settings.s.uiMode = 'advanced'
  const a = mnt()
  await a.get('[data-testid="setup-ambient"]').trigger('click')
  expect(settings.patch).toHaveBeenCalledWith({ ambient: true })
  await a.get('.theme').trigger('click')
  expect(a.emitted('update:themeId')![0]).toEqual(['ocean'])
  await a.get('.tpl-min').trigger('click')
  expect(a.emitted('update:minutes')![0]).toEqual([45])
})

it('asks before creating a board without a passcode', async () => {
  const w = mnt({ withPasscode: true })
  await submit(w)
  expect(w.emitted('submit')).toBeUndefined()
  expect(w.get('.confirm').attributes('data-open')).toBe('true')
  await w.get('.close').trigger('click')
  expect(w.get('.confirm').attributes('data-open')).toBe('false')
  await submit(w)
  await w.get('.ok').trigger('click')
  expect(last(w).passcode).toBeUndefined()
  await w.get('.pass').setValue('secret')
  await submit(w)
  expect(last(w).passcode).toBe('secret')
  expect(w.emitted('submit')).toHaveLength(2)
  // without the passcode field there is nothing to ask
  const plain = mnt()
  await submit(plain)
  expect(plain.emitted('submit')).toHaveLength(1)
})

it('walks the steps, shows the review and quick-starts', async () => {
  const w = mnt({ step: 'team', withPasscode: true })
  await submit(w)
  expect(w.emitted('next')).toHaveLength(1)
  expect(w.emitted('submit')).toBeUndefined()
  expect(w.get('[data-testid="setup-title"]').element.closest('label')!.getAttribute('style') ?? '').not.toContain(
    'none',
  )
  expect(w.get('[data-testid="setup-theme"]').attributes('style')).toContain('display: none')
  expect(w.find('[data-testid="setup-review"]').exists()).toBe(false)
  await w.setProps({ step: 'review' })
  expect(w.get('[data-testid="review-title"]').text()).toContain('setup.defaultTitle')
  expect(w.get('[data-testid="review-format"]').text()).not.toBe('')
  expect(w.get('[data-testid="review-votes"]').text()).toContain('setup.review.votesPer')
  expect(w.get('[data-testid="review-cap"]').text()).toBe(String(planCap()))
  expect(w.get('[data-testid="review-passcode"]').text()).toBe('setup.review.no')
  await w.get('.pass').setValue('p')
  expect(w.get('[data-testid="review-passcode"]').text()).toBe('setup.review.yes')
  await w.get('[data-testid="setup-vote-style-updown"]').trigger('click')
  expect(w.get('[data-testid="review-votes"]').text()).toBe('options.voteStyle.updown')
  await w.get('[data-testid="setup-voting-enabled"]').trigger('click')
  expect(w.get('[data-testid="review-votes"]').text()).toBe('setup.review.votesOff')
  await w.get('[data-testid="setup-title"]').setValue('')
  expect(w.get('[data-testid="review-title"]').text()).toBe('setup.fallbackTitle')
  ;(w.vm as unknown as { quick: () => void }).quick()
  expect(last(w).passcode).toBe('p')
  const un = mnt({ step: 'review' })
  un.vm.$.exposed!.quick()
  await un.setProps({ step: 'review' })
  expect(un.get('[data-testid="review-format"]').text()).not.toBe('')
})

it('names an unknown format by its id in the review', async () => {
  const w = mnt({ step: 'review' })
  agent.setupDraft = { templateId: 'gone' }
  await nextTick()
  expect(w.get('[data-testid="review-format"]').text()).toBe('gone')
  expect(w.findAll('[data-testid^="setup-votable-"]')).toHaveLength(0)
  ;(w.vm as unknown as { quick: () => void }).quick()
  expect(last(w).templateId).toBe('gone')
  expect(last(w).votable).toBeUndefined()
})
