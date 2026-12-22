// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it } from 'vitest'
import PokerReportView from '../app/components/export/PokerReportView.vue'
import { vueGlobals } from './components-cov-est-export-env'

const ChartBars = { props: ['rows', 'label'], template: '<i class="cb" :data-rows="JSON.stringify(rows)" />' }

const story = (over: Record<string, unknown> = {}) => ({
  key: 'PAY-1',
  title: 'Pay',
  status: 'estimated',
  estimate: '5',
  rounds: 2,
  roundsToConsensus: 2,
  verdict: 'all',
  history: [],
  ...over,
})
const session = (stories: unknown[], over: Record<string, unknown> = {}) =>
  ({
    title: 'Sprint 4',
    date: '2026-12-22',
    participants: 3,
    estimated: 1,
    rounds: 4,
    total: 13,
    withVoters: false,
    stories,
    ...over,
  }) as never
const view = (s: never) => mount(PokerReportView, { props: { session: s }, global: { stubs: { ChartBars } } })

enableAutoUnmount(afterEach)
beforeEach(vueGlobals)

it('an empty session says so and has no trend, no parked list rows, no cards', () => {
  const w = view(session([]))
  expect(w.find('[data-testid=poker-report-table]').exists()).toBe(false)
  expect(w.find('[data-testid=poker-report-trend]').exists()).toBe(false)
  expect(w.find('[data-testid=poker-report-parked]').exists()).toBe(false)
  expect(w.find('h2').text()).toBe('Sprint 4')
  expect(w.find('[data-testid=poker-kpi-participants] b').text()).toBe('3')
})

it('lists each story with its key, title, estimate, rounds and verdict', () => {
  const w = view(session([story(), story({ key: null, title: '', estimate: null, verdict: null, rounds: 0 })]))
  const rows = w.findAll('tbody tr').map((r) => r.findAll('td').map((c) => c.text()))
  expect(rows[0]![0]).toBe('PAY-1 Pay')
  expect(rows[0]!.slice(1)).toEqual(['5', '2', expect.not.stringMatching(/^-$/)])
  expect(rows[1]!.slice(1)).toEqual(['-', '0', '-'])
  expect(rows[1]![0]).toContain('2')
})

it('the trend has one bar per played story, scaled to the most rounds, the unagreed one highlighted', () => {
  const w = view(
    session([
      story({ rounds: 4, roundsToConsensus: 3 }),
      story({ key: null, title: 'Two', rounds: 2, roundsToConsensus: null }),
      story({ title: 'Idle', rounds: 0 }),
    ]),
  )
  const rows = JSON.parse(w.find('.cb').attributes('data-rows')!)
  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({ id: '0', ratio: 1, highlight: false, value: '3' })
  expect(rows[1]).toMatchObject({ id: '1', ratio: 0.5, highlight: true, label: 'Two' })
  expect(rows[1].value).not.toBe('3')
})

it('parked and split stories are listed apart', () => {
  const w = view(session([story(), story({ status: 'parked', title: 'A' }), story({ status: 'split', title: 'B' })]))
  const items = w.findAll('[data-testid=poker-report-parked] li')
  expect(items).toHaveLength(2)
  expect(items[0]!.text()).toContain('PAY-1 A')
  expect(items[1]!.text()).toContain('PAY-1 B')
})

it('the cards of each person are listed only with voters, round by round', () => {
  const history = [
    {
      n: 1,
      cards: [
        { voter: 'Ann', card: '3' },
        { voter: 'Bob', card: '5' },
      ],
    },
    { n: 2, cards: null },
  ]
  const withCards = [story({ history }), story({ title: 'Quiet', history: [{ n: 1, cards: null }] })]
  const off = view(session(withCards))
  expect(off.text()).not.toContain('Ann 3')
  const on = view(session(withCards, { withVoters: true }))
  const lis = on.findAll('li').filter((l) => l.text().includes('Ann 3'))
  expect(lis).toHaveLength(1)
  expect(lis[0]!.text()).toContain('Ann 3, Bob 5')
  expect(on.text()).not.toContain('Quiet,')
})
