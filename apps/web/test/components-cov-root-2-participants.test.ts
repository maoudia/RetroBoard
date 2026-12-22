// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ParticipantsMenu from '../app/components/ParticipantsMenu.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot :close="() => {}" /></div>',
}
const ConfirmDialog = {
  props: ['open'],
  emits: ['update:open', 'confirm'],
  template:
    '<div class="confirm" :data-open="open"><button class="yes" @click="$emit(\'update:open\', true)" /><button class="no" @click="$emit(\'update:open\', false)" /></div>',
}
const RenameDialog = {
  props: ['open'],
  emits: ['update:open', 'save'],
  template:
    '<div class="rn" :data-open="open"><button class="yes" @click="$emit(\'update:open\', true)" /><button class="no" @click="$emit(\'update:open\', false)" /><button class="save" @click="$emit(\'save\', \'N\')" /></div>',
}
const stubs = { Icon, Dropdown, ConfirmDialog, RenameDialog, RemoveDialog: true, AvatarBadge: true, ConnDot: true }

const board = reactive<Record<string, unknown>>({})
vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
vi.stubGlobal('useRoomBoard', () => board)
vi.stubGlobal('useLiveStore', () => ({ status: () => ({ status: 'online' }) }))
vi.stubGlobal('useToasts', () => ({ push: vi.fn() }))
vi.stubGlobal('useIdentityStore', () => ({ name: '' }))
vi.stubGlobal('useGravatar', () => ({ src: vue.ref('pic') }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  Object.assign(board, {
    peers: [
      { me: true, key: 'k0', name: 'Me', role: 'facilitator', look: 'icon-name' },
      { key: 'k1', name: 'Ann', role: 'participant', conn: 'c1', look: 'icon-name' },
    ],
    roomId: 'room',
    roomCode: null,
    skew: 0,
    status: 'open',
    links: null,
    settings: {},
    snapshot: null,
    columns: [],
    access: { canSteer: true, canManageRoles: true },
    sendRename: vi.fn(() => true),
    sendRole: vi.fn(() => true),
    commands: {},
  })
})

it('ParticipantsMenu keeps its rename and hand-over targets when a dialog reports open', async () => {
  const w = mount(ParticipantsMenu, { global: { stubs, mocks: { peerHue: () => 7 } } })
  await w.get('[data-testid=role-rename]').trigger('click')
  const rename = w.get('.rn')
  expect(rename.attributes('data-open')).toBe('true')
  await rename.get('.yes').trigger('click')
  expect(rename.attributes('data-open')).toBe('true')
  await rename.get('.no').trigger('click')
  expect(rename.attributes('data-open')).toBe('false')
  await w.get('[data-testid=role-handover]').trigger('click')
  const confirm = w.get('.confirm')
  expect(confirm.attributes('data-open')).toBe('true')
  await confirm.get('.yes').trigger('click')
  expect(confirm.attributes('data-open')).toBe('true')
  await confirm.get('.no').trigger('click')
  expect(confirm.attributes('data-open')).toBe('false')
  await nextTick()
})
