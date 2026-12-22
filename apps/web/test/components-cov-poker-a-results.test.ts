// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import type { Statistics } from '@retroboard/application'
import { nuxtEnv } from './nuxt-env'

await nuxtEnv()
const PokerResults = (await import('../app/components/poker/PokerResults.vue')).default

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const ChartBars = {
  props: ['rows', 'label'],
  template:
    '<div class="bars"><div v-for="r in rows" :key="r.id" class="bar" :class="{ hl: r.highlight }" v-bind="r.attrs"><slot name="label" :row="r" /><slot name="value" :row="r" /></div></div>',
}
const ChartGauge = { props: ['share', 'centre'], template: '<i class="gauge" :data-share="share">{{ centre }}</i>' }
const PokerCard = { props: ['value', 'variant'], template: '<i class="card">{{ value }}</i>' }
const stubs = { Icon, ChartBars, ChartGauge, PokerCard }

const stats = (over: Partial<Statistics> = {}): Statistics => ({
  cast: 4,
  signals: { info: 0, pass: 0, split: 0, known: 0 },
  counted: 4,
  counts: [
    { card: '3', votes: 1 },
    { card: '5', votes: 3 },
  ],
  ordinal: false,
  average: 4.5,
  median: 5,
  mode: ['5'],
  spread: { low: '3', high: '5', steps: 1 },
  consensus: 0.75,
  unanimous: false,
  suggestion: '5',
  ...over,
})
const base = {
  stats: stats(),
  verdict: 'strong' as const,
  outliers: null,
  unreadable: 0,
  decided: null,
  moderator: false,
}
const show = (props: Record<string, unknown> = {}) =>
  mount(PokerResults, { props: { ...base, ...props }, global: { stubs } })

enableAutoUnmount(afterEach)

describe('PokerResults numbers and meter', () => {
  it('shows the average, the median, the meter with its words and the distribution', () => {
    const w = show()
    expect(w.get('[data-testid="poker-average"]').text()).toBe('4.5')
    expect(w.get('[data-testid="poker-median"]').text()).toBe('5')
    const meter = w.get('[data-testid="poker-meter"]')
    expect(meter.attributes('aria-valuenow')).toBe('75')
    expect(meter.attributes('data-level')).toBe('strong')
    expect(meter.attributes('aria-valuetext')).toContain(w.get('.caption').text())
    const bars = w.findAll('[data-testid="poker-distribution-item"]')
    expect(bars.map((b) => b.attributes('data-votes'))).toEqual(['1', '3'])
    expect(bars.map((b) => b.classes().includes('hl'))).toEqual([false, true])
    const said = w.findAll('.bar .sr-only').map((s) => s.text())
    expect(said[0]).not.toBe(said[1])
  })

  it('says there is no number when no card counted, and draws no meter without a verdict', () => {
    const w = show({ stats: stats({ counted: 0, counts: [], average: null, median: null }), verdict: null })
    expect(w.find('[data-testid="poker-no-numbers"]').exists()).toBe(true)
    expect(w.find('[data-testid="poker-average"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-meter"]').exists()).toBe(false)
    expect(w.findAll('.bar')).toHaveLength(0)
  })

  it('has no average for an ordinal deck and takes the suggestion as its median', () => {
    const w = show({ stats: stats({ average: null, median: null, ordinal: true, suggestion: 'M' }) })
    expect(w.find('[data-testid="poker-average"]').exists()).toBe(false)
    expect(w.get('[data-testid="poker-median"]').text()).toBe('M')
  })

  it('has no median for a numeric deck without one', () => {
    const w = show({ stats: stats({ median: null, ordinal: false }) })
    expect(w.find('[data-testid="poker-median"]').exists()).toBe(false)
  })

  it('captions the gauge with the verdict of the special cards when they carry the round', () => {
    const plain = show().get('.caption').text()
    const split = show({ special: 'split' }).get('.caption').text()
    expect(split).not.toBe(plain)
  })
})

describe('PokerResults outliers, signals and history', () => {
  const outliers = {
    highest: { card: '13', voters: ['Ada', 'Bob'] },
    lowest: { card: '1', voters: ['Cy'] },
  }

  it('lists the outliers, with the explain action for the moderator only', async () => {
    const voter = show({ outliers })
    expect(voter.get('[data-testid="poker-outlier-highest"]').text()).toContain('Ada, Bob')
    expect(voter.get('[data-testid="poker-outlier-lowest"]').text()).toContain('Cy')
    expect(voter.find('[data-testid="poker-explain-highest"]').exists()).toBe(false)
    const mod = show({ outliers, moderator: true })
    await mod.get('[data-testid="poker-explain-lowest"]').trigger('click')
    expect(mod.emitted('explain')![0]).toEqual(['lowest'])
  })

  it('lists only the outlier that was found, and nothing when there is none', () => {
    const one = show({ outliers: { highest: null, lowest: outliers.lowest } })
    expect(one.find('[data-testid="poker-outlier-highest"]').exists()).toBe(false)
    expect(one.find('[data-testid="poker-outlier-lowest"]').exists()).toBe(true)
    const other = show({ outliers: { highest: outliers.highest, lowest: null } })
    expect(other.find('[data-testid="poker-outlier-lowest"]').exists()).toBe(false)
    expect(
      show({ outliers: { highest: null, lowest: null } })
        .find('.far')
        .exists(),
    ).toBe(false)
  })

  it('says who passed and who played the other special cards', () => {
    const w = show({
      signals: [
        { id: 'pass', names: ['Ada'] },
        { id: 'info', names: ['Bob', 'Cy'] },
      ],
    })
    expect(w.get('[data-testid="poker-signal-pass"]').text()).toContain('Ada')
    expect(w.get('[data-testid="poker-signal-info"]').text()).toContain('Bob, Cy')
    expect(w.findAll('.far li')[0]!.classes()).toContain('quiet')
    expect(w.findAll('.far li')[1]!.classes()).not.toContain('quiet')
    expect(show({ signals: [] }).find('.far').exists()).toBe(false)
  })

  it('lists the earlier rounds with their figures and verdict', () => {
    const w = show({
      history: [
        { n: 1, average: 3.333, median: 3, verdict: 'some', decided: '3' },
        { n: 2, average: null, median: 'M', verdict: null, decided: null },
        { n: 3, average: 2, median: null, verdict: 'all', decided: null },
      ],
    })
    const rows = w.findAll('.panel-row')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.find('.body').text()).toContain('3.33')
    expect(rows[1]!.find('.body').text()).toContain('M')
    expect(w.get('summary').text()).toContain('(3)')
    expect(show({ history: [] }).find('[data-testid="poker-history"]').exists()).toBe(false)
  })
})

describe('PokerResults estimate', () => {
  it('shows the estimate the moderator kept to everybody', () => {
    const w = show({ decided: '8', moderator: true })
    expect(w.get('[data-testid="poker-estimate"]').text()).toContain('8')
    expect(w.find('[data-testid="poker-use"]').exists()).toBe(false)
  })

  it('lets the moderator keep the suggested card', async () => {
    const w = show({ moderator: true })
    await w.get('[data-testid="poker-use"]').trigger('click')
    expect(w.emitted('use')![0]).toEqual(['5'])
  })

  it('shows the suggestion as text to a voter', () => {
    const w = show()
    expect(w.get('[data-testid="poker-suggestion"]').text()).toContain('5')
    expect(w.find('[data-testid="poker-use"]').exists()).toBe(false)
  })

  it.each(['split', 'known'] as const)('suggests nothing when the story is to %s', (special) => {
    const w = show({ special, moderator: true })
    expect(w.find('[data-testid="poker-use"]').exists()).toBe(false)
    expect(w.find('[data-testid="poker-suggestion"]').exists()).toBe(false)
  })

  it('suggests nothing when the statistics have no suggestion, and keeps the info verdict suggestion', () => {
    expect(
      show({ stats: stats({ suggestion: null }), moderator: true })
        .find('[data-testid="poker-use"]')
        .exists(),
    ).toBe(false)
    expect(show({ special: 'info', moderator: true }).find('[data-testid="poker-use"]').exists()).toBe(true)
  })

  it('tells how many cards could not be read', () => {
    expect(show().find('[data-testid="poker-unreadable"]').exists()).toBe(false)
    expect(show({ unreadable: 2 }).find('[data-testid="poker-unreadable"]').exists()).toBe(true)
  })
})

describe('PokerResults workdays (change poker-team-velocity)', () => {
  const v = { pointsPerDay: 2, enabled: true }
  const days = (w: ReturnType<typeof show>) => w.find('[data-testid="poker-days"]')

  it('shows the suggestion in workdays, and the kept card once decided', () => {
    expect(days(show({ velocity: v })).text()).toBe('~2.5 j à 2 pts/j')
    expect(days(show({ velocity: v, decided: '3' })).exists()).toBe(true)
  })

  it('shows nothing without a velocity, for a special round, or for a card with no number', () => {
    expect(days(show()).exists()).toBe(false)
    expect(days(show({ velocity: v, special: 'split' })).exists()).toBe(false)
    expect(days(show({ velocity: v, decided: 'M' })).exists()).toBe(false)
  })
})
