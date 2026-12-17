import { describe, expect, it } from 'vitest'
import { type PokerSummaryInput, type PokerWords, pokerToCsv, pokerToJson, pokerToMarkdown, pokerToText } from '../src'

const w: PokerWords = {
  story: 'Story',
  estimate: 'Estimate',
  rounds: 'Rounds',
  consensus: 'To agree',
  total: 'Total',
  none: 'None',
  field: 'Story Points',
}
const s: PokerSummaryInput = {
  title: 'Sprint 12',
  date: new Date('2026-12-17T10:00:00Z'),
  total: 8,
  rows: [
    { key: 'ABC-1', title: 'Login | form', estimate: '5', rounds: 2, roundsToConsensus: 2 },
    { key: null, title: '=cmd()', estimate: '3', rounds: 1, roundsToConsensus: 1 },
    { key: null, title: '  Open\n\n   one \\ x  ', estimate: null, rounds: 0, roundsToConsensus: null },
  ],
}

describe('poker summary export', () => {
  it('markdown', () =>
    expect(pokerToMarkdown(s, w)).toMatchInlineSnapshot(`
    "# Sprint 12

    _2026-12-17_

    | Story | Estimate | Rounds | To agree |
    | --- | --- | ---: | ---: |
    | ABC-1 Login \\| form | 5 | 2 | 2 |
    | =cmd() | 3 | 1 | 1 |
    | Open one \\\\ x | - | - | None |

    **Total: 8**
    "
  `))
  it('csv has the columns of a Jira import and neutralises formulas', () =>
    expect(pokerToCsv(s, w)).toMatchInlineSnapshot(`
    ""Issue key","Summary","Story Points","Rounds"
    "ABC-1","Login | form","5","2"
    "","'=cmd()","3","1"
    "","  Open

       one \\ x  ","",""
    "
  `))
  it('json', () =>
    expect(JSON.parse(pokerToJson(s))).toMatchObject({
      title: 'Sprint 12',
      date: '2026-12-17',
      total: 8,
      stories: [{ key: 'ABC-1', estimate: '5' }, {}, { estimate: null }],
    }))
  it('text card', () =>
    expect(pokerToText(s, w)).toBe('Sprint 12\n5  ABC-1 Login | form\n3  =cmd()\n-  Open one \\ x\nTotal: 8\n'))
})
