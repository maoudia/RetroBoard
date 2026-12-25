// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { nuxtEnv } from './nuxt-env'

await nuxtEnv()
const chat = reactive({ unread: 0, open: false, toggle: vi.fn() })
const activity = reactive({ unread: 0 })
const layout = reactive({ cls: 'desktop' })
vi.stubGlobal('useChatStore', () => chat)
vi.stubGlobal('useActivityStore', () => activity)
vi.stubGlobal('useLayoutStore', () => layout)
vi.stubGlobal('useT', () => ({
  t: (key: string, p?: Record<string, unknown>) => (p ? `${key}:${JSON.stringify(p)}` : key),
}))
const PokerBar = (await import('../app/components/poker/PokerBar.vue')).default

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const AppBar = {
  template: '<header><slot name="title" /><div class="tools"><slot /></div></header>',
}
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="false" /><slot /></div>',
}
const stubs = {
  Icon,
  AppBar,
  Dropdown,
  TimerWidget: { template: '<i class="timer" />' },
  SyncShield: { template: '<i class="shield" />' },
  ParticipantsMenu: { template: '<i class="people-menu" />' },
  ActivityFeed: { template: '<i class="feed" />' },
}
const every = {
  invite: true,
  roles: true,
  stories: true,
  summary: true,
  export: true,
  chat: true,
  activity: true,
  deck: true,
  timer: true,
  participants: true,
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  chat.unread = 0
  chat.open = false
  chat.toggle.mockClear()
  activity.unread = 0
  layout.cls = 'desktop'
})

describe('PokerBar', () => {
  it('is the name of the page without a status, with no tool', () => {
    const w = mount(PokerBar, { props: { title: 'Scrum Poker' }, global: { stubs } })
    expect(w.get('[data-testid="poker-name-of-page"]').text()).toBe('Scrum Poker')
    expect(w.find('[data-testid="poker-round"]').exists()).toBe(false)
    expect(w.find('.shield').exists()).toBe(false)
    expect(w.findAll('button')).toHaveLength(0)
    expect(w.find('.timer').exists()).toBe(false)
  })

  it('is the bar of a room with its status, and draws every tool in place on a desktop', async () => {
    const w = mount(PokerBar, {
      props: { title: 'Round 1', status: 'Voting', state: 'voting', ...every },
      global: { stubs },
    })
    expect(w.get('[data-testid="poker-round"]').text()).toBe('Round 1')
    expect(w.get('[data-testid="poker-status"]').attributes('data-status')).toBe('voting')
    expect(w.find('[data-testid="poker-more"]').exists()).toBe(false)
    for (const sel of ['.timer', '.shield', '.people-menu', '.feed']) expect(w.find(sel).exists()).toBe(true)
    for (const id of ['invite', 'stories-open', 'summary-open', 'export-open', 'deck-open', 'roles'])
      await w.get(`[data-testid="poker-${id}"]`).trigger('click')
    expect(['invite', 'stories', 'summary', 'export', 'deck', 'roles'].map((e) => w.emitted(e)?.length)).toEqual([
      1, 1, 1, 1, 1, 1,
    ])
    await w.get('[data-testid="btn-chat"]').trigger('click')
    expect(chat.toggle).toHaveBeenCalledTimes(1)
    expect(w.find('[data-testid="chat-unread"]').exists()).toBe(false)
    expect(w.get('[data-testid="btn-chat"]').attributes('aria-label')).toBe('chat.title')
  })

  it('counts the unread messages on the chat button and on a phone moves the tools behind More', () => {
    chat.unread = 2
    activity.unread = 1
    chat.open = true
    layout.cls = 'phone'
    const w = mount(PokerBar, { props: { title: 'Round 1', status: 'Voting', ...every }, global: { stubs } })
    expect(w.get('[data-testid="poker-more"]').attributes('aria-label')).toContain('"n":3')
    expect(w.get('[data-testid="poker-more"] .ui-badge').attributes('data-n')).toBe('3')
    expect(w.find('.timer').exists()).toBe(false)
    expect(w.get('[data-testid="chat-unread"]').text()).toBe('2')
    expect(w.get('[data-testid="btn-chat"]').attributes('aria-label')).toContain('"n":2')
    expect(w.get('[data-testid="btn-chat"]').attributes('aria-pressed')).toBe('true')
  })

  it('a tablet is a phone, and More shows no count when nothing is unread', () => {
    layout.cls = 'tablet'
    const w = mount(PokerBar, { props: { title: 'Round 1', status: 'Voting' }, global: { stubs } })
    expect(w.get('[data-testid="poker-more"]').attributes('aria-label')).toBe('toolbar.more')
    expect(w.find('.ui-badge').exists()).toBe(false)
  })
})

it('PokerBar turns presenter mode on and off from its tool', async () => {
  const ui = useUiStore()
  ui.presenter = false
  const w = mount(PokerBar, { props: { title: 'Round 1', status: 'Voting', state: 'voting' }, global: { stubs } })
  const btn = w.get('[data-testid="btn-presenter"]')
  await btn.trigger('click')
  expect(ui.presenter).toBe(true)
  expect(btn.attributes('aria-pressed')).toBe('true')
  await btn.trigger('click')
  expect(ui.presenter).toBe(false)
})
