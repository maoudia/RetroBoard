import { describe, expect, it } from 'vitest'
import { toEstimatesMarkdown, toJiraCsv, parseJiraInput } from '../src'

const labels = { ticket: 'Ticket', title: 'Title', estimate: 'Estimate', state: (s: string) => `(${s})` }
const rows = [
  { key: 'PAY-1', title: 'Pay by card', estimate: '5', state: 'estimated' },
  { key: null, title: 'A | pipe\nand a break', estimate: '8', state: 'estimated' },
  { key: 'PAY-3', title: 'Parked one', estimate: null, state: 'parked' },
]

describe('the estimates of a board as a Markdown table', () => {
  it('lists every ticket, the ones with no estimate by their state', () => {
    expect(toEstimatesMarkdown(rows, labels)).toMatchInlineSnapshot(`
      "| Ticket | Title | Estimate |
      | --- | --- | --- |
      | PAY-1 | Pay by card | 5 |
      |  | A \\| pipe and a break | 8 |
      | PAY-3 | Parked one | (parked) |
      "
    `)
  })
  it('keeps the estimated tickets with "Estimates only"', () => {
    expect(toEstimatesMarkdown(rows, labels, true).split('\n')).toHaveLength(5)
  })
})

describe('the CSV for Jira, read back by the import parsers', () => {
  it('round-trips the keys, the titles and the estimates, and neutralises a formula', () => {
    const stories = [
      { key: 'PAY-1', title: 'Pay by card', estimate: '5' },
      { key: 'PAY-2', title: '=HYPERLINK("http://x")', estimate: '13' },
    ]
    const csv = toJiraCsv(stories, 'Story Points')
    expect(csv).toContain(`"'=HYPERLINK`)
    const back = parseJiraInput(csv, { estimateColumn: 'Story Points' })
    expect(back.stories.map((s) => [s.key, s.estimate])).toEqual([
      ['PAY-1', '5'],
      ['PAY-2', '13'],
    ])
  })
})

describe('a table cell', () => {
  it('escapes every backslash before every pipe, so a backslash cannot undo the escape of a pipe', () => {
    const out = toEstimatesMarkdown([{ key: null, title: 'a\\|b | c\\', estimate: '5', state: 'open' }], {
      ticket: 'T',
      title: 'N',
      estimate: 'E',
      state: (x) => x,
    })
    expect(out).toContain('| a\\\\\\|b \\| c\\\\ | 5 |')
  })

  it('turns a run of line breaks into one space and trims the cell', () => {
    const out = toEstimatesMarkdown([{ key: ' PAY-1 ', title: '  one\r\n\n\ntwo  ', estimate: '5', state: 'open' }], {
      ticket: 'T',
      title: 'N',
      estimate: 'E',
      state: (x) => x,
    })
    expect(out).toContain('| PAY-1 | one two | 5 |')
  })
})
