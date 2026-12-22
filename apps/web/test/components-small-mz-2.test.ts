// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { beforeEach, expect, it, vi } from 'vitest'
import { TEMPLATES } from '@retroboard/domain'
import ProfileHelp from '../app/components/ProfileHelp.vue'
import TemplateCard from '../app/components/TemplateCard.vue'
import TurnBar from '../app/components/TurnBar.vue'
import UnpublishConfirm from '../app/components/UnpublishConfirm.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const setTurn = vi.fn()
const board: Record<string, unknown> = {}
const asking = ref<string | null>(null)
const run = vi.fn()
const noteById = vi.fn()
const removed = vi.fn(() => ({ removed: 0 }))
const path = ref('/')

beforeEach(() => {
  setTurn.mockClear()
  run.mockClear()
  asking.value = null
  path.value = '/'
  Object.assign(board, {
    columns: [
      { id: 'a', title: 'A' },
      { id: 'b', title: 'B' },
      { id: 'h', title: 'H', hidden: true },
    ],
    snapshot: { turn: 'a' },
    access: { canSteer: true },
    commands: { setTurn },
    noteById,
  })
  vi.stubGlobal('useT', () => ({
    t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k),
    locale: ref('en'),
  }))
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useRoute', () => ({ path: path.value }))
  vi.stubGlobal('useNoteRights', () => ({ votes: removed }))
  vi.stubGlobal('useUnpublish', () => ({ asking, run }))
  for (const [k, v] of Object.entries({ ref, computed, onMounted, onBeforeUnmount })) vi.stubGlobal(k, v)
})

it('TemplateCard shows the template, the badge and the reasons, and emits pick', async () => {
  const template = TEMPLATES[0]!
  const w = mount(TemplateCard, {
    props: { template, selected: true, rank: 1, reasons: ['x', 'y'] },
    global: { stubs: { Icon } },
  })
  expect(w.attributes('aria-pressed')).toBe('true')
  expect(w.find('.best').exists()).toBe(true)
  expect(w.find('.why').text()).toBe('x · y')
  await w.trigger('click')
  expect(w.emitted('pick')).toHaveLength(1)
  const plain = mount(TemplateCard, { props: { template, selected: false }, global: { stubs: { Icon } } })
  expect(plain.find('.best').exists()).toBe(false)
  expect(plain.find('.why').exists()).toBe(false)
})

it('TurnBar steers between visible columns', async () => {
  const global = { stubs: { Icon } }
  const w = mount(TurnBar, { global })
  expect(w.find('.pos').text()).toBe('1/2')
  expect(w.get('[data-testid=turn-prev]').attributes('disabled')).toBeDefined()
  await w.get('[data-testid=turn-next]').trigger('click')
  expect(setTurn).toHaveBeenCalledWith('b')
  await w.get('[data-testid=turn-stop]').trigger('click')
  expect(setTurn).toHaveBeenCalledWith(null)
  await w.get('[data-testid=turn-prev]').trigger('click')
  expect(setTurn).toHaveBeenCalledTimes(2)

  board.snapshot = { turn: 'b' }
  const last = mount(TurnBar, { global })
  expect(last.get('[data-testid=turn-next]').attributes('disabled')).toBeDefined()
  await last.get('[data-testid=turn-prev]').trigger('click')
  expect(setTurn).toHaveBeenLastCalledWith('a')
  // past the end: go() ignores a missing column
  ;(last.vm as unknown as { go?: (i: number) => void }).go?.(9)

  board.access = { canSteer: false }
  expect(mount(TurnBar, { global }).find('[data-testid=turn-stop]').exists()).toBe(false)
  board.snapshot = { turn: null }
  expect(mount(TurnBar, { global }).find('[data-testid=turn-bar]').exists()).toBe(false)
})

const stubs = { GuideLink: { props: ['chapter'], template: '<b class="g">{{ chapter }}</b>' }, FeedbackLinks: true }
it('ProfileHelp picks the poker chapter on poker pages', () => {
  expect(mount(ProfileHelp, { global: { stubs } }).get('.g').text()).toBe('')
  path.value = '/poker/x'
  expect(mount(ProfileHelp, { global: { stubs } }).get('.g').text()).toBe('poker')
})

const ConfirmDialog = {
  props: ['open', 'message'],
  emits: ['update:open', 'confirm'],
  template:
    '<div :data-open="open" :data-msg="message"><button class="no" @click="$emit(\'update:open\', false)"/><button class="yes" @click="$emit(\'confirm\')"/></div>',
}
it('UnpublishConfirm words the question from the note and confirms', async () => {
  const global = { stubs: { ConfirmDialog } }
  const closed = mount(UnpublishConfirm, { global })
  expect(closed.attributes('data-open')).toBe('false')

  asking.value = 'n1'
  noteById.mockReturnValue({ mine: true, pinned: true })
  removed.mockReturnValue({ removed: 3 })
  const w = mount(UnpublishConfirm, { global })
  expect(w.attributes('data-msg')).toBe('note.unpublish.mine note.unpublish.votes:{"n":3} note.unpublish.pinned')
  await w.get('.yes').trigger('click')
  expect(run).toHaveBeenCalledWith('n1')
  await w.get('.no').trigger('click')
  expect(asking.value).toBeNull()
  await w.get('.yes').trigger('click')
  expect(run).toHaveBeenCalledTimes(1)

  asking.value = 'n2'
  noteById.mockReturnValue({ mine: false, pinned: false })
  removed.mockReturnValue({ removed: 0 })
  expect(mount(UnpublishConfirm, { global }).attributes('data-msg')).toBe('note.unpublish.theirs')
  noteById.mockReturnValue(undefined)
  expect(mount(UnpublishConfirm, { global }).attributes('data-open')).toBe('false')
})
