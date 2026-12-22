// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import NoteMenu from '../app/components/NoteMenu.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const Dropdown = {
  template: '<div><slot name="trigger" :toggle="() => {}" :open="true" /><slot :close="() => {}" /></div>',
}
const stubs = { Icon, Dropdown, ColorPicker: true, ConfirmDialog: true }
const commands = { groupNotes: vi.fn() }
const board = reactive<Record<string, unknown>>({})
const rights = { edit: vi.fn(() => ({ ok: false })), unpublish: vi.fn(() => ({ ok: false })), reasonText: vi.fn() }
vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useUiStore', () => ({}))
vi.stubGlobal('useNoteRights', () => rights)
vi.stubGlobal('useNoteZoom', () => ({ zoomable: () => false, openZoom: vi.fn() }))
vi.stubGlobal('useEstimateEntry', () => ({ canStart: vue.ref(false), estimate: vi.fn(), inRoom: vi.fn() }))
vi.stubGlobal('useUnpublish', () => ({ request: vi.fn() }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(board, {
    access: { canSteer: false },
    locked: false,
    columns: [],
    availability: () => ({ allowed: true }),
    commands,
    itemsFor: () => [
      { kind: 'note', note: { id: 'n1', text: 'self' } },
      { kind: 'note', note: { id: 'n2', text: 'two' } },
    ],
  })
})

it('NoteMenu ignores a grouping whose ticked targets vanished meanwhile', async () => {
  const w = mount(NoteMenu, {
    props: { note: { id: 'n1', columnId: 'c1', text: 't', color: 0 } } as never,
    global: { stubs },
  })
  await w.get('[data-testid="group-with-n1"]').trigger('click')
  await w.get('[data-testid="group-onto-n2"]').trigger('click')
  board.itemsFor = () => [{ kind: 'note', note: { id: 'n3', text: 'three' } }]
  await nextTick()
  await w.get('[data-testid="group-bulk-go"]').trigger('click')
  expect(commands.groupNotes).not.toHaveBeenCalled()
})
