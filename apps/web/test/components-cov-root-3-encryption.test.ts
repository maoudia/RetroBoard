// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, reactive, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import EncryptionBadge from '../app/components/EncryptionBadge.vue'

const inviteFromHash = vi.hoisted(() => vi.fn())
vi.mock('~/utils/invite', () => ({ inviteFromHash }))
vi.mock('../app/utils/invite', () => ({ inviteFromHash }))

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot /></div>',
}
const UpgradeDialog = {
  props: ['open'],
  emits: ['update:open'],
  template: '<div class="up" @click="$emit(\'update:open\', false)" />',
}
const locale = ref('en')
const board = reactive<{ snapshot: { floor?: number } | null }>({ snapshot: null })
const g = globalThis as { __client?: boolean }

enableAutoUnmount(afterEach)
beforeEach(() => {
  inviteFromHash.mockReset()
  locale.value = 'en'
  board.snapshot = null
  g.__client = true
  for (const [k, v] of Object.entries({ ref, computed })) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({ t: (k: string) => k, locale }))
  vi.stubGlobal('useRoute', () => ({ hash: '#h' }))
  vi.stubGlobal('useBoardStore', () => board)
})
afterEach(() => {
  delete g.__client
})

const mountBadge = () =>
  mount(EncryptionBadge, { global: { stubs: { Dropdown, Icon, LazyUpgradeDialog: UpgradeDialog } } })
const enc = (ring: Record<string, unknown>) => ({ kind: 'encrypted', ring })
const badge = (w: ReturnType<typeof mountBadge>) => w.find('[data-testid="encryption-badge"]')

it('shows an open shield off the client and for a link without encryption', () => {
  g.__client = false
  expect(badge(mountBadge()).attributes('data-state')).toBe('open')
  expect(inviteFromHash).not.toHaveBeenCalled()
  g.__client = true
  inviteFromHash.mockReturnValue(null)
  expect(badge(mountBadge()).attributes('data-state')).toBe('open')
  inviteFromHash.mockReturnValue({ kind: 'plain' })
  const w = mountBadge()
  expect(w.find('[data-icon="lucide:shield-off"]').exists()).toBe(true)
  expect(w.find('[data-testid="encryption-security-link"]').exists()).toBe(false)
  expect(w.find('[data-testid="encryption-upgrade"]').exists()).toBe(false)
})

it('shows a link shield and a passcode shield, without upgrade for a facilitator-less ring', () => {
  inviteFromHash.mockReturnValue(enc({}))
  const link = mountBadge()
  expect(badge(link).attributes('data-state')).toBe('link')
  expect(link.find('[data-icon="lucide:shield"]').exists()).toBe(true)
  expect(link.find('[data-testid="encryption-upgrade"]').exists()).toBe(false)
  inviteFromHash.mockReturnValue(enc({ passcode: true }))
  const pass = mountBadge()
  expect(badge(pass).attributes('data-state')).toBe('locked')
  expect(pass.find('[data-icon="lucide:shield-check"]').exists()).toBe(true)
})

it('offers the upgrade to a facilitator of an older board and opens the dialog', async () => {
  inviteFromHash.mockReturnValue(enc({ facilitatorSecret: 's' }))
  const w = mountBadge()
  expect(w.find('.up').exists()).toBe(false)
  await w.find('[data-testid="encryption-upgrade"]').trigger('click')
  await flushPromises()
  expect(w.find('.up').exists()).toBe(true)
  await w.find('.up').trigger('click')
  expect(w.find('.up').exists()).toBe(false)
})

it('explains the post-quantum state by profile of the board, with the passcode and the security link', () => {
  const explain = (floor?: number, ring: Record<string, unknown> = { pq: true }) => {
    inviteFromHash.mockReturnValue(enc(ring))
    board.snapshot = floor === undefined ? null : { floor }
    return mountBadge()
  }
  const a = explain(3)
  expect(badge(a).attributes('data-state')).toBe('pq')
  expect(a.find('[data-icon="lucide:atom"]').exists()).toBe(true)
  expect(a.find('[data-testid="encryption-explain"]').text()).toContain('crypto.pq.eventsSigned')
  expect(a.find('[data-testid="encryption-upgrade"]').exists()).toBe(false)
  expect(explain(2).text()).toContain('crypto.pq.hybridSigned')
  const c = explain(undefined, { pq: true, passcode: true })
  expect(c.text()).toContain('crypto.pq.classicSigned')
  expect(c.text()).toContain('crypto.pq.passcode')
  expect(explain(1).text()).toContain('crypto.pq.classicSigned')
})

it('links to the English security page in English only', () => {
  inviteFromHash.mockReturnValue(enc({ pq: true }))
  expect(mountBadge().find('[data-testid="encryption-security-link"]').attributes('href')).toBe('/en/security')
  locale.value = 'fr'
  expect(mountBadge().find('[data-testid="encryption-security-link"]').attributes('href')).toBe('/security')
})
