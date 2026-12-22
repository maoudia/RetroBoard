// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import VoteControl from '../app/components/VoteControl.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const board = reactive<Record<string, unknown>>({})
vi.stubGlobal('useT', () => ({ t: (k: string) => k }))
vi.stubGlobal('useBoardStore', () => board)
vi.stubGlobal('useToasts', () => ({ push: vi.fn() }))

enableAutoUnmount(afterEach)
beforeEach(() => {
  Object.assign(board, {
    availability: () => ({ closedBy: null, canOverride: false }),
    access: { canSteer: false },
    snapshot: null,
    settings: { maxVotesPerItem: 1 },
    locked: false,
    allowed: () => true,
    votesLeft: 2,
    commands: {},
  })
})
afterEach(() => vi.useRealTimers())

it('VoteControl clears the floating +1 on a timer when animationend never fires', async () => {
  vi.useFakeTimers()
  const w = mount(VoteControl, {
    props: { kind: 'note', id: 'n1', votes: 1, myVotes: 0, label: 'Idea' },
    global: { stubs: { Icon } },
  })
  await w.setProps({ votes: 2 })
  await nextTick()
  await vi.advanceTimersByTimeAsync(10)
  expect(w.findAll('.plus')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1000)
  expect(w.findAll('.plus')).toHaveLength(0)
})

it('VoteControl clears the floating +1 when its animation ends', async () => {
  const w = mount(VoteControl, {
    props: { kind: 'note', id: 'n1', votes: 1, myVotes: 0, label: 'Idea' },
    global: { stubs: { Icon } },
  })
  await w.setProps({ votes: 2 })
  await vi.waitFor(() => expect(w.findAll('.plus')).toHaveLength(1))
  await w.get('.plus').trigger('animationend')
  expect(w.findAll('.plus')).toHaveLength(0)
})
