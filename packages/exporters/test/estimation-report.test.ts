import { buildReport, reportEstimation, type ReportEstimation, type TicketRow } from '@retroboard/application'
import { buildSnapshot } from '@retroboard/domain'
import { alice, harness } from '@retroboard/testkit'
import { describe, expect, it } from 'vitest'
import { estimationPlain, estimationRows, estimationSlack } from '../src/estimation-section'
import { estimationHtml } from '../src/report-html'
import {
  toAgentsBundle,
  toCsv,
  toDocHtml,
  toJson,
  toMarkdown,
  toPlainText,
  toReportHtml,
  toSheetsTsv,
  toSlack,
} from '../src'

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}(${Object.values(params).join(',')})` : key

const row = (id: string, key: string | null, title: string, estimate: string | null, state: TicketRow['state']) => ({
  id,
  key,
  title,
  estimate,
  state,
})
const rows = [
  row('n1', 'PROJ-1', 'Login <b>', '5', 'estimated'),
  row('n2', null, 'Second', null, 'parked'),
  row('n3', 'PROJ-3', 'Third', '3', 'estimated'),
]
// Alice played 8 on n1 (rounds n1, n1) and a card on n3: the estimation of a report never knows it.
const estimation: ReportEstimation = reportEstimation(rows, ['n1', 'n1', 'n2', 'n3'])

function snapshot() {
  const h = harness()
  h.run({ t: 'board.init', templateId: 'start-stop-continue', themeId: 'studio', title: 'Sprint 42' })
  h.run({ t: 'note.add', columnId: h.col(0), text: 'Slow CI' })
  const snap = buildSnapshot(h.state, { cid: alice.cid }, [], h.now)
  return { snap, id: snap.notes[0]!.id }
}
const report = () => buildReport(snapshot().snap, new Date('2026-10-24T00:00:00Z'), null, estimation)

describe('reportEstimation', () => {
  it('has a line per ticket with its rounds, and the rounds of the estimated tickets as the trend', () => {
    expect(estimation.tickets.map((k) => [k.id, k.rounds])).toEqual([
      ['n1', 2],
      ['n2', 1],
      ['n3', 1],
    ])
    expect(estimation.trend).toEqual([2, 1])
    expect(estimation.summary).toMatchObject({ estimated: 2, parked: 1, total: 8, rounds: 4, longest: 2 })
  })
})

describe('the estimation in the destinations', () => {
  it('has none without an estimation', () => {
    const bare = buildReport(snapshot().snap, new Date('2026-10-24T00:00:00Z'))
    expect('estimation' in bare).toBe(false)
    for (const out of [
      toPlainText(bare, t),
      toDocHtml(bare, t),
      toSlack(bare, t),
      toSheetsTsv(bare, t),
      toReportHtml(bare, t),
    ])
      expect(out).not.toContain('report.estimation')
    expect(estimationRows(undefined, t)).toEqual([])
    expect(estimationSlack(undefined, t, (s) => s)).toEqual([])
    expect(estimationHtml(undefined, t, (s) => s)).toEqual([])
  })

  it('says it in plain text and in the Confluence table, escaped', () => {
    expect(toPlainText(report(), t)).toContain(
      [
        'report.estimation',
        'report.estimation.counts(2,1,0,8)',
        '- PROJ-1 Login <b> | 5 | 2',
        '- Second | estimate.state.parked | 1',
        '- PROJ-3 Third | 3 | 1',
        '',
        'report.actions',
      ].join('\n'),
    )
    const html = toDocHtml(report(), t)
    expect(html).toContain(
      '<h2>report.estimation</h2><p>report.estimation.counts(2,1,0,8)</p><p>report.estimation.trend: 2, 1</p>',
    )
    expect(html).toContain('<tr><td>PROJ-1 Login &lt;b&gt;</td><td>5</td><td>2</td></tr>')
    expect(html).toContain('<tr><td>Second</td><td>estimate.state.parked</td><td>1</td></tr>')
  })

  it('says it in Slack, in the sheet and in the agents bundle', () => {
    expect(toSlack(report(), t)).toContain(
      '\n*report.estimation*\nreport.estimation.counts(2,1,0,8)\n- PROJ-1 Login &lt;b&gt;: 5\n- Second: estimate.state.parked\n- PROJ-3 Third: 3\n\n*report.actions*',
    )
    const tsv = toSheetsTsv(report(), t).split('\n')
    const at = tsv.indexOf(
      'estimate.export.col.ticket\testimate.export.col.title\testimate.export.col.estimate\treport.estimation.rounds',
    )
    expect(tsv.slice(at - 1, at + 4)).toEqual([
      '',
      'estimate.export.col.ticket\testimate.export.col.title\testimate.export.col.estimate\treport.estimation.rounds',
      'PROJ-1\tLogin <b>\t5\t2',
      '\tSecond\testimate.state.parked\t1',
      'PROJ-3\tThird\t3\t1',
    ])
    expect(toAgentsBundle(report())).toContain('"estimation"')
    expect(toAgentsBundle(report(), { actionsOnly: true })).not.toContain('"estimation"')
  })

  it('is in the report file, before the actions', () => {
    const html = toReportHtml(report(), t)
    expect(html.indexOf('<h2>report.estimation</h2>')).toBeGreaterThan(0)
    expect(html.indexOf('<h2>report.estimation</h2>')).toBeLessThan(html.indexOf('<h2>report.actions</h2>'))
    expect(toReportHtml(buildReport(snapshot().snap, new Date()), t)).not.toContain('report.estimation')
  })

  it('does not hold a name next to a card, in any default output', () => {
    const all = [
      toPlainText(report(), t),
      toDocHtml(report(), t),
      toSlack(report(), t),
      toSheetsTsv(report(), t),
      toAgentsBundle(report()),
      toReportHtml(report(), t),
      toJson(snapshot().snap, estimation),
    ].join('\n')
    expect(all).not.toMatch(/"voters"|"ballots"|"by"|"seat/)
  })
})

describe('the estimation in the board files', () => {
  const labels = (k: string) => k
  it('adds a table to the Markdown', () => {
    const md = toMarkdown(snapshot().snap, { date: new Date('2026-10-24T00:00:00Z'), labels, estimation })
    expect(md).toContain(
      '## export.estimation\n\n| estimate.export.col.ticket | estimate.export.col.title | estimate.export.col.estimate |\n| --- | --- | --- |\n| PROJ-1 | Login <b> | 5 |\n|  | Second | estimate.state.parked |\n| PROJ-3 | Third | 3 |\n',
    )
    expect(toMarkdown(snapshot().snap, { date: new Date(), labels })).not.toContain('export.estimation')
  })

  it('adds an estimate column to the CSV', () => {
    const { snap, id } = snapshot()
    const withIt = { ...estimation, tickets: [{ ...estimation.tickets[0]!, id }] }
    const lines = toCsv(snap, labels, withIt).trim().split('\n')
    expect(lines[0]).toMatch(/,"?export\.csv\.estimate"?$/)
    expect(lines[1]).toMatch(/,"?5"?$/)
    const other = toCsv(snap, labels, estimation).trim().split('\n')
    expect(other[1]).toMatch(/,""$/)
    const blank = { ...estimation, tickets: [{ ...estimation.tickets[1]!, id }] }
    expect(toCsv(snap, labels, blank).trim().split('\n')[1]).toMatch(/,""$/)
    expect(toCsv(snap, labels).split('\n')[0]).not.toContain('export.csv.estimate')
  })

  it('adds an estimation section to the JSON, with no card by person', () => {
    const json = JSON.parse(toJson(snapshot().snap, estimation))
    expect(json.estimation.tickets).toHaveLength(3)
    expect(json.estimation.summary.estimated).toBe(2)
    expect(Object.keys(json.estimation.tickets[0]).sort()).toEqual([
      'estimate',
      'id',
      'key',
      'rounds',
      'state',
      'title',
    ])
    expect('estimation' in JSON.parse(toJson(snapshot().snap))).toBe(false)
  })
})

describe('the pieces of the estimation section, exactly', () => {
  const e: ReportEstimation = reportEstimation([row('n1', 'PROJ-1', 'A  long\n title', '5', 'estimated')], ['n1'])
  it('collapses the spaces and the lines of a title', () => {
    expect(estimationPlain(e, t)[2]).toBe('- PROJ-1 A long title | 5 | 1')
  })
  it('writes the HTML table whole', () => {
    expect(estimationHtml(e, t, (s) => s)).toEqual([
      '<h2>report.estimation</h2><p>report.estimation.counts(1,0,0,5)</p><p>report.estimation.trend: 1</p><table><thead><tr><th>estimate.export.col.title</th><th>estimate.export.col.estimate</th><th>report.estimation.rounds</th></tr></thead><tbody><tr><td>PROJ-1 A long title</td><td>5</td><td>1</td></tr></tbody></table>',
    ])
    const two = reportEstimation([row('n1', null, 'A', '5', 'estimated'), row('n2', null, 'B', null, 'open')], [])
    expect(estimationHtml(two, t, (s) => s)).toEqual([
      '<h2>report.estimation</h2><p>report.estimation.counts(1,0,0,5)</p><p>report.estimation.trend: 0</p><table><thead><tr><th>estimate.export.col.title</th><th>estimate.export.col.estimate</th><th>report.estimation.rounds</th></tr></thead><tbody><tr><td>A</td><td>5</td><td>0</td></tr><tr><td>B</td><td>estimate.state.open</td><td>0</td></tr></tbody></table>',
    ])
    expect(estimationHtml({ ...e, trend: [] }, t, (s) => s)).toEqual([
      '<h2>report.estimation</h2><p>report.estimation.counts(1,0,0,5)</p><table><thead><tr><th>estimate.export.col.title</th><th>estimate.export.col.estimate</th><th>report.estimation.rounds</th></tr></thead><tbody><tr><td>PROJ-1 A long title</td><td>5</td><td>1</td></tr></tbody></table>',
    ])
  })
  it('writes the Slack lines and the sheet rows whole', () => {
    expect(estimationSlack(e, t, (s) => `[${s}]`)).toEqual([
      '',
      '*[report.estimation]*',
      '[report.estimation.counts(1,0,0,5)]',
      '- [PROJ-1 A long title]: [5]',
    ])
    expect(estimationRows(e, t)).toEqual([
      [],
      [
        'estimate.export.col.ticket',
        'estimate.export.col.title',
        'estimate.export.col.estimate',
        'report.estimation.rounds',
      ],
      ['PROJ-1', 'A  long\n title', '5', 1],
    ])
  })
  it('writes the Markdown section whole', () => {
    const md = toMarkdown(snapshot().snap, { date: new Date('2026-10-24T00:00:00Z'), labels: (k) => k, estimation: e })
    expect(md).toContain('export.noAction\n\n## export.estimation\n\n|')
    expect(md.split('## export.estimation\n\n')[1]).toBe(
      '| estimate.export.col.ticket | estimate.export.col.title | estimate.export.col.estimate |\n| --- | --- | --- |\n| PROJ-1 | A  long  title | 5 |\n',
    )
  })
})
